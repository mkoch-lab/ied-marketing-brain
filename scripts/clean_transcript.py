#!/usr/bin/env python3
"""Pulizia deterministica a zero token delle sbobine Whisper + estrazione mirata righe sospette.
Permette all'LLM di correggere SOLO ~5-10% delle righe tramite --apply-patch invece di riscrivere tutto il file."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from rapidfuzz import fuzz
from spellchecker import SpellChecker

GLOSSARY_PATH = Path(__file__).resolve().parent / "ied_glossary.json"

COMMON_TECH_EN = {
    "brand", "marketing", "strategy", "positioning", "identity", "target", "insight",
    "storytelling", "tone", "voice", "customer", "journey", "funnel", "awareness",
    "consideration", "conversion", "retention", "advocacy", "brief", "project", "work",
    "benchmark", "stakeholder", "shareholder", "feedback", "copywriting", "layout",
    "design", "visual", "mindset", "roadmap", "slide", "deck", "team", "workshop",
    "case", "study", "social", "media", "digital", "online", "offline", "smart",
    "working", "caregiver", "recovery", "burnout", "governance", "audit", "report",
    "step", "output", "input", "podcast", "newsletter", "link", "account", "file",
    "pdf", "word", "indesign", "powerpoint", "drive", "excel", "chat", "prompt",
}


def load_glossary(slides_json: Path | None) -> tuple[list[str], dict[str, str], set[str]]:
    data = json.loads(GLOSSARY_PATH.read_text(encoding="utf-8")) if GLOSSARY_PATH.is_file() else {}
    terms: list[str] = list(data.get("terms", []))
    replacements: dict[str, str] = dict(data.get("exact_replacements", {}))
    allowed_words = set(COMMON_TECH_EN)

    for term in terms:
        for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9]+", term):
            allowed_words.add(w.lower())

    if slides_json and slides_json.is_file():
        slides = json.loads(slides_json.read_text(encoding="utf-8"))
        for s in slides:
            for field in ("title", "raw_text"):
                for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9]{2,}", str(s.get(field, ""))):
                    allowed_words.add(w.lower())
                    if w[0].isupper() and len(w) >= 4 and w not in terms:
                        terms.append(w)

    return terms, replacements, allowed_words


def deterministic_clean_line(line: str, replacements: dict[str, str], glossary_terms: list[str]) -> str:
    """Applica correzioni deterministiche sicure senza toccare la fedeltà del parlato."""
    s = line
    stripped = s.strip()
    if not stripped or stripped.startswith("#") or stripped.startswith("- **") or stripped == "---" or stripped.startswith("!["):
        return s

    # Rimuove lineette vietate
    s = s.replace("\u2014", ",").replace("\u2013", "-").replace(" -- ", ", ")

    # Spazi prima della punteggiatura e spazi multipli
    s = re.sub(r"[ \t]+([,.;:!?])", r"\1", s)
    s = re.sub(r"[ \t]{2,}", " ", s)

    # Sostituzioni esatte (case-insensitive su parole intere)
    for bad, good in replacements.items():
        pattern = re.compile(rf"\b{re.escape(bad)}\b", flags=re.IGNORECASE)
        s = pattern.sub(good, s)

    # Rimuove micro-balbettii identici consecutivi generati da Whisper ("di di ", "che che ")
    s = re.sub(r"\b([a-zàèéìòù]{2,12})\s+\1\b", r"\1", s, flags=re.IGNORECASE)

    # Match fuzzy prudente (>90%) solo su nomi propri/termini distintivi >= 6 caratteri dal glossario
    long_terms = [t for t in glossary_terms if " " not in t and len(t) >= 7]
    if long_terms:
        def fix_tok(m: re.Match) -> str:
            tok = m.group(0)
            if tok[0].isupper() or len(tok) >= 7:
                for gt in long_terms:
                    if tok.lower() != gt.lower() and fuzz.ratio(tok.lower(), gt.lower()) >= 91:
                        return gt
            return tok

        s = re.sub(r"\b[A-Za-zÀ-ÖØ-öø-ÿ]{6,}\b", fix_tok, s)

    return s


def is_known_italian_or_en(wl: str, sp_it: SpellChecker, sp_en: SpellChecker, allowed_words: set[str]) -> bool:
    """Riconosce parole italiane (incluse flessioni e pronomi enclitici), inglesi comuni e glossario."""
    if wl in allowed_words or not sp_it.unknown([wl]) or not sp_en.unknown([wl]):
        return True
    # Enclitici italiani comuni (-mi, -ti, -si, -ci, -vi, -lo, -la, -li, -le, -ne) e suffissi plurali/femminili
    for suf in ("mi", "ti", "si", "ci", "vi", "lo", "la", "li", "le", "ne"):
        if wl.endswith(suf) and len(wl) > len(suf) + 4:
            stem = wl[: -len(suf)]
            if not sp_it.unknown([stem]) or not sp_it.unknown([stem + "e"]) or not sp_it.unknown([stem + "o"]):
                return True
    for base_suf in ("e", "i", "a", "o"):
        if len(wl) > 4 and wl[-1] in ("i", "e", "a", "o"):
            cand = wl[:-1] + base_suf
            if cand in allowed_words or not sp_it.unknown([cand]):
                return True
    return False


def extract_suspects(lines: list[str], allowed_words: set[str]) -> list[dict]:
    """Individua SOLO le righe contenenti parole potenzialmente storpiate o marcatori dubbi."""
    sp_it = SpellChecker(language="it")
    sp_en = SpellChecker(language="en")
    suspects: list[dict] = []

    for idx, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or stripped.startswith("- **") or stripped == "---" or stripped.startswith("!["):
            continue

        # Ignora timestamp iniziali **[00:12:34]** o `[00:12:34]`
        text_no_ts = re.sub(r"^(?:\*\*|`)\[?\d{2}:\d{2}:\d{2}(?:\s*-\s*\d{2}:\d{2}:\d{2})?\]?(?:\*\*|`)\s*", "", stripped)
        has_unclear = "[passaggio poco chiaro]" in text_no_ts.lower() or "???" in text_no_ts or "poco chiaro" in text_no_ts.lower()

        words = re.findall(r"[A-Za-zàèéìòùÀÈÉÌÒÙ']{4,}", text_no_ts)
        unknowns: list[str] = []
        for raw_w in words:
            w = raw_w.strip("'")
            if not w or w.isupper() or len(w) < 4:
                continue
            wl = w.lower()
            if "'" in wl:
                tail = wl.split("'")[-1]
                if len(tail) < 4 or is_known_italian_or_en(tail, sp_it, sp_en, allowed_words):
                    continue
            if not is_known_italian_or_en(wl, sp_it, sp_en, allowed_words):
                unknowns.append(w)

        if has_unclear or unknowns:
            suspects.append(
                {
                    "line": idx,
                    "unknown": list(dict.fromkeys(unknowns))[:12],
                    "text": stripped,
                }
            )
    return suspects


def main() -> int:
    parser = argparse.ArgumentParser(description="Pulisce trascrizioni Whisper e genera report compatto delle righe sospette.")
    parser.add_argument("transcript", type=Path, help="Percorso al file Markdown trascritto.")
    parser.add_argument("--slides-json", type=Path, default=None, help="JSON delle slide (opzionale) per ampliare i termini ammessi.")
    parser.add_argument("--clean", action="store_true", help="Applica la pulizia deterministica in-place sul file.")
    parser.add_argument("--extract-suspects", type=Path, default=None, help="Salva JSON compatto con le sole righe sospette.")
    parser.add_argument("--apply-patch", type=Path, default=None, help="Applica JSON {\"numero_riga\": \"nuova riga\"} sul file.")
    args = parser.parse_args()

    path = args.transcript.expanduser().resolve()
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()

    if args.apply_patch:
        patch = json.loads(args.apply_patch.expanduser().resolve().read_text(encoding="utf-8"))
        applied = 0
        for k, new_line in patch.items():
            idx = int(k) - 1
            if 0 <= idx < len(lines):
                lines[idx] = str(new_line).rstrip("\n")
                applied += 1
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"Patch applicata: {applied} righe aggiornate in {path.name}")
        return 0

    terms, replacements, allowed = load_glossary(args.slides_json.expanduser().resolve() if args.slides_json else None)

    if args.clean:
        cleaned_lines = [deterministic_clean_line(ln, replacements, terms) for ln in lines]
        path.write_text("\n".join(cleaned_lines) + "\n", encoding="utf-8")
        lines = cleaned_lines
        print(f"Pulizia deterministica completata su {path.name} ({len(lines)} righe)")

    if args.extract_suspects:
        suspects = extract_suspects(lines, allowed)
        out_s = args.extract_suspects.expanduser().resolve()
        out_s.parent.mkdir(parents=True, exist_ok=True)
        out_s.write_text(json.dumps(suspects, ensure_ascii=False, indent=2), encoding="utf-8")
        pct = (len(suspects) / max(1, len(lines))) * 100.0
        print(f"Righe sospette estratte: {len(suspects)}/{len(lines)} ({pct:.1f}%) -> {out_s}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
