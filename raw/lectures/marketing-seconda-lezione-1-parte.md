# Trascrizione integrale: Marketing seconda lezione 1 parte

- **File audio originale:** `/Users/micol/Desktop/Marketing seconda lezione 1 parte.m4a`
- **Data trascrizione:** 2026-12-04
- **Modello:** `mlx-community/whisper-large-v3-turbo` (`language=it`)

---

## `[00:00:00]` Apertura d'aula e introduzione a Google Antigravity

`[00:00:00 - 00:03:31]` *(Silenzio e rumore di fondo iniziale in aula)*

`[00:04:00]` **Docente:** Lo volete spegnere il condizionatore? Giusto? Io lo farei, magari non spegnerlo del tutto ma abbassare la temperatura, perché la finestra non è su. Comunque lo cerchiamo, se non c'è pazienza, poi magari vediamo.

Allora, questa cosa di **Antigravity** di Google, se volete, ve la faccio vedere al volo adesso prima di iniziare la lezione vera e propria, oppure dopo. Considerando che molti vostri compagni devono ancora finire la colazione o arrivare, non mi sembra un'idea escludente. Quindi, se siete d'accordo, vi mostro subito questa cosa rapida.

**Studenti:** Sì, sì, va bene, io non ho sentito l'inizio di cosa stavate parlando prima.

Ora vi faccio vedere tutto. Se andate su Google e cercate **Antigravity**, vi esce subito Google al primo link. Andate lì e lo scaricate.

**Studente:** E invece per chi ha già l'abbonamento a **ChatGPT**?

Per chi ha ChatGPT dovete scaricare **Codex**.

**Studente:** Ma per i macOS o gli altri sistemi ci sono varie versioni: scarichiamo direttamente **Antigravity IDE**?

Allora, **IDE** significa che è la versione di Antigravity che contiene al proprio interno anche un editor di testo pensato per chi scrive codice da umano. Secondo me adesso, per fare quello che voglio mostrarvi io, non vi serve l'IDE complesso: prendete l'Antigravity normale.

**Studente:** E la versione sarebbe **Apple Silicon**?

Sì, per il suo computer, che è un M3, sicuramente Apple Silicon.

## `[00:06:41]` Interfaccia di Antigravity: conversazioni, progetti, plugin e modelli

Una volta scaricato Antigravity, vi si presenta così, con una barra laterale dove potete raggruppare **progetti**, **conversazioni**, **plugin** e tutto il resto.

Che differenza c'è tra conversazioni e progetti? Le **conversazioni** sono come quelle che fate con un qualsiasi chatbot: interagite con l'AI senza una cartella o dei file agganciati, resta una chat isolata. I **progetti**, invece, sono conversazioni ancorate a cartelle locali con dentro file e documenti. Va da sé che una conversazione semplice è effimera e attinge a informazioni generiche che si precisano strada facendo, mentre un progetto, appoggiandosi a un'architettura di file e cartelle precisa, è situato nel vostro lavoro: il modello linguistico applicherà dentro la chat tutta una serie di accortezze collegate a quello che state costruendo. In pratica, per lavori complessi e di lungo periodo conviene sempre aprire un progetto; per chiedere al volo come fare una singola operazione basta una conversazione.

Poi ci sono i **plugin**: li agganciate ad Antigravity per collegarlo rapidamente ad altri software esterni. Potete collegare Google Docs, Calendar e gli strumenti Google, oppure **Notion**, Dropbox e servizi di varia natura. A che serve? Serve a costruire sistemi complessi in cui il vostro agente AI compie azioni che attraversano più programmi.

**Studente:** Quindi funziona in modo molto simile a certe chat con **Higgsfield** o con **Adobe**, dove mandi il prompt e ti genera direttamente il visual?

Esattamente la stessa cosa, e vale anche con **Claude** oltre che con Google; se volete poi vi mostro anche gli altri, ma il principio è identico.

Ora vediamo cosa c'è nell'input di testo quando aprite una nuova conversazione. Potete scrivere normalmente, usare la **chiocciola** (`@`) per menzionare oggetti (plugin, documenti, immagini) e usare lo **slash** (`/`) per invocare comandi. Se premete `/`, escono i comandi che il sistema conosce già, creati da voi o scaricati. I comandi servono a richiamare procedure formalizzate: è come se gli avessi insegnato passo per passo la ricetta del **riso, patate e cozze** creando il comando `/riso-patate-e-cozze`. Quando digito quello slash non devo rispiegargli nulla: sa già cosa deve fare, in che ordine e quali ingredienti servono. Sono ricette operative che trasformano cartelle, file e istruzioni seguendo un metodo fissato.

Qui sotto trovate **Select model**, con la lista dei modelli. I primi tre si usano in modo diretto (`neon, carbon, idrogeno [opzioni di modello a schermo]`), cioè parlate direttamente con un singolo modello. Se invece scegliete **Orchestrator**, vi fa scegliere un modello guida e il relativo livello di capacità di ragionamento. Usare l'orchestratore è molto diverso dal parlare con un modello solo, per due motivi. Primo, il modello guida coordina altri modelli specializzati al posto vostro come un direttore d'orchestra con la sua squadra, aiutandovi in genere a risparmiare token. Secondo, permette di far collaborare più modelli insieme: ogni modello ha i propri *bias*, esattamente come gli esseri umani, e far dialogare entità con *bias* diversi aiuta a compensare reciprocamente i punti ciechi.

**Studente:** Scusi professore, ma se clicco su "+" perché mi esce *"Claude and GPT Models"*? Significa che posso collegare anche GPT qui dentro, non solo su Codex?

Sì, c'è la possibilità di collegarlo. Poi vedete sotto anche **Opus** e **Sonnet** di **Claude**: dentro il pacchetto di Google Antigravity trovate inclusa anche una quota dei modelli principali di Claude. È utilissimo perché potete far controllare e correggere a un modello diverso il lavoro prodotto dal primo, così emergono difetti che il modello autore da solo non avrebbe notato.

In basso avete poi la barra di utilizzo (**usage**), dove vedete quanta quota settimanale resta sul vostro abbonamento (oggi è venerdì, siamo a fine settimana e ho circa il 40% settimanale residuo, ma quasi il 100% sulla finestra delle cinque ore), il microfono per dettare comandi vocali e i livelli di autorizzazione: con **Request Review** vi chiede conferma umana prima di ogni azione, con **Default** la chiede quando serve, con **Auto** procede più liberamente, con **Turbo** vi interpella solo se ha dubbi seri. In alto avete il motore di ricerca interno, il pulsante **This Computer** per controllare Antigravity da remoto su un altro computer connesso e l'indicatore **No Project**, che vi permette in qualunque momento di agganciare una chat già avviata a una cartella trasformandola in progetto. Fine del giro panoramico.

## `[00:16:33]` Skill, meta-prompting, `RULES.md` e `AGENTS.md`

**Studente:** Ma da dove si scaricano queste azioni?

Le azioni, le *skill*, i tool e tutto ciò che invocate con `/` si possono scaricare da **GitHub**: segui chi pubblica risorse valide, ti salvi il link e fai installare il pacchetto direttamente all'agente, oppure gli chiedi di cercare in rete *skill* adatte a un certo lavoro e scegli quale installare tra quelle che trova.

Facciamo subito una prova pratica dal vivo: voglio insegnargli a fare ricerche web fatte bene al posto mio. Invece di scrivere io il prompt perfetto, perché come essere umano arrivo fino a un certo punto nel parlare il linguaggio macchina, gli chiedo di scriversi da solo il proprio prompt a partire dalla mia intenzione. Quindi gli dico: *"Vorrei che scrivessi un prompt per te stesso affinché tu possa da qui in poi fare ricerche web usando skill appropriate e utili che puoi cercare e installare"*.

Poi aggiungo due parole chiave: **`ultrathink`** e **`workflowz`** (`Workflow con la Z finale [comando multi-agente]`).

**Studente:** Cosa vuole dire `ultrathink`? E io per esempio a volte uso `Godmode`.

Sì, come `Godmode` ci sono vari comandi tra virgolette non visibili nei menu che suggeriscono una postura al modello. **`ultrathink`** serve a dirgli "pensaci davvero bene". **`workflowz`** serve ad attivare più agenti in parallelo distribuendo il lavoro.

**Studente:** Ma il perimetro della ricerca su cosa lo impostiamo?

Su quello che stavate affrontando poco fa: ricerche in ambito di **leggi, norme, link europei e leggi nazionali**. E queste parole come `ultrathink` o `workflowz`, chiede uno studente, valgono ovunque? Sì, i principali sistemi le riconoscono.

Guardate cosa sta facendo adesso mentre elabora: sta leggendo le mie *skill* già installate e sta leggendo **`RULES.md`**, un mio file di regole che definisce l'impostazione progettuale generale. Quando configurate il vostro agente, dovete distinguere tra due file: le regole generali che valgono sempre in ogni contesto le salvate in **`RULES.md`**; le regole specifiche di una singola cartella di lavoro vanno invece in **`AGENTS.md`**, direttamente dentro quella cartella di progetto.

Vediamo cosa ha scritto per sé stesso: nome *Ricerca normativa web*, descrizione di workflow rigoroso per verifica di vigenza e mappatura di leggi nazionali, regolamenti e direttive UE. Qui imposta il proprio gioco di ruolo: si definisce ricercatore normativo senior specializzato in diritto dell'Unione Europea e ordinamento italiano, con l'obiettivo non di riassumere a memoria ma di verificare su fonti primarie vigenti alla data odierna, a zero allucinazioni e citazioni inventate. Definisce anche l'ordine di priorità degli strumenti: prima database giuridici, poi *deep search extraction*, poi *sub-agent browser* per aprire portali dinamici che bloccano i bot normali, così usa vie alternative legittime per leggere comunque le fonti ufficiali. Alla fine propone tre plugin utili dal marketplace. Gli dico di procedere e impostare tutto lui.

## `[00:24:03]` Il concetto di Harness e l'installazione dei plugin normativi

**Studente:** Scusi, se ho capito bene la logica, visto che per me questo è quasi aramaico: noi stiamo inserendo dentro all'AI un codice che le dà una skill in più per fare la nostra ricerca?

No, fermati un attimo, mi piacerebbe avere una lavagna ma proviamo a voce. Un LLM preso da solo non lo riesci a usare direttamente come vorresti, ha bisogno di un programma attorno che si chiama **`harness`**, cioè l'imbracatura. Antigravity, Codex, Claude Code sono *harness* che rendono l'LLM utilizzabile dall'umano. Quello che stiamo facendo qui non è modificare l'LLM in sé, ma modificare la sua *harness*, cioè la sua imbracatura, dotandola di protocolli, *skill* e tool così che la prossima volta che le chiederai una ricerca legislativa non dovrà improvvisare metodo e fonti da zero, ma eseguirà il protocollo già pronto.

Vediamo il risultato: l'agente conferma di aver creato e installato globalmente la skill `ricerca normativa web`, con relativo protocollo e scheda tecnica, attivabile su richiesta da Antigravity. Chiede poi di cliccare per autorizzare tre plugin dal marketplace: il primo è **Legal Data Hunter**, poi abbiamo connettori per ricerca web avanzata, estrazione integrale di testi e PDF su domini istituzionali come **EUR-Lex** e **Normattiva**, oltre a **Tavily** con metodologie condivise per l'analisi giuridica.

`[00:26:50 - 00:30:17]` *(Operazioni di autorizzazione e copia dei codici di login dei tre plugin in aula; il docente commenta scherzando sulle scritte microscopiche a schermo: "Ma perché fanno tutto così piccolo, io sono cecato... copiamo negli appunti... dai che abbiamo finito, ottimo plugin, fatto")*

## `[00:30:18]` Test dal vivo sul progetto Neurodivergenza e spiegazione degli MCP

Adesso l'agente ha tutto quello che gli serve. Proviamo subito a fargli eseguire la ricerca su cui stava lavorando la vostra compagna e vediamo come se la cava.

Scrivo il prompt dentro la cartella del progetto: *"Vorrei una ricerca sulle norme che regolano... (non posso scrivere manicomio, quindi scrivo gli istituti psichiatrici) pubblici e privati in relazione a condizioni di neurodivergenza, non autosufficienza e correlati. Questa ricerca serve per farsi un'idea del quadro di norme e possibilità per un'organizzazione culturale e sociale che opera nel campo della neurodivergenza."*

Mentre lavora, guardate che cosa sta usando: un **MCP**, cioè un **MCP server**. Sapete che cos'è un MCP? È lo strumento, o meglio la "porta", che consente a un LLM di entrare in software progettati per gli esseri umani e manovrarli. Se domani volete dire all'agente di aprire Illustrator per impostarvi una scheda grafica, il programma di grafica deve esporre un MCP.

**Studente:** E se io volessi collegarlo con **Blender**, come si collega?

Sempre tramite MCP: chiedi direttamente ad Antigravity *"scriviti il prompt per permettermi di usare Blender tramite MCP"* e ti guida lui. Già oggi diversi software lo supportano e probabilmente entro il 2027 quasi qualunque software nato per umani diventerà utilizzabile dagli agenti AI. Se nel frattempo siete curiosi di controllare che non sia fermo e cosa stia facendo passo per passo, aprite la freccina dei dettagli sotto il messaggio per vedere ogni operazione in corso.

## `[00:35:22]` Apertura del registro su Campus IED e breve prova di interfaccia

`[00:35:22 - 00:42:27]` *(Mentre la ricerca normativa gira in background, il docente apre il portale **S3 / Docente IED / Campus IED** per registrare la lezione di oggi)*

Intanto che l'agente finisce, vado sul registro delle lezioni di Campus IED per creare l'appuntamento di oggi e prendere le presenze, altrimenti non posso registrarvi. Facciamo insieme un piccolo esercizio critico di interfaccia mentre compilo i campi: guardate che interfaccia terribile.

Impostiamo: Lezione 1, orario di inizio 8:30, fine alle 16:00 (sono sette ore e mezza, quindi 7.5), modulo *Sostenibilità nelle organizzazioni culturali*. Vedete? Il campo data non è nemmeno precompilato in automatico, devo inserirlo a mano. Salviamo e poi apriamo la rilevazione delle presenze: guardate questo tastino minuscolo che non sembra nemmeno un bottone, è criminale come usabilità. Andiamo sull'elenco degli iscritti, filtro applicato, menu a tendina "seleziona tutti" e "aggiungi presenti". Ecco fatto, ci siete tutti? Segnati e verificati. E intanto vediamo che siamo qui alla Città delle Donne (`[passaggio breve in aula tra 00:41:00 e 00:42:25]`).

## `[00:42:28]` Risultati della ricerca normativa su psichiatria, neurodivergenza ed ETS

Nel frattempo ha finito la ricerca. Guardiamo cos'ha tirato fuori:

Il tema è regolato da quattro pilastri normativi distinti (salute mentale e psichiatria, disabilità e neurodivergenza, non autosufficienza, Terzo Settore) che tra il 2025 e il 2026 stanno attraversando la trasformazione più profonda degli ultimi venticinque anni:

1. **Riforma della disabilità al traguardo nazionale (1° gennaio 2027):** dopo la proroga di un anno e l'estensione della sperimentazione ad altre 40 province, con il decreto legislativo del 3 maggio 2024 si supera il modello puramente medico introducendo il **progetto di vita individuale personalizzato e partecipato** e il **budget di progetto**, aprendo spazi inediti di collaborazione per gli Enti del Terzo Settore. Questo vi riguarda molto da vicino.
2. **Salute mentale rifinanziata e riforma del TSO** da parte della Corte costituzionale.
3. **Non autosufficienza:** reso operativo il Piano nazionale per la non autosufficienza 2025–2027, distinguendo i percorsi per la disabilità grave/gravissima e la vita indipendente dalle misure per gli anziani non autosufficienti.
4. **Nuovo regime fiscale degli ETS** operativo dal 1° gennaio 2026 dopo la *comfort letter* della Commissione europea del marzo 2025 e il decreto legge di dicembre 2025: è entrato in vigore il Titolo X del Codice del Terzo Settore con la fine della qualifica Onlus, mentre la riforma IVA verso gli associati è stata prorogata al 2036 (quindi per circa dieci anni resta lo sgravio/esenzione attuale).

**Studentessa:** Professore, non ce li può mandare poi in copia e incolla con una bella mail? Magari in Word, così ci possiamo lavorare sopra invece che in PDF?

Sì, gli chiedo subito di salvare il tutto in un file modificabile e poi ve lo invio, indicandomi dove spedirvelo. Ha prodotto anche tutta la tabella di dettaglio sui vincoli operativi per istituti psichiatrici pubblici e privati, rete pubblica, tutela garantista sul TSO, strutture sociosanitarie private e neurodivergenza. Direi che ha fatto davvero un ottimo lavoro.

## `[00:46:19]` Autopsia delle organizzazioni e la Tectologia di Aleksandr Bogdanov

Torniamo ora al cuore della nostra lezione di oggi. Oggi non guardiamo le organizzazioni dalla loro facciata esterna: non parliamo di loghi, di *tone of voice* o di quali messaggi diffondono sui social. Proviamo invece a fare una sorta di **autopsia delle organizzazioni**, per discutere insieme di come reggono i corpi delle persone, la cassa comune, gli spazi comuni e i traumi collettivi.

Nove volte su dieci, quando clienti o associazioni chiamano noi di **Scuola Open Source** (ma succede uguale alle agenzie) dicendo "abbiamo un problema di branding o di comunicazione", scopriamo che quello che scambiano per un problema comunicativo è in realtà un **problema organizzativo**. La loro difficoltà nel comunicare nasce spesso non da una grafica sbagliata, o non solo da quella, ma da una carenza di organizzazione interna che impedisce ai flussi comunicativi di scorrere. Perché anche un'organizzazione è fatta di processi.

Ogni progetto culturale è anzitutto **composizione materiale di forze eterogenee**: prima ancora del messaggio verso l'esterno viene la tenuta dei legami umani rispetto all'ambiente circostante. Una collettività che si riunisce per un obiettivo comune funziona solo se si prende cura delle diverse sensibilità che la compongono, sia a livello individuale sia tra sottogruppi nelle realtà più grandi. Ognuno arriva infatti con un proprio bagaglio culturale, sociale ed economico: ogni progetto culturale è quindi un *patchwork* di differenze. La capacità di tenere insieme queste differenze, facendo sì che persino dallo stridere dei punti di vista e dal conflitto scaturisca un'elaborazione utile, è esattamente ciò che consente a un'organizzazione di sopravvivere a sé stessa negli anni.

Questi concetti, ovvero la **Tectologia delle organizzazioni** e la composizione materiale di parti eterogenee, li abbiamo ripresi da un pensatore straordinario che trovate anche nei testi in bibliografia: **Aleksandr Bogdanov**, vissuto tra il 1873 e il 1928. È una figura davvero singolare: era un medico, uno scrittore di scienza e fantascienza, ed è stato tra i fondatori dei bolscevichi, l'altra anima rispetto a **Lenin** prima che quest'ultimo prendesse la guida della rivoluzione. Trent'anni prima della nascita della cibernetica moderna, Bogdanov inventò la **Tectologia** (da *tektōn*, carpentiere, costruttore), ossia una vera e propria "scienza sociale dell'accrocco", che studia come mettere insieme parti eterogenee e difformi. Morì nel 1928 sperimentando su sé stesso una trasfusione di sangue reciproca con uno studente malato di malaria e tubercolosi: lo studente si salvò e lui morì. Vedeva persino gli organismi biologici come reti di scambio mutualistico. Questo aneddoto vi dà subito la misura di che tipo di persona fosse.

## `[00:51:43]` Le tre operazioni primarie: Congiunzione, Ingressione e Disingressione

Nella Tectologia di Bogdanov troviamo tre operazioni fondamentali attraverso cui le parti interagiscono:

1. **Congiunzione:** è il processo più diretto ed elementare. Due mondi diversi si toccano, entrano in contatto e si uniscono spontaneamente, come state facendo voi in queste settimane conoscendovi tra compagni arrivati da percorsi diversi e mettendo in comune esperienze.
2. **Ingressione:** l'avvicinamento tra due soggetti staccati viene reso possibile dalla mediazione di un elemento terzo che si mette in mezzo e fa da ponte o raccordo, cioè un dispositivo che attiva la condivisione. Qui nella slide vedete scritta la parola *tektologia delle organizzazioni* (`[il docente chiarisce l'ortografia della parola proiettata]`).
3. **Disingressione:** forze opposte che si neutralizzano a vicenda aprendo una crepa, un confine o una scissione. Mentre i primi due processi tendono a saldare e rendere organiche le differenze per fare sintesi, qui il conflitto produce separazione.

Capisco subito perché questo conta: fare tektologia delle organizzazioni non significa mettere dentro tutto alla rinfusa dicendo "stiamo tutti insieme che siamo di più", ma saper discernere tra ciò che è aggregabile e ciò che non lo è. Se fate entrare nella vostra organizzazione persone con scopi, desideri e visioni incompatibili senza costruire almeno una mediazione, cioè senza ingressione, alla lunga quel corpo estraneo non si collega al resto e genera infiammazione interna fino alla rottura.

**Studente:** Quando lavoriamo in un gruppo, possiamo quindi fare in modo di evitare la terza fase, la disingressione?

Dipende dall'obiettivo e dal contesto, perché nel design delle comunità non esiste un bene o un male assoluto. Se l'obiettivo è ampliare il campo d'azione e la tenuta collettiva, certamente le prime due modalità sono preferibili. Ma immaginate di essere un sottogruppo dentro un'organizzazione più grande che si è bloccata su una deriva che ritenete sbagliata: dove dialogo e mediazione non bastano più, la disingressione diventa uno strumento di conflitto positivo per aprire una crepa in cui far passare ciò che serve.

**Studente:** Quindi a volte è meglio che emerga con forza un'idea o una personalità netta piuttosto che forzare la pace?

Non è che il conflitto sia migliore della pace a prescindere: se ci sono margini per crescere insieme nella pace, è mille volte meglio la pace. Ma in situazioni bloccate, la **disingressione** produce una **polarizzazione** esplicita tra visioni diverse. A quel punto le parti devono per forza scontrarsi e confrontarsi, e la maggioranza non può più ignorare la minoranza sapendo che altrimenti quella minoranza se ne va e spacca il progetto. Davanti al rischio di rottura spesso emerge un minimo di ragionevolezza, anche se non è garantito e dipende sempre dalle persone in campo. Siamo dentro una scienza della complessità: non c'è mai un'unica formula facile.

## `[00:59:23]` Il punto più debole, l'ergonomia dei processi e il caso Arduino (Bari, 2016)

C'è un altro principio chiave della tektologia: **la tenuta di un'organizzazione non è la media delle sue parti**. Immaginate un'organizzazione con una visione politica fortissima, un'identità visiva curata ed eventi bellissimi, ma dove la gestione della cassa e l'apertura e chiusura della sede creano liti continue. Secondo voi dove si spezza quell'organizzazione?

**Studente:** Sulla questione dei soldi.

Non solo sui soldi: **si rompe sempre sul principale punto di fragilità, qualunque esso sia**. La tenuta complessiva coincide sempre con il suo anello più debole. Quindi la prima domanda da porsi quando studiate o progettate un'organizzazione è: qual è il punto debole del flusso? Nel libro Bogdanov usa l'immagine di uno squadrone di cavalleria: la velocità di marcia dell'intero squadrone non la decide il purosangue in testa, la decide il cavallo più zoppo o più vecchio in fondo. Tradotto nei progetti culturali di oggi: quanti festival con premi di design e curatela artistica impeccabile muoiono al secondo anno perché la cassa è gestita male o i turni sono massacranti, portando tutti al *burnout* fino a mandarsi a quel paese?

Bisogna quindi progettare processi **ergonomici**. Vi racconto un esempio concreto della nostra **Scuola Open Source**. Nel 2016 avevamo la nostra prima sede a Bari Vecchia, in un edificio concesso per un anno dal Politecnico, con macchinari accessibili 24 ore su 24. Il problema di apertura e chiusura delle sedi è classico: se le chiavi ce l'hanno solo in due, come fai a rendere davvero aperto a tutti uno spazio condiviso? Così, con trenta euro di tecnologia basata su **Arduino** (un piccolo microcontrollore), montammo un pannello di plexiglass dietro la porta a vetri con dei quadratini di rame capacitivi che leggevano il tocco del dito attraverso il vetro, un display LED, un lettore di badge **RFID** e due servomotori fissati sulla maniglia interna. Ogni studente aveva un badge: volevi usare la fresa o il taglio laser o studiare di notte? Passavi il badge, il display ti salutava ("Benvenuta Nora"), digitavi il tuo PIN sul vetro, i motori abbassavano la maniglia e un server registrava l'ora di entrata e di uscita. Così tutti avevano accesso reale ed erano responsabilizzati sullo spazio.

## `[01:04:27]` Cambio di guscio giuridico, crisi 2023–2024 e responsabilità emotiva

Passiamo a due passaggi critici nella vita delle organizzazioni: la **crescita** (quando il guscio ci sta stretto) e la **crisi** (il logorio silenzioso e l'evaporazione della passione).

Vi porto altri due episodi reali della Scuola Open Source perché insegnano principi generali. Siamo nati nel 2016 come **SRL** dopo aver vinto un bando da 50.000 euro, così da pagare meno tasse possibili sul premio e destinare più risorse alle attività. Dopo circa tre anni la comunità era cresciuta molto, ma la forma della SRL era diventata una gabbia: in una società di capitali, per far entrare un nuovo socio servono l'accordo di tutti i soci, il versamento di una quota stimata da perizia notarile, costi e tempi lunghi. Cercando una forma giuridica più agile e legata al fare insieme anziché al denaro, abbiamo trasformato la SRL in una **cooperativa di lavoro**: resta una società vera e propria, ma si fissa una quota simbolica e chiunque sia approvato dall'assemblea può entrare facilmente. È un dispositivo molto più poroso e accessibile.

Secondo esempio, ben più duro: la nostra **crisi del 2023–2024**, quando eravamo già cooperativa da anni. Durante alcuni lavori di ristrutturazione della sede abbiamo attraversato una vera **disingressione**: una delle realtà fondatrici e un gruppo di sei o sette persone arrivate da poco hanno aperto un fronte di conflitto durissimo, partendo da critiche che nel merito potevano anche essere legittime ma usandole come *casus belli* interno. L'organismo si è letteralmente spaccato e paralizzato per otto o nove mesi, perché nessuna delle due parti riusciva a mandare avanti il progetto da sola. Abbiamo allora cercato una mediazione, cioè la via del ponte: abbiamo chiamato come figura terza una nostra socia esterna alla disputa, una psicologa clinica che lavora anche con neurodivergenze e riconosciuta autorevole da entrambe le fazioni, chiedendole di mediare in assemblea. Non è bastato: quel confronto non ha prodotto sintesi e alla fine uno dei due gruppi si è allontanato mentre l'altro si è fatto carico di proseguire.

Questo dimostra una cosa naturale ma difficile da accettare: i legami possono evaporare, perché negli anni cambiano i desideri delle persone. Il guaio è che a volte non riusciamo a gestirlo con onestà. Se sei presidente di un ente e a un certo punto ti stanchi e vuoi andare via, magari ti vergogni ad ammetterlo perché contrasta con l'immagine che hai costruito di te stesso; così, invece di dire "ragazzi non ho più voglia, vi voglio bene, andate avanti voi", cominci a fare casini finché non sono gli altri a cacciarti. È una dinamica di "lasciare senza lasciare".

**Studente:** Non è un po' una mancanza di responsabilità emotiva?

Esatto: succede esattamente come nelle coppie e nelle relazioni affettive. A volte restiamo così attaccati all'immagine mentale di noi stessi che rifiutiamo di vedere che qualcosa è cambiato, e lo stesso vale per intere organizzazioni collettive che non riescono più a mettersi in discussione. Tutto cambia, e se cambiamo noi, figuriamoci le nostre idee e i nostri legami.

## `[01:12:26]` Da Bogdanov a Cybersyn (Cile, 1971), Sovranità Digitale, Mutualismo e GKN

Da Bogdanov passiamo a **Project Cybersyn**. Qualcuno di voi ne ha mai sentito parlare?

No? Allora ve lo racconto. Siamo in Cile nel **1971**, sotto il governo socialista di **Salvador Allende**, che di lì a poco verrà rovesciato con il golpe sostenuto dagli Stati Uniti e dalla **CIA** (`[cfr. intervento successivo del docente sulla CIA; nella prima frase l'audio sfuma sul nome]`, ne hanno tratto anche dei film interessanti). Quando Allende nazionalizza le industrie, gli Stati Uniti bloccano i grandi mainframe **IBM** che all'epoca rappresentavano un monopolio nel paese: il Cile resta improvvisamente senza computer.

Allora il giovane ministro **Fernando Flores** chiama il cibernetico britannico **Stafford Beer**. Nei magazzini statali scovano **500 vecchie telescriventi telex** accatastate e dimenticate, gli antenati dei fax e dei terminali di rete. Le rimettono in funzione, le collegano attraverso la rete telefonica in tutto il Cile e costruiscono un'infrastruttura di comunicazione proprietaria e sovrana.

**Studente:** Ma come le riconvertono in pratica? Le fanno dialogare tutte come una macchina da scrivere o un fax condiviso?

Sì, funzionavano su impulsi elettrici tramite linea telefonica collegando i diversi punti del paese quasi in tempo reale. Grazie a quell'"accrocco" (vedete come torna la tektologia di Bogdanov), quando le fazioni sostenute dalla CIA organizzano scioperi e blocchi per paralizzare il paese, il governo riesce a coordinare i pochissimi camion rimasti e rifornire comunque **Santiago** in tempo reale aggirando il blocco. Certo, poi il governo cadrà comunque con la forza, ma intanto l'infrastruttura aveva tenuto proprio perché avevano individuato subito qual era l'anello più critico su cui erano stati attaccati, la rete informativa, difendendola con mezzi di fortuna.

Qual è la morale attuale di questa storia? Provate a dirla voi.

**Studente:** Meglio non lasciare mai la gestione della propria vita in mano ad altri.

Esatto, ed è il cuore del tema della **sovranità digitale** sull'immateriale. Oggi ci vendono il "cloud", la nuvola, come se stesse nei cieli: in realtà sta nei server fisici di aziende americane o cinesi che, se domani decidono di staccare la spina o cambiare condizioni, spengono anche tutto quello che stiamo usando ora. In Europa non abbiamo ancora una vera infrastruttura digitale sovrana, stiamo provando a costruirla faticosamente.

Collegato a questo c'è il principio politico della **federazione mutualistica**: nodi il più possibile autonomi sul proprio territorio, collegati in una rete solidale (locale o transnazionale) che interviene secondo la legge dei vasi comunicanti solo quando uno dei nodi rischia il collasso materiale, condividendo risorse e pressione. Noi oggi usiamo il linguaggio delle reti perché abbiamo alle spalle cent'anni di studi sociali, internet e informatica; Bogdanov nel 1919 lo chiamava carpenteria o tektologia dell'accrocco, ma la logica per chi progetta organizzazioni culturali è identica.

**Studentessa:** Questa cosa mi ricorda una lezione di *Jacobin* a cui avevo partecipato con il **Collettivo di Fabbrica GKN**: raccontavano che all'inizio volevano riconvertirsi alla produzione di pannelli solari, ma poi si erano resi conto che avrebbero dovuto appoggiarsi a troppi fornitori esterni pronti a tirarsi indietro, risultando troppo dipendenti. Così sono passati alle *cargo bike*, proprio per non dipendere da nodi su cui non avevano controllo.

Hanno fatto esattamente quel tipo di ragionamento. Quando iniziate a guardare il mondo con gli occhiali del design, vedete subito che le fragilità dei sistemi sono ovunque: lì dove c'è un punto critico scoperto c'è il vostro terreno di lavoro progettuale.

## `[01:24:07]` Modello contro Paradigma: Determinismo, WordPress, Autore e Regista

Passiamo a un altro snodo concettuale: che differenza c'è tra **modello** e **paradigma**?

**Studenti:** Il modello è qualcosa a cui aspirare, uno schema in cui inserire cose, qualcosa da copiare?

Brava, tu sei arrivata subito al punto mentre gli altri erano distratti. Il **modello** è un'architettura chiusa pensata per essere copiata, replicata e diffusa sempre uguale, al massimo con piccole variazioni. Un franchising come **McDonald's** è un modello: ogni punto ripete esattamente lo stesso schema.

Il **paradigma**, invece, è aperto: non si copia meccanicamente, si interpreta. Prendete il lavoro fatto stamattina sulla skill di ricerca normativa: le abbiamo dato principi e priorità, ma ogni volta che agirà sul contesto interpreterà come applicarle. Lo stesso vale per un **CMS** (*Content Management System*) come **WordPress**: ti dà una struttura di massima (pannello di controllo e parte pubblica), ma poi tramite parametri e variazioni lo adatti alle tue esigenze specifiche.

**Studente:** Ma un paradigma ha comunque bisogno di un modello su cui reggersi, oppure no?

Può averlo oppure no, ed è una distinzione filosofica importante tra progettazione **deterministica** e **non deterministica**. Progettare in modo deterministico significa sapere a priori quale sia l'unica configurazione giusta (il modello chiuso). Progettare in modo non deterministico significa dare per scontato che non si possa prevedere tutto a priori, costruendo quindi dispositivi modulabili, tarabili e persino manomettibili.

Da qui nascono due figure opposte di progettista: il **designer autore**, che dice "so io cosa vi serve" e concepisce la creatività come un lampo che scende dall'alto a ungere pochi eletti; e il **designer regista**, che dice "vediamo cosa c'è sul campo e configuriamo insieme le variabili", vedendo la creatività come attività combinatoria alla portata di tutti (del falegname, del calzolaio, di chiunque), dove il proprio ruolo tecnico è mettere gli altri nelle condizioni di esprimere al meglio la loro.

## `[01:29:57]` Iperstruttura, ETS e Antifragilità (Nassim Taleb e Malcolm Gladwell)

Attenzione però al lato oscuro della crescita tektologica. Se spingiamo all'estremo la logica di aggregare sempre nuovi pezzi, arriviamo alla degenerazione dell'**iperstruttura**: difendere la sopravvivenza e l'espansione della struttura diventa più importante dello scopo, dei valori e dei desideri delle persone che l'avevano creata.

Vi faccio un esempio reale di un **ETS** di secondo livello (un'organizzazione di organizzazioni, circa 20 o 25 realtà tra singoli e gruppi) che gestisce un grande immobile pubblico diviso tra stanze operative dei soci e spazi comuni aperti al pubblico per eventi, con bar e quote di contribuzione governate da un'assemblea e da un direttivo eletto. Quando emergono problemi o disagi di una minoranza in assemblea, la maggioranza rischia facilmente di ignorarli in nome del "bene superiore" che l'ente continui a crescere e non si fermi.

**Studente:** Ma così non succede proprio quello che dicevi prima, cioè che la minoranza si stacca e se ne va?

Oppure resta dentro facendo un'opposizione ostinata che blocca le assemblee per mesi. Gli scenari dipendono dalle persone. Il risultato però è quasi sempre lo stesso: per pura autoconservazione, un luogo nato per l'accoglienza finisce per trasformarsi: l'isola diventa un porto, e il porto alla fine diventa una dogana. Pensare che le cose belle costruite debbano restare immobili per sempre è un principio conservatore e illusorio: tutto cambia, che lo vogliamo o no. Quindi o ci illudiamo prendendoci poi una botta in faccia quando cambia la realtà, oppure ci alleniamo a non affezionarci alle forme attuali e a progettare in modo **antifragile**.

Conoscete il concetto di **antifragilità**? Lo ha formulato **Nassim Taleb**, lo studioso noto anche per *Il Cigno Nero* (gli eventi improvvisi e catastrofici che ci travolgono) e appunto per *Antifragile. Prosperare nel disordine*. Ve lo spiego con un'immagine semplice: se soffio su una candela, la candela si spegne (fragile); se soffio su un incendio, l'incendio divampa (antifragile). È sempre fuoco, ma superata una certa soglia critica (quello che un altro autore, **Malcolm Gladwell**, chiama *punto critico*) cambia comportamento di fronte al disordine. Progettare in modo antifragile significa costruire dispositivi che in presenza di entropia e imprevisti funzionano persino meglio, anziché rompersi appena salta l'ordine previsto.

## `[01:37:42]` Ecologia progettuale contro bulimia progettuale

Chiudo prima della pausa con due avvertenze sui fallimenti organizzativi. La prima è quella appena vista: l'iperstruttura che divora la motivazione e lo scopo iniziale. La seconda è ciò che chiamo **bulimia progettuale**: aprire in continuazione nuovi tavoli, nuovi documenti e nuove chat senza mai chiuderne nessuna trasforma le reti in veri e propri **"cimiteri di messaggi"**. Se dieci persone collaborano su 300 chat sparse fra Telegram, Slack, WhatsApp, Facebook e Instagram, non stanno comunicando meglio: stanno producendo rumore continuo finché la gente silenzia tutto per esaurimento.

La risposta opposta è l'**ecologia progettuale**, ispirata alla legge del minimo che regola la crescita in natura: non inseguire ogni singolo vicolo cieco fino allo sfinimento dell'ultimo minuto, piuttosto pianificare tempi precisi (se avete dieci giorni, dedicate due giorni a esplorare alternative e otto a chiudere bene ciò che conta), non duplicare copie inutili dello stesso file, ordinare le fonti e soprattutto rispettare il **budget di attenzione** proprio e degli altri. Se interrompete di continuo una persona concentrata su altro, alla fine esplode ed è inevitabile.

`[01:40:53]` Qui ci fermiamo per la pausa di quindici o venti minuti e poi riprendiamo. Se avete domande nel frattempo possiamo chiacchierare liberamente.

`[01:41:33 - 01:43:33]` *(Pausa e scambi informali in aula; un breve commento sul ritmo della lezione e sulle domande degli studenti)*

**Docente:** Devo imparare a parlare di meno.

**Studente:** Secondo me invece il tempo non è mai sprecato quando si hanno tanti spunti diversi e c'è spazio per chi vuole fare domande, soprattutto quando si ricevono risposte chiare. Grazie!

**Docente:** Grazie a voi, grazie a tutti!
