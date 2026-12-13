# IED Marketing — Second Brain (Modello LLM Wiki di Andrej Karpathy)

> **App Web / PWA «Mémoire de l’IED» (accesso riservato cifrato AES-256):** https://mkoch-lab.github.io/ied-marketing-brain/
>
> App mobile e desktop nata da questo Second Brain a `0` token LLM a runtime, con calendario IED sincronizzato via Cineca, presenze, sbobinature, libri con doppia spunta (comprato/schematizzato), consegne, sezione Mémoire con archivio traguardi (consegne con esito Bene/Medio/Male, sbobine finite, libri schematizzati e compiti) e piano di studio giorno per giorno.
>
> **App Web / PWA «pz · Archivio I Dimenticati» (Project Work Salute Mentale · accesso riservato con password di gruppo):** https://mkoch-lab.github.io/ied-marketing-brain/pz/
>
> Archivio storico e giuridico del Project Work di gruppo con linea del tempo comparata dal 1973 a oggi (*La Legge sulla carta* vs *La Realtà dei corpi*), 16 snodi normativi con articoli originali e fonti ufficiali (Normattiva, Gazzetta Ufficiale, Corte Costituzionale, CNB), collage fotografici d'archivio, schede matricola per i casi privi di immagine pubblica, sezione appunti e condivisione tra il gruppo di lavoro.

Questo workspace è un **Second Brain** costruito secondo l'architettura **LLM Wiki** teorizzata da Andrej Karpathy, progettato per accompagnarti durante tutto il Master in Marketing allo IED.

## L'idea di fondo

Invece di accumulare cartelle di PDF e appunti scollegati (che finisci per non rileggere più o su cui fai ricerche ripetitive), il sistema separa nettamente tre livelli:

1. **`raw/` (Fonti Grezze — Immutabile):** qui butti dentro appunti presi al volo a lezione, sbobinature, slide esportate, articoli, case study e brief aziendali. Tu non devi organizzarli a mano, e l'AI non li modifica mai.
2. **`wiki/` (La tua Knowledge Base — Gestita dall'AI):** l'AI legge ciò che hai messo in `raw/` e lo **compila** una volta per tutte in pagine Markdown interconnesse (`concepts/`, `frameworks/`, `case-studies/`, `entities/`, `modules/`, `sources/`), mantenendo aggiornati `wiki/index.md` e `wiki/log.md`.
3. **`AGENTS.md` + `.agents/skills/` (Lo Schema):** le regole con cui l'AI mantiene pulito, coerente e navigabile il tuo archivio.

> *"Obsidian è l'IDE; l'LLM è il programmatore; la wiki è il codebase."*

---

## Come usarlo ogni giorno (Workflow)

### Setup iniziale consigliato
1. **In Antigravity:** imposta questa cartella (`/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain`) come **Workspace attivo**.
2. **In Obsidian (opzionale ma consigliatissimo):** apri questa stessa cartella come Vault (*Open folder as vault*) per navigare note, backlink e Graph View.

---

### 1. Dopo una lezione o una lettura -> `TRANSCRIBE` & `INGEST`
1. Salva i materiali grezzi nella sottocartella giusta di `raw/`:
   - `raw/audio/` -> registrazioni audio originali (es. `.m4a` da Memo Vocali)
   - `raw/lectures/` -> appunti grezzi, trascrizioni generate in locale, export slide
   - `raw/readings/` -> articoli, report, paper, appunti da libri/podcast
   - `raw/briefs/` -> brief di project work e workshop IED
   - `raw/assets/` -> immagini, grafici, screenshot di slide
2. Chiedi all'agente qui in chat:
   - Se hai un audio in `raw/audio/`: *"Trascrivi l'audio `raw/audio/...`, correggilo con humanizer e fai l'ingest nella wiki."* (usa `scripts/transcribe.py` + `mlx-whisper` su Apple Silicon, poi corregge termini tecnici e applica la skill `humanizer` prima dell'ingest).
   - Se hai già appunti/slide in `raw/lectures/`: *"Ho messo gli appunti della lezione di oggi in `raw/lectures/...`: fai l'ingest nella wiki."*
   - L'agente creerà la scheda fonte, aggiornerà concetti, framework, casi studio e moduli collegati, e registrerà tutto in `wiki/index.md` e `wiki/log.md`.

### 2. Quando studi, prepari un esame o lavori a un brief -> `QUERY`
Chiedi all'agente domande trasversali:
- *"Sulla base della mia wiki, quali framework di positioning abbiamo visto finora e con quali case study si collegano?"*
- *"Preparami una sintesi per il brief X combinando i concetti di Consumer Behavior e Brand Strategy presenti nella wiki, e salvala in `wiki/queries/`."*

### 3. Ogni 1-2 settimane -> `LINT`
Chiedi all'agente una manutenzione periodica:
- *"Fai un lint della wiki: controlla se ci sono file in `raw/` non ancora ingeriti, pagine orfane, link rotti o concetti duplicati."*

---

## Struttura delle cartelle

```text
ied-marketing-brain/
├── AGENTS.md                 # Schema operativo (Livello 3)
├── CLAUDE.md                 # Riferimento allo schema per altri agent CLI
├── README.md                 # Questa guida
├── raw/                      # Livello 1: input grezzi immutabili
│   ├── lectures/
│   ├── readings/
│   ├── briefs/
│   └── assets/
└── wiki/                     # Livello 2: conoscenza compilata dall'AI
    ├── index.md              # Indice maestro con sintesi a una riga
    ├── log.md                # Storico cronologico append-only
    ├── overview.md           # Mappa evolutiva del Master
    ├── modules/              # Hub per aree/materie del Master IED
    ├── sources/              # Schede di sintesi per ogni fonte in raw/
    ├── concepts/             # Concetti teorici di marketing
    ├── frameworks/           # Modelli e matrici operative
    ├── case-studies/         # Campagne, brand case e benchmark
    ├── entities/             # Brand, agenzie, docenti, autori, tool
    ├── queries/              # Sintesi salvate da domande complesse
    └── _templates/           # Template standard delle note
```
