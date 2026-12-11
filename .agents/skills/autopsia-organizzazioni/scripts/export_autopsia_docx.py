#!/usr/bin/env python3
"""Esporta una scheda autoptica Markdown in .docx secondo le regole tipografiche IED di Micol."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

SHARED_SCRIPTS = Path(__file__).resolve().parents[2] / "wiki-slide-align" / "scripts"
sys.path.insert(0, str(SHARED_SCRIPTS))

from export_docx import (  # noqa: E402
    add_formatted_runs,
    apply_times_new_roman,
    configure_document,
    parse_frontmatter,
    smart_word_typography,
)

WIKILINK_RE = re.compile(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]")
MD_LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
NUMBERED_RE = re.compile(r"^(\d+\.)\s+(.*)$")


def clean_links_for_word(text: str) -> str:
    """Rende leggibili link Markdown e WikiLink su pagina stampabile Word."""
    def _md_sub(match: re.Match[str]) -> str:
        label, target = match.group(1), match.group(2)
        if target.startswith("http://") or target.startswith("https://"):
            return f"{label} ({target})"
        return label

    s = MD_LINK_RE.sub(_md_sub, text)
    s = WIKILINK_RE.sub(lambda m: m.group(2) or m.group(1).split("/")[-1], s)
    return s.replace("`", "")


def add_markdown_table(doc: Document, table_lines: list[str]) -> None:
    """Converte righe Markdown a barre verticali in una tabella Word in Times New Roman."""
    rows: list[list[str]] = []
    for raw in table_lines:
        cells = [c.strip() for c in raw.strip().strip("|").split("|")]
        if all(re.fullmatch(r":?-{2,}:?", c) for c in cells):
            continue
        rows.append(cells)
    if not rows:
        return

    cols = max(len(r) for r in rows)
    table = doc.add_table(rows=len(rows), cols=cols)
    table.style = "Table Grid"
    for r_idx, row_cells in enumerate(rows):
        for c_idx in range(cols):
            cell_text = clean_links_for_word(row_cells[c_idx]) if c_idx < len(row_cells) else ""
            cell = table.cell(r_idx, c_idx)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            if r_idx == 0:
                run = p.add_run(smart_word_typography(cell_text.replace("**", "")))
                apply_times_new_roman(run, size_pt=11.0, bold=False, italic=False, underline=True)
            else:
                add_formatted_runs(p, cell_text, size_pt=11.0, allow_underline=True)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)
    spacer.paragraph_format.line_spacing = 1.0


def export_autopsia_docx(md_path: Path, out_docx: Path, title_color: str = "E46C0A") -> None:
    """Converte la scheda autoptica in .docx rispettando tutte le specifiche tipografiche IED."""
    doc = Document()
    configure_document(doc)

    meta, lines = parse_frontmatter(md_path.read_text(encoding="utf-8").splitlines())
    doc_title = meta.get("title", md_path.stem).replace("Autopsia:", "").strip()

    p_main = doc.add_heading(level=1)
    p_main.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_main.paragraph_format.line_spacing = 1.0
    p_main.paragraph_format.space_after = Pt(4)
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE"))
    apply_times_new_roman(r_main, size_pt=20.0, bold=False, italic=False, underline=False, color_hex=title_color)

    p_sub = doc.add_heading(level=1)
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.0
    p_sub.paragraph_format.space_after = Pt(4)
    r_sub = p_sub.add_run(smart_word_typography(f"Autopsia: {doc_title}"))
    apply_times_new_roman(r_sub, size_pt=16.0, bold=False, italic=False, underline=False, color_hex=title_color)

    p_prof = doc.add_paragraph()
    p_prof.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_prof.paragraph_format.line_spacing = 1.0
    p_prof.paragraph_format.space_before = Pt(2)
    p_prof.paragraph_format.space_after = Pt(12)
    r_prof = p_prof.add_run(smart_word_typography("Alessandro Tartaglia · Scheda 02 e Scintille Scheda 03"))
    apply_times_new_roman(r_prof, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")

    idx = 0
    while idx < len(lines):
        raw = lines[idx]
        stripped = raw.strip()
        if not stripped or stripped == "---":
            idx += 1
            continue

        if stripped.startswith("|") and "|" in stripped[1:]:
            tbl_lines: list[str] = []
            while idx < len(lines) and lines[idx].strip().startswith("|"):
                tbl_lines.append(lines[idx])
                idx += 1
            add_markdown_table(doc, tbl_lines)
            continue

        if stripped.startswith("# "):
            # Già resa nell'intestazione principale sopra
            idx += 1
            continue

        if stripped.startswith("## "):
            p = doc.add_heading(level=2)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(14)
            p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.keep_with_next = True
            r = p.add_run(smart_word_typography(stripped[3:].strip()))
            apply_times_new_roman(r, size_pt=13.0, bold=False, italic=False, underline=False)
            idx += 1
            continue

        num_match = NUMBERED_RE.match(stripped)
        if raw.startswith("  - ") or raw.startswith("    - "):
            p = doc.add_paragraph(style="List Bullet")
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.left_indent = Cm(1.25)
            p.paragraph_format.space_after = Pt(4)
            add_formatted_runs(p, clean_links_for_word(stripped[2:].strip()), size_pt=12.0)
        elif stripped.startswith("- "):
            p = doc.add_paragraph(style="List Bullet")
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.space_after = Pt(4)
            add_formatted_runs(p, clean_links_for_word(stripped[2:].strip()), size_pt=12.0)
        elif num_match:
            prefix, body = num_match.group(1), num_match.group(2)
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.left_indent = Cm(1.0)
            p.paragraph_format.space_after = Pt(4)
            add_formatted_runs(p, f"{prefix} {clean_links_for_word(body)}", size_pt=12.0)
        else:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.space_after = Pt(6)
            add_formatted_runs(p, clean_links_for_word(stripped), size_pt=12.0)

        idx += 1

    out_docx.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_docx))


def main() -> int:
    parser = argparse.ArgumentParser(description="Esporta scheda autoptica Markdown in Word .docx.")
    parser.add_argument("markdown", type=Path)
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--color", default="E46C0A", help="Colore esadecimale titolo (default Marketing #E46C0A).")
    args = parser.parse_args()

    md_path = args.markdown.expanduser().resolve()
    out_docx = args.out.expanduser().resolve() if args.out else md_path.with_suffix(".docx")
    export_autopsia_docx(md_path, out_docx, title_color=args.color)
    print(f"Esportato DOCX: {out_docx}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
