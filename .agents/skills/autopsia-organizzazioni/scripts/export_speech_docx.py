#!/usr/bin/env python3
"""Esporta in Word (.docx) il discorso orale (10-15 minuti) su ADHD Italia ODV,
Psichiatria Democratica e Croce Rossa Italiana (1520 / SEP), pronto per la stampa."""

from __future__ import annotations

import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

HERE = Path(__file__).resolve().parent
SHARED_SCRIPTS = HERE.parents[1] / "wiki-slide-align" / "scripts"
sys.path.insert(0, str(SHARED_SCRIPTS))

from export_docx import (  # noqa: E402
    add_formatted_runs,
    apply_times_new_roman,
    configure_document,
    smart_word_typography,
)

OUT_DOCX = Path(
    "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/case-studies/discorso-esposizione-3-associazioni.docx"
)


def add_heading_centered(doc: Document, text: str, size_pt: float = 13.0, color_hex: str = "E46C0A") -> None:
    p = doc.add_heading(level=2)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(6)
    r = p.add_run(smart_word_typography(text))
    apply_times_new_roman(r, size_pt=size_pt, bold=False, italic=False, underline=False, color_hex=color_hex)


def add_body_p(doc: Document, text: str, space_after: float = 6.0) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    add_formatted_runs(p, text, size_pt=12.0, allow_underline=True)


def build_speech_docx(out_path: Path) -> None:
    doc = Document()
    configure_document(doc)

    p_main = doc.add_heading(level=1)
    p_main.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_main.paragraph_format.line_spacing = 1.0
    p_main.paragraph_format.space_after = Pt(3)
    r_main = p_main.add_run(smart_word_typography("MARKETING CULTURALE"))
    apply_times_new_roman(r_main, size_pt=20.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_sub = doc.add_heading(level=1)
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.line_spacing = 1.1
    p_sub.paragraph_format.space_after = Pt(4)
    r_sub = p_sub.add_run(smart_word_typography("Esposizione Orale (10-15 minuti) · Autopsia di 3 Organizzazioni"))
    apply_times_new_roman(r_sub, size_pt=14.0, bold=False, italic=False, underline=False, color_hex="E46C0A")

    p_prof = doc.add_paragraph()
    p_prof.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_prof.paragraph_format.line_spacing = 1.0
    p_prof.paragraph_format.space_before = Pt(2)
    p_prof.paragraph_format.space_after = Pt(10)
    r_prof = p_prof.add_run(smart_word_typography("ADHD Italia ODV, Psichiatria Democratica e Croce Rossa Italiana (1520 / SEP)"))
    apply_times_new_roman(r_prof, size_pt=12.0, bold=False, italic=False, underline=False, color_hex="000000")

    sections: list[tuple[str, list[str]]] = [
        (
            "Apertura · Cornice e postura dell'autopsia (circa 1 minuto)",
            [
                "Buongiorno a tutti. Oggi vi porto l'autopsia di tre organizzazioni molto diverse tra loro per scala, risorse e storia, ma decisive per capire dove può nascere la nostra realtà: **ADHD Italia ODV**, **Psichiatria Democratica** e il servizio di **Supporto Psicologico 1520 della Croce Rossa Italiana**.",
                "Parto dal perimetro del nostro progetto, così leggiamo subito i \"nervi scoperti\" nella direzione giusta: vogliamo dare vita a un soggetto che tuteli i diritti delle persone che sono state o sono ricoverate in ospedali o cliniche psichiatriche pubbliche o private, lungo sei obiettivi concreti ispirati al manifesto di Psichiatria Democratica: migliorare le condizioni di vita nei reparti, rendere reale la consapevolezza e il consenso sul percorso terapeutico, contrastare contenzione e costrizione, far funzionare davvero i CSM sul territorio, costruire riabilitazione sociale e lavorativa e cambiare la concezione stessa della malattia mentale.",
                "Applicando la griglia autoptica a sei campi, lasciando quindi perdere i dépliant promozionali e guardando soprattutto a soldi, fatica interna e anelli deboli, vediamo subito dove queste tre realtà si fermano e che spazio lasciano libero.",
            ],
        ),
        (
            "1. ADHD Italia ODV · Trasparenza totale, cassa minuscola e recinto diagnostico (circa 3 minuti e mezzo)",
            [
                "Cominciamo dalla più piccola sul piano economico ma molto esplicita su quello formale: **ADHD Italia ODV**.",
                "**Campo 01, soglia fisica e scala.** Chi entra e chi resta fuori? La sede centrale non ha un vero sportello fisico per il pubblico: l'indirizzo legale è una via residenziale in provincia di Roma, a Sant'Oreste, e il contatto operativo passa via modulo web o su un numero indicato come \"solo su WhatsApp\". In home page l'associazione dichiara oltre 13.140 famiglie supportate e riunisce 9 associazioni aderenti, concentrate soprattutto tra Lazio, Sud, Isole e Trentino, con buchi evidenti in diverse regioni del Nord e assenze significative rispetto al passato, come quella di ADHD Piemonte. Soprattutto, qui la soglia è tematica: entra chi cerca orientamento scolastico o un percorso diagnostico dentro il perimetro dell'ADHD; resta fuori chi vive una crisi psichiatrica severa, chi viene ricoverato in SPDC o in clinica, chi cerca difesa legale contro un TSO o supporto dentro un CSM generale.",
                "**Campo 02, forma giuridica, statuto e poteri.** È un'**ODV di secondo livello**, iscritta regolarmente al RUNTS al numero 37787. A differenza di realtà molto opache viste in aula, qui Atto Costitutivo, Statuto e iscrizione RUNTS sono pubblicati in chiaro. Il potere assembleare passa dai delegati delle associazioni territoriali, ma il vertice di fatto si concentra sulla Presidente, Cristina Lemme, che cumula la guida di ADHD Italia con quella di ADHD Lazio. La postura verso le istituzioni è di **lobby sanitaria classica**, collaborativa e negoziale: convegni parlamentari, tavoli regionali, richiesta di applicazione delle linee guida ministeriali. Nessun conflitto con la psichiatria ospedaliera.",
                "**Campo 03, soldi e capitali reali.** Qui troviamo il contrasto più istruttivo dell'intera analisi. Il Rendiconto per cassa 2024 su Modello D è trasparente al centesimo, firmato digitalmente, ma svela una dimensione minuscola rispetto alla scala comunicata: nel 2024 sono entrati **esattamente 1.200 euro complessivi**, tutti da quote dei soci fondatori. Zero euro da 5 per mille, zero da donazioni liberali, zero da bandi pubblici, zero spese per personale, zero rimborsi spese e zero assicurazione volontari pagata dal coordinamento centrale. Di contro, nel footer del sito compare una società di consulenza esterna, Glocal Consulting, i cui costi non transitano nel bilancio dell'ente nazionale. È un micro-regime di **autofinanziamento interno e lavoro gratis puro**, esposto esattamente a tre patologie descritte dal professore: **lentezza**, **burnout** e **selezione sociale**, perché senza rimborsi né struttura può guidare il coordinamento nazionale solo chi ha già reddito e tempo proprio garantiti.",
                "**Campo 04, governance e fatica.** Sul piano esterno citano i gruppi di Auto Mutuo Aiuto tenuti dalle realtà locali per sostenere le famiglie. Ma all'interno del coordinamento manca qualsiasi **ergonomia della fatica**: la tenuta nazionale poggia sulle spalle di pochi presidenti-cerniera e i conflitti interni sembrano risolversi più per uscita silenziosa dei partner che con dispositivi strutturati di mediazione.",
                "**Campo 05, voce e metaregole.** Il sito in WordPress è graficamente pulito, ma con sviste tecniche visibili lasciate online: in home page tutti e quattro i contatori statistici mostrano 0 %, e lo Statuto PDF di 28 pagine è caricato come semplice scansione immagine, quindi muto per uno screen reader o una ricerca nel testo. Il vocabolario è strettamente clinico-scolastico: DSM-5, disturbo neurobiologico, Centri di Riferimento. Nel vocabolario non entrano mai parole come contenzione, costrizione, TSO, SPDC o una critica al consenso informato sugli psicofarmaci.",
                "**Campo 06, strumenti e punto di rottura.** Per la **Legge dei minimi relativi di Bogdanov**, l'anello debole è la sproporzione materiale fra la vetrina nazionale da 13.000 famiglie e una cassa reale da 1.200 euro l'anno: basta il ritiro della presidente o un imprevisto legale per bloccare il livello nazionale.",
                "**Il buco in cui ci inseriamo qui:** prendiamo da loro la trasparenza contabile radicale, evitando però bilanci puramente simbolici e PDF inaccessibili; soprattutto usciamo dal recinto del manuale diagnostico DSM-5. Mentre ADHD Italia chiede più accesso alle diagnosi e alle linee guida ufficiali, **noi occupiamo lo spazio scoperto della consapevolezza critica del paziente**: spiegare alternative, effetti collaterali e diritti sul consenso, estendendo la tutela a ricoveri, cliniche e CSM.",
            ],
        ),
        (
            "2. Psichiatria Democratica · Il paradosso del manifesto perfetto senza sportello (circa 3 minuti e mezzo)",
            [
                "Passiamo al soggetto per noi più delicato e più interessante: **Psichiatria Democratica**. È il nostro punto di riferimento ideologico, eppure l'autopsia mostra perché oggi lasci un vuoto gigantesco proprio sul terreno dei servizi reali.",
                "**Campo 01, soglia fisica e scala.** La sede operativa è in un luogo dal valore simbolico enorme, dentro l'ex manicomio di **San Salvi a Firenze**. Ma provate a mettervi nei panni di un ventenne appena dimesso da un reparto psichiatrico o di una persona bloccata in una clinica privata: sul sito non ci sono orari di sportello, né numeri d'ascolto, né un percorso di accoglienza pratica. Entrano psichiatri, operatori dei servizi, giuristi e studenti interessati a convegni, libri ed eventi tra sei o sette città; chi cerca assistenza concreta resta fuori. E un segnale parla da solo: nella sezione Storie del sito principale, le ultime testimonianze sono ferme a **febbraio 2020**.",
                "**Campo 02, forma giuridica, statuto e poteri.** Società Italiana di Psichiatria Democratica è un'associazione attiva dal 1973 e costituita in Federazione nel 1990. Sul sito istituzionale .org, però, non c'è né Statuto né iscrizione RUNTS scaricabile, e il Codice Fiscale compare solo nascosto sul vecchio sito parallelo .com. Il Direttivo nazionale conta **33 membri**: una governance larghissima, pletorica, guidata quasi interamente da psichiatri e storici direttori di servizio. Nel team visibile online **non c'è nessun ruolo assegnato esplicitamente a pazienti, ex-ricoverati o Esperti in Supporto tra Pari**. La postura istituzionale è storicamente conflittuale verso REMS detentive, carcere e depotenziamento dei servizi, ma resta un conflitto di **comunicati e convegni**, spesso anche a difesa della corporazione medica critica.",
                "**Campo 03, soldi e capitali reali.** Anche qui sul .org c'è assenza totale di bilanci, rendiconti e quote associative. Solo cercando sul vecchio .com si scopre il richiamo al 5 per mille e l'attività di formazione con corsi **ECM**. Sembra reggersi su quote di tesseramento, editoria, convegni accreditati e soprattutto sul lavoro intellettuale gratuito di medici inseriti nel Servizio Sanitario o in pensione. Il risultato è un'altra forma di **selezione di ceto professionale**, dove l'enorme capitale simbolico basagliano viene convertito in prestigio culturale tra addetti ai lavori invece che in risorse per uno sportello attivo.",
                "**Campo 04, governance e fatica.** Trentatré persone in Direttivo danno peso rappresentativo da federazione del Novecento, ma producono **lentezza** e una evidente **ossificazione dell'infrastruttura**. Nessuno cura il ricambio generazionale né l'ingresso di giovani attivisti; manca una gestione della fatica orientata a far crescere nuovi corpi sociali fuori dal cerchio degli operatori storici.",
                "**Campo 05, voce e metaregole.** Qui il corto circuito è tecnico e visivo prima ancora che politico. Esistono due siti scollegati: un .org in WordPress con grafica anni Dieci privo persino di modulo contatti o iscrizione nel menu principale, e un vecchio portale .com in Joomla stile anni Duemila con un bug vistoso: nella pagina principale, lo stesso identico blocco di citazioni di Basaglia, Brecht e Impastato si ripete in loop **sette volte di fila** sotto un sondaggio d'archivio intitolato \"Come trovi il nuovo sito di PD?\". Il lessico politico è impeccabile (Legge 180, TSO, OPG, istituzione totale), ma manca del tutto il vocabolario pratico dell'autodifesa quotidiana di chi vive il reparto oggi.",
                "**Campo 06, strumenti e punto di rottura.** Gli strumenti reali restano articoli, bollettini PDF, ECM e convegni. L'anello debole è lo scollamento generazionale e operativo: un manifesto rivoluzionario ridotto a memoria storica senza strumenti pratici sui territori.",
                "**Il buco in cui ci inseriamo qui è il nostro buco d'oro:** il nostro scopo coincide quasi punto per punto con il loro manifesto, ma noi possiamo fare tre salti che Psichiatria Democratica oggi non fa: primo, **ribaltare la governance**, mettendo ex-pazienti, familiari e giovani al centro delle decisioni e non in una pagina di storie ferma al 2020; secondo, trasformare i comunicati su CSM e cliniche in **strumenti concreti**, come una mappa civica dal basso dei CSM e guide tascabili al consenso e ai diritti in reparto; terzo, portare quel manifesto dentro un'**estetica e un linguaggio del 2026**, visibili e accessibili anche fuori dai convegni medici.",
            ],
        ),
        (
            "3. Croce Rossa Italiana (Supporto Psicologico 1520 e SEP) · Scala immensa, neutralità che blocca il conflitto (circa 3 minuti e mezzo)",
            [
                "Infine, il terzo soggetto è l'opposto scalare degli altri due: il **Supporto Psicologico e il Servizio Psicosociale SEP della Croce Rossa Italiana**.",
                "**Campo 01, soglia fisica e scala.** I numeri fanno impressione: oltre **145.000 Soci Volontari** e **955 dipendenti**, con una rete ramificata in tutta Italia. Ma guardiamo la soglia d'accesso del servizio **1520**, che è gratuito ed efficace sul primo ascolto: nel 2024 ha gestito **8.869 colloqui su 2.142 persone**. Attenzione però a chi resta fuori: la finestra indicata sulla pagina web per questo supporto è **dal lunedì al sabato dalle 8 alle 20**, quindi chi va in crisi di notte o la domenica resta scoperto; inoltre il percorso prevede un tetto massimo di **8 colloqui telefonici** su ansia, panico, lutti o emergenze relazionali. Nel 2024, 408 persone sono state indirizzate ai servizi territoriali, ma la CRI non entra nelle strutture, non segue chi esce da una clinica psichiatrica verso il lavoro e non fa tutela nei reparti.",
                "**Campo 02, forma giuridica, statuto e poteri.** Qui troviamo l'esempio più netto di come la **scatola giuridica determini quello che puoi o non puoi dire**. La Croce Rossa è persona giuridica di diritto privato iscritta dal 2017 al RUNTS sia come ODV sia come Rete Associativa Nazionale, sotto controllo della Corte dei Conti e con un proprio CCNL nazionale. Ma per legge è **ausiliaria dei pubblici poteri** ed è vincolata al principio statutario di **Neutralità e Imparzialità**, che le impone di non prendere parte alle controversie politiche e istituzionali. Tradotto sul nostro progetto: per quanto grande sia, **Croce Rossa non può mai confliggere con ASL, Regioni, cliniche convenzionate o pratiche di TSO e contenzione**. Può solo rinviare il cittadino al servizio pubblico, anche quando quel servizio è al collasso.",
                "**Campo 03, soldi e capitali reali.** È una macchina mista che combina **tutti e cinque i regimi economici**: quote associative di soci che fanno un corso base obbligatorio, quasi mille dipendenti contrattualizzati, convenzioni e appalti pubblici con Stato e Protezione Civile, donazioni, 5 per mille e merchandising. La trasparenza documentale è ampia su due binari paralleli, pubblico e Terzo Settore, anche se nella tabella sintetica Terzo Settore il Bilancio sociale in pagina si ferma al 2021. La vera patologia strutturale legata al nostro tema è la **burocratizzazione della scala** e il rischio concreto di diventare **ammortizzatore d'urgenza al posto del pubblico**: un centralino gratuito di volontari finisce per tamponare la mancanza di psicologi nei CSM senza mettere mai in discussione l'organizzazione dei CSM stessi.",
                "**Campo 04, governance e fatica.** Qui c'è invece una lezione preziosa da copiare: formalmente democratica ma piramidale nei fatti, la CRI però **non nasconde il logorio interno**. Le stesse squadre **SEP** nascono anche per prevenire il burnout dei volontari e soccorritori dopo eventi critici, affiancate da canali di **Whistleblowing** e commissioni etiche. Ha cioè una **cura della fatica formalizzata**, esattamente ciò che manca alle piccole associazioni volontarie.",
                "**Campo 05, voce e metaregole.** La comunicazione è controllatissima dall'alto da manuali rigidi sull'uso dell'emblema e del tono di voce, che deve restare protettivo, inclusivo ed ecumenico. Proprio questa neutralità obbligatoria crea i suoi tabù lessicali: nella pagina di Supporto Psicologico non compaiono mai le parole malattia mentale, ospedale psichiatrico, SPDC, contenzione, TSO o denuncia dei servizi. La sofferenza viene trattata solo come disagio emotivo individuale da consolare.",
                "**Campo 06, strumenti e punto di rottura.** Gli attrezzi sono potentissimi, dal centralino 1520 al gestionale nazionale Gaia. Ma l'anello debole per chi esce da un reparto è doppio: l'**imbuto breve delle 8 telefonate** verso territori non monitorati e l'**impossibilità legale di schierarsi**.",
                "**Il buco in cui ci inseriamo qui:** dove la Croce Rossa è costretta per statuto a restare neutrale e a fermarsi dopo otto colloqui rinviando al territorio, **la nostra organizzazione entra esattamente come soggetto di parte: dalla parte del paziente**. Non siamo ausiliari dello Stato, quindi possiamo contestare la contenzione nei reparti, pretendere la verifica sui CSM quando non rispondono agli invii e costruire un accompagnamento sociale e lavorativo che non scade all'ottava chiamata.",
            ],
        ),
        (
            "Chiusura · Sintesi del buco strategico comune (circa 1 minuto e mezzo)",
            [
                "Se mettiamo insieme i tre cadaveri sul tavolo, la mappa del buco in cui dobbiamo nascere diventa chiarissima:",
                "**ADHD Italia** ci insegna a pubblicare i bilanci al centesimo, ma dimostra che chi resta chiuso in un'unica etichetta diagnostica e vive con 1.200 euro l'anno senza pagare lavoro né tutele non può incidere su ricoveri, CSM e lavoro.",
                "**Croce Rossa** ci insegna a prenderci cura del burnout di chi opera sul campo, ma dimostra che essere grandi e ausiliari dello Stato ti toglie la parola contro gli abusi nelle strutture e ti ferma sulla soglia dell'ottava telefonata.",
                "**Psichiatria Democratica** possiede esattamente le parole politiche e il manifesto che condividiamo su legge 180, cliniche e contenzione, ma si è chiusa in un direttivo di soli addetti ai lavori con siti degli anni Duemila e nessuno sportello aperto.",
                "**Il nostro spazio vuoto è esattamente all'incrocio di questi tre limiti:** un'organizzazione agile e trasparente nei conti, libera da vincoli di neutralità statale o sponsor clinici, guidata in prima persona da ex-pazienti, giovani e familiari accanto agli operatori alleati, che trasformi i principi di Psichiatria Democratica in **tre strumenti vivi**: difesa immediata dei diritti e del consenso informato in reparto e nelle cliniche private, controllo civico dal basso sui CSM e ponti reali verso casa e lavoro dopo le dimissioni. Grazie.",
            ],
        ),
    ]

    for heading, paragraphs in sections:
        add_heading_centered(doc, heading, size_pt=13.0, color_hex="E46C0A")
        for body in paragraphs:
            add_body_p(doc, body)

    doc.save(str(out_path))


def main() -> int:
    build_speech_docx(OUT_DOCX)
    print(f"OK: {OUT_DOCX}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
