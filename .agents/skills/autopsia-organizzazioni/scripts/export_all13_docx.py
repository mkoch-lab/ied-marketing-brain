#!/usr/bin/env python3
"""Genera i due documenti Word UNIFICATI su tutti e 13 i soggetti analizzati:
1) dossier-autopsia-13-organizzazioni.docx (sintesi strategica dei buchi di mercato + tutte le 13 schede complete)
2) tabella-riassuntiva-13-organizzazioni-indesign.docx (A4 orizzontale, Tabella 1 14x8 + Tabella 2 14x7 pronta per InDesign)."""

from __future__ import annotations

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

from export_batch_docx import append_markdown_body, set_cell_margins  # noqa: E402
from export_docx import (  # noqa: E402
    add_formatted_runs,
    apply_times_new_roman,
    configure_document,
    smart_word_typography,
)

CASE_STUDIES_DIR = Path("/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/case-studies")

FILES_13 = [
    ("1. Persone In Mente ETS (Milano)", CASE_STUDIES_DIR / "autopsia-persone-in-mente-ets.md"),
    ("2. ADHD Italia ODV (Coordinamento Nazionale)", CASE_STUDIES_DIR / "autopsia-adhd-italia-odv.md"),
    ("3. Psichiatria Democratica (Modello Manifesto)", CASE_STUDIES_DIR / "autopsia-psichiatria-democratica.md"),
    ("4. FIDA - Federazione Italiana Disturbi Alimentari", CASE_STUDIES_DIR / "autopsia-fida-dca.md"),
    ("5. Croce Rossa Italiana (Supporto Psicologico e 1520)", CASE_STUDIES_DIR / "autopsia-croce-rossa-italiana-sep.md"),
    ("6. UNASAM ODV (Unione Nazionale Associazioni Salute Mentale)", CASE_STUDIES_DIR / "autopsia-unasam-odv.md"),
    ("7. DiPPs / Cefriel S.c.a.r.l. (Telemedicina Psichiatrica)", CASE_STUDIES_DIR / "autopsia-dipps-cefriel.md"),
    ("8. AIPESP (Esperti in Supporto tra Pari)", CASE_STUDIES_DIR / "autopsia-aipesp.md"),
    ("9. ANPIS Nazionale (Polisportive Integrazione Sociale)", CASE_STUDIES_DIR / "autopsia-anpis.md"),
    ("10. Fondazione Progetto Itaca ETS (Rete Nazionale e Club Itaca)", CASE_STUDIES_DIR / "autopsia-progetto-itaca.md"),
    ("11. JOB Stations (Fondazione Italiana Accenture ETS / Itaca)", CASE_STUDIES_DIR / "autopsia-job-stations.md"),
    ("12. Forum Salute Mentale APS (Rete Anti-Contenzione)", CASE_STUDIES_DIR / "autopsia-forum-salute-mentale.md"),
    ("13. COMIP Italia APS (Figli di Genitori con Disturbo Mentale)", CASE_STUDIES_DIR / "autopsia-comip-italia.md"),
]


def set_repeat_table_header(row) -> None:
    """Imposta la ripetizione automatica dell'intestazione sulle pagine successive."""
    trPr = row._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    trPr.append(tblHeader)


def set_row_cant_split(row) -> None:
    """Impedisce che una riga della tabella venga spezzata a metà tra due pagine."""
    trPr = row._tr.get_or_add_trPr()
    cantSplit = OxmlElement("w:cantSplit")
    trPr.append(cantSplit)


def build_styled_table_indesign(
    doc: Document,
    headers: list[str],
    rows: list[list[str]],
    col_widths_cm: list[float],
    font_pt: float = 8.5,
) -> None:
    """Crea una tabella Word A4 orizzontale ottimizzata per InDesign (intestazione ripetuta, righe indivisibili)."""
    table = doc.add_table(rows=len(rows) + 1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    # Riga intestazione
    set_repeat_table_header(table.rows[0])
    set_row_cant_split(table.rows[0])
    for c_idx, h_text in enumerate(headers):
        cell = table.cell(0, c_idx)
        cell.width = Cm(col_widths_cm[c_idx])
        set_cell_margins(cell, top=80, bottom=80, left=70, right=70)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.line_spacing = 1.1
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(smart_word_typography(h_text))
        apply_times_new_roman(r, size_pt=font_pt, bold=False, italic=False, underline=True, color_hex="E46C0A")

    # Righe dati
    for r_idx, row_data in enumerate(rows, start=1):
        set_row_cant_split(table.rows[r_idx])
        for c_idx, val in enumerate(row_data):
            cell = table.cell(r_idx, c_idx)
            cell.width = Cm(col_widths_cm[c_idx])
            set_cell_margins(cell, top=65, bottom=65, left=70, right=70)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.line_spacing = 1.12
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            clean_val = val.replace("`", "").replace("\u2014", "-").replace("\u2013", "-")
            add_formatted_runs(p, clean_val, size_pt=font_pt, allow_underline=True)


def add_body_p(doc: Document, text: str, space_after: float = 5.0) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    add_formatted_runs(p, text.replace("`", "").replace("\u2014", "-").replace("\u2013", "-"), size_pt=12.0)


def build_full_dossier_13(out_docx: Path) -> None:
    """Costruisce il Word 1 unificato con sintesi buchi di mercato e tutte le 13 autopsie complete."""
    doc = Document()
    configure_document(doc)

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
    r_sub = p_sub.add_run(smart_word_typography("Dossier Unificato · Autopsia di 13 Organizzazioni della Salute Mentale"))
    apply_times_new_roman(r_sub, size_pt=15.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_prof = doc.add_paragraph()
    p_prof.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_prof.paragraph_format.line_spacing = 1.0
    p_prof.paragraph_format.space_before = Pt(2)
    p_prof.paragraph_format.space_after = Pt(10)
    r_prof = p_prof.add_run(smart_word_typography("Alessandro Tartaglia · Scheda 02 (Campi 01-06), Lezione 2 e Scintille Urna (Scheda 03)"))
    apply_times_new_roman(r_prof, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")

    p_h1 = doc.add_heading(level=2)
    p_h1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h1.paragraph_format.space_after = Pt(6)
    r_h1 = p_h1.add_run(smart_word_typography("1. Lente Strategica del Progetto e Mappa dei 13 Competitor"))
    apply_times_new_roman(r_h1, size_pt=13.0, bold=False, italic=False, underline=False)

    intro_blocks = [
        "**Perimetro della nostra futura organizzazione:** tutelare in prima persona i diritti delle persone che sono state o sono ricoverate in ospedali (SPDC) o cliniche psichiatriche pubbliche e private, seguendo sei obiettivi ispirati al manifesto di Psichiatria Democratica: (1) migliorare le condizioni di vita dentro le strutture, (2) aumentare la consapevolezza reale del percorso terapeutico e del consenso informato, (3) contrastare contenzione e costrizione, (4) rendere realmente funzionanti i CSM, (5) costruire riabilitazione sociale e lavorativa concreta, (6) cambiare la concezione della malattia mentale nella società.",
        "**I quattro cluster emersi dai 13 soggetti analizzati:** **Cluster A (Alleati storici basagliani ma senza front-office operativo)** comprende Psichiatria Democratica, Forum Salute Mentale APS e UNASAM ODV: hanno il lessico e la posizione politica giusta ma soffrono di invecchiamento anagrafico, bilanci assenti o opachi online, link rotti e mancanza di sportelli quotidiani per chi esce da un reparto. **Cluster B (Giganti filantropici, ausiliari o B2B corporate compatibilisti)** comprende Fondazione Progetto Itaca ETS (€ 584.705 di proventi 2025 ma € 0 pubblici, sponsor corporate/pharma come Boehringer e governance blindata \"nell'anello stretto\"), Croce Rossa Italiana (1520 neutrale per legge verso ASL e TSO) e JOB Stations (canone € 250/mese pagato dalle aziende per L. 68/99): efficaci su scala o su target stabilizzati, ma strutturalmente incapaci di confliggere con psichiatria ospedaliera e contenzione. **Cluster C (Recinti clinici, diagnostici o sindacali-professionali)** include Persone In Mente ETS, ADHD Italia ODV, FIDA (direttivo riservato per Art. 19 ai soli psicoterapeuti) e AIPESP (187 ESP Legge 4/2013 vincolati alla coprogettazione non conflittuale con le ASL). **Cluster D (Nicchie verticali tech, ricreative o caregiver)** riunisce DiPPs / Cefriel (telemedicina MIMIT orientata alla compliance decisa dal medico), ANPIS Nazionale (polisportive a rischio deriva turistica da € 385 a soggiorno) e COMIP Italia APS (figli di genitori con disturbo mentale, colpita dal burnout dei fondatori e ferma dal 2022).",
    ]
    for blk in intro_blocks:
        add_body_p(doc, blk)

    p_h2 = doc.add_heading(level=2)
    p_h2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h2.paragraph_format.space_before = Pt(6)
    p_h2.paragraph_format.space_after = Pt(6)
    r_h2 = p_h2.add_run(smart_word_typography("2. I Buchi di Mercato Strategici su Tutti e 6 gli Assi (Spazio Libero per Noi)"))
    apply_times_new_roman(r_h2, size_pt=13.0, bold=False, italic=False, underline=False)

    gaps_blocks = [
        "**Asse 1 · Condizioni di vita dentro ospedali e cliniche pubbliche o private (BUCO OPERATIVO TOTALE):** nessuno dei 13 enti analizzati gestisce oggi un presidio indipendente di monitoraggio civico, ascolto rapido o segnalazione pratica delle condizioni materiali dentro gli SPDC e le cliniche private accreditate. Progetto Itaca, CRI, FIDA, JOB Stations e DiPPs collaborano con il sistema sanitario o vi rinviano pazienti; persino Psichiatria Democratica, Forum Salute Mentale e UNASAM denunciano sul piano culturale/giuridico ma non offrono uno sportello immediato accessibile dal letto di degenza o il giorno stesso delle dimissioni.",
        "**Asse 2 · Consapevolezza del processo terapeutico e consenso informato (BUCO DI STRUMENTI CRITICI):** chi fa psicoeducazione oggi lo fa quasi sempre per aumentare l'\"aderenza\" e l'obbedienza alle prescrizioni (DiPPs con app gamificata e chatbot H24, FIDA con \"motivazione al ricovero\", ADHD Italia dentro il DSM-5). Manca completamente uno strumento semplice, visivo e laico in mano al paziente per conoscere i propri diritti su cartella clinica, alternative farmacologiche, effetti avversi e revoca del consenso.",
        "**Asse 3 · Contrasto alla costrizione e al TSO (BUCO TRA MANIFESTO E TUTELA PRATICA):** l'unico presidio forte appartiene al polo basagliano (Forum Salute Mentale con \"...e tu slegalo subito\" e Risoluzione Senato 2026, Psichiatria Democratica, UNASAM come parte civile), ma resta confinato a un registro politico-convegnistico e giudiziario con zero sportelli legali rapidi o supporto under 30. Tutti i grandi attori finanziati da aziende o pubblici (Progetto Itaca, CRI, DiPPs, FIDA, JOB Stations, Persone In Mente) espellono la parola \"contenzione\" dal proprio vocabolario.",
        "**Asse 4 · CSM realmente funzionanti (BUCO DI CONTROLLO CIVICO DAL BASSO):** i grandi enti o si sostituiscono in piccolo (centri FIDA a pagamento, Club Itaca solo 20-45 anni stabilizzati), o mandano utenti alla cieca senza controllare l'esito (CRI manda 408 casi nel 2024 senza verifica), oppure usano il CPS come ente certificatore per la L. 68/99 (JOB Stations). Manca una **mappa civica partecipata e aggiornata dai pazienti** su orari reali, liste d'attesa, reparti aperti/chiusi e disponibilità dei CSM territorio per territorio.",
        "**Asse 5 · Riabilitazione sociale e lavorativa (BUCO DEL LIMBO POST-RICOVERO):** le soluzioni esistenti o sono iper-selettive (JOB Stations inserisce ~11-12 persone l'anno già invalidate ex L. 68/99 e stabilizzate al PC per 21h/sett., lasciando fuori chiunque esca da un reparto senza pratica di invalidità), o coprono la sola nicchia professionale interna ai servizi (AIPESP per gli ESP), o scivolano verso attività ricreative/turistiche (ANPIS). Resta scoperto il ponte immediato tra dimissione dal reparto, casa, reddito e lavoro territoriale non segregato.",
        "**Asse 6 · Concezione sociale della malattia mentale (BUCO TRA ESTETICA E RADICALITA'):** oggi esiste una spaccatura netta: chi ha estetica, comunicazione pop e budget (Progetto Itaca € 91.369/anno in comunicazione, Persone In Mente, JOB Stations corporate) depoliticizza la sofferenza trasformandola in benessere/neurodivergenza senza toccare ospedali e coercizione; chi invece difende i diritti basagliani (Psichiatria Democratica, Forum Salute Mentale, UNASAM) usa siti web obsoleti, PDF bloccati, link in 404 e un linguaggio saggistico per iniziati. **Il nostro buco d'oro** è esattamente l'unione di estetica contemporanea, chiarezza digitale/legale e radicalità basagliana guidata dai diretti interessati.",
    ]
    for blk in gaps_blocks:
        add_body_p(doc, blk)

    for label, path in FILES_13:
        doc.add_page_break()
        append_markdown_body(doc, path, label)

    doc.save(str(out_docx))


def build_indesign_table_13(out_docx: Path) -> None:
    """Costruisce il Word 2 (A4 orizzontale) unificato per tutti e 13 i soggetti pronto per InDesign."""
    doc = Document()
    configure_document(doc)
    sec = doc.sections[0]
    sec.orientation = WD_ORIENT.LANDSCAPE
    sec.page_width = Cm(29.7)
    sec.page_height = Cm(21.0)
    sec.left_margin = Cm(1.0)
    sec.right_margin = Cm(1.0)
    sec.top_margin = Cm(1.0)
    sec.bottom_margin = Cm(1.0)

    p_main = doc.add_heading(level=1)
    p_main.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_main.paragraph_format.line_spacing = 1.0
    p_main.paragraph_format.space_after = Pt(2)
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE · TABELLA RIASSUNTIVA UNIFICATA INDESIGN (13 ENTI)"))
    apply_times_new_roman(r_main, size_pt=16.5, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.0
    p_sub.paragraph_format.space_after = Pt(6)
    r_sub = p_sub.add_run(smart_word_typography("Quadro comparativo integrale su tutti e 13 i soggetti + matrice dei buchi sui 6 obiettivi del progetto"))
    apply_times_new_roman(r_sub, size_pt=10.5, bold=False, italic=False, underline=False, color_hex="000000")

    p_h1 = doc.add_heading(level=2)
    p_h1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h1.paragraph_format.space_before = Pt(2)
    p_h1.paragraph_format.space_after = Pt(5)
    r_h1 = p_h1.add_run(smart_word_typography("1. Griglia Autoptica Comparativa dei 13 Soggetti (Campi 01-06 + Buco Strategico)"))
    apply_times_new_roman(r_h1, size_pt=12.0, bold=False, italic=False, underline=False)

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
    # Larghezza totale: 27.7 cm
    widths_1 = [3.1, 3.3, 3.4, 3.6, 3.4, 3.4, 3.6, 3.9]
    rows_1 = [
        [
            "**1. Persone In Mente ETS**\nhttps://personeinmente.org",
            "Sede dichiarata Milano (Via Teodosio 9) senza orari né telefono. Solo form scritto; 3 fondatori psicologi visibili; sito fermo dopo lug. 2026.",
            "RUNTS CF 98021620152 (Altri ETS). Link Statuto punta a `#`; 0 PDF. Direttivo coincide coi 3 fondatori; nessuna postura verso ASL/CSM.",
            "**Pudore strategico:** 0 bilanci, 0 5x1000, 0 tariffe per sedute cliniche. Rischio deriva verso studi privati; 0 lavoro/reddito.",
            "Decisioni chiuse sui 3 terapeuti; 0 pazienti in governance; Manifesto con 0 firmatari; bulimia di 6 progetti congelati.",
            "Estetica boutique verde salvia. Censura: \"malattia mentale\", SPDC, TSO, costrizione, CSM, farmaci, costi.",
            "App Trait Matcher (`api.personeinmente.org`). Anelli rotti: social `#`, `/blog/` e `/neurodivergenze-italia/` `404`, email DNS morto.",
            "Unire estetica digitale moderna a diritti reali in reparto, trasparenza su costi/statuto e riabilitazione lavorativa.",
        ],
        [
            "**2. ADHD Italia ODV**\nhttps://www.adhditalia.org",
            "Sede a Sant'Oreste (RM). Solo WhatsApp/form. Dichiara \"13.140+ famiglie\"; 9 associazioni aderenti (prevalenza Centro-Sud).",
            "ODV RUNTS n. 37787 (CF 92083550621). Statuto scaricabile; Presidente cumula nazionale + ADHD Lazio. Postura: lobby DSM-5.",
            "**Bilancio 2024 trasparente:** solo **€ 1.200,00** entrate da quote fondatori; € 0 personale, € 0 5x1000, € 0 rimborsi volontari.",
            "Coordinamento leggero per delega regionale; ricambio fragile se manca la presidente-cerniera; uscita silenziosa di ex partner.",
            "Tono clinico-scolastico. Contatori home rotti a `0 %`; Statuto PDF scansionato. Assenti: contenzione, SPDC, critica farmaci, CSM.",
            "WordPress + Glocal Consulting nel footer (non a bilancio 2024). Anello debole: cassa € 1.200 incapace di reggere servizi o ricoveri.",
            "Mantenere trasparenza contabile simile, ma uscire dal perimetro DSM-5 per difendere consenso critico, reparti e adulti nei CSM.",
        ],
        [
            "**3. Psichiatria Democratica**\nhttps://www.psichiatriademocratica.org",
            "Sede storica ex manicomio San Salvi (Firenze). Zero sportello fisico/telefonico utenti. Storie ferme a feb. 2020; 6 città.",
            "CF 95023020639 (5x1000 nascosto su `.com`). Direttivo da **33 membri** a forte trazione medica; su `.org` mancano Statuto e bilanci.",
            "Quote associative, corsi ECM e 5x1000 non rendicontati su `.org`. Rete sostenuta da medici/pensionati SSN: selezione di ceto.",
            "Ossificazione: 0 ruoli visibili per ex-pazienti o giovani in Direttivo; difesa corporativa medica.",
            "Lessico basagliano perfetto (180, TSO, OPG/REMS, DSM). Siti vecchi e sdoppiati (`.org` WP vs `.com` Joomla in loop).",
            "ECM, convegni, libri, RSS. Nessun tool di mappatura CSM o tutela pratica per chi esce oggi da una clinica o SPDC.",
            "**Buco d'oro:** prendere esattamente questo manifesto ma guidato da ex-pazienti e giovani, con sportelli reali e linguaggio 2026.",
        ],
        [
            "**4. FIDA (DCA)**\nhttps://www.fidadisturbialimentari.com",
            "5 centri fisici dal Lazio in su (MI, RM, TO, VR, AL). Tutto il Sud lasciato a \"colloqui Skype\" via email.",
            "CF 97670130588 (Roma, dal 2011). **Art. 19 Statuto:** in Direttivo solo psicologi/psicoterapeuti; Art. 4.5 scarica responsabilità.",
            "Manca bilancio federale e tariffario. Centro associato GAPP APS incassa **€ 89.995,90** (2025, MEPA/fondazione). Rischio stage gratis.",
            "Organigramma pagina Chi siamo non allineato all'attuale Presidenza Ippolito; chiusura per scuola psicoanalitica.",
            "Tono psicoanalitico (\"motivazione al ricovero\"). Refuso in home (`Itailana`), telefono mancante a Roma. Tace su diritti in clinica.",
            "WordPress YOOtheme, moduli CF7, obsoleto Skype. Anello debole: esclusione pazienti dal governo e zero vigilanza cliniche private.",
            "Alleanza paritaria senza monopolio clinico, copertura reale del Sud e tutela dei diritti nelle comunità/cliniche DCA.",
        ],
        [
            "**5. Croce Rossa (SEP / 1520)**\nhttps://cri.it/supporto-psicologico/",
            "Servizio `1520` gratuito Lun-Sab 8-20 (no notti/festivi): **8.869 colloqui su 2.142 persone** (2024), max 8 sedute. 145k volontari.",
            "ODV e Rete RUNTS, **ausiliaria pubblici poteri** + Corte dei Conti + CCNL CRI (955 dip.). Neutralità statutaria obbligatoria.",
            "Doppia trasparenza (PA + ETS, 5x1000, L. 124/2017); mix dei 5 regimi. Rischio: volontari per tamponare CSM sguarniti.",
            "Governance piramidale nei fatti; accesso soci dopo corso e quota. Cura burnout interna tramite SEP e Whistleblowing.",
            "Manuale rigido su emblema e voce neutrale. Tabù statutari: `SPDC`, `contenzione`, `TSO`, `denuncia ASL`.",
            "Centralino `1520`, Gestionale Gaia, CRI Trasparente. Invii al territorio (408) senza monitorare se i CSM rispondono.",
            "Schierarsi apertamente dalla parte del paziente contro abusi/costrizione dove CRI deve tacere; seguire oltre gli 8 colloqui.",
        ],
        [
            "**6. UNASAM ODV**\nhttps://unasam.it",
            "Sede c/o Minguzzi (BO) aperta solo **Merc. 15:00-18:00**. Soci solo associazioni (no singoli); 52 associazioni in 19 regioni (manca VdA).",
            "ODV di secondo livello (CF 96256330588, Statuto 2019). Direttivo a 19 membri (max 3 mandati); parte civile nei processi.",
            "Chiede 5x1000 e donazioni (IBAN ancora intestato `UNASAM ONLUS`), ma **0 bilanci online**. Retta da volontariato puro.",
            "Tensione implicita **familiari vs pazienti**; invecchiamento base storica. Foto mancanti in Direttivo; segreteria 3 ore/sett.",
            "Lessico forte basagliano (180, no contenzione, CSM H24). Ma Statuto solo `.doc`, email `@tiscali.it`/`@libero.it`; assenti giovani.",
            "Mappa 52 associazioni, archivi leggi, parte civile. Anelli deboli: 3 ore/sett di sportello, 0 monitoraggio vivo CSM, 0 bilanci.",
            "Mettere i **pazienti diretti** al centro (non mediati dai familiari), mappa civica CSM e canali giovani e trasparenti.",
        ],
        [
            "**7. DiPPs / Cefriel**\nhttps://www.cefriel.com/progetto/dipps...",
            "B2B per ASL e Aziende Ospedaliere (nessun accesso cittadino). Cefriel Milano (dal 1988): **150+ addetti**, 3.000+ progetti.",
            "**S.c.a.r.l. - Società Benefit** legata al Politecnico di Milano. CdA corporate (Microsoft, SAS, Pirelli); 0 pazienti/operatori base.",
            "Fatturato **15-18 M€** (2024-2025). Bando pubblico **MIMIT** + commesse B2B; rischio prototipo legato ai fondi triennali.",
            "Governance top-down orientata a KPI R&S. Altissimo welfare interno (`Welfare Champion`), pazienti trattati come \"target critico\".",
            "Gergo enterprise: Human Data Collection, gamification, compliance. Assenti: rifiuto informato, costrizione, lavoro, effetti avversi.",
            "App paziente + chatbot H24 + dashboard medici. Anello debole: senza personale CSM reale è solo tele-sorveglianza per aderenza.",
            "Ribaltare \"consapevolezza = obbedienza passiva\" in **strumenti civici per pazienti** su diritti, farmaci e segnalazione abusi.",
        ],
        [
            "**8. AIPESP**\nhttps://aipesp.it",
            "Sedi ospiti (Minguzzi BO, Brindisi, Firenze). **187 iscritti al 31/05/2026**: 121 ESP diretti, 39 familiari, 27 onorari.",
            "Associazione professionale **L. 4/2013 (MIMIT)** dal 18/05/2024 (CF 91465700374). Direttivo di 13; coprogettazione con ASL.",
            "Quota **€ 20,00** chiara, ma **0 bilanci online**. Unica a lottare per **equo compenso ESP** contro lavoro gratuito nei servizi.",
            "Ex-pazienti al comando reale (Presidente, Tesoriere, 1/3 CTS); Sportello Consumatore. Rischio burnout nel trasformare vissuto in lavoro.",
            "Lessico della recovery: fareinsieme, trialogo, salutogenesi. Tabù per L. 4/2013: scontro frontale contro TSO, SPDC e cliniche.",
            "Portale Drupal 10, albi e linee guida. Anello debole: codici rotti live (`{{ item[\"name\"] }}`) e **dipendenza da ASL/coop**.",
            "Mentre AIPESP contratta il lavoro ESP *dentro* i servizi, agire da **soggetto esterno autonomo** libero di denunciare abusi e cliniche.",
        ],
        [
            "**9. ANPIS Nazionale**\nhttps://www.anpis.it/index.php/it/",
            "Sede legale Ancona (due vie diverse), segreteria Terni c/o Coop ACTL (6 h/sett). Storiche 60 polisportive; 13 regioni (manca Toscana).",
            "APS / ASD dal 2000 (CF 93085730427, RUNTS Marche). Direttivo a 11 (Pres. Grelloni cumula 3 incarichi). Sussidiaria verso ASL.",
            "Quota **€ 60,00**, 5x1000 ma **0 bilanci online**. Soggiorni `Sottosopra 2026` a **€ 385/persona** via `Prestige Tour Srl`.",
            "Verbali fermi al **2023**; caso Puglia 2023 (nome ancora online nel 2026). Segreteria su 2 volontari; rischio deriva turistica.",
            "Lessico socio-sportivo (spazio intermedio, coop B, microredditi). Assenti: contenzione, TSO, SPDC, consenso farmaci, reparti.",
            "Tornei calcio/volley e soggiorni con tour operator. Anello debole: sito Joomla `© 2000/2023`, email rotte, stasi documentale.",
            "Recuperare l'intuizione di **spazi non separati e coop lavoro B**, ma su diritti reali e reinserimento, non vacanze di gruppo.",
        ],
        [
            "**10. Progetto Itaca ETS**\nhttps://progettoitaca.org",
            "Milano + **17 associazioni locali** (buchi in 8 regioni). **22.098 beneficiari 2025** (15.589 scuole). Club Itaca: solo 20-45 anni già in cura.",
            "Fondazione ETS (CF 97629720158, RUNTS 112118). **Anello stretto:** CdA cooptato dall'uscente (OdV propongono solo 2 nomi); possiede marchi.",
            "**Bilancio 2025: € 584.705** (€ 273.837 dono, € 229.750 aziende/pharma tra cui **Boehringer**, € 81.118 5x1000, **€ 0 pubblici**). Salvataggio **Lecce € 33.000**.",
            "CdA corporate/pharma (ex Borsa Milano, ex legale pharma); 2 dip. + **€ 91.369** consulenze comm. Postura diplomatica P.A.N.S.M.",
            "Tono rassicurante/mainstream (Corriere, IULM, RAI). Parole assenti: contenzione, legare, TSO coercitivo, abusi in clinica.",
            "Linea ascolto `800-274-274`, 12 Club, Riso. Anelli deboli: **4 contatori home rotti a `0`**, cambio IBAN 2026, dipendenza corporate/pharma.",
            "Raccogliere chi resta fuori dai Club (over 45, non stabili, senza CSM) e portare voce conflittuale libera da sponsorizzazioni pharma.",
        ],
        [
            "**11. JOB Stations**\nhttps://jobstations.it",
            "**10 hub in 8 città** (solo Centro-Nord), **41 aziende**, **159 inseriti dal 2012** (~11-12/anno). Soglia tripla: L. 68/99 + CPS stabile + 21h/sett PC.",
            "**Non è ente autonomo:** programma/marchio `© Fondazione Italiana Accenture ETS` + Itaca + 5 gestori locali + e-work/Kekyjob. Zero lavoratori in governance.",
            "Avvio **€ 100.000** Accenture + Cariplo + **Regime 03 B2B**: azienda paga **€ 250/mese** tutor/hub + part-time 21h computando 1 unità intera ex L. 68/99.",
            "Tutor psicologo assorbe fatica quotidiana in stazione esterna; nessuna rappresentanza sindacale/collettiva dei JOB Stationer.",
            "Lessico puro **HR/D&I corporate** (`win-win`, `PwD`, `Supervisor`). Assenti: diritti nei reparti, precarietà, limiti L. 68/99.",
            "Postazioni remote + report Cariplo. Anelli deboli: refuso menu `/i-vanataggi...`, dati incongruenti (100 vs 159), news ferme 2022, **ghetto digitale**.",
            "Colmare il limbo tra dimissione SPDC e invalidità 68/99; promuovere lavoro reale non segregato né limitato ai profili d'ufficio.",
        ],
        [
            "**12. Forum Salute Mentale APS**\nhttps://www.news-forumsalutementale.it",
            "Dal 2003, APS dal giugno **2023** (Trieste). Piazza culturale attivissima fino a **ott. 2026**; nessun numero verde né sportello diretto utenti.",
            "APS (Pres. Carla Ferrari Aggradi, leadership Basaglia/Dell'Acqua). Voto capitario (anche associazioni da € 100 hanno 1 voto). **Mancano CF e sede su sito.**",
            "**Regime 01+02 puro su Banca Etica** (quote € 25/50/100). Zero sponsor pharma/corporate, **zero 5x1000 esposto**, **zero bilanci online**.",
            "**Pudore economico e lavoro militante gratis:** massima libertà di denunciare contenzione e governo, ma invecchiamento base e nessuna squadra retribuita.",
            "Lessico civile-giuridico alto (*...e tu slegalo subito*, DDL 24h, CPR, Senato 2026). Barriera: saggi lunghi per addetti ai lavori.",
            "Testata *La Terra è blu*. Anelli deboli: **Statuto e Atto costitutivo in HTTP `404`**, email `@gmail.com`, footer `© 2022`, zero guide pratiche.",
            "**Alleato valoriale n. 1:** prendere la loro radicalità su 180 e anti-contenzione e dotarla di kit legali rapidi, estetica giovani e fundraising sano.",
        ],
        [
            "**13. COMIP Italia APS**\nhttps://www.comip-italia.org",
            "Terni (c/o CESVOL) dal 2017, community dal 2011. Nicchia esclusiva: **figli 14-55 anni di genitori con disturbo mentale** (>600 in gruppo segreto FB). Fuori genitori e pazienti.",
            "APS RUNTS/5x1000 (**CF 91074220558**). Micro-governance dei 3 co-fondatori (Stefania Buoni, Gaia Cusini, Marco Fiore + mascotte Dora).",
            "Regime 01 puro: **5x1000** (es. stor. **€ 2.245,07** / 125 scelte), Teaming € 1/mese, PayPal, crowdfunding libri, 4 gadget (€ 2-12). **0 bilanci online.**",
            "**Burnout da fondatore-caregiver:** carico emotivo di 600 membri su 5 volontarie; regole Wikilove e divieto assoluto consigli farmacologici.",
            "Tono intimo, narrativo, pop-pedagogico (*zaino*, Harry Potter, *#EndTheStigma*). Fuori vocabolario: reparti, TSO, contenzione, diritti lavoro.",
            "Gruppo segreto Facebook. Anelli deboli: **blog fermo al nov. 2022** ma footer **`2026-2027`**, **contatori AMA rotti a `0`**, d.lgs. 196/2003 obsoleto.",
            "Evitare la dipendenza da un singolo eroe volontario e presidiare il fronte dimenticato dei **figli che assistono al TSO/ricovero del genitore**.",
        ],
    ]
    build_styled_table_indesign(doc, headers_1, rows_1, widths_1, font_pt=8.2)

    doc.add_page_break()

    p_h2 = doc.add_heading(level=2)
    p_h2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h2.paragraph_format.space_before = Pt(2)
    p_h2.paragraph_format.space_after = Pt(5)
    r_h2 = p_h2.add_run(smart_word_typography("2. Matrice dei Buchi sui 6 Obiettivi del Progetto su Tutti e 13 i Soggetti (InDesign)"))
    apply_times_new_roman(r_h2, size_pt=12.0, bold=False, italic=False, underline=False)

    # Tabella trasposta 14x7: tutte le 7 colonne stanno perfettamente in 27.7 cm!
    headers_2 = [
        "Organizzazione (Cluster)",
        "1. Condizioni in SPDC e cliniche",
        "2. Consapevolezza e consenso reale",
        "3. Contro costrizione e TSO",
        "4. CSM realmente funzionanti",
        "5. Riabilitazione sociale e lavoro",
        "6. Concezione malattia mentale",
    ]
    widths_2 = [3.7, 4.0, 4.0, 4.0, 4.0, 4.0, 4.0]
    rows_2 = [
        [
            "**1. Persone In Mente ETS**\n(Clinico-boutique)",
            "**Assente:** solo supporto ambulatoriale online.",
            "**Quiz orientativo (`Trait Matcher`):** zero diritti su farmaci/consenso.",
            "**Assente:** parola espulsa dal sito.",
            "**Assente:** progetta rete parallela (link 404).",
            "**Assente:** zero su reddito o lavoro.",
            "**Elusa:** usa neurodivergenza soft, estetica 2026 depoliticizzata.",
        ],
        [
            "**2. ADHD Italia ODV**\n(Recinto diagnosi)",
            "**Assente:** guarda a scuola e Centri ADHD.",
            "**Pro-protocollo:** spinge diagnosi DSM-5.",
            "**Assente:** tace su TSO o contenzione.",
            "**Parziale:** soli Centri ADHD, no CSM generali.",
            "**Debole:** cita lavoro nello Statuto, 0 servizi.",
            "**Medica settoriale:** normalizza l'ADHD come disturbo biologico.",
        ],
        [
            "**3. Psichiatria Democratica**\n(Politico storico)",
            "**Solo policy/denuncia:** 0 sportelli pratici in reparto.",
            "**Critica teorica alta:** mancano guide leggibili.",
            "**Presente:** ma senza sportello legale rapido.",
            "**Difesa politica:** nessuna mappa civica viva.",
            "**Solo su Statuto:** assenti sportelli attivi.",
            "**Giusta ma datata:** lessico perfetto, web/UI anni 2000-2013.",
        ],
        [
            "**4. FIDA (DCA)**\n(Clinica privata/fede)",
            "**Sottomesso:** \"motivazione al ricovero\" senza vigilanza.",
            "**Clinico-centrico:** decide l'equipe analitica.",
            "**Assente:** tace su restrizioni in comunità.",
            "**Aggiramento:** centri privati/associati al posto del CSM.",
            "**Assente:** solo clinica e nutrizione.",
            "**Clinico-esoterica:** gergo psicoanalitico lontano dal pubblico.",
        ],
        [
            "**5. Croce Rossa (1520)**\n(Ausiliaria neutrale)",
            "**Impossibilitata:** per neutralità non contesta ASL.",
            "**Assente:** solo ascolto emotivo breve (max 8).",
            "**Tabù statutario:** non può opporsi a TSO.",
            "**Invio passivo:** 408 invii senza verifica esiti.",
            "**Assente:** non fa inserimento lavorativo.",
            "**Depoliticizzata:** benessere emotivo e solitudine generali.",
        ],
        [
            "**6. UNASAM ODV**\n(Familiari storici)",
            "**Statuto forte, mediata:** chiede commissioni ma 0 H24.",
            "**In Statuto:** manca guida semplice al paziente.",
            "**Forte (parte civile):** bassa visibilità quotidiana.",
            "**Centrale su carta (H24):** segreteria 3h/sett, 0 mappa.",
            "**Enunciata (L. 381/68):** 0 piattaforme attive.",
            "**Voce familiare:** forte su diritti ma poco giovane/diretta.",
        ],
        [
            "**7. DiPPs / Cefriel**\n(Tech B2B MIMIT)",
            "**Inverso:** vende software alle AO per gestire da remoto.",
            "**Ridotta a compliance:** app per obbedienza terapia.",
            "**Assente:** spinge auto-monitoraggio H24.",
            "**Surrogato:** senza organico CSM rischia scatola vuota.",
            "**Solo compiti in app:** zero tutele materiali.",
            "**Tech medicalizzata:** paziente chiamato \"target critico\".",
        ],
        [
            "**8. AIPESP**\n(Sindacato ESP L. 4/13)",
            "**Solo in accordo:** inserisce ESP, non fa ispezioni.",
            "**Buona sul vissuto:** ma L. 4/13 vieta atti medici.",
            "**Non conflittuale:** dipende da assunzioni ASL.",
            "**Ponte interno:** efficace solo nei CSM che aprono.",
            "**Forte solo su ESP:** equo compenso ma mestiere unico.",
            "**Trialogo tecnico:** recupero esperienziale su Drupal rotto.",
        ],
        [
            "**9. ANPIS Nazionale**\n(Sport / Soggiorni)",
            "**Assente:** agisce fuori tramite sport e vacanze.",
            "**Assente:** zero su farmaci o consenso.",
            "**Assente:** estraneo al perimetro sportivo.",
            "**Collabora:** porta utenti a tornei senza conflitto.",
            "**Deriva turistica:** cita coop B ma vende tour € 385.",
            "**Positiva sullo sport:** estetica vecchia e stasi 2023.",
        ],
        [
            "**10. Progetto Itaca ETS**\n(Colosso filantropico)",
            "**Assente:** 0 vigilanza su SPDC o cliniche.",
            "**Accondiscendente:** orienta alla cura, non ai diritti.",
            "**Assente:** nessun contrasto (sponsor pharma/corporate).",
            "**Dialogo morbido:** tavoli ministeriali P.A.N.S.M.",
            "**Parziale (20-45 anni):** Club e Job Stations per stabili.",
            "**Moderna ma compatibilista:** destigmatizzazione depoliticizzata.",
        ],
        [
            "**11. JOB Stations**\n(B2B L. 68/99)",
            "**Assente:** fuori dalla missione.",
            "**Assente:** esige certificato stabilità dal CPS.",
            "**Assente:** nessun riferimento.",
            "**Dipendenza passiva:** usa il CPS come certificatore.",
            "**Iper-selettivo:** ~11/anno, 21h/sett PC, € 250/mese.",
            "**Lessico HR/CSR:** trasforma fragilità in compliance PwD.",
        ],
        [
            "**12. Forum Salute Mentale**\n(Alleato Basaglia)",
            "**Denuncia politica:** manca front-office in reparto.",
            "**Culturale alto:** zero vademecum tascabili.",
            "**Massimo presidio:** *...e tu slegalo subito*, Senato 2026.",
            "**Presidio DDL 24h:** 0 mappa civica dal basso.",
            "**Assente:** saggistica coop B, 0 servizi diretti.",
            "**Massima coerenza:** barriera saggistica/anziana e PDF `404`.",
        ],
        [
            "**13. COMIP Italia APS**\n(Figli COPMI)",
            "**Assente:** guarda i figli a casa, non i reparti.",
            "**Orizzontale sui figli:** spiega malattia a minori.",
            "**Buco TSO sui minori:** tace su trauma TSO visto dai figli.",
            "**Assente:** rinvia ai servizi senza monitoraggio.",
            "**Assente:** comunità solo online su Facebook.",
            "**Empatica non clinica:** ferma al 2022, sito in stallo.",
        ],
    ]
    build_styled_table_indesign(doc, headers_2, rows_2, widths_2, font_pt=8.2)

    doc.save(str(out_docx))


def main() -> int:
    out1 = CASE_STUDIES_DIR / "dossier-autopsia-13-organizzazioni.docx"
    out2 = CASE_STUDIES_DIR / "tabella-riassuntiva-13-organizzazioni-indesign.docx"
    build_full_dossier_13(out1)
    build_indesign_table_13(out2)
    print(f"OK1: {out1}")
    print(f"OK2: {out2}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
