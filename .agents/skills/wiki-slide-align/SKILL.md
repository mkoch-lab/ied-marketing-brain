---
name: wiki-slide-align
description: >-
  Associa e allinea le sbobinature integrali di lezione alle slide PDF o PPTX proiettate,
  scrivendo sotto ogni slide il testo parlato corrispondente tramite corrispondenze
  semantiche e lessicali (frasi, titoli, concetti, esempi). Attiva questa skill quando
  l'utente chiede di unire, abbinare o allineare slide e trascrizioni, oppure di mettere
  la sbobina sotto ciascuna slide.
---

# Wiki Slide Align (Allineamento Slide + Sbobina Integrale)

Abbina ogni slide di un deck PDF o PPTX alla porzione esatta di trascrizione parlata corrispondente, salvando un documento Markdown di studio in `wiki/aligned/<slug>-con-slide.md` (con eventuale esportazione `.docx`) e lasciando intatti i file sorgenti in `raw/`.

## Regole Fondamentali

- **Promemoria `/compact` prima di iniziare:** quando l'utente chiede di sbobinare o allineare una nuova lezione, prima di avviare il lavoro ricordagli subito di lanciare `/compact` per alleggerire la chat e consumare meno token.
- **Fedeltà letterale assoluta al parlato (regola prioritaria):** riporta **tutto** il parlato reale parola per parola dall'audio, mantenendo formulazioni, ripetizioni naturali, esempi, citazioni, autori, titoli e scambi in aula così come pronunciati, **senza tagliare, saltare, parafrasare né riassumere nessuna frase detta** (copertura attesa `~95-103%`, "meglio che l'utente tolga dopo a mano ciò che non serve, piuttosto che tagliare o rielaborare").
- **Revisione editoriale integrale frase per frase (mai solo dizionario automatico):** non fermarti mai a script automatici basati su dizionario (`clean_transcript.py`), perché lasciano passare parole italiane reali ma sbagliate nel contesto e muri di testo senza punteggiatura. Prima di generare il Word, tutto il testo va riletto integralmente frase per frase in italiano pulito e scorrevole.
- **Doppio livello di matching (lessicale e semantico):**
  - *Lessicale:* titoli di slide, frasi identiche, elenchi puntati, date, cifre, sigle, autori, case study e citazioni.
  - *Semantico:* spiegazioni orali, metafore, aneddoti o riformulazioni in cui il docente sviluppa il concetto sintetizzato nella slide senza leggerlo parola per parola.
- **Onestà sui casi fuori sequenza:**
  - *Slide saltate o non commentate:* mantieni comunque `## Slide N` nell'ordine del deck indicando `*(Slide non commentata direttamente o saltata nell'audio)*`.
  - *Ritorni indietro o cambi d'ordine:* se il docente richiama una slide già vista o anticipa una slide successiva, segnalalo esplicitamente con i timestamp.
  - *Digressioni libere fuori slide:* domande aperte, dibattiti d'aula, dimostrazioni pratiche al computer o pause tecniche non vanno forzate sotto una slide sbagliata; inseriscile in ordine cronologico dentro sottosezioni `### Digressione d'aula fuori dalle slide [HH:MM:SS]`.
- **Rispetto delle fonti `raw/`:** non modificare né spostare i file in `raw/lectures/`; se il file slide viene dalla Scrivania o da una cartella esterna, copialo (senza rimuovere l'originale) in `raw/assets/<deck-slug>.<pdf|pptx>`.
- **Stile e anti-AI:** applica sempre `.agents/skills/scrivere-da-umano/SKILL.md` e `.agents/skills/humanizer/SKILL.md` nei titoli, nelle note di raccordo e nei passaggi sistemati (zero lineette `—` e zero `--` nel testo).

## Procedura Passo Passo

1. **Individua le fonti da abbinare:**
   - Identifica il file PDF o PPTX delle slide (copiandolo in `raw/assets/<deck-slug>.<pdf|pptx>` se esterno al repository).
   - Identifica tutti i file `.md` della sbobina in `raw/lectures/` che coprono quella lezione (es. `parte-1`, `parte-2`, `parte-3` in ordine cronologico).

2. **Estrai testo, metadati e anteprime delle slide (`extract_slides.py`):**
   - Esegui lo script Python dell'ambiente locale `.venv`:
     ```bash
     /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python \
       /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.agents/skills/wiki-slide-align/scripts/extract_slides.py \
       "<percorso-deck-pdf-o-pptx>" \
       --out-md "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/assets/<deck-slug>/slides-manifest.md" \
       --out-json "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/assets/<deck-slug>/slides-manifest.json" \
       --assets-dir "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/assets/<deck-slug>" \
       --copy-raw-to "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/raw/assets"
     ```
   - Leggi integralmente `slides-manifest.md` con `read_file`. Nel caso di file `.pptx`, esporta prima graficamente tutte le slide originali in PDF tramite Microsoft PowerPoint (oppure `soffice` se presente) così da estrarre con `extract_slides.py --render-mode all` immagini PNG identiche alle slide proiettate (senza ritrascrivere il testo della slide al posto della grafica).
   - Per tutte le slide segnalate come `Richiede ispezione visiva` (diagrammi, foto, annunci stampa, campagne o slide con poco testo estraibile), apri e guarda la corrispondente immagine PNG `slide-NN.png` con `read_file` in modo da cogliere anche gli elementi visivi citati a voce dal docente.

3. **Allineamento cronologico e revisione integrale frase per frase a basso consumo (`flash` in parallelo):**
   - Genera lo scaffold iniziale con `preflight_align.py` (usando `--title`, `--subject`, `--date`, `--docente`, `--module`, `--assets-rel`) e verifica i confini reali di ogni slide in ordine cronologico:
     ```bash
     /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python \
       /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.agents/skills/wiki-slide-align/scripts/preflight_align.py \
       --slides-json "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/assets/<deck-slug>/slides-manifest.json" \
       --transcripts "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/raw/lectures/<sbobina-1>.md" \
       --out "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/<lezione-slug>-con-slide.md" \
       --assets-rel "assets/<deck-slug>" \
       --title "LEZIONE N" \
       --subject "MATERIA IN MAIUSCOLO" \
       --date "GG mese AAAA" \
       --docente "Nome Docente"
     ```
   - **Passaggio obbligatorio:** suddividi il testo allineato in blocchi da `~100-120` righe e fai eseguire in parallelo a subagenti leggeri (`Model: "flash"`) la **rilettura integrale frase per frase** di ogni blocco (con glossario della lezione), correggendo ogni errore fonetico di Whisper (anche su parole italiane esistenti ma insensate nel contesto), inserendo punteggiatura italiana completa, capoversi naturali e turni `- **Docente:**` / `- **Studente:**`, preservando al 100% intestazioni `## Slide N:` e `![Slide N](...)` e usando `[passaggio poco chiaro]` solo per brevi rumori davvero irrecuperabili.
   - Riassembla i blocchi controllando che il conteggio parole di ogni blocco resti tra `88%` e `108%` dell'originale, poi esegui `check_alignment.py` ed `export_docx.py` con QA tipografica sul `.docx`.

4. **Scrivi `wiki/aligned/<lezione-slug>-con-slide.md` (secondo il modello approvato dall'utente su Diritto Slide 1-12):**
   - Usa un'intestazione pulita stile dispensa universitaria (data, materia, numero lezione, docente), evitando nel `.docx` finale percorsi tecnici `raw/...` o righe di metadati `Trascrizione collegata (...)`.
   - Sotto ogni slide inserisci **solo l'immagine grafica originale della slide** (`![Slide N](assets/<deck-slug>/slide-NN.png)`) allineata al centro e ben leggibile, seguita direttamente dal testo parlato corrispondente, **senza ritrascrivere** il contenuto della slide in blocchi `> ...` e **senza timestamp** `[00:xx:xx]` dentro il testo di studio.
   - **Formattazione Word (`.docx` tramite `export_docx.py`):**
     - Corpo del testo in **Times New Roman 12 pt, interlinea 1,5, giustificato**.
     - **Sottolineatura** al posto del grassetto (`**termine**` viene reso sottolineato e mai in grassetto).
     - **Citazioni e titoli di opere** in **corpo normale (mai corsivo)** tra **virgolette tipografiche Word (`“...”`)**, con apostrofi (`’`) e accenti tipografici Word (`È`).
     - **Titolo della slide** subito sopra l'immagine in **Times New Roman 13 pt, NON bold, allineato al centro**, e immagine slide centrata con larghezza ampliata (margini laterali 1,5 cm).
   - Dai alla sezione il titolo fedele della slide stessa (`## Slide N: <Titolo slide>`).
   - Usa etichette brevi in MAIUSCOLO per i momenti d'aula (`SCAMBIO CON STUDENTI:`, `PRESENTAZIONE DOCENTE:`, `PROGRAMMA E TESTI:`, `DOMANDE:`), battute tra virgolette `“...”` ed elenchi puntati puliti per liste di argomenti o criteri.
   - Non tagliare né riassumere intermezzi o spiegazioni: conserva tutto il parlato in ordine cronologico sotto la slide corrispondente.
   - Usa questo schema:
     ```markdown
     ---
     type: source
     created: YYYY-MM-DD
     updated: YYYY-MM-DD
     modules:
       - <modulo-ied>
     sources:
       - raw/assets/<deck-slug>.pdf
       - raw/lectures/<sbobina-1>.md
     tags:
       - slide-allineate
     ---

     # <DATA>
     # <MATERIA IN MAIUSCOLO>
     # <NUMERO LEZIONE>

     <Nome Docente>

     ---

     ## Slide 1: <Titolo fedele della slide>

     ![Slide 1](assets/<deck-slug>/slide-01.png)

     <Testo della lezione corrispondente a questa slide, senza timestamp né etichette tecniche>
     ```
   - Inserisci eventuali `### Digressione d'aula fuori dalle slide` solo se il discorso esce a lungo dal deck.

5. **Verifica automatica obbligatoria (`check_alignment.py`):**
   - Esegui il controllo deterministico prima di consegnare:
     ```bash
     /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python \
       /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.agents/skills/wiki-slide-align/scripts/check_alignment.py \
       --slides-json "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/assets/<deck-slug>/slides-manifest.json" \
       --transcripts "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/raw/lectures/<sbobina-1>.md" \
       --aligned "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/<lezione-slug>-con-slide.md"
     ```
   - Correggi subito eventuali slide mancanti, percentuali di parole inferiori al `92%` o eventuali lineette `—` / `--` segnalate dallo script, e ripeti la verifica fino a `STATO: VERIFICA SUPERATA`.

6. **Esportazione `.docx` (se richiesta) e aggiornamento `wiki/index.md` + `wiki/log.md`:**
   - Se l'utente desidera anche il file Word pronto da aprire o copiare sulla Scrivania:
     ```bash
     /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python \
       /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.agents/skills/wiki-slide-align/scripts/export_docx.py \
       "/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/wiki/aligned/<lezione-slug>-con-slide.md"
     ```
   - Aggiungi una riga per il file generato in `wiki/index.md` e registra l'operazione in fondo a `wiki/log.md` (`## [YYYY-MM-DD] align | <Titolo>`).
