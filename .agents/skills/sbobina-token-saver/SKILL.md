---
name: sbobina-token-saver
description: >-
  Attiva sempre insieme a wiki-transcribe e wiki-slide-align quando l'utente chiede di
  sbobinare audio, pulire trascrizioni o abbinarle alle slide. Impone una pipeline
  deterministica locale (Silero VAD + Whisper con prompt slide + clean_transcript.py +
  preflight_align.py + export_docx.py) per ridurre dell'80-95% il consumo di token LLM ed
  evitare parole storpiate o tagli accidentali al parlato.
---

# Sbobina Token Saver (Pipeline Locale a Basso Consumo Token)

Questa skill sostituisce la rilettura e riscrittura integrale manuale di trascrizioni lunghe con passaggi deterministici eseguiti dai tool locali in `.venv`.

## Regole Anti-Spreco Obbligatorie

0. **Promemoria `/compact` prima di iniziare:**
   - Appena l'utente chiede di sbobinare o allineare una nuova lezione, ricordagli di lanciare `/compact` prima di iniziare per tenere la chat leggera e consumare meno token.
1. **Estrai le slide PRIMA di trascrivere (se disponibili):**
   - Se esistono le slide PDF/PPTX, esegui prima `extract_slides.py` per ottenere `slides-manifest.json`.
   - Passa `--slides-json "<percorso>/slides-manifest.json"` a `scripts/transcribe.py`: tutti i nomi propri, gli autori e i termini tecnici delle slide entrano automaticamente nel prompt iniziale di Whisper, tagliando alla radice le parole storpiate.
2. **Silero VAD e output compatto attivi di default:**
   - Lascia attivo Silero VAD in `scripts/transcribe.py` (niente `--no-vad`): rimuove i silenzi morti d'aula prima di `mlx-whisper` (evita loop sul rumore e dimezza i tempi).
   - Lascia attivo `--compact-paragraphs` (default): salva in `.md` paragrafi scorrevoli senza ripetere 1.000+ timestamp `**[00:xx:xx]**` nel testo, conservando tutti i timestamp nel JSON sidecar `raw/lectures/.segments/<slug>.segments.json`.
3. **Prima passata automatica + revisione integrale frase per frase con `flash` (`scrivere-da-umano` + `humanizer`):**
   - Esegui prima la pulizia deterministica a **zero token** con `ied_glossary.json` e `--slides-json`:
     ```bash
     /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/.venv/bin/python \
       /Users/micol/.gemini/antigravity/scratch/ied-marketing-brain/scripts/clean_transcript.py \
       "raw/lectures/<slug>.md" \
       --slides-json "wiki/aligned/assets/<deck-slug>/slides-manifest.json" \
       --clean
     ```
   - **NON fermarti mai alla sola lista `suspects.json`:** `clean_transcript.py` non rileva parole italiane reali ma sbagliate nel contesto (es. *"professione"* al posto di *"perfezione"*). Dopo `preflight_align.py`, suddividi il file in blocchi (`~100-120` righe) e fai rileggere ogni blocco integralmente frase per frase in parallelo a subagenti leggeri (`Model: "flash"`), applicando `scrivere-da-umano` e `humanizer`: italiano perfetto, punteggiatura completa, capoversi e turni `- **Docente:**`/`- **Studente:**`, **senza tagliare, saltare né riassumere nessuna frase detta** (copertura `88%-108%` per blocco).
4. **Pre-allineamento automatico alle slide (`preflight_align.py`):**
   - Non generare `wiki/aligned/<slug>-con-slide.md` scrivendo 50.000 caratteri a mano con `write_file`.
   - Esegui `.agents/skills/wiki-slide-align/scripts/preflight_align.py` (usa `rapidfuzz` + programmazione dinamica su `slides-manifest.json` in `0` token), poi usa `read_file` mirato (`StartLine`/`EndLine`) e `edit_file` **solo** sui confini di transizione segnalati a bassa confidenza.
5. **Verifica ed export Word deterministici:**
   - Controlla copertura parole (`>= 92%`) e zero lineette con `check_alignment.py`.
   - Genera il Word con `export_docx.py` (`0` token spesi in formattazione manuale).
6. **Delega blocchi ripetitivi a subagent leggeri:**
   - Se una lezione supera le `1.500` righe sospette o richiede revisione su più parti parallele, invoca subagent `Model: "flash"` invece di saturare il contesto principale.
