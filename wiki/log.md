# Wiki Log

> Registro cronologico append-only delle operazioni eseguite dall'agente sulla wiki. Non riscrivere le voci passate: aggiungi sempre in fondo.

## [2026-12-04] init | Bootstrap Second Brain IED Marketing (Karpathy LLM Wiki)
- Creati Livello 1 (`raw/lectures`, `raw/readings`, `raw/briefs`, `raw/assets`), Livello 2 (`wiki/`) e Livello 3 (`AGENTS.md`, `CLAUDE.md`, `.agents/skills/`).
- Creati `wiki/index.md`, `wiki/overview.md`, `wiki/log.md`, 7 template in `wiki/_templates/` e 5 hub iniziali in `wiki/modules/`.

## [2026-12-04] config | Integrazione trascrizione locale e humanizer
- Aggiunto `scripts/transcribe.py` con `mlx-whisper` (`whisper-large-v3-turbo`) e skill `wiki-transcribe`.
- Installata skill `humanizer` (`blader/humanizer` v4.0.0) in `.agents/skills/humanizer/SKILL.md` e collegata a `wiki-transcribe`, `wiki-ingest`, `wiki-query` e `AGENTS.md`.
- Aggiunta checklist italiana `.agents/skills/humanizer/references/wikipedia-signs-it.md` allineata a `Wikipedia:Signs of AI writing` (inclusi falsi intervalli, tono promozionale, verificabilità citazioni) e collegata in `AGENTS.md`.
- Creata skill `.agents/skills/scrivere-da-umano/SKILL.md` in italiano per la scrittura naturale fin dalla prima stesura e collegata in `AGENTS.md`.
- Impostato il trigger esplicito `"mi trascrivi questo file"` in `AGENTS.md` e `wiki-transcribe/SKILL.md` per attivare in automatico `wiki-transcribe`, `scrivere-da-umano`, `humanizer` e `wikipedia-signs-it.md`.
- Aggiornate `wiki-transcribe/SKILL.md` e `AGENTS.md`: le trascrizioni in `raw/lectures/` devono sempre restare integrali (senza riassumere il parlato), lasciando la sintesi a `wiki-ingest`. Riscritta la trascrizione integrale `raw/lectures/mia-marketing-1-parte.md`.
- Aggiornato `scripts/transcribe.py` con `slugify` automatico in `kebab-case`, filtro anti-loop sul silenzio, `condition_on_previous_text=False` di default, flag `--accurate` e `--merge`, e `MARKETING_PROMPT` esteso ai termini di progettazione IED. Aggiornate `wiki-transcribe/SKILL.md` e `AGENTS.md`.


## [2026-12-05] config | Aggiunta skill wiki-slide-align
- Creata `.agents/skills/wiki-slide-align/SKILL.md` con script helper `extract_slides.py`, `check_alignment.py`, `export_docx.py` e installati `pymupdf` e `python-docx` in `.venv`.
- Aggiornati `AGENTS.md` e `wiki/index.md` con supporto per `wiki/aligned/`.

## [2026-12-05] align | Marketing Lezione 2 + G02_deck_teorico.pdf
- Raw PDF: `raw/assets/g02-deck-teorico.pdf` (25 slide estratte e renderizzate in `wiki/aligned/assets/g02-deck-teorico/`)
- Sbobine sorgenti: `raw/lectures/marketing-seconda-lezione-1-parte.md`, `raw/lectures/marketing-seconda-lezione-parte-2.md`, `raw/lectures/marketing-seconda-lezione-parte-3.md`
- Creati: `wiki/aligned/marketing-lezione-2-con-slide.md`, `wiki/aligned/marketing-lezione-2-con-slide.docx`
- Verifica `check_alignment.py`: 25/25 slide presenti, 13327/13152 parole parlate (101.3%), 0 lineette vietate.


## [2026-12-05] config | Supporto PPTX in extract_slides.py
- Esteso `.agents/skills/wiki-slide-align/scripts/extract_slides.py` con il supporto ai deck `.pptx` (titoli, testo, tabelle, note relatore e immagini incorporate) oltre ai `.pdf`, e aggiornata `.agents/skills/wiki-slide-align/SKILL.md`.

## [2026-12-05] align | Allineamento completo delle materie con slide disponibili
- **Marketing Lezione 1 (`g01-deck-teorico.pdf`):** creati `wiki/aligned/marketing-lezione-1-con-slide.md` e `.docx` da `mia-marketing-1-parte.md` (con varianti lessicali di `mia-marketing-1-parte-2.md`) e `marketing-1-seconda-parte.md`. Verifica `check_alignment.py`: 26/26 slide presenti, 7021/6487 parole parlate (108.2%), 0 lineette vietate. Segnalata la lacuna audio tra le Slide 10 e 24.
- **Metodologia Progettuale Lezione 1 (`master-introduzione-alla-brand-strategy-1.pdf` + `introduzione-alla-brand-communication-link.pptx`):** creati `wiki/aligned/metodologia-lezione-1-con-slide.md` e `.docx` con ispezione visiva delle slide fotografiche e integrazione dei 4 link YouTube nelle Slide 18, 23, 42 e 47. Verifica `check_alignment.py`: 54/54 slide presenti, 8380/8186 parole parlate (102.4%), 0 lineette vietate.
- **Diritto dell'Informazione Lezione 1 (`diritto-lezione-1-slide.pptx`):** creati `wiki/aligned/diritto-dellinformazione-lezione-1-con-slide.md` e `.docx` dalle due parti di sbobina. Verifica `check_alignment.py`: 64/64 slide presenti, 11675/11232 parole parlate (103.9%), 0 lineette vietate. Slide 39-43 annotate come rinviate a voce dal docente alla lezione successiva.
- **Comunicazione Sociale Lezione 2 (`elementi-di-storia-della-comunicazione-sociale.pdf`):** creati `wiki/aligned/comunicazione-sociale-lezione-2-con-slide.md` e `.docx` abbinando le 5 pagine di appunti/schede PDF d'aula alle due parti di sbobina. Verifica `check_alignment.py`: 5/5 pagine presenti, 6272/6162 parole parlate (101.8%), 0 lineette vietate.

## [2026-12-05] align | Divisione in 2 parti di Metodologia Lezione 1 per esportazione leggera
- Generati [metodologia-lezione-1-parte-1-con-slide.md](wiki/aligned/metodologia-lezione-1-parte-1-con-slide.md) + `.docx` (Slide 1-27) e [metodologia-lezione-1-parte-2-con-slide.md](wiki/aligned/metodologia-lezione-1-parte-2-con-slide.md) + `.docx` (Slide 28-54) a partire dal documento completo `wiki/aligned/metodologia-lezione-1-con-slide.md`.

## [2026-12-06] align | Aggiornamento grafico slide Diritto Lezione 1 (PPTX -> PNG originali PowerPoint)
- Esportate graficamente tutte le 64 slide originali di `raw/assets/diritto-lezione-1-slide.pptx` tramite PowerPoint in `wiki/aligned/assets/diritto-lezione-1-slide/rendered.pdf` e `slide-01.png`..`slide-64.png`.
- Aggiornati `wiki/aligned/diritto-dellinformazione-lezione-1-con-slide.md` e `.docx` inserendo l'immagine grafica originale di ciascuna slide senza alcuna ritrascrizione testuale della slide, con trascrizione integrale sotto ogni slide (5,7 MB, 64/64 slide, 11669/11232 parole = 103.9%, 0 lineette).

## [2026-12-06] align | Rimozione blocchi di ritrascrizione slide su tutti i file allineati
- Aggiornati `marketing-lezione-1-con-slide.md/.docx`, `marketing-lezione-2-con-slide.md/.docx`, `metodologia-lezione-1-con-slide.md/.docx` (più Parte 1 e Parte 2) e `comunicazione-sociale-lezione-2-con-slide.md/.docx` rimuovendo i blocchi testuali `> ...` sotto le immagini delle slide, lasciando la sola immagine grafica originale più i link YouTube collegati e la trascrizione integrale sottostante.
- Aggiornata `.agents/skills/wiki-slide-align/SKILL.md` con la nuova convenzione grafica senza ritrascrizioni testuali delle slide.

## [2026-12-07] config | Aggiornamento modello in wiki-slide-align da esempio utente
- Salvate in `.agents/skills/wiki-slide-align/SKILL.md` le convenzioni ricavate dalle Slide 1-12 corrette da Micol su `diritto-dellinformazione-lezione-1-con-slide.docx` (intestazione pulita stile dispensa, assenza di timestamp e righe `Trascrizione collegata` nel testo di studio, etichette in maiuscolo, dialoghi tra virgolette, elenchi puntati, taglio dei soli convenevoli logistici non didattici).

## [2026-12-07] config | Regole tipografiche Word e fedeltà letterale al parlato
- Aggiornato `.agents/skills/wiki-slide-align/scripts/export_docx.py`: pagina A4 con margini laterali da 1,5 cm, immagini slide centrate a 6,9 pollici, titoli slide in Times New Roman 13 pt non bold centrati, corpo in Times New Roman 12 pt interlinea 1,5 giustificato, sottolineatura al posto del grassetto, citazioni in corpo normale (senza corsivo) tra virgolette tipografiche Word (`“...”`), apostrofi (`’`) e accenti tipografici Word (`È`).
- Rafforzata in `.agents/skills/wiki-transcribe/SKILL.md` e `.agents/skills/wiki-slide-align/SKILL.md` la regola di fedeltà letterale parola per parola al parlato reale senza parafrasi né sostituzioni.

## [2026-12-07] align | Completamento Diritto Lezione 1 su modello utente (Slide 1-12 Micol + 13-64 grezze letterali)
- Preservate integralmente le Slide 1-12 corrette manualmente da Micol (incluse sottolineature ed evidenziazioni) adattandone titoli slide, immagini centrate ampliate a 6,9 pollici e impaginazione A4.
- Rieseguita la trascrizione grezza da audio originale (`mlx-whisper large-v3-turbo`) su Parte 1 (`9.694` parole contro `4.217` precedenti) e Parte 2 (`15.732` parole contro `7.537` precedenti) per allineare le Slide 13-64 parola per parola senza tagli né parafrasi (`15.560` parole totali nel `.docx`, 64/64 immagini grafiche, 0 lineette vietate).


## [2026-12-07] update | Rigenerazione integrale letterale di tutte le materie + nuova tipografia DOCX

- Rigenerate da trascrizione grezza Whisper (`mlx-whisper large-v3-turbo`) tutte le restanti lezioni con allineamento integrale senza tagli né parafrasi:
  - `wiki/aligned/marketing-lezione-1-con-slide.md` e `.docx` (26 slide, 12.509 parole parlato, arancione `#E46C0A`, Alessandro Tartaglia, 3,58 MB)
  - `wiki/aligned/marketing-lezione-2-con-slide.md` e `.docx` (25 slide, 39.680 parole parlato, arancione `#E46C0A`, Alessandro Tartaglia, 3,07 MB)
  - `wiki/aligned/metodologia-lezione-1-con-slide.md` e `.docx` + `parte-1` e `parte-2` (54 slide, 17.447 parole parlato, rosa `#D95F9C`, Chiara Di Loreto, 7,51 MB)
  - `wiki/aligned/comunicazione-sociale-lezione-2-con-slide.md` e `.docx` (5 slide, 12.293 parole parlato, azzurro `#3897D3`, Laura Bastianetto, 0,97 MB)
  - `wiki/aligned/biblioteca-trascrizione.md` e `.docx` (trascrizione integrale formattata, 39,7 KB)
- Verificati tutti gli 8 pacchetti `.docx`: peso <= 7,51 MB, Times New Roman, titolo materia 20 pt centrato nel colore richiesto, sottotitolo 16 pt centrato, nome docente 12 pt nero centrato, titoli slide 13 pt non bold centrati, immagini 6,9 in centrate, corpo 12 pt giustificato interlinea 1,5 con sottolineature al posto del bold, citazioni normali tra virgolette tipografiche, zero caratteri web/lineette vietate.


## [2026-12-09] qa-fix | Revisione integrale frase per frase (doppio passaggio Editor + QA) su tutte le trascrizioni

- Rielaborate da capo frase per frase tutte le 33 sezioni di `Biblioteca`, `Comunicazione Sociale 2`, `Marketing 1`, `Metodologia 1` e `Marketing 2` (più correzioni mirate su `Diritto`), ricostruendo errori fonetici di Whisper con riferimento diretto alle slide e separando chiaramente i dialoghi docente-studenti, senza tagli né parafrasi.
- Verificati tutti gli allineamenti e riesportati gli 8 file `.docx` verificati (`0` errori tipografici, peso `<= 7,51 MB`).


## [2026-12-09] schema | Creata skill autopsia-organizzazioni (Scheda 02 a sei campi)

- Creata `.agents/skills/autopsia-organizzazioni/SKILL.md` e template `references/template-autopsia.md` (+ `wiki/_templates/autopsia.md`) secondo il protocollo di Marketing Culturale G02 (Campi 01-06 con focus 03, 04, 06 e scintille Scheda 03).
- Registrata l'operazione `AUTOPSIA` in `AGENTS.md`.

## [2026-12-09] autopsy | Persone In Mente ETS
- Eseguita rilevazione live su `https://personeinmente.org/`, API WordPress, iframe `api.personeinmente.org/matcher-embed.html`, verifica DNS su `neurodivergenzeedintorni.it` e riscontri pubblici RUNTS (`CF 98021620152`).
- Creati [autopsia-persone-in-mente-ets.md](wiki/case-studies/autopsia-persone-in-mente-ets.md) e [persone-in-mente-ets.md](wiki/entities/persone-in-mente-ets.md) secondo la Scheda 02 (`autopsia-organizzazioni`).
- Aggiornato `wiki/index.md` con il nuovo caso studio e la relativa entità.

## [2026-12-09] update | Ricalibrazione autopsia Persone In Mente ETS sul brief Project Work
- Registrato in `wiki/modules/project-work-tesi.md` il brief della nuova organizzazione (diritti di pazienti/ex-pazienti in ospedali e cliniche psichiatriche pubbliche o private: condizioni nelle strutture, consapevolezza terapeutica, anti-costrizione, funzionamento CSM, riabilitazione sociale/lavorativa, cambio culturale sulla malattia mentale).
- Riscritta [autopsia-persone-in-mente-ets.md](wiki/case-studies/autopsia-persone-in-mente-ets.md) evidenziando in ogni campo (01-06) e in una tabella comparativa finale i buchi strategici e lessicali lasciati scoperti dal soggetto rispetto al progetto.

## [2026-12-09] update | Integrazione categorie Lezione 2 di Marketing (Slide 8-24) in skill e autopsia
- Lette integralmente le Slide 10-25 di [marketing-lezione-2-con-slide.md](wiki/aligned/marketing-lezione-2-con-slide.md) e integrati in `.agents/skills/autopsia-organizzazioni/SKILL.md` e in [autopsia-persone-in-mente-ets.md](wiki/case-studies/autopsia-persone-in-mente-ets.md) i riferimenti esatti del docente: 5 regimi economici reali e patologie (*deriva*, *doppio binario*, *progettificio*, *lentezza*, *selezione sociale*), *pudore strategico* vs *patto materiale esplicito*, *cervello nell'anello stretto* vs assemblea, *superamento ONLUS/RUNTS*, *3 posture verso le istituzioni*, *bulimia progettuale*, *ergonomia della fatica*, *Legge dei minimi relativi* e regole dei *3 bigliettini Urna*.
- Creato esportatore `.agents/skills/autopsia-organizzazioni/scripts/export_autopsia_docx.py` e generato [autopsia-persone-in-mente-ets.docx](wiki/case-studies/autopsia-persone-in-mente-ets.docx) (`48.787` byte, A4, Times New Roman, arancione Marketing `#E46C0A`, `0` bold, `0` corsivo, `0` caratteri web, tabella Word `7x3`).

## [2026-12-09] autopsy-batch | Completate le 5 autopsie per il Project Work (modello Psichiatria Democratica)
- Aggiunte le schede complete e le entità per `ADHD Italia ODV`, `Psichiatria Democratica`, `FIDA` e `Croce Rossa Italiana (Supporto Psicologico / SEP)` in `wiki/case-studies/` e `wiki/entities/`, verificando dal vivo pagine, API REST WordPress, HTML/DNS e PDF ufficiali (Rendiconto 2024 ADHD Italia, Statuto FIDA, Prospetto GAPP L. 124/2017, Bilancio Sociale/Trasparente CRI).
- Aggiornato `wiki/index.md` con tutti e 5 i casi studio e le relative entità.
- Creato `.agents/skills/autopsia-organizzazioni/scripts/export_batch_docx.py` ed esportati i due Word finali verificati (`0` bold, `0` corsivo, `0` caratteri non Times New Roman, `0` virgolette/apostrofi web, `0` lineette `—`/`–`, `0` backtick):
  - [dossier-autopsia-5-organizzazioni.docx](wiki/case-studies/dossier-autopsia-5-organizzazioni.docx) (`74.773` byte, 342 paragrafi, 5 autopsie complete + buchi strategici e Urna)
  - [tabella-riassuntiva-5-organizzazioni-indesign.docx](wiki/case-studies/tabella-riassuntiva-5-organizzazioni-indesign.docx) (`42.863` byte, A4 orizzontale, 2 tabelle comparative `6x8` e `7x6` pronte per InDesign)

## [2026-12-10] autopsy-batch | Completate le 4 nuove autopsie (UNASAM, DiPPs-Cefriel, AIPESP, ANPIS)
- Aggiunte schede complete ed entità per `UNASAM ODV`, `DiPPs / Cefriel S.c.a.r.l.`, `AIPESP` e `ANPIS Nazionale` in `wiki/case-studies/` e `wiki/entities/`, verificando live pagine, Drupal/Joomla/WP, `statuto-UNASAM-2019.doc`, schede `Sottosopra 2026` e verbali Direttivo ANPIS 2023.
- Aggiornato `wiki/index.md` e creato `.agents/skills/autopsia-organizzazioni/scripts/export_batch4_docx.py` esportando i due Word finali verificati (`0` bold, `0` corsivo, `0` caratteri non Times New Roman, `0` virgolette/apostrofi web, `0` lineette `—`/`–`, `0` backtick):
  - [dossier-autopsia-4-organizzazioni.docx](wiki/case-studies/dossier-autopsia-4-organizzazioni.docx) (`62.627` byte, 229 paragrafi)
  - [tabella-riassuntiva-4-organizzazioni-indesign.docx](wiki/case-studies/tabella-riassuntiva-4-organizzazioni-indesign.docx) (`42.556` byte, A4 orizzontale, tabelle `5x8` e `7x5` pronte per InDesign)

## [2026-12-10] autopsy-complete-13 | Completate le ultime 4 autopsie ed esportati i 2 Word unificati su tutti e 13 gli enti
- Aggiunte schede complete ed entità per `Fondazione Progetto Itaca ETS`, `JOB Stations`, `Forum Salute Mentale APS` e `COMIP Italia APS` in `wiki/case-studies/` e `wiki/entities/`, verificando live pagine WordPress, Statuto notarile e Bilancio/Relazione Annuale 2025 + Rendiconto 5x1000 2024 di Progetto Itaca, FAQ B2B `€ 250/mese` di JOB Stations, link 404 Statuto/Atto costitutivo su Voxmail e articoli ottobre 2026 di Forum Salute Mentale, gruppo AMA e storico 5x1000 di COMIP.
- Aggiornato `wiki/index.md` con tutte e 13 le organizzazioni e creato `.agents/skills/autopsia-organizzazioni/scripts/export_all13_docx.py` generando i due documenti Word unificati verificati (`0` bold, `0` corsivo, `0` caratteri non Times New Roman, `0` virgolette/apostrofi web, `0` lineette `—`/`–`, `0` backtick):
  - [dossier-autopsia-13-organizzazioni.docx](wiki/case-studies/dossier-autopsia-13-organizzazioni.docx) (`126.655` byte, 764 paragrafi, sintesi trasversale buchi di mercato su 6 assi + tutte le 13 autopsie)
  - [tabella-riassuntiva-13-organizzazioni-indesign.docx](wiki/case-studies/tabella-riassuntiva-13-organizzazioni-indesign.docx) (`49.387` byte, A4 orizzontale, intestazioni ripetute e righe indivisibili per InDesign)

## [2026-12-11] tools-skills | Pipeline locale token-saver per sbobinature e allineamento slide
- Installati in `.venv` via `uv`: `silero-vad==6.3`, `rapidfuzz==3.14.7`, `pyspellchecker==0.9.1` (affiancati a `mlx-whisper` + `ffmpeg 9.0` già presenti).
- Creati [ied_glossary.json](scripts/ied_glossary.json), [clean_transcript.py](scripts/clean_transcript.py) (pulizia deterministica + `--extract-suspects` + `--apply-patch` per evitare la riscrittura intera di file lunghi) e [preflight_align.py](.agents/skills/wiki-slide-align/scripts/preflight_align.py) (pre-allineamento automatico a zero token tra `slides-manifest.json` e parlato), e aggiornato [transcribe.py](scripts/transcribe.py) con Silero VAD e `--slides-json`.
- Creata la skill [.agents/skills/sbobina-token-saver/SKILL.md](.agents/skills/sbobina-token-saver/SKILL.md) e aggiornate [wiki-transcribe](.agents/skills/wiki-transcribe/SKILL.md) e [wiki-slide-align](.agents/skills/wiki-slide-align/SKILL.md).

## [2026-12-11] graph-subjects | Configurata la Graph View colorata e separata per ciascuna delle 4 materie
- Creati 4 hub di materia in `wiki/modules/` (`marketing-culturale`, `diritto-informazione`, `metodologia-progettuale`, `storia-comunicazione-sociale`) e collegato `project-work-tesi` alle 13 autopsie.
- Create 20 note concetto in `wiki/concepts/` ancorate alle slide verificate delle 4 materie (`5` Marketing, `6` Diritto, `5` Metodologia, `4` Comunicazione Sociale).
- Taggate tutte le note in `wiki/aligned/`, `wiki/case-studies/` e `wiki/entities/` con `materia/<slug>` e configurato `.obsidian/graph.json` (`5` gruppi colore, esclusione di `raw/`, `index` e `log`, `0` link rotti).

## [2026-12-12] ingest-lezione | Marketing Culturale · Lezione 3 (11.XII.2026)
- Estratte le `24` slide di `raw/assets/g03-deck-teorico.pdf` in `wiki/aligned/assets/g03-deck-teorico/` (`slides-manifest.md` / `.json`).
- Trascritte e pulite in fedeltà letterale le 3 parti audio (`raw/lectures/marketing-lezione-3-parte-1.md`, `marketing-terza-lezione-seconda-parte.md`, `marketing-terza-lezione-parte-tre.md`) con patch chirurgiche sui termini di dominio e zero caratteri anomali.
- Allineato `wiki/aligned/marketing-lezione-3-con-slide.md` (`24/24` slide, `99.8%` copertura lessicale, `0` lineette vietate) ed esportato in `wiki/aligned/marketing-lezione-3-con-slide.docx` (`bold=0`, `italic=0`, `non_tnr=0`, `bad_q=0`, `bad_dash=0`, `inline_shapes=24`).
- Revisione editoriale completa in parallelo su tutti e 6 i blocchi (`100.3%-103.3%` fedeltà letterale, punteggiatura italiana completa, etichette dialogo `- **Docente:**`/`- **Studente:**` e rimozione refusi fonetici Whisper), ri-verificato `check_alignment.py` (`99.8%`, `VERIFICA SUPERATA`) e ri-esportato `marketing-lezione-3-con-slide.docx` (`794` paragrafi, `24` slide, `0` anomalie QA).
- Aggiornata `.agents/skills/wiki-slide-align/SKILL.md`: resi obbligatori il promemoria `/compact` iniziale, il divieto assoluto di saltare frasi e la revisione integrale frase per frase in parallelo (`Model: "flash"`).
- Aggiunte 3 note concetto in `wiki/concepts/` (`worlding-iperstizione-e-sympoiesis`, `combinatoria-oulipo-e-propaganda-game`, `versionamento-urna-e-banco-dei-libri`) e aggiornati `modules/marketing-culturale.md` e `index.md`.

## [2026-12-12] align-accurate | Marketing Lezione 3 ri-trascritta da zero con whisper-large-v3-mlx
- Aggiornato `scripts/transcribe.py` (`ACCURATE_MODEL = "mlx-community/whisper-large-v3-mlx"`, `import sys`) e ri-trascritte da zero tutte e 3 le registrazioni d'aula (`/Users/micol/Desktop/ IED/MARKETING/TERZA LEZIONE/REGISTRAZIONI/*.m4a`) con Silero VAD e `--slides-json`.
- Eseguiti `clean_transcript.py --clean`, allineamento alle 24 slide (`build_aligned.py`), revisione integrale frase per frase in 6 blocchi paralleli (`scrivere-da-umano` + `humanizer`, zero tagli) e lettura diretta di verifica in [marketing-lezione-3-con-slide.md](wiki/aligned/marketing-lezione-3-con-slide.md).
- Verifica `check_alignment.py`: `24/24` slide presenti, `38881/39134` parole parlate (`99.4%`), `0` lineette vietate (`STATO: VERIFICA SUPERATA`).
- Esportato [marketing-lezione-3-con-slide.docx](wiki/aligned/marketing-lezione-3-con-slide.docx) (`793` paragrafi, `24` immagini slide, `bold=0`, `italic=0`, `non_tnr=0`, `straight_quotes=0`, `bad_dash=0`, `backticks=0`, `underline=556`, `ALL_DOCX_QA_CHECKS_PASSED`).

## [2026-12-12] workspace | Create 5 finestre di dialogo Antigravity dedicate e fissate
- Attivate e fissate (`pinned: true`) 5 chat separate collegate al Second Brain (`/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain`):
  1. `1. Sbobinature e Slide IED` (`aeaa269c-2b19-4f99-96ab-b88ac83836b6`)
  2. `2. Ricerche Salute Mentale e Project Work` (`4ece0e2a-89a8-4e4e-ba6c-804f80a915d9`)
  3. `3. Studio, Schemi e 4 Materie IED` (`3f2d02cc-8667-4762-a0eb-962c4088d4ad`)
  4. `4. Libri del Corso e Banco dei Libri` (`822cf3b5-ecea-44fa-b262-9b058bf70118`)
  5. `5. Gestione Second Brain, Obsidian e GitHub` (`01c554a8-5052-4437-a942-4d1c98d860dd`)

## [2026-12-12] memory | Salvata memoria operativa condivisa (wiki/contesto-micol.md)
- Creata [contesto-micol.md](wiki/contesto-micol.md) con il riepilogo compatto di tutte le regole Word/sbobinature, lezioni completate, 13 ricerche e 3 Word del Project Work, setup GitHub/Obsidian e ID delle 5 finestre di dialogo.
- Collegata in [AGENTS.md](AGENTS.md), [index.md](wiki/index.md) e [project-work-tesi.md](wiki/modules/project-work-tesi.md) così tutte le nuove chat condividono subito decisioni e risultati senza caricare vecchi log.

## [2026-12-12] app1 | Creata e avviata App 1 «Studio IED» (PWA per iPhone 16 + Mac)
- Creata in [apps/studio-ied/](apps/studio-ied/) la PWA installabile su iPhone 16 e Mac (`0` token LLM a runtime, file pesanti sul Mac):
  - `init_state.py` + `data/state.json`: `5` materie (coi colori IED), `8` lezioni/sbobine con priorità e spunte, `8` libri iniziali con stato *Schematizzato*, `9` voci calendario + calcolo `%` presenze, `4` consegne in ordine cronologico crescente, Centro Novità Moodle/IED, Note al volo e `23` concetti `wiki/concepts/` per ripasso.
  - `server.py` (`ThreadingHTTPServer` Python stdlib porta `8765`) con API `/api/state`, `/api/quick-note` (salva anche in `wiki/queries/note-al-volo.md`), `/api/doc` (protetto contro path traversal) e `/api/network-info`.
  - `web/` (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, icone SVG/PNG): 5 tab, filtro materie, Mappa SVG a 7 variabili visive, reader mobile e modale setup iPhone 16.
- Verificati tutti gli endpoint HTTP live su `127.0.0.1:8765` (`200 OK` su asset e API, `403` path traversal guard, `LIVE_HTTP_CHECKS_PASSED`).

## [2026-12-12] app1-v2 | Aggiornata a «Mémoire de l’IED» v2 con dati 100% reali e sync Cineca iCal
- Rinominata l’app in **Mémoire de l’IED**, aggiunta barra fissa chiara a 6 funzioni (`Home`, `Orario`, `Sbobine`, `Libri`, `Consegne`, `Programma`) + barra materie sticky e griglia Home 2×3 cliccabile (`Prossima lezione`, `Sbobine`, `Presenze`, `Consegne`, `Libri`, `Programma`).
- Collegato il feed ufficiale iCal Cineca (`ied.prod.up.cineca.it`) con `POST /api/sync-calendar` per importare le lezioni reali fino al 2027 e notificare solo in caso di cambi orario/aula o nuovi caricamenti.
- Segnate `100%` presenze su tutte le lezioni svolte fino al 12 dicembre; inserita la consegna `2026-12-17` (*Trovare l’insight di 6 pubblicità*), il libro reale *Dal cyborg al postumano* (Antonio Caronia), le `5` priorità spuntabili di Micol, sbobine ordinate cronologicamente ed estratti i programmi ufficiali dai PDF IED per Marketing, Diritto e Comunicazione Sociale.

## [2026-12-12] app1-v2.1 | Aggiornamento v2.1: 18 libri reali a 2 flag, Orario Prossime/Passate, Sbobine e sezione Pazze
- Aggiornato `apps/studio-ied/init_state.py` e migrato `apps/studio-ied/data/state.json` preservando le `129` lezioni Cineca e le spunte esistenti: inseriti `18` libri reali (`12` Marketing di cui `5` obbligatori + `7` consigliati, `3` Metodologia, `3` Diritto) senza alcun PDF in app, con flag indipendenti `comprato` e `schematizzato`.
- Aggiornate `deadlines` (`4` voci senza sigle PW: *Trovare l’insight di 6 pubblicità*, *Schematizzare e raccontare «Dal cyborg al postumano» (5 min)*, *Domande scomode e sorteggio dall’Urna*, *Esame finale Marketing*) e aggiunta la sezione leggera `pazze` (*Contatti enti* + scopo aggiornabile del gruppo).
- Aggiornata UI PWA (`web/index.html`, `web/styles.css`, `web/app.js`, `web/sw.js` -> `memoire-ied-v2.1`): filtro `Prossime` (default) / `Passate · Presenze` / `Tutte` in Orario, gerarchia Sbobine con titolo `Materia · Lezione N · Data` e sottotitolo argomento, due caselle flag indipendenti su Libri (`Comprato` / `Schematizzato`), filtri libri e pulsante `Pazze` in topbar + banner Home.

## [2026-12-12] app1-v2.5 | Piacere, raggruppamento Libri, pulizia Pazze e Piano di studio (13 dic - 10 gen)
- Aggiunta categoria `Piacere` in Libri (Falcinelli *Critica portatile al visual design*, Pirella *Il copywriter. Mestiere d’arte*), rimossi i 2 titoli extra di Diritto (lasciando solo Sica & Zeno-Zencovich) e raggruppati tutti i `18` libri per materia.
- Semplificata la sezione `Pazze` lasciando solo *Contattare gli enti* senza evidenziazione rosa (accento `#0f766e`).
- Sostituita la modale `Ripasso` con la nuova vista interattiva **Piano di studio** (`29` giorni dal `2026-12-13` al `2027-01-10`, `3` camminate da ~1h + `3h` mattina + `3h` primo pomeriggio, `25` dicembre libero, blocchi spuntabili e tasto `+ Blocco`), aggiornata la Priorità #1 alla ricerca per Tartaglia *«Stare tra le soglie»* e aggiornato il Service Worker a `memoire-ied-v2.5`.
