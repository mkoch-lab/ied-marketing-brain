---
type: module
title: "Memoria Operativa e Riepilogo Decisioni di Micol"
lecturer: ""
created: 2026-12-12
updated: 2026-12-12
tags: [memoria-operativa, regole-utente, setup]
---

# Memoria Operativa e Riepilogo Decisioni di Micol

Questa nota raccoglie in forma compatta tutte le preferenze, le decisioni di progetto e i risultati delle ricerche maturati finora, così ogni finestra di dialogo del Second Brain ha subito il contesto completo senza trascinarsi centinaia di messaggi vecchi.

## 1. Regole fisse (Sbobinature, Stile e Word)

- **Gestione token e sessione:** ricorda sempre a Micol di lanciare `/compact` prima di iniziare una nuova sbobinatura; usa risposte brevi ed esegui le operazioni pesanti tramite gli script locali in `.venv`.
- **Modello e pipeline audio:** usa sempre `scripts/transcribe.py --accurate` (`mlx-community/whisper-large-v3-mlx`) con Silero VAD e `--slides-json` quando ci sono le slide. Non modificare, spostare o eliminare mai i file originali sul Desktop.
- **Fedeltà letterale al 100%:** non tagliare, saltare o riassumere nessuna frase del parlato ("meglio togliere io dopo"). Quando la sbobina è lunga, fai sempre la revisione integrale frase per frase in parallelo (`Model: "flash"` applicando `scrivere-da-umano` e `humanizer`), correggendo errori fonetici di Whisper, punteggiatura completa, accenti (`È`, `perché`, `cioè`) e formattando gli scambi d’aula con `- **Docente:**` / `- **Studente:**`. Usa `[passaggio poco chiaro]` solo per brusio di fondo davvero irrecuperabile.
- **Formattazione Word (`.docx`):** Times New Roman su tutto il documento; corpo `12 pt` giustificato con interlinea `1,5`; sottolineatura al posto del grassetto (`0` bold, `0` corsivi); citazioni tra virgolette tipografiche alte (`“...”`) e apostrofi curvi (`’`); zero lineette lunghe/medie/doppie (`—`, `–`, `--`) e zero backtick. Titolo materia a `20 pt` centrato con colore dedicato (`#E46C0A` arancione per Marketing, viola per Diritto, rosa per Metodologia, azzurro per Comunicazione) e nome docente centrato sotto. Titoli slide `13 pt` centrati non bold sopra immagini centrate e ingrandite.

## 2. Sbobinature e Slide già completate (`wiki/aligned/`)

- **Marketing Culturale (Alessandro Tartaglia):**
  - [[aligned/marketing-lezione-1-con-slide|Lezione 1]] (`.md` + `.docx`)
  - [[aligned/marketing-lezione-2-con-slide|Lezione 2]] (`.md` + `.docx`)
  - [[aligned/marketing-lezione-3-con-slide|Lezione 3 (11.XII.2026)]] ri-trascritta da zero con `--accurate` (`24/24` slide, `99,4%` copertura parole, QA Word superato)
- **Diritto dell’Informazione:** [[aligned/diritto-dellinformazione-lezione-1-con-slide|Lezione 1]] (`.md` + `.docx`, preservata la parte corretta personalmente da Micol)
- **Metodologia Progettuale:** [[aligned/metodologia-lezione-1-con-slide|Lezione 1]] completa più le due parti leggere [[aligned/metodologia-lezione-1-parte-1-con-slide|Parte 1]] e [[aligned/metodologia-lezione-1-parte-2-con-slide|Parte 2]]; Lezione 2 in attesa delle slide dalla docente.
- **Comunicazione Sociale:** [[aligned/comunicazione-sociale-lezione-2-con-slide|Lezione 2]] (`.md` + `.docx`)
- **Biblioteca IED:** [[aligned/biblioteca-trascrizione|Trascrizione Biblioteca]] (`.md` + `.docx`)

## 3. Project Work Salute Mentale e Risultati delle 13 Ricerche

- **Perimetro scelto dal gruppo:** dare vita a un nuovo soggetto (ONLUS/ETS, lobby, associazione o movimento, forma da definire dopo le autopsie) per tutelare i diritti delle persone ricoverate o ex ricoverate in SPDC e cliniche psichiatriche pubbliche o private, su sei assi ispirati al manifesto di Psichiatria Democratica: condizioni di vita nei reparti, consapevolezza e consenso terapeutico, contrasto a contenzione e costrizione, funzionamento reale dei CSM, riabilitazione sociale e lavorativa, cambio culturale nella società.
- **Tutte e 13 le autopsie salvate in `wiki/case-studies/`:**
  1. [[case-studies/autopsia-persone-in-mente-ets|Persone In Mente ETS]]
  2. [[case-studies/autopsia-adhd-italia-odv|ADHD Italia ODV]]
  3. [[case-studies/autopsia-psichiatria-democratica|Psichiatria Democratica]]
  4. [[case-studies/autopsia-fida-dca|FIDA DCA]]
  5. [[case-studies/autopsia-croce-rossa-italiana-sep|Croce Rossa Italiana (1520)]]
  6. [[case-studies/autopsia-unasam-odv|UNASAM ODV]]
  7. [[case-studies/autopsia-dipps-cefriel|DiPPs / Cefriel]]
  8. [[case-studies/autopsia-aipesp|AIPESP]]
  9. [[case-studies/autopsia-anpis|ANPIS]]
  10. [[case-studies/autopsia-progetto-itaca|Fondazione Progetto Itaca ETS]]
  11. [[case-studies/autopsia-job-stations|JOB Stations]]
  12. [[case-studies/autopsia-forum-salute-mentale|Forum Salute Mentale APS]]
  13. [[case-studies/autopsia-comip-italia|COMIP Italia APS]]
- **File Word pronti del Project Work (tutti salvati in `wiki/case-studies/`):**
  - `dossier-autopsia-13-organizzazioni.docx` (sintesi buchi di mercato su 6 assi + tutte e 13 le autopsie complete)
  - `tabella-riassuntiva-13-organizzazioni-indesign.docx` (tabella comparativa pronta per InDesign)
  - `discorso-esposizione-3-associazioni.docx` (discorso orale 10–15 minuti su ADHD Italia, Psichiatria Democratica e Croce Rossa 1520)
- **Prossime tappe (da Marketing Lezione 3):** contattare le realtà studiate con domande concrete e scomode; completare il primo libro del Banco dei Libri per la restituzione da 5 minuti e fare il sorteggio dall’Urna il **15 gennaio 2027**; prototipo funzionante `PW v1.0` per il **7 maggio**.
- **Hub collegati:** [[modules/project-work-tesi]], [[concepts/worlding-iperstizione-e-sympoiesis]], [[concepts/combinatoria-oulipo-e-propaganda-game]], [[concepts/versionamento-urna-e-banco-dei-libri]].

## 4. Sistema, Obsidian, GitHub e Finestre di Dialogo

- **Vault Obsidian:** `/Users/micol/.gemini/antigravity/scratch/ied-marketing-brain` con Graph View divisa per colore tra le 4 materie in `.obsidian/graph.json`.
- **GitHub:** repository pubblica `https://github.com/mkoch-lab/ied-marketing-brain` (non salvare né mostrare mai token personali nei file).
- **5 chat Antigravity fissate (`pinned`):**
  1. `1. Sbobinature e Slide IED` (`aeaa269c-2b19-4f99-96ab-b88ac83836b6`)
  2. `2. Ricerche Salute Mentale e Project Work` (`4ece0e2a-89a8-4e4e-ba6c-804f80a915d9`)
  3. `3. Studio, Schemi e 4 Materie IED` (`3f2d02cc-8667-4762-a0eb-962c4088d4ad`)
  4. `4. Libri del Corso e Banco dei Libri` (`822cf3b5-ecea-44fa-b262-9b058bf70118`)
  5. `5. Gestione Second Brain, Obsidian e GitHub` (`01c554a8-5052-4437-a942-4d1c98d860dd`)

## 5. Progetti Approvati (Roadmap)

- **Progetto 1 — App 1 «Mémoire de l’IED» (live v2.5 in `apps/studio-ied/`):** PWA leggera per iPhone 16 + Mac, `0` token a runtime (file pesanti solo sul Mac). Moduli: barra fissa a 6 funzioni (`Home`, `Orario`, `Sbobine`, `Libri`, `Consegne`, `Programma`) + tasti in alto `Pazze` (ottanio `#0f766e`), `Mappa`, `Piano` (al posto di Ripasso) e `Avvisi` + barra materie sticky; Home 2×3 cliccabile + banner `Pazze` + `5` priorità spuntabili (inclusa ricerca per Tartaglia *«Stare tra le soglie»*); calendario sincronizzato via feed ufficiale iCal Cineca (`129` lezioni dal `2026-11-23` al `2027-06-24`, viste `Prossime` / `Passate · Presenze` / `Tutte`, `100%` presenze fino al `12/12/2026`); sbobine cronologiche con titolo `Materia · Lezione N · Data` e sottotitolo argomento; `18` libri reali ordinati per materia (Marketing `5` obbligatori + `7` consigliati, Diritto `1` consigliato, Metodologia `3` consigliati, Piacere `2`; Comunicazione Sociale da definire lunedì/martedì) con 2 flag indipendenti (`Comprato` e `Schematizzato`); `4` consegne in italiano chiaro (*Insight 6 pubblicità* il `2026-12-17`, *Dal cyborg al postumano* e *Domande scomode e sorteggio dall’Urna* il `2027-01-15`, *Esame finale Marketing* il `2027-05-07`); sezione `Pazze` essenziale (*Contattare gli enti*); **Piano di studio** interattivo su `29` giorni (`2026-12-13` -> `2027-01-10`, ritmo `3` camminate ~1h + `3h` mattina + `3h` primo pomeriggio); programmi ufficiali PDF IED; notifiche silenziose attive solo su cambi reali o nuovi caricamenti Moodle.
- **Progetto 2 — Ricerca Atto Notarile ’73 & Archivio «I Dimenticati» (prossimo blocco):** da tenere rigorosamente separato dall’app di studio personale (archivio sul Mac + ricerca giornaliera alle 07:00 su 3–5 storie dal 1973 in poi, zero duplicati e fonti reali verificate) più schede sui firmatari dell’atto notarile del 1973 di Psichiatria Democratica.
