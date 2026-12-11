#!/usr/bin/env python3
"""Genera i due documenti Word finali dalle 5 autopsie:
1) Dossier completo esteso (ricerche, fonti, spiegazioni a 6 campi, Urna e buchi)
2) Tabella riassuntiva A4 orizzontale pronta per il trasporto in InDesign."""

from __future__ import annotations

import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

HERE = Path(__file__).resolve().parent
SHARED_SCRIPTS = HERE.parents[1] / "wiki-slide-align" / "scripts"
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(SHARED_SCRIPTS))

from export_autopsia_docx import clean_links_for_word, add_markdown_table, NUMBERED_RE  # noqa: E402
from export_docx import (  # noqa: E402
    add_formatted_runs,
    apply_times_new_roman,
    configure_document,
    parse_frontmatter,
    smart_word_typography,
)

CASE_STUDIES_DIR = Path("/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/case-studies")

FILES = [
    ("1. Persone In Mente ETS", CASE_STUDIES_DIR / "autopsia-persone-in-mente-ets.md"),
    ("2. ADHD Italia ODV", CASE_STUDIES_DIR / "autopsia-adhd-italia-odv.md"),
    ("3. Psichiatria Democratica", CASE_STUDIES_DIR / "autopsia-psichiatria-democratica.md"),
    ("4. FIDA (Disturbi Alimentari)", CASE_STUDIES_DIR / "autopsia-fida-dca.md"),
    ("5. Croce Rossa Italiana (Supporto Psicologico e SEP)", CASE_STUDIES_DIR / "autopsia-croce-rossa-italiana-sep.md"),
]


def set_cell_margins(cell, top: int = 80, bottom: int = 80, left: int = 100, right: int = 100) -> None:
    """Imposta margini interni confortevoli nelle celle Word per copia/incolla pulito."""
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for side, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def append_markdown_body(doc: Document, md_path: Path, section_label: str) -> None:
    """Appende una scheda autoptica Markdown completa nel documento Word principale."""
    _, lines = parse_frontmatter(md_path.read_text(encoding="utf-8").splitlines())

    p_title = doc.add_heading(level=1)
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.line_spacing = 1.1
    p_title.paragraph_format.space_before = Pt(4)
    p_title.paragraph_format.space_after = Pt(8)
    r_title = p_title.add_run(smart_word_typography(section_label))
    apply_times_new_roman(r_title, size_pt=16.0, bold=False, italic=False, underline=True, color_hex="E46C0A")

    idx = 0
    while idx < len(lines):
        raw = lines[idx]
        stripped = raw.strip()
        if not stripped or stripped == "---" or stripped.startswith("# "):
            idx += 1
            continue

        if stripped.startswith("|") and "|" in stripped[1:]:
            tbl_lines: list[str] = []
            while idx < len(lines) and lines[idx].strip().startswith("|"):
                tbl_lines.append(lines[idx])
                idx += 1
            add_markdown_table(doc, tbl_lines)
            continue

        if stripped.startswith("## "):
            p = doc.add_heading(level=2)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(12)
            p.paragraph_format.space_after = Pt(6)
            p.paragraph_format.keep_with_next = True
            r = p.add_run(smart_word_typography(stripped[3:].strip()))
            apply_times_new_roman(r, size_pt=13.0, bold=False, italic=False, underline=False)
            idx += 1
            continue

        num_match = NUMBERED_RE.match(stripped)
        if raw.startswith("    - ") or raw.startswith("  - "):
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


def build_full_dossier(out_docx: Path) -> None:
    """Costruisce il Word 1 con ricerche complete, fonti, spiegazioni e scintille Urna per i 5 soggetti."""
    doc = Document()
    configure_document(doc)

    # Intestazione principale stile IED Marketing
    p_main = doc.add_heading(level=1)
    p_main.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_main.paragraph_format.line_spacing = 1.0
    p_main.paragraph_format.space_after = Pt(4)
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE"))
    apply_times_new_roman(r_main, size_pt=20.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_sub = doc.add_heading(level=1)
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.1
    p_sub.paragraph_format.space_after = Pt(4)
    r_sub = p_sub.add_run(smart_word_typography("Dossier Autopsia Organizzazioni · 5 Soggetti Analizzati"))
    apply_times_new_roman(r_sub, size_pt=16.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_prof = doc.add_paragraph()
    p_prof.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_prof.paragraph_format.line_spacing = 1.0
    p_prof.paragraph_format.space_before = Pt(2)
    p_prof.paragraph_format.space_after = Pt(12)
    r_prof = p_prof.add_run(smart_word_typography("Alessandro Tartaglia · Scheda 02 (Campi 01-06) e Scintille Urna (Scheda 03)"))
    apply_times_new_roman(r_prof, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")

    # Introduzione sul perimetro del progetto
    p_h = doc.add_heading(level=2)
    p_h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h.paragraph_format.space_after = Pt(6)
    r_h = p_h.add_run(smart_word_typography("Lente del Project Work e Confronto Strategico"))
    apply_times_new_roman(r_h, size_pt=13.0, bold=False, italic=False, underline=False)

    intro_blocks = [
        "**Perimetro della nostra futura organizzazione:** tutela dei diritti delle persone ricoverate o ex-ricoverate in ospedali e cliniche psichiatriche pubbliche o private su sei assi ispirati al manifesto di Psichiatria Democratica: (1) condizioni di vita nelle strutture, (2) consapevolezza reale del processo terapeutico, (3) contrasto alla costrizione, (4) CSM funzionanti, (5) riabilitazione sociale e lavorativa, (6) cambio culturale sulla malattia mentale.",
        "**Metodo autoptico (Lezione 2):** ogni organizzazione viene analizzata oltre la facciata promozionale attraverso i sei campi di Bogdanov/Tartaglia (Soglia e scala, Forma giuridica e chiavi materiali, Soldi e 5 regimi economici, Governance e fatica invisibile, Voce e tabù lessicali, Strumenti e anello debole), per individuare **buchi operativi, linguistici e istituzionali da sfruttare**.",
        "**Sintesi trasversale dei buchi emersi:** le organizzazioni nuove ed esteticamente curate (Persone In Mente) rimuovono la parola \"malattia mentale\", ospedali, costrizione e CSM e restano opache su tariffe e statuto (`#`); i coordinamenti tematici (ADHD Italia, FIDA) restano chiusi in un recinto diagnostico o professionale (Art. 19 FIDA solo psicoterapeuti) senza mettere in discussione internamenti o contenzione; i giganti umanitari (Croce Rossa) tamponano l'urgenza telefonica (`1520`) ma non possono confliggere con ASL e strutture per vincolo di neutralità; infine **Psichiatria Democratica** possiede esattamente il manifesto politico giusto ma soffre di invecchiamento strutturale, siti sdoppiati e mancanza di sportelli pratici per pazienti ed ex-ricoverati.",
    ]
    for blk in intro_blocks:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(6)
        add_formatted_runs(p, blk, size_pt=12.0)

    for idx, (label, path) in enumerate(FILES):
        if idx > 0:
            doc.add_page_break()
        else:
            doc.add_page_break()
        append_markdown_body(doc, path, label)

    doc.save(str(out_docx))


def build_styled_table(doc: Document, headers: list[str], rows: list[list[str]], col_widths_cm: list[float], font_pt: float = 9.5) -> None:
    """Crea una tabella Word ottimizzata in A4 orizzontale per il trasporto in InDesign."""
    table = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    # Intestazione
    for c_idx, h_text in enumerate(headers):
        cell = table.cell(0, c_idx)
        cell.width = Cm(col_widths_cm[c_idx])
        set_cell_margins(cell, top=90, bottom=90, left=80, right=80)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.line_spacing = 1.1
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(smart_word_typography(h_text))
        apply_times_new_roman(r, size_pt=font_pt, bold=False, italic=False, underline=True, color_hex="E46C0A")

    # Righe dati
    for r_idx, row_data in enumerate(rows, start=1):
        for c_idx, val in enumerate(row_data):
            cell = table.cell(r_idx, c_idx)
            cell.width = Cm(col_widths_cm[c_idx])
            set_cell_margins(cell, top=75, bottom=75, left=80, right=80)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            add_formatted_runs(p, val.replace("`", ""), size_pt=font_pt, allow_underline=True)


def build_indesign_table_docx(out_docx: Path) -> None:
    """Costruisce il Word 2 (A4 orizzontale) con tabelle sintetiche pronte per InDesign."""
    doc = Document()
    configure_document(doc)
    sec = doc.sections[0]
    sec.orientation = WD_ORIENT.LANDSCAPE
    sec.page_width = Cm(29.7)
    sec.page_height = Cm(21.0)
    sec.left_margin = Cm(1.0)
    sec.right_margin = Cm(1.0)
    sec.top_margin = Cm(1.2)
    sec.bottom_margin = Cm(1.2)

    p_main = doc.add_heading(level=1)
    p_main.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_main.paragraph_format.line_spacing = 1.0
    p_main.paragraph_format.space_after = Pt(2)
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE · TABELLA RIASSUNTIVA INDESIGN"))
    apply_times_new_roman(r_main, size_pt=18.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.0
    p_sub.paragraph_format.space_after = Pt(8)
    r_sub = p_sub.add_run(smart_word_typography("Mappa comparativa a 6 campi dei 5 soggetti analizzati + buchi strategici per la nostra organizzazione"))
    apply_times_new_roman(r_sub, size_pt=11.0, bold=False, italic=False, underline=False, color_hex="000000")

    p_h1 = doc.add_heading(level=2)
    p_h1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h1.paragraph_format.space_before = Pt(2)
    p_h1.paragraph_format.space_after = Pt(6)
    r_h1 = p_h1.add_run(smart_word_typography("1. Griglia Autoptica Comparativa (Campi 01-06 + Buco Strategico)"))
    apply_times_new_roman(r_h1, size_pt=12.5, bold=False, italic=False, underline=False)

    headers_1 = [
        "Organizzazione e URL",
        "01 · Soglia fisica e scala",
        "02 · Forma giuridica e poteri",
        "03 · Soldi e regimi [FOCUS]",
        "04 · Governance e fatica [FOCUS]",
        "05 · Voce e parole assenti",
        "06 · Strumenti e anello debole [FOCUS]",
        "Buco sfruttabile per noi",
    ]
    # Totale larghezza utile: 27.7 cm
    widths_1 = [3.1, 3.3, 3.4, 3.6, 3.4, 3.4, 3.6, 3.9]
    rows_1 = [
        [
            "**Persone In Mente ETS**\nhttps://personeinmente.org",
            "Sede dichiarata Milano (Via Teodosio 9) senza orari né telefono. Solo form scritto. 3 fondatori psicologi visibili; cantiere web fermo dopo lug. 2026.",
            "RUNTS CF 98021620152 (\"Altri ETS\"). Link Statuto punta a `#`; 0 PDF. Direttivo coincide coi 3 fondatori; 0 postura verso ASL/CSM.",
            "**Pudore strategico:** 0 bilanci, 0 5x1000, 0 tariffe per sedute cliniche. Rischio deriva verso studi privati; 0 lavoro su reddito/reinserimento.",
            "Decisioni chiuse sui 3 terapeuti; 0 pazienti in governance; Manifesto con 0 firmatari visibili; bulimia di 6 progetti congelati.",
            "Estetica boutique verde salvia (`#3D6B55`). Censura: \"malattia mentale\", SPDC, TSO, costrizione, CSM, farmaci, costi.",
            "App **Trait Matcher** (`api.personeinmente.org`). Anelli rotti: social `#`, `/blog/` e `/neurodivergenze-italia/` `404`, email su DNS morto, segnaposto Elementor.",
            "Unire estetica digitale moderna a diritti reali in reparto, trasparenza su costi/statuto e riabilitazione lavorativa.",
        ],
        [
            "**ADHD Italia ODV**\nhttps://www.adhditalia.org",
            "Sede a Sant'Oreste (RM). Solo WhatsApp/form. Dichiara \"13.140+ famiglie\"; 9 associazioni aderenti (prevalenza Centro-Sud, buchi al Nord).",
            "ODV RUNTS n. 37787 (CF 92083550621). Statuto e atti scaricabili, ma Presidente cumula nazionale + ADHD Lazio. Postura: lobby sanitaria DSM-5.",
            "**Bilancio 2024 trasparente al centesimo:** solo **€ 1.200,00** entrate da quote fondatori; € 0 personale, € 0 5x1000, € 0 rimborsi volontari.",
            "Coordinamento leggero per delega regionale; ricambio fragile se manca la presidente-cerniera; uscita silenziosa di ex partner (es. Piemonte).",
            "Tono clinico-scolastico. Contatori home rotti a `0 %`; Statuto PDF scansionato non accessibile. Assenti: contenzione, SPDC, critica psicofarmaci, CSM.",
            "WordPress + Glocal Consulting nel footer (non a bilancio 2024). Anello debole: cassa da € 1.200 incapace di reggere attività autonome e zero tutela ricoveri.",
            "Mantenere trasparenza contabile simile, ma uscire dal perimetro DSM-5 per difendere consenso critico su farmaci, reparti e adulti nei CSM.",
        ],
        [
            "**Psichiatria Democratica**\nhttps://www.psichiatriademocratica.org",
            "Sede storica ex manicomio San Salvi (Firenze). Zero sportello fisico/telefonico utenti. `Storie` ferme a feb. 2020; eventi in 6 città.",
            "CF 95023020639 (5x1000 nascosto su `.com`). Direttivo da **33 membri** a forte trazione psichiatrica/storica; su `.org` mancano Statuto e bilanci.",
            "Quote associative, corsi ECM e 5x1000 non rendicontati su `.org`. Rete sostenuta da medici/pensionati SSN: selezione di ceto professionale.",
            "Ossificazione: 0 ruoli visibili per ex-pazienti o giovani in Direttivo; difesa corporativa medica (\"La dignità della classe medica\").",
            "Lessico basagliano perfetto (180, TSO, OPG/REMS, DSM). Siti vecchi e sdoppiati (`.org` WordPress vs `.com` Joomla con citazioni in loop 7 volte).",
            "ECM, convegni, libri e RSS. Nessun tool di mappatura CSM o tutela pratica per chi esce oggi da una clinica o SPDC.",
            "**Buco d'oro:** prendere esattamente questo manifesto radicale ma guidato da ex-pazienti/giovani, con sportelli veri, mappa CSM e linguaggio 2026.",
        ],
        [
            "**FIDA (DCA)**\nhttps://www.fidadisturbialimentari.com",
            "5 centri fisici tutti dal Lazio in su (Alessandria, Milano, Roma, Torino, Verona). Tutto il Sud lasciato a \"colloqui Skype\" via mail.",
            "CF 97670130588 (Roma, dal 2011). **Art. 19 Statuto:** in Direttivo solo psicologi/psicoterapeuti (3 anni anzianità); Art. 5 veto regionale; Art. 4.5 scarica responsabilità.",
            "Manca bilancio federale e tariffario. Centro associato GAPP APS incassa **€ 89.995,90** (2025, MEPA + fondazione). Rischio tirocinio gratuito universitari.",
            "Organigramma pagina Chi siamo non allineato all'attuale Presidenza Ippolito; chiusura per scuola psicoanalitica (SPI/Lacan/SIPsIA).",
            "Tono psicoanalitico colto (\"motivazione al ricovero\"). Refuso in home (`Itailana`), telefoni mancanti (Roma). Assenti: contenzione DCA, diritti in clinica, CSM.",
            "WordPress YOOtheme, moduli CF7, piattaforma obsoleta **Skype**. Anello debole: esclusione pazienti dal governo e nessun controllo su ricoveri privati.",
            "Nessun monopolio di psicoterapeuti (alleanza paritaria con pazienti), copertura reale del Sud e difesa dei diritti nelle cliniche/comunità DCA.",
        ],
        [
            "**Croce Rossa Italiana (SEP / 1520)**\nhttps://cri.it/supporto-psicologico/",
            "Servizio `1520` gratuito Lun-Sab 8-20 (esclusi notti e festivi): **8.869 colloqui su 2.142 persone** (2024), tetto max 8 colloqui. Rete da 145k volontari.",
            "ODV e Rete Nazionale RUNTS, **ausiliaria dei pubblici poteri** + Corte dei Conti + CCNL CRI (955 dipendenti). Neutralità obbligatoria per statuto.",
            "Doppia trasparenza (PA + Terzo Settore, 5x1000, L. 124/2017); mix completo dei 5 regimi. Rischio: volontari usati per tamponare CSM sguarniti.",
            "Governance democratica su carta ma piramidale nei fatti; accesso soci dopo corso e quota. Cura burnout interna tramite squadre SEP e Whistleblowing.",
            "Manuale rigido su emblema e voce neutrale/ecumenica (ansia, lutto, LGBTQIA+). Tabù per neutralità: `SPDC`, `contenzione`, `TSO`, `denuncia ASL`.",
            "Centralino `1520`, Gestionale Gaia, CRI Trasparente (archivio tabella sociale fermo al 2021). Invii al territorio (408) senza monitorare se i CSM rispondono.",
            "Prendere parte apertamente dalla parte del paziente contro abusi/costrizione dove CRI deve tacere; seguire oltre gli 8 colloqui verso lavoro e diritti.",
        ],
    ]
    build_styled_table(doc, headers_1, rows_1, widths_1, font_pt=9.0)

    doc.add_page_break()

    p_h2 = doc.add_heading(level=2)
    p_h2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h2.paragraph_format.space_before = Pt(2)
    p_h2.paragraph_format.space_after = Pt(8)
    r_h2 = p_h2.add_run(smart_word_typography("2. Matrice dei Buchi sui 6 Obiettivi del Nostro Progetto (Pronta per Slide InDesign)"))
    apply_times_new_roman(r_h2, size_pt=12.5, bold=False, italic=False, underline=False)

    headers_2 = [
        "Nostro Obiettivo (Modello Psichiatria Democratica)",
        "Persone In Mente ETS",
        "ADHD Italia ODV",
        "Psichiatria Democratica",
        "FIDA (DCA)",
        "Croce Rossa (1520 / SEP)",
    ]
    widths_2 = [5.2, 4.5, 4.5, 4.5, 4.5, 4.5]
    rows_2 = [
        [
            "**1. Migliorare condizioni di vita in ospedali e cliniche (pubbliche/private)**",
            "**Assente:** tratta solo supporto psicologico ambulatoriale.",
            "**Assente:** guarda solo a scuola e Centri ADHD.",
            "**Solo policy/denuncia:** critica OPG/REMS e cliniche nei convegni, 0 sportelli in reparto.",
            "**Sottomesso al sistema:** fa \"motivazione al ricovero\" verso cliniche senza vigilarle.",
            "**Impossibilitata:** ausiliaria dei pubblici poteri, non contesta le strutture.",
        ],
        [
            "**2. Consapevolezza del processo terapeutico e consenso reale**",
            "**Quiz orientativo (`Trait Matcher`):** non spiega diritti su farmaci o consenso.",
            "**Pro-protocollo:** chiede diagnosi DSM-5 e terapie ufficiali, poca critica paziente.",
            "**Critica teorica alta:** ma mancano guide pratiche leggibili su farmaci e cartelle.",
            "**Clinico-centrico:** decisione e setting restano nelle mani dell'equipe psicoanalitica.",
            "**Assente:** solo supporto emotivo breve su ansia/crisi, non entra nelle terapie.",
        ],
        [
            "**3. Contrastare la costrizione (contenzione, TSO, coercizione)**",
            "**Assente:** parola espulsa dal vocabolario.",
            "**Assente:** nessun riferimento a contenzione o TSO.",
            "**Parola chiave presente:** ma senza sportello legale/operativo rapido per vittime oggi.",
            "**Assente:** tace su pratiche restrittive in comunità/ricoveri DCA.",
            "**Tabù statutario:** vincolata alla neutralità, non può opporsi a TSO/ASL.",
        ],
        [
            "**4. Rendere realmente funzionanti i CSM territoriali**",
            "**Assente:** progetta una propria rete privata/associativa (col link `404`).",
            "**Parziale:** spinge sui Centri ADHD pediatrici/adulti, non sui CSM generali.",
            "**Difesa politica dei DSM:** ma nessuna mappa civica trasparente di chi risponde e chi no.",
            "**Aggiramento:** costruisce rete di centri associati paralleli al CSM.",
            "**Invio passivo:** ha mandato 408 persone ai servizi nel 2024 senza verificarne la tenuta.",
        ],
        [
            "**5. Riabilitazione sociale e lavorativa post-ricovero**",
            "**Assente:** zero su reddito, invalidità o lavoro.",
            "**Debole:** cita lavoro adulto tra i fini statutari ma zero servizi visibili.",
            "**Enunciata nello statuto (coop sociali):** assente come sportello attivo sul sito.",
            "**Assente:** focus esclusivamente psicoterapeutico e nutrizionale.",
            "**Assente:** interventi di soccorso/telecompagnia, non inserimento lavorativo psichiatrico.",
        ],
        [
            "**6. Cambiare l'idea di malattia mentale nella società (estetica + voce)**",
            "**Elusa:** sostituisce \"malattia mentale\" con neurodivergenza soft (estetica 2026).",
            "**Medica settoriale:** normalizza l'ADHD come disturbo neurobiologico DSM-5.",
            "**Giusta ma datata:** vocabolario politico forte ma veste grafica/web anni 2000-2013.",
            "**Clinico-esoterica:** gergo psicoanalitico colto distante dal grande pubblico.",
            "**Depoliticizzata:** parla di solitudine e benessere emotivo per restare neutrale.",
        ],
    ]
    build_styled_table(doc, headers_2, rows_2, widths_2, font_pt=9.5)

    doc.save(str(out_docx))


def main() -> int:
    out1 = CASE_STUDIES_DIR / "dossier-autopsia-5-organizzazioni.docx"
    out2 = CASE_STUDIES_DIR / "tabella-riassuntiva-5-organizzazioni-indesign.docx"
    build_full_dossier(out1)
    build_indesign_table_docx(out2)
    print(f"OK1: {out1}")
    print(f"OK2: {out2}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
