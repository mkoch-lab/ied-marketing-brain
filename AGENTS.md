# Schema del Second Brain — Master in Marketing (IED)

Questo repository implementa il pattern **LLM Wiki** teorizzato da Andrej Karpathy: invece di rileggere e ricostruire risposte da zero su file grezzi ad ogni domanda (RAG classico), l'agente AI **compila progressivamente** le fonti grezze in una wiki Markdown interconnessa, auto-manutenuta e cumulativa.

> *"Obsidian è l'IDE; l'LLM è il programmatore; la wiki è il codebase."*

---

## 0. Memoria Operativa di Micol (`wiki/contesto-micol.md`)

All'avvio di qualsiasi conversazione su questo Second Brain, leggi `wiki/contesto-micol.md` per avere subito tutte le preferenze personali di Micol (regole Word/Times New Roman, fedeltà letterale 100%, `--accurate`, promemoria `/compact`), lo stato delle lezioni già sbobinate, il riepilogo delle 13 ricerche sul Project Work e le 5 chat dedicate, senza dover rileggere vecchie conversazioni.

---

## 1. Architettura a 3 Livelli

1. **Livello 1 — `raw/` (Fonti Grezze, IMMUTABILE)**
   - Contiene tutto ciò che l'utente raccoglie durante il Master IED: registrazioni audio (`raw/audio/`), trascrizioni e appunti di lezione (`raw/lectures/`), articoli e paper (`raw/readings/`), brief aziendali (`raw/briefs/`), asset visivi (`raw/assets/`).
   - **Regola ferrea:** l'agente legge `raw/` liberamente ma **NON modifica, sposta o cancella mai** i file originali dentro `raw/`. È la *source of truth* immutabile. (Le trascrizioni generate da `scripts/transcribe.py` a partire da `raw/audio/` vengono salvate come nuovi file `.md` in `raw/lectures/`.)

2. **Livello 2 — `wiki/` (Knowledge Base, GESTITA DALL'LLM)**
   - Directory di file Markdown interconnessi di proprietà dell'agente.
   - L'agente crea pagine, aggiorna quelle esistenti quando arrivano nuove informazioni, segnala contraddizioni tra fonti/docenti, mantiene i collegamenti incrociati e aggiorna indice e log.
   - Sottocartelle di `wiki/`:
     - `wiki/index.md` — Indice maestro orientato ai contenuti (punto di ingresso per ogni ricerca).
     - `wiki/log.md` — Registro cronologico append-only di tutte le operazioni (`ingest`, `query`, `lint`).
     - `wiki/overview.md` — Sintesi evolutiva di alto livello dei temi portanti del Master.
     - `wiki/modules/` — Pagine hub per ogni area/materia del Master IED.
     - `wiki/sources/` — Una pagina di sintesi per ciascuna fonte grezza in `raw/`.
     - `wiki/concepts/` — Concetti teorici e principi di marketing (es. positioning, brand equity, customer journey).
     - `wiki/frameworks/` — Modelli operativi e matrici (es. STP, SWOT/TOWS, Jobs-to-be-Done, AARRR, Brand Key).
     - `wiki/case-studies/` — Analisi di campagne, brand case e benchmark discussi a lezione o nei brief.
     - `wiki/entities/` — Brand, agenzie, docenti, autori, piattaforme e tool di marketing.
     - `wiki/aligned/` : Documenti di studio che abbinano slide PDF e trascrizioni integrali (`wiki-slide-align`).
     - `wiki/queries/` — Risposte approfondite, confronti, schemi d'esame e analisi per brief salvate per riutilizzo futuro.
     - `wiki/_templates/` — Template standard per ogni tipologia di nota.

3. **Livello 3 — Schema (`AGENTS.md` + `.agents/skills/`)**
   - Definisce convenzioni, struttura e procedure operative (`ingest`, `query`, `lint`) eseguite dall'agente.

---

## 2. Convenzioni di Formato e Stile

- **Lingua e Stile (Scrivere come un umano):** Scrivi in **italiano** naturale, diretto e concreto, mantenendo la terminologia tecnica di marketing in inglese quando d'uso comune (es. *Brand Positioning*, *Tone of Voice*, *CAC*, *LTV*, *Awareness*, *Funnel*). Segui sempre `.agents/skills/scrivere-da-umano/SKILL.md` insieme a `.agents/skills/humanizer/SKILL.md` e `.agents/skills/humanizer/references/wikipedia-signs-it.md` in ogni operazione (risposte in chat, correzione trascrizioni, pagine della `wiki/`). Evita tutti i pattern di *Wikipedia:Signs of AI writing* (contrasti *"non è solo X, è Y"*, triadi forzate, falsi intervalli *"da X a Y"*, lineette `—`, enfasi gonfiate, parole AI ripetitive, grassetti decorativi, chiusure riassuntive automatiche, residui di chat e citazioni non verificate).
- **Nomi dei file:** `kebab-case` tutto minuscolo senza spazi né caratteri speciali (es. `wiki/frameworks/jobs-to-be-done.md`, `wiki/case-studies/nike-just-do-it.md`).
- **Link interni (WikiLinks):** Usa sempre WikiLinks in formato Obsidian `[[cartella/nome-file]]` oppure `[[cartella/nome-file|Testo leggibile]]` (es. `[[frameworks/stp-segmentation-targeting-positioning|STP]]`), così il grafo di Obsidian e la navigazione risultano sempre puliti.
- **Frontmatter YAML:** Ogni pagina in `wiki/` (esclusi `index.md`, `log.md`, `overview.md`) deve avere il frontmatter definito nei template in `wiki/_templates/`, includendo sempre:
  - `type`: `source | concept | framework | case-study | entity | module | query`
  - `created`: `YYYY-MM-DD`
  - `updated`: `YYYY-MM-DD`
  - `modules`: lista dei moduli IED collegati
  - `sources`: lista dei riferimenti ai file in `raw/` o `wiki/sources/`
  - `tags`: tag essenziali in minuscolo
- **Tracciabilità delle fonti:** Ogni affermazione rilevante o dato numerico nelle pagine di sintesi deve citare la fonte corrispondente (`[[sources/...]]` o percorso `raw/...`).
- **Gestione delle contraddizioni:** Se una nuova lezione o fonte contraddice una pagina esistente, **non sovrascrivere silenziosamente** la vecchia informazione. Aggiungi o aggiorna la sezione `## Tensioni, Limiti e Contraddizioni` spiegando entrambe le prospettive e le relative fonti.

---

## 3. Le Operazioni Principali

Quando l'utente chiede di eseguire una di queste operazioni (o implicitamente carica materiale o fa una domanda), usa la skill dedicata in `.agents/skills/`:

### 0. `TRANSCRIBE` (Trascrizione e correzione naturale di audio)
Trigger esplicito: *"mi trascrivi questo file"*, *"trascrivi questo audio"*, oppure richieste equivalenti su file in `raw/audio/` o percorsi esterni.
Attiva obbligatoriamente in sequenza queste skill:
1. `.agents/skills/wiki-transcribe/SKILL.md`: esegue la trascrizione locale con `scripts/transcribe.py` (`mlx-whisper`, output automatico in `kebab-case`, filtro anti-loop sul silenzio, supporto `--merge` per più parti e `--accurate` per audio complessi), lasciando intatto l'audio originale.
2. `.agents/skills/scrivere-da-umano/SKILL.md`, `.agents/skills/humanizer/SKILL.md` e `.agents/skills/humanizer/references/wikipedia-signs-it.md`: corregge errori di riconoscimento vocale, termini di marketing, nomi propri e punteggiatura mantenendo **tutto il parlato integrale** dall'inizio alla fine (senza riassumere o tagliare frasi, rimuovendo solo eventuali loop sul rumore), con stile naturale e senza formule da AI.
3. Salva la trascrizione integrale corretta in `raw/lectures/<slug>.md` (`kebab-case`) e chiedi (o procedi subito se richiesto) con `wiki-ingest`.

### 0-bis. `SLIDE-ALIGN` (Allineamento Slide PDF + Sbobina Integrale)
Trigger: *"unisci slide e trascrizione"*, *"associa le slide alla sbobinatura"*, *"metti il testo parlato sotto ogni slide"*.
Attiva `.agents/skills/wiki-slide-align/SKILL.md` (insieme a `scrivere-da-umano` e `humanizer`): estrae testo e anteprime PNG per ciascuna slide, abbina le porzioni integrali di trascrizione tramite corrispondenze semantiche e lessicali senza riassumere nulla, verifica la copertura completa e salva in `wiki/aligned/<slug>-con-slide.md` (con export opzionale `.docx`).

### A. `INGEST` (Compilazione di nuove fonti)
Trigger: *"ingerisci"*, *"processa questi appunti"*, *"ho aggiunto un file in raw"*, *"riassumi e integra questa lezione"*.
1. Leggi i nuovi file in `raw/` (e verifica in `wiki/log.md` cosa è già stato processato).
2. Crea la scheda fonte in `wiki/sources/<slug>.md` usando `wiki/_templates/source.md`.
3. Leggi `wiki/index.md` per individuare le pagine esistenti da aggiornare.
4. Estrai e aggiorna (o crea se assenti):
   - Concetti in `wiki/concepts/`
   - Modelli/metodologie in `wiki/frameworks/`
   - Casi aziendali in `wiki/case-studies/`
   - Brand, docenti, autori o tool in `wiki/entities/`
   - Hub di modulo in `wiki/modules/`
5. Aggiorna `wiki/index.md` con una riga sintetica per ogni nuova pagina creata.
6. Se emergono temi trasversali importanti per l'intero Master, aggiorna `wiki/overview.md`.
7. Aggiungi una voce in fondo a `wiki/log.md` con formato `## [YYYY-MM-DD] ingest | <Titolo>`.
8. **Chiedi o suggerisci** eventuali collegamenti mancanti o domande aperte all'utente solo se utile.

### B. `QUERY` (Interrogazione e sintesi)
Trigger: qualsiasi domanda sui contenuti del corso, preparazione esami, ricerca per project work / brief.
1. **Index-first:** Leggi prima `wiki/index.md` (e se serve `wiki/overview.md` o `wiki/modules/...`) per identificare le 2–6 pagine più pertinenti, invece di scansionare `raw/`.
2. Leggi le pagine individuate (consulta `raw/` solo per verificare citazioni letterali o dettagli non ancora compilati).
3. Formula la risposta citando le pagine con `[[...]]` e distinguendo chiaramente fatti da fonti vs. eventuali ipotesi strategiche.
4. Se la sintesi produce un artefatto di valore riutilizzabile (es. confronto tra framework, schema per un brief, guida per un esame), proponi o salva una nota in `wiki/queries/<slug>.md`, aggiornando `wiki/index.md` e `wiki/log.md`.

### C. `LINT` (Manutenzione e controllo qualità)
Trigger: *"fai un lint"*, *"controlla la wiki"*, *"pulisci e verifica i link"*.
1. Confronta `raw/` con `wiki/sources/` e `wiki/log.md` per individuare file grezzi non ancora ingeriti.
2. Verifica che ogni pagina in `wiki/` sia indicizzata in `wiki/index.md` (nessuna pagina orfana).
3. Controlla eventuali WikiLink `[[...]]` rotti o duplicati concettuali (es. due pagine sullo stesso framework con nomi diversi).
4. Segnala pagine con pochi collegamenti in entrata/uscita o contraddizioni non ancora risolte.
5. Applica le correzioni sicure (o proponi il piano se comporta fusioni importanti) e registra l'operazione in `wiki/log.md` (`## [YYYY-MM-DD] lint | <Riepilogo>`).

### D. `AUTOPSIA` (Scheda 02 · Analisi critica di organizzazioni)
Trigger: *"fai l’autopsia di ..."*, *"scheda 02 su ..."*, *"analizza questa organizzazione con i sei campi"*, oppure `/autopsia-organizzazioni`.
Attiva `.agents/skills/autopsia-organizzazioni/SKILL.md` (con `scrivere-da-umano` e `humanizer`): disseziona l’ente lungo i sei campi (**01 Soglia fisica e scala**, **02 Forma giuridica**, **03 Soldi e capitali reali [FOCUS]**, **04 Governance e fatica [FOCUS]**, **05 Voce e metaregole**, **06 Strumenti e rottura [FOCUS]**), vieta toni da dépliant, estrae 3-5 scintille materiali per l’Urna (Scheda 03), salva in `wiki/case-studies/autopsia-<slug>.md` e aggiorna `wiki/index.md` e `wiki/log.md`.
