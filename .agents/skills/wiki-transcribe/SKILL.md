---
name: wiki-transcribe
description: >-
  Attiva obbligatoriamente questa skill (insieme a sbobina-token-saver, scrivere-da-umano e
  humanizer) ogni volta che l'utente scrive "mi trascrivi questo file" o chiede di trascrivere
  un audio (.m4a da Memo Vocali o altri formati). Usa mlx-whisper con Silero VAD, prompt
  dinamico dalle slide, clean_transcript.py a patch JSON per risparmiare token, fedeltà
  letterale integrale e passaggio a wiki-ingest.
---

# Wiki Transcribe + Token Saver (Trascrizione Integrale e Correzione)

Trascrive file audio in italiano con `mlx-whisper` su Apple Silicon + `Silero VAD`, riduce fino all'80-95% i token di revisione tramite `clean_transcript.py` (`rapidfuzz` + `pyspellchecker` + glossario IED + patch JSON mirate) e conserva il parlato integrale parola per parola in `raw/lectures/<slug>.md`.

## Procedura Ottimizzata

1. **Individua audio ed eventuali slide:**
   - Controlla i file in `raw/audio/` o i percorsi indicati dall'utente (anche Parte 1, Parte 2, ecc.).
   - Se esistono già le slide PDF/PPTX della lezione, estraile subito con `extract_slides.py` per ottenere `slides-manifest.json` da passare a Whisper.
2. **Esegui la trascrizione locale con Silero VAD (`mlx-whisper`):**
   - File singolo:
     `/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/scripts/transcribe.py "<percorso-audio>" --slides-json "<percorso-slides-manifest.json>"`
   - Più parti da unire:
     `/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/scripts/transcribe.py "<parte-1>" "<parte-2>" --merge "<Titolo Lezione>" --slides-json "<percorso-slides-manifest.json>"`
   - Audio molto disturbati: aggiungi `--accurate` (`whisper-large-v3`). Silero VAD e i paragrafi compatti sono attivi di default (`--no-vad` / `--no-compact` per disattivarli).
   - *Nota tecnica:* `mlx-whisper` richiede accesso alla GPU Metal di Apple Silicon (`BypassSandbox: true`).
3. **Pulizia deterministica e correzione chirurgica via JSON Patch (risparmio token):**
   - Esegui sempre la pulizia locale deterministica + estrazione righe sospette (a `0` token):
     `/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/scripts/clean_transcript.py "raw/lectures/<slug>.md" --slides-json "<percorso-slides-manifest.json>" --clean --extract-suspects "<scratch>/<slug>-suspects.json"`
   - Leggi `<slug>-suspects.json` (solo le righe con parole ignote/sospette invece di tutto il file), prepara un piccolo JSON patch `{"<riga>": "<riga corretta>"}` mantenendo **fedeltà letterale assoluta** al parlato ("meglio togliere dopo a mano che tagliare o parafrasare"), e applicalo con `--apply-patch`:
     `/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/scripts/clean_transcript.py "raw/lectures/<slug>.md" --apply-patch "<scratch>/<slug>-patch.json"`
   - Applica `scrivere-da-umano` e `humanizer` senza aggiungere formule AI, riassunti o lineette `—`.
4. **Passaggio successivo:**
   - Se l'utente ha chiesto di unire alle slide, esegui `wiki-slide-align` partendo da `preflight_align.py`.
   - Se ha chiesto l'aggiornamento della wiki, procedi con `wiki-ingest` su `raw/lectures/<slug>.md`.
