---
name: wiki-lint
description: >-
  Esegue un controllo qualità (health check) sulla wiki: individua file in raw/ non ancora
  ingeriti, pagine orfane non presenti in index.md, WikiLink rotti, contraddizioni e duplicati.
  Usa questa skill quando l'utente chiede di fare lint, pulire, verificare o ordinare il Second Brain.
---

# Wiki Lint (Manutenzione e Controllo Qualità)

Mantieni sana, coerente e priva di link rotti la knowledge base `wiki/`.

## Procedura

1. **Controllo copertura `raw/`:**
   - Elenca tutti i file in `raw/` (escluso `raw/README.md` e asset puramente visivi già referenziati) e verifica che abbiano una scheda corrispondente in `wiki/sources/` o una voce in `wiki/log.md`.
2. **Controllo indicizzazione (`wiki/index.md`):**
   - Elenca tutti i file `.md` in `wiki/` (esclusi `index.md`, `log.md`, `overview.md` e `wiki/_templates/`).
   - Segnala eventuali file presenti su disco ma assenti da `wiki/index.md`, e viceversa voci in `wiki/index.md` il cui file non esiste.
3. **Controllo WikiLink (`[[...]]`):**
   - Scansiona i `[[...]]` nelle pagine di `wiki/` e segnala link rotti (target inesistente) o ambigui.
4. **Controllo qualità semantica:**
   - Individua possibili duplicati (es. due pagine per lo stesso concetto/framework con slug diversi).
   - Segnala pagine orfane (zero link in entrata) o pagine contrassegnate con contraddizioni non ancora chiarite.
5. **Azioni correttive:**
   - Correggi automaticamente le incoerenze sicure (es. voci mancanti in `wiki/index.md`, date `updated`, piccoli fix di percorso nei link).
   - Per fusioni tra pagine o ingest di file mancanti in `raw/`, presenta prima un breve riepilogo e chiedi conferma o procedi se l'utente lo ha richiesto esplicitamente.
6. **Registra l'esito in `wiki/log.md`:**
   - Aggiungi `## [YYYY-MM-DD] lint | Controllo qualità wiki` con il riepilogo di problemi trovati e risolti.

## Verifica Finale

- Rilancia la verifica di coerenza tra `wiki/index.md` e i file effettivi in `wiki/` dopo le modifiche.
