---
name: wiki-ingest
description: >-
  Compila nuove fonti grezze da raw/ nella knowledge base wiki/ secondo il pattern
  LLM Wiki di Andrej Karpathy. Usa questa skill quando l'utente aggiunge appunti di lezione,
  slide, articoli o brief in raw/ e chiede di ingerirli, riassumerli o integrarli nella wiki.
---

# Wiki Ingest (Compilazione Fonti)

Trasforma una o più fonti grezze in `raw/` in conoscenza strutturata e interconnessa dentro `wiki/`.

## Regole Preliminari

- **Non modificare, rinominare o cancellare mai** i file originali in `raw/` (in particolare `raw/audio/`, letture e brief).
- Leggi `AGENTS.md` (se non già letto) e `wiki/index.md` prima di creare nuove pagine, per evitare duplicati e riusare gli slug esistenti.
- Applica `.agents/skills/scrivere-da-umano/SKILL.md` e `.agents/skills/humanizer/SKILL.md` nella scrittura delle schede e delle pagine della `wiki/`, lasciando intatti frontmatter YAML, WikiLinks e dati fattuali.

## Procedura

1. **Identifica i file target:**
   - Controlla i file richiesti dall'utente in `raw/` (o confronta `raw/` con `wiki/log.md` se l'utente dice *"ingerisci i nuovi file"*).
   - Leggi integralmente la fonte grezza.
2. **Crea la scheda fonte (`wiki/sources/<slug>.md`):**
   - Usa la struttura di `wiki/_templates/source.md`.
   - Riassumi i punti chiave, i dati/quote rilevanti e annota i link alle pagine di concetto, framework, casi studio ed entità estratti.
3. **Aggiorna o crea le pagine di sintesi:**
   - **Concetti** -> `wiki/concepts/<slug>.md` (template `wiki/_templates/concept.md`)
   - **Framework e Modelli** -> `wiki/frameworks/<slug>.md` (template `wiki/_templates/framework.md`)
   - **Case Study** -> `wiki/case-studies/<slug>.md` (template `wiki/_templates/case-study.md`)
   - **Entità (Brand, Docenti, Agenzie, Autori, Tool)** -> `wiki/entities/<slug>.md` (template `wiki/_templates/entity.md`)
   - **Moduli IED** -> aggiorna l'hub pertinente in `wiki/modules/`.
   - *Nota sulle contraddizioni:* se la nuova fonte contraddice una pagina esistente, aggiungi o aggiorna la sezione `## Tensioni, Limiti e Contraddizioni` citando entrambe le fonti.
4. **Aggiorna indice e overview:**
   - Aggiungi ogni nuova pagina in `wiki/index.md` nella sezione corretta con una descrizione di una riga.
   - Se la fonte introduce un tema strategico trasversale al Master, aggiorna `wiki/overview.md`.
5. **Registra l'operazione in `wiki/log.md`:**
   - Aggiungi in fondo una voce nel formato:
     ```markdown
     ## [YYYY-MM-DD] ingest | <Titolo della fonte>
     - Raw: `raw/...`
     - Creati: `wiki/...`
     - Aggiornati: `wiki/...`
     ```

## Verifica Finale

- Verifica che ogni pagina appena creata compaia in `wiki/index.md`.
- Verifica che i WikiLink aggiunti (`[[cartella/slug]]`) puntino a file esistenti o chiaramente pianificati.
- Riporta all'utente un breve riepilogo delle pagine create/aggiornate e degli eventuali collegamenti emersi con lezioni precedenti.
