#!/usr/bin/env python3
"""Trascrive registrazioni audio (.m4a, .mp3, .wav) con mlx-whisper su Apple Silicon.
Ottimizzato per risparmiare token e prevenire errori/loop:
- Silero VAD automatico: taglia silenzi morti prima della trascrizione (evita loop e accelera)
- Iniezione automatica dei termini dalle slide (--slides-json) + glossario IED nel prompt iniziale
- Output compatto senza timestamp ripetuti riga per riga (salvati invece in JSON sidecar per l'allineamento)"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Iterable

PROJECT_ROOT = Path(__file__).resolve().parent.parent
VENV_BIN = PROJECT_ROOT / ".venv" / "bin"
HF_CACHE = PROJECT_ROOT / ".tools" / "hf_cache"
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "raw" / "lectures"
GLOSSARY_PATH = Path(__file__).resolve().parent / "ied_glossary.json"

os.environ["PATH"] = f"{VENV_BIN}{os.pathsep}{os.environ.get('PATH', '')}"
os.environ.setdefault("HF_HOME", str(HF_CACHE))

DEFAULT_MODEL = "mlx-community/whisper-large-v3-turbo"
ACCURATE_MODEL = "mlx-community/whisper-large-v3-mlx"
BASE_MARKETING_PROMPT = (
    "Lezione del Master allo IED in italiano con termini di marketing, brand strategy, diritto e progettazione: "
    "brand positioning, brand identity, storytelling, tone of voice, target, insight, "
    "customer journey, funnel, awareness, consideration, conversion, retention, "
    "KPI, ROI, ROAS, CAC, LTV, CTR, CPM, B2B, B2C, brief, project work, benchmark, "
    "coprogettazione, reverse engineering, retroazione, feedback, dispositivi, "
    "terzo settore, RUNTS, ETS, ODV, APS, SPDC, CSM, TSO, Basaglia, Bogdanov, Gramsci."
)


def slugify(text: str) -> str:
    """Converte un nome file o titolo in kebab-case ASCII minuscolo."""
    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug or "trascrizione"


def format_timestamp(seconds: float) -> str:
    """Formatta i secondi in HH:MM:SS."""
    total = max(0, int(seconds))
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    return f"{hours:02d}:{minutes:02d}:{secs:02d}"


def build_initial_prompt(slides_json: Path | None) -> str:
    """Costruisce un initial_prompt arricchito con termini del glossario IED e delle slide."""
    extra_terms: list[str] = []
    if GLOSSARY_PATH.is_file():
        data = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8"))
        extra_terms.extend(data.get("terms", [])[:35])

    if slides_json and slides_json.is_file():
        slides = json.loads(slides_json.read_text(encoding="utf-8"))
        seen = {t.lower() for t in extra_terms}
        for s in slides:
            title = str(s.get("title", "")).strip()
            if title and len(title) > 3 and title.lower() not in seen:
                extra_terms.append(title)
                seen.add(title.lower())
            # Aggiunge parole con iniziale maiuscola o sigle dalle slide (massimo ~25 extra)
            for tok in re.findall(r"\b[A-Z][A-Za-zÀ-ÖØ-öø-ÿ0-9]{2,}\b", str(s.get("raw_text", ""))):
                if tok.lower() not in seen and len(extra_terms) < 85:
                    extra_terms.append(tok)
                    seen.add(tok.lower())

    prompt = BASE_MARKETING_PROMPT
    if extra_terms:
        prompt = f"{prompt} Termini chiave della lezione: {', '.join(extra_terms[:60])}."
    # Whisper usa circa ~224 token di prompt iniziale; teniamo una lunghezza sicura ~950 char
    return prompt[:950]


def preprocess_with_vad(audio_path: Path, tmp_dir: Path) -> tuple[Path, list[dict]]:
    """Usa ffmpeg + silero-vad per rimuovere silenzi morti lunghi senza alterare il parlato.
    Ritorna (percorso_wav_pulito, mapping_segmenti_vad)."""
    import numpy as np
    import scipy.io.wavfile as wavfile
    import torch
    from silero_vad import get_speech_timestamps, load_silero_vad

    raw_wav = tmp_dir / "input_16k.wav"
    clean_wav = tmp_dir / "speech_vad.wav"
    ffmpeg_bin = str(VENV_BIN / "ffmpeg")

    subprocess.run(
        [ffmpeg_bin, "-y", "-i", str(audio_path), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", str(raw_wav)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    _, pcm_in = wavfile.read(str(raw_wav))
    wav = torch.from_numpy(pcm_in.astype(np.float32) / 32768.0)
    total_sec = len(wav) / 16000.0
    if total_sec < 20.0:
        return raw_wav, [{"orig_start": 0.0, "orig_end": total_sec, "vad_start": 0.0, "vad_end": total_sec}]

    model = load_silero_vad()
    timestamps = get_speech_timestamps(
        wav,
        model,
        sampling_rate=16000,
        min_speech_duration_ms=250,
        min_silence_duration_ms=1500,
        speech_pad_ms=250,
    )
    if not timestamps:
        return raw_wav, [{"orig_start": 0.0, "orig_end": total_sec, "vad_start": 0.0, "vad_end": total_sec}]

    chunks = []
    mapping: list[dict] = []
    cursor = 0.0
    for ts in timestamps:
        s_idx, e_idx = int(ts["start"]), int(ts["end"])
        chunks.append(wav[s_idx:e_idx])
        dur = (e_idx - s_idx) / 16000.0
        mapping.append(
            {
                "orig_start": s_idx / 16000.0,
                "orig_end": e_idx / 16000.0,
                "vad_start": cursor,
                "vad_end": cursor + dur,
            }
        )
        cursor += dur

    concat_wav = torch.cat(chunks) if len(chunks) > 1 else chunks[0]
    import scipy.io.wavfile as wavfile
    import numpy as np

    pcm = (concat_wav.numpy() * 32767.0).clip(-32768, 32767).astype(np.int16)
    wavfile.write(str(clean_wav), 16000, pcm)
    saved_sec = total_sec - cursor
    print(f"Silero VAD: {total_sec:.1f}s -> {cursor:.1f}s parlato ({saved_sec:.1f}s silenzio tagliato)")
    return clean_wav, mapping


def map_vad_to_original_time(vad_sec: float, mapping: list[dict]) -> float:
    """Converte un timestamp dell'audio filtrato VAD nel timestamp originale."""
    for seg in mapping:
        if seg["vad_start"] <= vad_sec <= seg["vad_end"] + 0.05:
            return seg["orig_start"] + max(0.0, vad_sec - seg["vad_start"])
    if mapping and vad_sec > mapping[-1]["vad_end"]:
        return mapping[-1]["orig_end"]
    return vad_sec


def _normalize_for_dedup(text: str) -> str:
    return re.sub(r"[^\w\s]", "", text.lower()).strip()


def clean_segments(segments: Iterable[dict], vad_mapping: list[dict] | None, min_repeat: int = 3) -> list[dict]:
    """Comprime eventuali loop ripetitivi di Whisper e riallinea i timestamp originali."""
    raw = []
    for seg in segments:
        txt = str(seg.get("text", "")).strip()
        if not txt:
            continue
        s = float(seg.get("start", 0.0))
        e = float(seg.get("end", s))
        if vad_mapping:
            s = map_vad_to_original_time(s, vad_mapping)
            e = map_vad_to_original_time(e, vad_mapping)
        raw.append({"start": round(s, 2), "end": round(e, 2), "text": txt})

    deduped: list[dict] = []
    i = 0
    while i < len(raw):
        norm = _normalize_for_dedup(raw[i]["text"])
        j = i + 1
        while norm and j < len(raw) and _normalize_for_dedup(raw[j]["text"]) == norm:
            j += 1
        if j - i >= min_repeat:
            deduped.append(
                {
                    "start": raw[i]["start"],
                    "end": raw[j - 1]["end"],
                    "text": f"[Pausa nell'audio; rimossi {j - i} loop automatici]",
                    "is_silence_note": True,
                }
            )
        else:
            deduped.extend(raw[i:j])
        i = j
    return deduped


def group_segments_into_paragraphs(segments: list[dict], with_timestamps: bool, pause_gap: float = 3.5, max_chars: int = 650) -> list[str]:
    """Raggruppa frammenti brevi in paragrafi fluidi (risparmio enorme di token)."""
    if not segments:
        return []

    lines: list[str] = []
    buf: list[str] = []
    buf_start = segments[0]["start"]
    prev_end = segments[0]["start"]

    def flush() -> None:
        nonlocal buf
        if not buf:
            return
        joined = re.sub(r"\s+([,.;:!?])", r"\1", " ".join(buf).strip())
        if with_timestamps:
            lines.append(f"**[{format_timestamp(buf_start)}]** {joined}")
        else:
            lines.append(joined)
        lines.append("")
        buf = []

    for seg in segments:
        if seg.get("is_silence_note"):
            flush()
            lines.append(f"*({seg['text']})*")
            lines.append("")
            prev_end = seg["end"]
            continue

        gap = seg["start"] - prev_end
        cur_len = sum(len(x) for x in buf)
        if buf and (gap >= pause_gap or (cur_len + len(seg["text"]) > max_chars and buf[-1].endswith((".", "?", "!")))):
            flush()
            buf_start = seg["start"]

        if not buf:
            buf_start = seg["start"]
        buf.append(seg["text"])
        prev_end = seg["end"]

    flush()
    return lines


def run_whisper(
    audio_path: Path,
    model: str,
    language: str,
    initial_prompt: str,
    condition_on_previous: bool,
    use_vad: bool,
) -> tuple[dict, list[dict] | None]:
    """Esegue mlx_whisper su un file audio, con Silero VAD opzionale."""
    import mlx_whisper

    HF_CACHE.mkdir(parents=True, exist_ok=True)
    if use_vad:
        with tempfile.TemporaryDirectory() as tmp:
            clean_wav, mapping = preprocess_with_vad(audio_path, Path(tmp))
            res = mlx_whisper.transcribe(
                str(clean_wav),
                path_or_hf_repo=model,
                language=language,
                initial_prompt=initial_prompt,
                condition_on_previous_text=condition_on_previous,
                verbose=False,
            )
            return res, mapping

    res = mlx_whisper.transcribe(
        str(audio_path),
        path_or_hf_repo=model,
        language=language,
        initial_prompt=initial_prompt,
        condition_on_previous_text=condition_on_previous,
        verbose=False,
    )
    return res, None


def transcribe_inputs(
    audio_paths: list[Path],
    output_dir: Path,
    model: str,
    language: str,
    with_timestamps: bool,
    compact_paragraphs: bool,
    condition_on_previous: bool,
    use_vad: bool,
    slides_json: Path | None,
    merge_title: str | None,
) -> list[Path]:
    """Trascrive uno o più file audio salvando Markdown in output_dir e JSON segmenti in .segments/."""
    output_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = output_dir / ".segments"
    cache_dir.mkdir(parents=True, exist_ok=True)
    prompt = build_initial_prompt(slides_json)
    now_str = datetime.now().strftime("%Y-%m-%d")
    written: list[Path] = []

    if merge_title:
        slug = slugify(merge_title)
        out_path = output_dir / f"{slug}.md"
        all_parts_json = []
        lines = [
            f"# Trascrizione integrale: {merge_title}",
            "",
            f"- **Data trascrizione:** {now_str}",
            f"- **Modello:** `{model}` (`language={language}`, `vad={use_vad}`)",
            "- **File audio originali:**",
            *[f"  - `{p}`" for p in audio_paths],
            "",
        ]
        for idx, audio_path in enumerate(audio_paths, start=1):
            print(f"Trascrizione parte {idx}/{len(audio_paths)}: {audio_path.name} ...")
            res, mapping = run_whisper(audio_path, model, language, prompt, condition_on_previous, use_vad)
            segs = clean_segments(res.get("segments") or [], mapping)
            all_parts_json.append({"part": idx, "file": str(audio_path), "segments": segs})
            lines.append(f"## Parte {idx}: {audio_path.stem}")
            lines.append("")
            if compact_paragraphs:
                lines.extend(group_segments_into_paragraphs(segs, with_timestamps=with_timestamps))
            else:
                for seg in segs:
                    ts = format_timestamp(seg["start"])
                    lines.append(f"**[{ts}]** {seg['text']}" if with_timestamps else seg["text"])
                    lines.append("")

        out_path.write_text("\n".join(lines), encoding="utf-8")
        (cache_dir / f"{slug}.segments.json").write_text(json.dumps(all_parts_json, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Salvato: {out_path} (+ sidecar .segments/{slug}.segments.json)")
        written.append(out_path)
        return written

    for audio_path in audio_paths:
        print(f"Trascrizione in corso: {audio_path.name} ...")
        res, mapping = run_whisper(audio_path, model, language, prompt, condition_on_previous, use_vad)
        segs = clean_segments(res.get("segments") or [], mapping)
        slug = slugify(audio_path.stem)
        out_path = output_dir / f"{slug}.md"
        lines = [
            f"# Trascrizione integrale: {audio_path.stem}",
            "",
            f"- **File audio originale:** `{audio_path}`",
            f"- **Data trascrizione:** {now_str}",
            f"- **Modello:** `{model}` (`language={language}`, `vad={use_vad}`)",
            "",
        ]
        if compact_paragraphs:
            lines.extend(group_segments_into_paragraphs(segs, with_timestamps=with_timestamps))
        else:
            for seg in segs:
                ts = format_timestamp(seg["start"])
                lines.append(f"**[{ts}]** {seg['text']}" if with_timestamps else seg["text"])
                lines.append("")
        out_path.write_text("\n".join(lines), encoding="utf-8")
        (cache_dir / f"{slug}.segments.json").write_text(
            json.dumps([{"part": 1, "file": str(audio_path), "segments": segs}], ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"Salvato: {out_path} (+ sidecar .segments/{slug}.segments.json)")
        written.append(out_path)

    return written


def main() -> int:
    parser = argparse.ArgumentParser(description="Trascrive audio IED con mlx-whisper + Silero VAD + glossario slide.")
    parser.add_argument("inputs", nargs="+", help="Uno o più file audio (.m4a, .mp3, .wav).")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--model", default=DEFAULT_MODEL)
    parser.add_argument("--accurate", action="store_true", help=f"Usa {ACCURATE_MODEL}.")
    parser.add_argument("--language", default="it")
    parser.add_argument("--no-timestamps", action="store_true", help="Omette i timestamp dal Markdown (rimangono nel .segments.json).")
    parser.add_argument("--no-compact", action="store_true", help="Disattiva il raggruppamento in paragrafi compatti.")
    parser.add_argument("--no-vad", action="store_true", help="Disattiva Silero VAD.")
    parser.add_argument("--slides-json", type=Path, default=None, help="JSON di extract_slides.py per iniettare i nomi/termini delle slide nel prompt.")
    parser.add_argument("--condition-on-previous", action="store_true")
    parser.add_argument("--merge", default=None, help="Unisce più parti audio in un unico Markdown.")
    args = parser.parse_args()

    audio_paths: list[Path] = []
    for raw_input in args.inputs:
        audio_path = Path(raw_input).expanduser().resolve()
        if not audio_path.is_file():
            print(f"Errore: file non trovato: {audio_path}", file=sys.stderr)
            return 1
        audio_paths.append(audio_path)

    model = ACCURATE_MODEL if args.accurate else args.model
    transcribe_inputs(
        audio_paths=audio_paths,
        output_dir=args.output_dir.resolve(),
        model=model,
        language=args.language,
        with_timestamps=not args.no_timestamps,
        compact_paragraphs=not args.no_compact,
        condition_on_previous=args.condition_on_previous,
        use_vad=not args.no_vad,
        slides_json=args.slides_json.expanduser().resolve() if args.slides_json else None,
        merge_title=args.merge,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
