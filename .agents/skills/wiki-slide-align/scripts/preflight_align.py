#!/usr/bin/env python3
"""Pre-allineatore deterministico (0 token) tra slides-manifest.json e trascrizioni raw/lectures/.
Genera lo scaffold completo wiki/aligned/<slug>-con-slide.md rispettando fedeltà letterale al 100%
e stampa un report compatto dei soli confini incerti da far verificare all'LLM."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from rapidfuzz import fuzz


def extract_transcript_blocks(transcript_paths: list[Path]) -> list[str]:
    """Estrae tutti i paragrafi parlati in ordine cronologico rimuovendo intestazioni e timestamp."""
    blocks: list[str] = []
    for p in transcript_paths:
        lines = p.read_text(encoding="utf-8").splitlines()
        in_yaml = bool(lines and lines[0].strip() == "---")
        i = 0
        if in_yaml:
            i = 1
            while i < len(lines) and lines[i].strip() != "---":
                i += 1
            i += 1

        cur: list[str] = []
        for ln in lines[i:]:
            st = ln.strip()
            if not st:
                if cur:
                    blocks.append(" ".join(cur).strip())
                    cur = []
                continue
            if st.startswith("#") or st == "---" or re.match(r"^- \*\*(?:File|Data|Modello|Durata|Audio)", st):
                continue
            # Rimuove timestamp **[00:12:34]**, `[00:12:34]` o 00:12:34 dal testo finale di studio
            clean_st = re.sub(r"^(?:\*\*|`)*\[\d{2}:\d{2}:\d{2}(?:\s*-\s*\d{2}:\d{2}:\d{2})?\](?:\*\*|`)*\s*", "", st)
            if clean_st.startswith("*([Pausa nell'audio") or clean_st.startswith("*(Pausa o silenzio"):
                continue
            cur.append(clean_st)
        if cur:
            blocks.append(" ".join(cur).strip())
    return [b for b in blocks if b]


def keywords(text: str) -> set[str]:
    return {w.lower() for w in re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ0-9]{4,}", text)}


def score_block_against_slide(block: str, slide: dict) -> float:
    title = str(slide.get("title", "")).strip()
    raw = str(slide.get("raw_text", "")).strip()
    slide_txt = f"{title} {raw}".strip()
    if not slide_txt:
        return 0.0

    b_kw = keywords(block)
    s_kw = keywords(slide_txt)
    overlap = (len(b_kw & s_kw) / max(1, min(len(s_kw), 12))) * 100.0 if s_kw else 0.0
    t_fuzz = fuzz.token_set_ratio(title.lower(), block.lower()) if len(title) >= 5 else 0.0
    b_fuzz = fuzz.token_set_ratio(slide_txt[:350].lower(), block[:450].lower())
    return 0.45 * overlap + 0.35 * t_fuzz + 0.20 * b_fuzz


def assign_blocks_monotonically(blocks: list[str], slides: list[dict]) -> tuple[dict[int, list[str]], list[str]]:
    """Assegna ogni blocco parlato alla slide migliore in ordine cronologico crescente (programmazione dinamica)."""
    n_blocks = len(blocks)
    n_slides = len(slides)
    grouped: dict[int, list[str]] = {s["slide_number"]: [] for s in slides}
    low_conf: list[str] = []

    if n_blocks == 0 or n_slides == 0:
        return grouped, low_conf

    scores = [[score_block_against_slide(blocks[b], slides[s]) for s in range(n_slides)] for b in range(n_blocks)]

    # DP semplice: lo stato (b, s) massimizza punteggio cumulativo consentendo passaggi in avanti (penalità lieve per salto)
    dp = [[-1e9] * n_slides for _ in range(n_blocks)]
    back = [[-1] * n_slides for _ in range(n_blocks)]

    for s in range(n_slides):
        dp[0][s] = scores[0][s] - s * 1.5

    for b in range(1, n_blocks):
        for s in range(n_slides):
            best_val = -1e9
            best_prev = 0
            # Consente di rimanere sulla stessa slide o avanzare fino a 4 slide avanti
            start_prev = max(0, s - 4)
            for p in range(start_prev, s + 1):
                jump = s - p
                penalty = 0.0 if jump <= 1 else (jump - 1) * 6.0
                cand = dp[b - 1][p] + scores[b][s] - penalty
                if cand > best_val:
                    best_val = cand
                    best_prev = p
            dp[b][s] = best_val
            back[b][s] = best_prev

    path = [0] * n_blocks
    last_s = max(range(n_slides), key=lambda s: dp[n_blocks - 1][s])
    path[n_blocks - 1] = last_s
    for b in range(n_blocks - 1, 0, -1):
        path[b - 1] = back[b][path[b]]

    for b, s_idx in enumerate(path):
        s_num = int(slides[s_idx]["slide_number"])
        grouped[s_num].append(blocks[b])
        if b > 0 and path[b] != path[b - 1]:
            sc = scores[b][s_idx]
            if sc < 28.0:
                low_conf.append(f"Slide {s_num} (score={sc:.1f}): {blocks[b][:95]}...")

    return grouped, low_conf


def main() -> int:
    parser = argparse.ArgumentParser(description="Pre-allinea trascrizioni e slides-manifest.json a zero token.")
    parser.add_argument("--slides-json", type=Path, required=True)
    parser.add_argument("--transcripts", type=Path, nargs="+", required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--assets-rel", required=True, help="Percorso relativo immagini per Markdown, es: assets/metodologia-lezione-2")
    parser.add_argument("--title", required=True, help="Titolo principale lezione, es: LEZIONE 2")
    parser.add_argument("--subject", required=True, help="Materia in maiuscolo, es: METODOLOGIA PROGETTUALE")
    parser.add_argument("--date", required=True, help="Data lezione, es: 11 dicembre 2026")
    parser.add_argument("--docente", required=True, help="Nome docente")
    parser.add_argument("--module", default="metodologia-progettuale")
    args = parser.parse_args()

    slides = json.loads(args.slides_json.expanduser().resolve().read_text(encoding="utf-8"))
    t_paths = [p.expanduser().resolve() for p in args.transcripts]
    blocks = extract_transcript_blocks(t_paths)
    grouped, low_conf = assign_blocks_monotonically(blocks, slides)

    lines = [
        "---",
        "type: source",
        f"created: {args.date if re.match(r'^\\d{4}-\\d{2}-\\d{2}$', args.date) else '2026-12-11'}",
        "updated: 2026-12-11",
        "modules:",
        f"  - {args.module}",
        "sources:",
        *[f"  - raw/lectures/{p.name}" for p in t_paths],
        "tags:",
        "  - slide-allineate",
        "---",
        "",
        f"# {args.date.upper()}",
        f"# {args.subject.upper()}",
        f"# {args.title.upper()}",
        "",
        args.docente,
        "",
        "---",
        "",
    ]

    for s in slides:
        n = int(s["slide_number"])
        title = str(s.get("title") or f"Slide {n}").strip()
        img_name = f"slide-{n:02d}.png"
        lines.append(f"## Slide {n}: {title}")
        lines.append("")
        lines.append(f"![Slide {n}]({args.assets_rel.rstrip('/')}/{img_name})")
        lines.append("")
        assigned = grouped.get(n, [])
        if assigned:
            for blk in assigned:
                lines.append(blk)
                lines.append("")
        else:
            lines.append("*(Slide non commentata direttamente o accorpata alla slide precedente)*")
            lines.append("")

    out_path = args.out.expanduser().resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines), encoding="utf-8")

    empty_count = sum(1 for s in slides if not grouped.get(int(s["slide_number"])))
    print(f"Pre-allineamento completato -> {out_path}")
    print(f"Paragrafi parlati: {len(blocks)} | Slide totali: {len(slides)} | Slide vuote: {empty_count}")
    if low_conf:
        print(f"Transizioni a bassa confidenza ({len(low_conf)}, mostra prime 12):")
        for item in low_conf[:12]:
            print(" -", item)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
