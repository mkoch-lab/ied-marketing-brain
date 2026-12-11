# Checklist Anti-AI (da Wikipedia: Signs of AI writing — adattamento italiano)

Riferimento: https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing (WikiProject AI Cleanup) e `blader/humanizer` (`SKILL.md`).
Applica questa checklist in aggiunta a `SKILL.md` ogni volta che correggi una trascrizione o scrivi/aggiorni testo in italiano nella wiki.

## 1. Enfasi eccessiva su importanza, eredità e trend generali
- **Evita:** *"momento cruciale/svolta storica"*, *"cambio di paradigma"*, *"impatto duraturo"*, *"lascito indelebile"*, *"nel panorama in continua evoluzione del marketing"*.
- **Regola:** riporta il fatto concreto o ciò che ha detto il docente/fonte senza gonfiarne la portata storica.

## 2. Notorietà gonfiata, tono promozionale e autorità generiche
- **Evita:** tono da comunicato stampa (*"azienda leader indiscussa"*, *"campagna rivoluzionaria e pluripremiata"*), liste di menzioni irrilevanti o appelli vaghi (*"gli esperti concordano"*, *"secondo alcuni analisti"*).
- **Regola:** nomina la fonte specifica (`[[sources/...]]`) o il dato reale; se manca, omettilo.

## 3. Pattern stilistici e strutturali tipici degli LLM
- **Parallelismi negativi:** *"Non è solo X, è Y"*, *"Non si tratta di A, bensì di B"*. Dì direttamente B (usa il contrasto solo se corregge un errore reale o se entrambi i termini portano informazione).
- **Regola del tre (triadi forzate):** evita terne simmetriche messe solo per ritmo (*"chiaro, efficace e scalabile"*).
- **Falsi intervalli (*False ranges*):** *"Da X a Y"* quando X e Y non rappresentano una vera scala continua (es. *"Dalla strategia di brand alle metriche giornaliere"* usato solo come effetto retorico).
- **Chiusure riassuntive automatiche:** taglia paragrafi finali che ripetono quanto già detto (*"In conclusione..."*, *"In definitiva..."*, *"Nel complesso..."*). Termina sull'ultimo fatto o concetto utile.
- **Frasi participiali o gerundi vuoti di commento:** *"...sottolineando l'importanza di..."*, *"...evidenziando come..."*, *"...a testimonianza del fatto che..."*.
- **Verbi e parole "AI" ricorrenti in italiano:** sostituisci *fungere da / rappresentare / costituire* con *essere/avere*; limita *approfondire, cruciale, fondamentale, scenario, catalizzatore, sbloccare, valorizzare, trasformativo* quando usati come riempitivo.

## 4. Punteggiatura e formattazione meccanica
- **Abuso di lineette (`—` o `--`):** sostituiscile con virgole, punti, due punti o parentesi.
- **Grassetti decorativi ovunque:** non mettere in grassetto ogni termine chiave o tutte le etichette iniziali degli elenchi puntati (`- **Etichetta:** ...`) se non serve davvero a orientare l'occhio.
- **Titoli ed emoji decorative:** usa titoli descrittivi in sentence case, senza emoji nei titoli né una frase di apertura che ripete il titolo stesso.

## 5. Residui di chat, meta-commenti e fonti non verificate
- **Residui conversazionali:** mai lasciare formule da chat (*"Certamente!"*, *"Ecco un riepilogo..."*, *"Spero che questo ti aiuti"*).
- **Meta-narrazione sul documento:** non scrivere come è stata costruita la nota se il lettore non ne ha bisogno (*"Questa sezione è stata compilata a partire da..."*).
- **Citazioni e numeri:** non inventare mai citazioni, date, KPI o URL. Se un dato non è presente nelle fonti in `raw/`, dichiarane l'assenza o taglia la frase.
