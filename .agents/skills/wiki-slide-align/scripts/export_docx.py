#!/usr/bin/env python3
"""Esporta un file Markdown unito (Slide + Trascrizione) in un documento Word .docx
secondo le convenzioni di stile IED (Times New Roman, giustificato 1,5, sottolineature,
virgolette tipografiche Word e slide centrate ad alta leggibilita)."""

from __future__ import annotations

import argparse
import io
import re
from pathlib import Path

import pymupdf
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


IMAGE_RE = re.compile(r"^!\[([^\]]*)\]\(([^)]+)\)$")
INLINE_RE = re.compile(r"==(.+?)==" + r"|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`")
URL_SPLIT_RE = re.compile(r"(https?://\S+)")
DATE_LINE_RE = re.compile(r"^\d{1,2}\.[IVXLCDM]+\.\d{4}$|^\d{1,2}\s+[a-zà-ù]+\s+\d{4}$", re.IGNORECASE)


def smart_word_typography(text: str) -> str:
    """Converte apostrofi, virgolette e accenti ASCII nei caratteri tipografici di Word."""
    parts = URL_SPLIT_RE.split(text)
    out: list[str] = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out.append(part)
            continue
        s = re.sub(r"\bE['’](?=\s|$)", "È", part)
        s = s.replace("'", "’")
        # Converte virgolette diritte "..." in virgolette curve tipografiche “...”
        buf: list[str] = []
        for ch_i, ch in enumerate(s):
            if ch == '"':
                prev_ch = s[ch_i - 1] if ch_i > 0 else ""
                if ch_i == 0 or prev_ch in " \t\n([{-–«‘“":
                    buf.append("“")
                else:
                    buf.append("”")
            else:
                buf.append(ch)
        out.append("".join(buf))
    return "".join(out)


def apply_times_new_roman(target, size_pt: float | None = None, bold: bool | None = False, italic: bool | None = False, underline: bool | None = False, color_hex: str | None = "000000") -> None:
    """Imposta Times New Roman (ascii, hAnsi, cs) e formattazione pulita su run o font di stile."""
    font = target.font if hasattr(target, "font") else target
    font.name = "Times New Roman"
    if color_hex is not None:
        font.color.rgb = RGBColor.from_string(color_hex.lstrip("#"))
    if size_pt is not None:
        font.size = Pt(size_pt)
    if bold is not None:
        font.bold = bold
    if italic is not None:
        font.italic = italic
    if underline is not None:
        font.underline = underline

    rPr = font._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), "Times New Roman")
    rFonts.set(qn("w:hAnsi"), "Times New Roman")
    rFonts.set(qn("w:cs"), "Times New Roman")


def add_formatted_runs(paragraph, text: str, size_pt: float = 12.0, allow_underline: bool = True) -> None:
    """Aggiunge testo convertendo **grassetto** in sottolineato e *corsivo* in corpo normale."""
    pos = 0
    for match in INLINE_RE.finditer(text):
        if match.start() > pos:
            run = paragraph.add_run(smart_word_typography(text[pos : match.start()]))
            apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=False)
        token = match.group(0)
        if token.startswith("==") and token.endswith("=="):
            inner = smart_word_typography(token[2:-2])
            run = paragraph.add_run(inner)
            apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=False)
            run.font.highlight_color = WD_COLOR_INDEX.YELLOW
        elif token.startswith("**") and token.endswith("**"):
            inner = smart_word_typography(token[2:-2])
            run = paragraph.add_run(inner)
            apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=allow_underline)
        elif token.startswith("*") and token.endswith("*"):
            inner = smart_word_typography(token[1:-1])
            run = paragraph.add_run(inner)
            apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=False)
        elif token.startswith("`") and token.endswith("`"):
            inner = token[1:-1] if URL_SPLIT_RE.match(token[1:-1]) else smart_word_typography(token[1:-1])
            run = paragraph.add_run(inner)
            apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=False)
        pos = match.end()
    if pos < len(text):
        run = paragraph.add_run(smart_word_typography(text[pos:]))
        apply_times_new_roman(run, size_pt=size_pt, bold=False, italic=False, underline=False)


def parse_frontmatter(lines: list[str]) -> tuple[dict[str, str], list[str]]:
    """Estrae metadati semplici dal frontmatter YAML iniziale e restituisce il corpo."""
    meta: dict[str, str] = {}
    if lines and lines[0].strip() == "---":
        idx = 1
        while idx < len(lines) and lines[idx].strip() != "---":
            raw = lines[idx]
            if ":" in raw and not raw.startswith(" ") and not raw.startswith("-"):
                k, v = raw.split(":", 1)
                meta[k.strip()] = v.strip().strip('"').strip("'")
            idx += 1
        return meta, lines[idx + 1 :]
    return meta, lines


def image_stream_for_docx(img_path: Path, max_raw_bytes: int = 250_000, jpg_quality: int = 82) -> str | io.BytesIO:
    """Converte immagini pesanti in JPEG nitido in memoria per mantenere il .docx leggero."""
    if img_path.stat().st_size <= max_raw_bytes:
        return str(img_path)
    pix = pymupdf.Pixmap(str(img_path))
    if pix.alpha or (pix.colorspace and pix.colorspace.n > 3):
        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
    return io.BytesIO(pix.tobytes("jpeg", jpg_quality=jpg_quality))


def configure_document(doc: Document) -> None:
    """Configura pagina A4, margini ridotti per slide più grandi e stili Times New Roman."""
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.left_margin = Cm(1.5)
    section.right_margin = Cm(1.5)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)

    normal_style = doc.styles["Normal"]
    apply_times_new_roman(normal_style.font, size_pt=12.0, bold=False, italic=False, underline=False)
    normal_style.paragraph_format.line_spacing = 1.5
    normal_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    for style_name, sz in [("Heading 1", 16.0), ("Heading 2", 13.0), ("Heading 3", 12.0), ("List Bullet", 12.0)]:
        if style_name in doc.styles:
            st = doc.styles[style_name]
            apply_times_new_roman(st.font, size_pt=sz, bold=False, italic=False, underline=False)


def split_readable_paragraphs(text: str, target_words: int = 125, max_words: int = 175) -> list[str]:
    """Spezza muri di testo troppo lunghi ai confini di frase per una lettura confortevole."""
    if len(text.split()) <= max_words:
        return [text]
    sentences = re.split(r"(?<=[.?!])\s+(?=[A-ZÀÈÉÌÒÙ“«\-])", text.strip())
    if len(sentences) <= 1:
        return [text]
    chunks: list[str] = []
    cur: list[str] = []
    cur_wc = 0
    for s in sentences:
        s = s.strip()
        if not s:
            continue
        cur.append(s)
        cur_wc += len(s.split())
        if cur_wc >= target_words:
            chunks.append(" ".join(cur))
            cur = []
            cur_wc = 0
    if cur:
        chunks.append(" ".join(cur))
    return chunks or [text]


def markdown_to_docx(md_path: Path, out_docx: Path) -> None:
    """Converte il Markdown strutturato in .docx secondo le regole tipografiche dell'utente."""
    doc = Document()
    configure_document(doc)

    meta, lines = parse_frontmatter(md_path.read_text(encoding="utf-8").splitlines())
    title_color = meta.get("title_color", "000000").lstrip("#")
    lecturer_name = smart_word_typography(meta.get("lecturer", "").strip())
    lecturer_emitted = False
    base_dir = md_path.parent
    h1_count = 0

    for raw_line in lines:
        line = raw_line.strip()
        if not line or line == "---":
            continue

        img_match = IMAGE_RE.match(line)
        if img_match:
            rel_or_abs = img_match.group(2)
            img_path = Path(rel_or_abs)
            if not img_path.is_absolute():
                img_path = (base_dir / img_path).resolve()
            if img_path.is_file():
                pic_p = doc.add_paragraph()
                pic_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                pic_p.paragraph_format.line_spacing = 1.0
                pic_p.paragraph_format.space_before = Pt(2)
                pic_p.paragraph_format.space_after = Pt(8)
                run = pic_p.add_run()
                run.add_picture(image_stream_for_docx(img_path), width=Inches(6.9))
            continue

        if line.startswith("# "):
            title_text = smart_word_typography(line[2:].strip())
            h1_count += 1
            p = doc.add_heading(level=1)
            p.paragraph_format.line_spacing = 1.0
            if DATE_LINE_RE.match(title_text) and h1_count == 1:
                p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                p.paragraph_format.space_after = Pt(4)
                run = p.add_run(title_text)
                apply_times_new_roman(run, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")
            else:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.paragraph_format.space_after = Pt(4)
                sz = 20.0 if h1_count <= 2 else 16.0
                run = p.add_run(title_text)
                apply_times_new_roman(run, size_pt=sz, bold=False, italic=False, underline=False, color_hex=title_color)
        elif line.startswith("## "):
            p = doc.add_heading(level=2)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(14)
            p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.keep_with_next = True
            run = p.add_run(smart_word_typography(line[3:].strip()))
            apply_times_new_roman(run, size_pt=13.0, bold=False, italic=False, underline=False)
        elif line.startswith("### "):
            p = doc.add_heading(level=3)
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(4)
            add_formatted_runs(p, line[4:].strip(), size_pt=12.0, allow_underline=True)
            for r in p.runs:
                r.underline = True
        elif line.startswith("> "):
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.5
            p.paragraph_format.left_indent = Cm(0.75)
            p.paragraph_format.space_after = Pt(6)
            add_formatted_runs(p, line[2:].strip(), size_pt=12.0)
        elif line.startswith("- "):
            bullet_body = line[2:].strip()
            # Monologhi o interventi lunghi diventano paragrafi normali giustificati e ariosi, non elenchi rientrati
            if len(bullet_body.split()) > 75:
                for chunk in split_readable_paragraphs(bullet_body):
                    p = doc.add_paragraph()
                    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                    p.paragraph_format.line_spacing = 1.5
                    p.paragraph_format.space_after = Pt(6)
                    add_formatted_runs(p, chunk, size_pt=12.0)
            else:
                p = doc.add_paragraph(style="List Bullet")
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                p.paragraph_format.line_spacing = 1.5
                p.paragraph_format.space_after = Pt(4)
                add_formatted_runs(p, bullet_body, size_pt=12.0)
        elif lecturer_name and not lecturer_emitted and smart_word_typography(line) == lecturer_name:
            lecturer_emitted = True
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.0
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(12)
            run = p.add_run(lecturer_name)
            apply_times_new_roman(run, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")
        else:
            for chunk in split_readable_paragraphs(line):
                p = doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                p.paragraph_format.line_spacing = 1.5
                p.paragraph_format.space_after = Pt(6)
                add_formatted_runs(p, chunk, size_pt=12.0)

    out_docx.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_docx))


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Converte un file Markdown unito Slide+Trascrizione in .docx."
    )
    parser.add_argument("markdown", type=Path, help="File .md sorgente.")
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Percorso di destinazione .docx (default: stesso nome accanto al .md).",
    )
    args = parser.parse_args()

    md_path = args.markdown.expanduser().resolve()
    if not md_path.is_file():
        raise SystemExit(f"Errore: file Markdown non trovato: {md_path}")

    out_docx = args.out.expanduser().resolve() if args.out else md_path.with_suffix(".docx")
    markdown_to_docx(md_path, out_docx)
    print(f"Esportato DOCX: {out_docx}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
