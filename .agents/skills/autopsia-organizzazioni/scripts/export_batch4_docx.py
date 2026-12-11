#!/usr/bin/env python3
"""Genera i due documenti Word dedicati ai 4 nuovi soggetti (UNASAM, DiPPs-Cefriel, AIPESP, ANPIS):
1) Dossier completo esteso (ricerche, fonti, spiegazioni a 6 campi, Urna e buchi)
2) Tabella riassuntiva A4 orizzontale pronta per InDesign."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

HERE = Path(__file__).resolve().parent
SHARED_SCRIPTS = HERE.parents[1] / "wiki-slide-align" / "scripts"
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(SHARED_SCRIPTS))

from export_batch_docx import append_markdown_body, build_styled_table  # noqa: E402
from export_docx import add_formatted_runs, apply_times_new_roman, configure_document, smart_word_typography  # noqa: E402

CASE_STUDIES_DIR = Path("/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/case-studies")

FILES_4 = [
    ("1. UNASAM ODV (Unione Nazionale Associazioni Salute Mentale)", CASE_STUDIES_DIR / "autopsia-unasam-odv.md"),
    ("2. DiPPs / Cefriel S.c.a.r.l. (Telemedicina Psichiatrica)", CASE_STUDIES_DIR / "autopsia-dipps-cefriel.md"),
    ("3. AIPESP (Esperti in Supporto tra Pari)", CASE_STUDIES_DIR / "autopsia-aipesp.md"),
    ("4. ANPIS Nazionale (Polisportive Integrazione Sociale)", CASE_STUDIES_DIR / "autopsia-anpis.md"),
]


def build_full_dossier_4(out_docx: Path) -> None:
    """Costruisce il Word 1 completo con le 4 autopsie estese."""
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
    r_sub = p_sub.add_run(smart_word_typography("Dossier Autopsia Organizzazioni · 4 Nuovi Soggetti Analizzati"))
    apply_times_new_roman(r_sub, size_pt=16.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_prof = doc.add_paragraph()
    p_prof.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_prof.paragraph_format.line_spacing = 1.0
    p_prof.paragraph_format.space_before = Pt(2)
    p_prof.paragraph_format.space_after = Pt(12)
    r_prof = p_prof.add_run(smart_word_typography("Alessandro Tartaglia · Scheda 02 (Campi 01-06) e Scintille Urna (Scheda 03)"))
    apply_times_new_roman(r_prof, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")

    p_h = doc.add_heading(level=2)
    p_h.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h.paragraph_format.space_after = Pt(6)
    r_h = p_h.add_run(smart_word_typography("Lente del Project Work e Quadro dei 4 Soggetti"))
    apply_times_new_roman(r_h, size_pt=13.0, bold=False, italic=False, underline=False)

    intro_blocks = [
        "**Perimetro della nostra futura organizzazione:** tutela dei diritti delle persone ricoverate o ex-ricoverate in ospedali e cliniche psichiatriche pubbliche o private su sei assi ispirati al manifesto di Psichiatria Democratica: (1) condizioni di vita nelle strutture, (2) consapevolezza reale del processo terapeutico, (3) contrasto alla costrizione, (4) CSM funzionanti, (5) riabilitazione sociale e lavorativa, (6) cambio culturale sulla malattia mentale.",
        "**Sintesi trasversale di questi 4 nuovi soggetti:** mentre i 5 benchmark precedenti mostravano soprattutto reti sanitarie o emergenziali (con la sola Psichiatria Democratica sul terreno politico diretto), questi 4 coprono esattamente i quattro pilastri adiacenti del settore: i familiari storici della 180 (`UNASAM`), l'industria digitale della tele-psichiatria (`DiPPs / Cefriel`), la nuova professione sindacal-formativa degli ex-pazienti (`AIPESP`) e il recupero relazionale tramite sport (`ANPIS`).",
        "**I buchi strategici chiave da sfruttare:** `UNASAM` ha tutto scritto nello Statuto ma parla soprattutto attraverso le associazioni di familiari e apre la segreteria nazionale 3 ore a settimana senza pubblicare bilanci online; `DiPPs / Cefriel` trasforma il supporto psichiatrico in monitoraggio B2B H24 per aumentare l'adesione alla cura decisa dal medico; `AIPESP` dà finalmente voce e salario agli ESP ma per statuto e Legge 4/2013 deve collaborare coi servizi pubblici senza confliggere; `ANPIS` combatte lo stigma fuori dai reparti ma rischia la deriva verso i grandi soggiorni turistici (`€ 385` via tour operator) senza entrare nei nodi di reparti, TSO e CSM.",
    ]
    for blk in intro_blocks:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(6)
        add_formatted_runs(p, blk, size_pt=12.0)

    for label, path in FILES_4:
        doc.add_page_break()
        append_markdown_body(doc, path, label)

    doc.save(str(out_docx))


def build_indesign_table_4(out_docx: Path) -> None:
    """Costruisce il Word 2 (A4 orizzontale) con tabelle sintetiche dei 4 soggetti pronte per InDesign."""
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
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE · TABELLA RIASSUNTIVA INDESIGN (4 NUOVI SOGGETTI)"))
    apply_times_new_roman(r_main, size_pt=17.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.0
    p_sub.paragraph_format.space_after = Pt(8)
    r_sub = p_sub.add_run(smart_word_typography("Mappa comparativa a 6 campi (UNASAM, DiPPs-Cefriel, AIPESP, ANPIS) + buchi strategici per la nostra organizzazione"))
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
    widths_1 = [3.1, 3.3, 3.4, 3.6, 3.4, 3.4, 3.6, 3.9]
    rows_1 = [
        [
            "**UNASAM ODV**\nhttps://unasam.it",
            "Sede c/o Istituzione Minguzzi (Bologna), aperta solo **Merc. 15:00-18:00**. Soci solo associazioni (no singoli); 52 associazioni in 19 regioni (manca VdA).",
            "ODV di secondo livello (CF 96256330588, Statuto 2019). Direttivo a 19 membri (max 3 mandati); postura negoziale e parte civile nei processi.",
            "Chiede 5x1000 e donazioni (IBAN ancora intestato `UNASAM ONLUS`), ma **0 bilanci online**. Retta da volontariato puro gratuito dei soci.",
            "Tensione implicita **familiari vs pazienti**; invecchiamento base storica. Foto mancanti in pagina Direttivo; segreteria ridotta a 3 ore/sett.",
            "Lessico forte basagliano (180, no contenzione, CSM H24). Ma Statuto solo `.doc`, email `@tiscali.it`/`@libero.it`; assente voce giovane diretta.",
            "Mappa 52 associazioni, archivi leggi, parte civile. Anelli deboli: 3 ore/sett di sportello, 0 monitoraggio vivo dei CSM, 0 bilanci sul sito.",
            "Mettere i **pazienti diretti** al centro (non mediati dai familiari), creare mappa civica CSM e aprire canali giovani e trasparenti.",
        ],
        [
            "**DiPPs / Cefriel**\nhttps://www.cefriel.com/progetto/dipps...",
            "B2B per Aziende Ospedaliere, ASL e centri di cura (nessun ingresso diretto al cittadino). Cefriel Milano (dal 1988): **150+ addetti**, 3.000+ progetti.",
            "**S.c.a.r.l. - Società Benefit** legata al Politecnico di Milano. CdA con manager Microsoft, SAS, Pirelli, Ambrosetti (0 pazienti/operatori base).",
            "Fatturato **15-18 M€** (2024-2025). Finanziamento bando pubblico **MIMIT (ex MISE)** + commesse B2B; rischio prototipo legato ai fondi triennali.",
            "Governance aziendale top-down orientata a KPI R&S. Altissimo welfare interno (`Welfare Champion 2024`) ma pazienti trattati come \"target critico\".",
            "Gergo enterprise: `Human Data Collection`, gamification, compliance. Assenti: rifiuto informato, costrizione, effetti avversi farmaci, lavoro.",
            "App paziente + chatbot H24 + dashboard medici. Anello debole: senza personale CSM reale è solo **tele-sorveglianza** per l'aderenza.",
            "Ribaltare \"consapevolezza = adesione passiva\" in **strumenti civici in mano al paziente** per capire diritti, farmaci e segnalare abusi.",
        ],
        [
            "**AIPESP**\nhttps://aipesp.it",
            "Sede legale ospite c/o Minguzzi (Bologna) + sedi ospiti Brindisi e Firenze. **187 iscritti al 31/05/2026**: 121 ESP diretti, 39 familiari, 27 onorari.",
            "Associazione professionale **Legge 4/2013 (MIMIT)** dal 18/05/2024 (CF 91465700374). Direttivo di 13 ESP/familiari; postura di coprogettazione con ASL.",
            "Quota **€ 20,00** chiara, ma **0 bilanci online**. Unica a lottare per **equo compenso ESP** contro lavoro gratuito nei servizi pubblici.",
            "Ex-pazienti al comando reale (Presidente, Tesoriere, 1/3 CTS); Sportello Consumatore (10 gg). Rischio burnout nel trasformare il proprio vissuto in lavoro.",
            "Lessico della recovery: `fareinsieme`, `trialogo`, `salutogenesi`. Tabù per legge 4/2013: scontro frontale contro TSO, SPDC e cliniche.",
            "Portale Drupal 10, albi e linee guida. Anello debole: codici rotti live (`{{ item[\"name\"] }}`) e **dipendenza dai tavoli ASL/cooperative**.",
            "Mentre AIPESP contratta il ruolo lavorativo *dentro* i servizi, agire da **soggetto esterno autonomo** libero di denunciare abusi e cliniche.",
        ],
        [
            "**ANPIS Nazionale**\nhttps://www.anpis.it/index.php/it/",
            "Sede legale Ancona (due vie diverse), Segreteria a Terni c/o Coop ACTL (6 ore/sett). Storiche 60 polisportive; oggi 13 regioni (manca Toscana).",
            "APS / ASD dal 2000 (CF 93085730427, RUNTS Marche). Direttivo a 11 (Pres. Grelloni cumula 3 incarichi). Postura sussidiaria (riga `ASL` sulle schede).",
            "Quota **€ 60,00**, 5x1000 ma **0 bilanci online**. Soggiorni `Sottosopra 2026` a **€ 385,00/persona** tramite `Prestige Tour Srl`: rischio **deriva turistica**.",
            "Verbali fermi al **2023**; caso Puglia 2023 (dimissioni chieste per candidatura politica ma nome ancora online nel 2026). Segreteria su 2 volontari.",
            "Lessico socio-sportivo (`spazio intermedio`, `coop B`, `microredditi`). Assenti: contenzione, TSO, SPDC, consenso sui farmaci, diritti in reparto.",
            "Tornei calcio/volley e soggiorni estivi/neve con tour operator. Anello debole: sito Joomla `© 2000/2023`, indirizzi antispam rotti, stasi documentale.",
            "Recuperare l'intuizione di **spazi non separati e coop sociali di lavoro B**, ma su diritti reali e reinserimento, non su vacanze di gruppo.",
        ],
    ]
    build_styled_table(doc, headers_1, rows_1, widths_1, font_pt=9.0)

    doc.add_page_break()

    p_h2 = doc.add_heading(level=2)
    p_h2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_h2.paragraph_format.space_before = Pt(2)
    p_h2.paragraph_format.space_after = Pt(8)
    r_h2 = p_h2.add_run(smart_word_typography("2. Matrice dei Buchi sui 6 Obiettivi del Nostro Progetto (4 Nuovi Soggetti)"))
    apply_times_new_roman(r_h2, size_pt=12.5, bold=False, italic=False, underline=False)

    headers_2 = [
        "Nostro Obiettivo (Modello Psichiatria Democratica)",
        "UNASAM ODV",
        "DiPPs / Cefriel",
        "AIPESP",
        "ANPIS Nazionale",
    ]
    widths_2 = [6.5, 5.3, 5.3, 5.3, 5.3]
    rows_2 = [
        [
            "**1. Migliorare condizioni di vita in ospedali e cliniche (pubbliche/private)**",
            "**Statuto forte, azione mediata:** chiede commissioni di vigilanza ma senza sportello H24 in reparto o per singoli senza famiglia.",
            "**Assente / Inverso:** vende software di telemonitoraggio alle aziende ospedaliere per gestire i pazienti da remoto.",
            "**Solo in accordo:** cerca di inserire ESP in servizi/comunità, non può guidare ispezioni o scontri contro cliniche asilari.",
            "**Assente:** agisce fuori dai reparti tramite sport e soggiorni turistici.",
        ],
        [
            "**2. Consapevolezza del processo terapeutico e consenso reale**",
            "**Previsto nello Statuto:** ma manca uno strumento pratico accessibile al singolo paziente giovane.",
            "**Ridotta a compliance:** psicoeducazione gamificata per evitare l'abbandono della terapia decisa dal medico.",
            "**Buona sul lato esperienziale:** ma per L. 4/2013 non entra negli atti medici né contesta prescrizioni psichiatriche.",
            "**Assente:** nessuna educazione su farmaci, diagnosi o consenso informato.",
        ],
        [
            "**3. Contrastare la costrizione (contenzione, TSO, coercizione)**",
            "**Presente (parte civile + Statuto):** ma voce mediata dai familiari e bassa visibilità operativa quotidiana online.",
            "**Assente:** la costrizione viene ignorata; la piattaforma spinge invece sull'auto-monitoraggio continuo H24.",
            "**Assente nel fronte conflittuale:** non può fare denuncia aperta contro ASL da cui dipende l'assunzione degli ESP.",
            "**Assente:** tema estraneo al perimetro sportivo-ricreativo.",
        ],
        [
            "**4. Rendere realmente funzionanti i CSM territoriali**",
            "**Obiettivo centrale su carta (CSM H24):** ma manca una mappa civica aggiornata delle disfunzioni reali e segreteria aperta 3 ore/sett.",
            "**Forza l'imbuto senza organico:** senza personale reale nel CSM, l'app rischia di diventare un surrogato vuoto.",
            "**Lavora dentro il modello CSM:** ottimo ponte interno dove il servizio accetta il fareassieme, ma inefficace nei CSM chiusi.",
            "**Collabora per portare gruppi ai tornei:** nessuna pressione politica sul funzionamento clinico o orario dei CSM.",
        ],
        [
            "**5. Riabilitazione sociale e lavorativa post-ricovero**",
            "**Enunciata (L. 381/91 e 68/99):** nessuna piattaforma pratica visibile di inserimento lavorativo.",
            "**Solo esercizi in app:** \"compiti abilitativi\" su smartphone, zero lavoro reale o tutele materiali.",
            "**Forte sul lavoro specifico ESP:** emancipa il vissuto pagandolo come professione, ma resta ristretta al mestiere dell'ESP.",
            "**Ottima intuizione storica (coop B e microredditi):** ma oggi il sito ruota attorno a vacanze da € 385 e tornei sportivi.",
        ],
        [
            "**6. Cambiare l'idea di malattia mentale nella società (estetica + voce)**",
            "**Forte sui diritti, voce familiare/tradizionale:** fatica a parlare al linguaggio contemporaneo e in prima persona ai 20-35enni.",
            "**Tech medicalizzata:** il paziente torna \"target critico\" da monitorare in una pagina che chiude con \"il futuro della tua impresa\".",
            "**Forte sul vissuto:** ma usa un gergo tecnico-associativo (`salutogenesi`, `L. 4/2013`) su sito Drupal con codice rotto.",
            "**Potente lo sport misto non separato:** ma comunicato con estetica web ferma al 2000-2023.",
        ],
    ]
    build_styled_table(doc, headers_2, rows_2, widths_2, font_pt=9.5)

    doc.save(str(out_docx))


def main() -> int:
    out1 = CASE_STUDIES_DIR / "dossier-autopsia-4-organizzazioni.docx"
    out2 = CASE_STUDIES_DIR / "tabella-riassuntiva-4-organizzazioni-indesign.docx"
    build_full_dossier_4(out1)
    build_indesign_table_4(out2)
    print(f"OK1: {out1}")
    print(f"OK2: {out2}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
