#!/usr/bin/env python3
"""Verifica la copertura completa di slide, parole trascritte e stile umano."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


def strip_transcript_metadata(text: str) -> str:
    """Rimuove intestazione H1, metadati iniziali e separatore da un file raw."""
    lines = text.splitlines()
    start_idx = 0
    for idx, line in enumerate(lines[:15]):
        if line.strip() == "---":
            start_idx = idx + 1
            break
    body_lines = lines[start_idx:]
    filtered = [line for line in body_lines if not line.strip().startswith("## ")]
    return "\n".join(filtered)


def extract_spoken_body_from_aligned(text: str) -> str:
    """Estrae solo il testo trascritto dal documento unito (escludendo frontmatter e slide)."""
    lines = text.splitlines()
    idx = 0
    if lines and lines[0].strip() == "---":
        idx = 1
        while idx < len(lines) and lines[idx].strip() != "---":
            idx += 1
        idx += 1

    spoken_lines: list[str] = []
    for line in lines[idx:]:
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("#") or stripped.startswith(">") or stripped.startswith("!["):
            continue
        if stripped == "---":
            continue
        if re.match(r"^- \*\*(?:Fonti|Slide|Audio|Lezione|Data)", stripped):
            continue
        spoken_lines.append(line)
    return "\n".join(spoken_lines)


def count_words(text: str) -> int:
    """Conta le parole escludendo timestamp e marcatori Markdown."""
    cleaned = re.sub(r"`?\[\d{2}:\d{2}:\d{2}(?:\s*-\s*\d{2}:\d{2}:\d{2})?\]`?", " ", text)
    return len(re.findall(r"\w+", cleaned))


def find_forbidden_dashes(text: str) -> list[tuple[int, str]]:
    """Individua eventuali em-dash o doppi trattini fuori da YAML e divisori Markdown."""
    lines = text.splitlines()
    in_frontmatter = bool(lines and lines[0].strip() == "---")
    hits: list[tuple[int, str]] = []
    for lineno, line in enumerate(lines, start=1):
        if lineno == 1 and in_frontmatter:
            continue
        if in_frontmatter and line.strip() == "---":
            in_frontmatter = False
            continue
        if in_frontmatter:
            continue
        if line.strip() == "---":
            continue
        if "—" in line or "--" in line:
            hits.append((lineno, line[:120]))
    return hits


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Verifica copertura delle slide, fedeltà delle parole e assenza di lineette."
    )
    parser.add_argument("--slides-json", type=Path, required=True, help="JSON prodotto da extract_slides.py.")
    parser.add_argument(
        "--transcripts",
        type=Path,
        nargs="+",
        required=True,
        help="Uno o più file di sbobina in raw/lectures/ usati come fonte.",
    )
    parser.add_argument("--aligned", type=Path, required=True, help="Documento finale unito.")
    parser.add_argument(
        "--min-ratio",
        type=float,
        default=0.92,
        help="Soglia minima parole trascritte conservate (default: 0.92).",
    )
    args = parser.parse_args()

    slides_data = json.loads(args.slides_json.expanduser().resolve().read_text(encoding="utf-8"))
    expected_slides = {int(s["slide_number"]) for s in slides_data}

    aligned_text = args.aligned.expanduser().resolve().read_text(encoding="utf-8")
    present_slides = {
        int(m.group(1))
        for m in re.finditer(r"^##\s+Slide\s+(\d+)\b", aligned_text, flags=re.MULTILINE)
    }
    missing_slides = sorted(expected_slides - present_slides)

    raw_words = sum(
        count_words(strip_transcript_metadata(p.expanduser().resolve().read_text(encoding="utf-8")))
        for p in args.transcripts
    )
    aligned_spoken_words = count_words(extract_spoken_body_from_aligned(aligned_text))
    ratio = (aligned_spoken_words / raw_words) if raw_words else 1.0

    dash_hits = find_forbidden_dashes(aligned_text)

    print(f"Slide attese: {len(expected_slides)} | Presenti nel file: {len(present_slides)}")
    if missing_slides:
        print(f"ATTENZIONE: slide mancanti -> {missing_slides}")
    print(f"Parole sbobina sorgente: {raw_words} | Parole parlato nel file unito: {aligned_spoken_words} ({ratio:.1%})")
    print(f"Lineette vietate (— o --): {len(dash_hits)}")
    for lineno, snippet in dash_hits[:10]:
        print(f"  riga {lineno}: {snippet}")

    failed = bool(missing_slides or ratio < args.min_ratio or dash_hits)
    if failed:
        print("STATO: VERIFICA FALLITA")
        return 1
    print("STATO: VERIFICA SUPERATA")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
