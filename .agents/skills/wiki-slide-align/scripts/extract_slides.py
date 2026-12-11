#!/usr/bin/env python3
"""Estrae testo, metadati visivi e anteprime PNG/immagini slide per slide da PDF e PPTX."""

from __future__ import annotations

import argparse
import json
import re
import shutil
import unicodedata
from pathlib import Path

import pymupdf
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE


def slugify(text: str) -> str:
    """Converte un titolo o nome file in kebab-case ASCII minuscolo."""
    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug or "slides"


def clean_page_text(raw_text: str) -> str:
    """Normalizza spaziature eccessive mantenendo le righe logiche della slide."""
    lines = [re.sub(r"\s+", " ", line).strip() for line in raw_text.splitlines()]
    non_empty = [line for line in lines if line]
    return "\n".join(non_empty)


def infer_slide_title(cleaned_text: str, slide_num: int) -> str:
    """Ricava un titolo sintetico dalla prima riga significativa della slide."""
    for line in cleaned_text.splitlines():
        if len(line) >= 3 and not line.isdigit():
            return line[:110]
    return f"Slide {slide_num} (visiva)"


def extract_pdf_deck(
    pdf_path: Path,
    assets_dir: Path | None,
    render_mode: str,
    dpi: int,
) -> list[dict]:
    """Estrae testo, conteggio immagini e flag di ispezione visiva da PDF."""
    doc = pymupdf.open(str(pdf_path))
    slides: list[dict] = []

    if assets_dir is not None and render_mode != "none":
        assets_dir.mkdir(parents=True, exist_ok=True)

    for idx, page in enumerate(doc, start=1):
        cleaned = clean_page_text(page.get_text("text"))
        words = re.findall(r"\w+", cleaned)
        word_count = len(words)
        image_count = len(page.get_images(full=True))
        drawing_count = len(page.get_drawings())
        visual_heavy = word_count < 20 or (image_count > 0 and word_count < 45)

        rendered_rel: str | None = None
        should_render = (
            assets_dir is not None
            and (
                render_mode == "all"
                or (render_mode == "low-text" and visual_heavy)
            )
        )
        if should_render and assets_dir is not None:
            img_name = f"slide-{idx:02d}.png"
            out_img = assets_dir / img_name
            pix = page.get_pixmap(dpi=dpi)
            pix.save(str(out_img))
            rendered_rel = str(out_img)

        slides.append(
            {
                "slide_number": idx,
                "title": infer_slide_title(cleaned, idx),
                "word_count": word_count,
                "image_count": image_count,
                "drawing_count": drawing_count,
                "needs_visual_inspection": visual_heavy,
                "image_path": rendered_rel,
                "text": cleaned,
            }
        )

    doc.close()
    return slides


def _collect_pptx_shape_lines(shape, lines: list[str]) -> int:
    """Estrae righe testuali da una shape PPTX (inclusi gruppi e tabelle) e conta immagini."""
    images = 0
    if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
        images += 1
    if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
        for child in shape.shapes:
            images += _collect_pptx_shape_lines(child, lines)
        return images
    if getattr(shape, "has_text_frame", False):
        for para in shape.text_frame.paragraphs:
            text = re.sub(r"\s+", " ", para.text).strip()
            if text:
                lines.append(text)
    if getattr(shape, "has_table", False):
        for row in shape.table.rows:
            cells = [re.sub(r"\s+", " ", c.text).strip() for c in row.cells]
            row_line = " | ".join(c for c in cells if c)
            if row_line:
                lines.append(row_line)
    return images


def extract_pptx_deck(
    pptx_path: Path,
    assets_dir: Path | None,
    render_mode: str,
) -> list[dict]:
    """Estrae testo, note relatore ed eventuali immagini incorporate da un file PPTX."""
    prs = Presentation(str(pptx_path))
    slides: list[dict] = []

    if assets_dir is not None and render_mode != "none":
        assets_dir.mkdir(parents=True, exist_ok=True)

    for idx, slide in enumerate(prs.slides, start=1):
        raw_lines: list[str] = []
        image_count = 0
        embedded_paths: list[str] = []

        for shape in slide.shapes:
            image_count += _collect_pptx_shape_lines(shape, raw_lines)
            if (
                assets_dir is not None
                and render_mode != "none"
                and shape.shape_type == MSO_SHAPE_TYPE.PICTURE
            ):
                ext = shape.image.ext or "png"
                img_file = assets_dir / f"slide-{idx:02d}-img-{len(embedded_paths) + 1}.{ext}"
                img_file.write_bytes(shape.image.blob)
                embedded_paths.append(str(img_file))

        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = clean_page_text(slide.notes_slide.notes_text_frame.text)
            if notes:
                raw_lines.append(f"[Note relatore] {notes}")

        cleaned = clean_page_text("\n".join(raw_lines))
        words = re.findall(r"\w+", cleaned)
        word_count = len(words)
        title_text = ""
        if slide.shapes.title and slide.shapes.title.text:
            title_text = re.sub(r"\s+", " ", slide.shapes.title.text).strip()
        title = title_text or infer_slide_title(cleaned, idx)
        visual_heavy = word_count < 20 or (image_count > 0 and word_count < 45)

        slides.append(
            {
                "slide_number": idx,
                "title": title[:110],
                "word_count": word_count,
                "image_count": image_count,
                "drawing_count": 0,
                "needs_visual_inspection": visual_heavy,
                "image_path": embedded_paths[0] if embedded_paths else None,
                "embedded_images": embedded_paths,
                "text": cleaned,
            }
        )

    return slides


def write_markdown_manifest(slides: list[dict], source_path: Path, md_out: Path) -> None:
    """Scrive un manifesto Markdown leggibile di tutte le slide estratte."""
    lines: list[str] = [
        f"# Indice slide estratte: {source_path.name}",
        "",
        f"- **File sorgente:** `{source_path}`",
        f"- **Totale slide:** {len(slides)}",
        "",
        "---",
        "",
    ]
    for item in slides:
        num = item["slide_number"]
        title = item["title"]
        visual_note = " | Richiede ispezione visiva" if item["needs_visual_inspection"] else ""
        lines.append(f"## Slide {num}: {title}")
        lines.append(
            f"- Parole: {item['word_count']} | Immagini: {item['image_count']}{visual_note}"
        )
        if item.get("image_path"):
            lines.append(f"- Anteprima / Immagine: `{item['image_path']}`")
        lines.append("")
        if item["text"]:
            for text_line in item["text"].splitlines():
                lines.append(f"> {text_line}")
        else:
            lines.append("> *(Nessun testo estraibile: slide esclusivamente grafica o fotografica)*")
        lines.append("")

    md_out.parent.mkdir(parents=True, exist_ok=True)
    md_out.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Estrae testo slide per slide e anteprime/immagini da deck PDF o PPTX."
    )
    parser.add_argument("deck", type=Path, help="Percorso del file PDF o PPTX delle slide.")
    parser.add_argument(
        "--out-md",
        type=Path,
        required=True,
        help="File Markdown di riepilogo dove salvare il testo estratto slide per slide.",
    )
    parser.add_argument(
        "--out-json",
        type=Path,
        default=None,
        help="File JSON opzionale con i metadati completi per slide.",
    )
    parser.add_argument(
        "--assets-dir",
        type=Path,
        default=None,
        help="Cartella in cui salvare le PNG renderizzate (PDF) o immagini estratte (PPTX).",
    )
    parser.add_argument(
        "--render-mode",
        choices=["none", "low-text", "all"],
        default="all",
        help="Quali slide esportare come immagini se --assets-dir è impostato (default: all).",
    )
    parser.add_argument("--dpi", type=int, default=150, help="Risoluzione PNG per PDF (default: 150).")
    parser.add_argument(
        "--copy-raw-to",
        type=Path,
        default=None,
        help="Copia opzionale del file originale nella cartella raw/assets/.",
    )
    args = parser.parse_args()

    deck_path = args.deck.expanduser().resolve()
    if not deck_path.is_file():
        raise SystemExit(f"Errore: file slide non trovato: {deck_path}")

    suffix = deck_path.suffix.lower()
    if suffix not in {".pdf", ".pptx"}:
        raise SystemExit(f"Errore: formato non supportato ({suffix}); usa .pdf o .pptx.")

    if args.copy_raw_to is not None:
        dest_dir = args.copy_raw_to.expanduser().resolve()
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_file = dest_dir / f"{slugify(deck_path.stem)}{suffix}"
        if not dest_file.exists():
            shutil.copy2(deck_path, dest_file)

    assets_dir = args.assets_dir.expanduser().resolve() if args.assets_dir else None
    if suffix == ".pdf":
        slides = extract_pdf_deck(deck_path, assets_dir, args.render_mode, args.dpi)
    else:
        slides = extract_pptx_deck(deck_path, assets_dir, args.render_mode)

    write_markdown_manifest(slides, deck_path, args.out_md.expanduser().resolve())

    if args.out_json is not None:
        json_path = args.out_json.expanduser().resolve()
        json_path.parent.mkdir(parents=True, exist_ok=True)
        json_path.write_text(json.dumps(slides, ensure_ascii=False, indent=2), encoding="utf-8")

    visual_count = sum(1 for s in slides if s["needs_visual_inspection"])
    print(
        f"Estratte {len(slides)} slide da {deck_path.name} "
        f"({visual_count} con poco testo o visive)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
