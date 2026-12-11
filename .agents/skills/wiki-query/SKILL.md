---
name: wiki-query
description: >-
  Interroga la wiki di marketing usando un approccio index-first (senza ricerca cieca su raw/)
  e opzionalmente salva la sintesi in wiki/queries/. Usa questa skill quando l'utente fa
  domande sui contenuti del Master IED, prepara esami, confronta framework o chiede supporto per un brief.
---

# Wiki Query (Interrogazione Index-First)

Rispondi a domande e produci sintesi strategiche navigando la conoscenza compilata in `wiki/`.

## Procedura

1. **Parti dall'indice (`wiki/index.md`) e da `wiki/overview.md`:**
   - Leggi `wiki/index.md` per individuare le 2–6 pagine più pertinenti tra `modules/`, `concepts/`, `frameworks/`, `case-studies/`, `entities/` e `queries/`.
   - *Evita* di scansionare `raw/` a tappeto: consulta `raw/` solo se serve verificare una citazione esatta o un dettaglio assente dalla wiki.
2. **Leggi le pagine selezionate** (e segui i `[[wikilink]]` più rilevanti per il contesto).
3. **Costruisci la risposta:**
   - Cita esplicitamente le pagine della wiki usate con WikiLinks `[[cartella/slug]]` e le relative fonti `[[sources/...]]`.
   - Separa con chiarezza ciò che deriva dagli appunti/fonti del corso da eventuali spunti applicativi o ipotesi operative per il brief.
   - Se ci sono lacune nella wiki rispetto alla domanda, segnalalo esplicitamente.
   - Se salvi la sintesi in `wiki/queries/`, applica le regole di `.agents/skills/humanizer/SKILL.md` (modalità Embedded) per eliminare giri di parole o stile artificiale.
4. **Salvataggio opzionale (Compounding Knowledge):**
   - Se la risposta è una sintesi di alto valore riutilizzabile (es. confronto tra modelli, checklist per un brief, guida d'esame), salva o proponi di salvare il risultato in `wiki/queries/<slug>.md` usando `wiki/_templates/query.md`.
   - Se salvi la query, aggiungila in `wiki/index.md` e registra `## [YYYY-MM-DD] query | <Titolo>` in `wiki/log.md`.

## Verifica Finale

- Assicurati che ogni affermazione attribuita al corso abbia un riferimento verificato nelle pagine lette.
