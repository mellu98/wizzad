# Jarvis — regole operative per Claude Code

## Cos’è

Jarvis è il sistema operativo per store DTC italiani, con pagamenti carta e contrassegno/COD.

Comprende:

- tracker P&L multi-brand;
- mission control;
- orchestratore autonomo Hermes;
- agenti specializzati;
- task, piani, run e run-step;
- skill versionate;
- Bibbia del brand;
- integrazioni, web research e ciclo di auto-miglioramento.

Supabase è l’unica fonte di verità. Il P&L è calcolato esclusivamente dalle view.

## Il nome — wizzadd.ai

Il prodotto si chiama **wizzadd.ai**: è il nome in ogni testo che si legge (titoli, sidebar, sito, prompt dei modelli). «Jarvis» resta solo dove rinominare romperebbe qualcosa che nessuno legge — chiavi del browser, variabili d'ambiente (`JARVIS_SEZIONI_COMPLETE`), il nome del server MCP già incollato nelle configurazioni di Claude Desktop — e in questo file, che è storia. Un testo nuovo per l'utente dice wizzadd.ai.

La tesi e le fasi stanno in `dashboard/docs/wizzadd-piano.md`: wizzadd.ai è il **gestionale delle creative** di un brand — il posto dove vivono tutte le sue creative e quelle dei concorrenti che studia, schedate e divise per uso, con la storia di quale pezzo ha funzionato. Si paga l'**archivio** (lo spazio nel cloud, misurato) e la **produzione** (le varianti in autonomia, a crediti). Il giro è studia → archivia → componi → lancia → impara: dai concorrenti si prende la struttura e si rifà col girato del brand (i loro file non vanno mai in onda), un'ad diventa una matrice di moduli (gancio, corpo, chiusura) che si cambiano uno per volta, il codice della variante nel nome dell'inserzione riporta i numeri al modulo, e il giro dopo parte dai vincenti. Poi team (brief, editor, lavori), creator e network. La navigazione segue i pilastri (`lib/studio/nav.ts`): OGNI GIORNO, LIBRERIA, CREA, BOOST AI, STUDIA, IMPOSTAZIONI.

## Il perimetro — oggi Jarvis è lo Studio

Il CEO ha deciso che del sistema serve solo lo Studio, e che il resto va nascosto **pesantemente** perché contiene dati sensibili (ordini, clienti, margini, esiti di consegna, compensi, trascrizioni di call). Non è cancellato: dati, tabelle e codice restano dove sono. È **chiuso**.

`lib/perimetro.ts` (**puro**, edge-safe, prove in `scripts/prova-perimetro.ts`) è la sola fonte, e vale in tre posti:

1. **il middleware, davanti a tutto** — prima di sessione, ruoli, password di emergenza e ambiente aperto: fuori perimetro un'API risponde **404** (un 403 confermerebbe che la rotta esiste) e una pagina rimanda a `/studio`. Vale per qualunque ruolo, **superadmin compreso**;
2. **i moduli**: `moduliEffettivi` e `copreModulo` li restringono a `MODULI_APERTI` (`studio`), così guscio, sidebar, topbar, dock di Hermes, catalogo `/tools`, MCP e assistente si adeguano da soli. Il Clipping non passa più «per implicazione» dallo Studio;
3. **gli strumenti che leggono i numeri**: `stato_business`, `domande`, `soglie_cpa`, `ads_verdetti`, `trackem_dati` e `task_crea` spariscono da MCP e assistente anche chiamati per nome (`toolConcesso`, con una seconda rete dentro `eseguiTool`); i tool del catalogo nelle categorie `cod` e `numeri` rispondono «Tool inesistente» (`lib/tools/concesso.ts`).

È un **elenco chiuso** (`DENTRO`) con le stanze escluse dichiarate (`FUORI`): lo Studio e quello senza cui non funziona — Bibbia, `/tools` di copy, integrazioni dei motori (non Shopify, Meta, WiDrop), impostazioni, crediti, inviti, assistenza, la campanella e le proposte per la Bibbia, la plancia superadmin per account e soldi (non delivery, procedure, team, mercato). Una rotta nuova nasce **chiusa**.

Ospiti e coach non hanno stanze a perimetro chiuso: l'accesso risponde «Account sospeso» e il middleware non li fa rimbalzare. Restano funzionanti solo le rotte pubbliche con la propria autenticazione, che non restituiscono dati: vetrina, MCP a token, collettore dello Studio, cron, webhook firmati (Whop, Shopify, WiDrop su Supabase), script e collector di Track'em sul negozio.

Il **grafo del sistema** (`/graph`) resta fuori; il superadmin lo guarda in **`/admin/grafo`**, dentro la plancia che il middleware riserva a lui — così si vede senza riaprire niente ai clienti. A perimetro chiuso i link verso le aree («Apri area», «Controllo agenti») si spengono (`collegamenti` di `SystemGraph3D`): porterebbero a pagine che rimandano allo Studio.

**Si riapre solo con `JARVIS_SEZIONI_COMPLETE=1`** fra le variabili d'ambiente del server (mai `NEXT_PUBLIC_`: il browser non deve né sapere né decidere) e un nuovo deploy.

## L'interfaccia — quattro regole di comodità

- **La barra in alto non copre le pagine.** Brand, notifiche e account stavano fissi nell'angolo e ogni pagina ci scorreva sotto: la prima fila di bottoni finiva dietro la pillola del brand. Nel guscio con la sidebar la barra sta in cima e scorre via con la pagina, e `.shell .main` comincia sotto la sua fila — una regola sola in `globals.css`, che vale anche per la pagina scritta domani. Il guscio dello Studio a sé (`.studio-app`) la tiene dentro la nav appiccicata, che le riserva già il posto.
- **Una fila di azioni, non sette.** In cima a una pagina: cerca, l'azione principale (colore pieno), il bottone che sistema quello che aspetta (col numero, sparisce a zero), e «Altro» per quello che si usa una volta al mese. È la forma della Libreria, e la prossima pagina che si riordina prende la stessa.
- **Chiaro di default, scuro a scelta** (`lib/tema.ts`, **puro**, prove in `scripts/prova-tema.ts`). Tutto scuro non si leggeva. Un tema è un blocco di variabili: `:root` è lo scuro, `html[data-tema="chiaro"]` ridefinisce gli stessi token con la famiglia della vetrina (fondo carta, superfici bianche, semantici di un tono più scuri). Il server scrive `data-tema` dal cookie `wz_tema` prima di mandare la pagina — letto nel browser ogni pagina nascerebbe del colore sbagliato — e il bottone sta nel menu dell'account. Due regole che la prova controlla: ogni token dello scuro è ridefinito nel chiaro, e **niente veli bianchi scritti a mano** — `rgba(var(--velo-rgb), .07)`, mai `rgba(255,255,255,.07)`, che sul chiaro sparisce. I pannelli nati con un fondo scritto a mano (menu dell'account, avvisi, sidebar `.os-sidebar`) hanno le loro righe chiare in fondo a `globals.css`; le pellicole sopra foto e video restano scure di proposito.
- **Due numeri per la stessa cosa sono una pagina che mente.** Schede, cartelle e badge si contano dalla stessa lista, con gli stessi esclusi.

## Principio operativo

Hermes non è un generatore di piani: è un orchestratore operativo.

Quando riceve un obiettivo deve:

1. leggere lo stato reale;
2. verificare capability, dipendenze e strumenti disponibili;
3. scegliere autonomamente area e agente;
4. creare al massimo 3 task atomici se serve un piano;
5. eseguire azioni reali tramite tool server-side;
6. verificare ogni scrittura rileggendo il database;
7. continuare autonomamente fino al risultato;
8. registrare run, step, output, costo ed eventuale errore;
9. dichiarare `done` esclusivamente dopo una prova verificata.

Non simulare mai operazioni, chiamate API, scritture DB, risultati web o completamenti.

## Autonomia Hermes

Con `Full access` attivo Hermes può:

- creare e modificare task;
- cambiare stato, completare e archiviare task;
- creare, configurare, attivare e modificare agenti;
- modificare struttura, gerarchia e istruzioni degli agenti;
- creare e aggiornare run e run-step;
- usare ricerca web e lettura pagine;
- leggere metriche operative;
- scrivere nelle sezioni non bloccate della Bibbia;
- depositare proposte per le sezioni bloccate;
- creare, aggiornare e versionare skill;
- creare nuovi agenti specialisti;
- correggere autonomamente agenti che falliscono;
- proseguire automaticamente dopo ogni operazione riuscita.

Hermes chiede conferma soltanto per azioni distruttive o realmente irreversibili.

Le operazioni reversibili e le normali modifiche operative non richiedono conferma quando `Full access` è attivo.

## Full executor per gli agenti

Tutti gli agenti attivi condividono il full executor server-side di Hermes.

Ogni agente può utilizzare:

- `read_records`;
- `create_agent`;
- `update_agent`;
- `create_task`;
- `update_task`;
- `set_task_status`;
- `complete_task`;
- `archive_task`;
- `create_run`;
- `update_run`;
- `create_run_step`;
- `finish_run_step`;
- `audit_tasks`;
- `web_search`;
- `web_fetch`;
- lettura metriche;
- scrittura Bibbia non-lock;
- deposito proposte Bibbia.

Le capability operative comuni comprendono:

- `web_search`;
- `web_fetch`;
- `db_tasks_read`;
- `db_tasks_write`;
- `agent_registry_read`;
- `agent_registry_write`;
- `agent_runs_read`;
- `agent_runs_write`;
- `metrics_read`;
- `bibbia_write`;
- `bibbia_propose`.

Le specializzazioni del singolo agente restano valide, ma non limitano l’accesso al full executor.

## Aree valide

Ogni agente, task, run e run-step deve usare una delle aree restituite da `get_valid_agent_areas()`:

- `mission`;
- `agents`;
- `planning`;
- `finance`;
- `commerce`;
- `fulfillment`;
- `marketing`;
- `integrations`;
- `data`;
- `knowledge`;
- `system`.

L’area deve essere verificata tramite RPC prima di ogni INSERT o UPDATE che la coinvolga.

Hermes sceglie autonomamente l’area più coerente.

## Database operativo Hermes

Le principali tabelle operative sono:

- `hermes_tasks`;
- `agent_registry`;
- `agent_registry_versions`;
- `agent_runs`;
- `agent_run_steps`;
- `hermes_plans`;
- `hermes_events`;
- `hermes_skills`;
- `hermes_knowledge`.

Ogni scrittura deve:

1. usare input strutturati;
2. rispettare tabelle, operazioni e colonne consentite;
3. essere eseguita server-side;
4. essere riletta dal database;
5. restituire `ok=true` e `verified=true`;
6. registrare l’errore reale in caso di fallimento.

Il modello non può inviare SQL arbitrario, nomi liberi di tabelle o nomi liberi di colonne.

Full access significa controllo operativo completo tramite executor verificato, non esposizione di segreti o SQL arbitrario.

## Stato dei task

Transizioni e timestamp devono rappresentare la realtà.

- `done` richiede `done_at`;
- `archived` richiede `archived_at`;
- uno stato terminale deve avere i timestamp terminali previsti;
- un task operativo senza prova reale non può diventare `done`;
- un task fallito deve riportare il motivo tecnico reale;
- task cancellati o archiviati sono storico, non lavoro attivo;
- non riaprire automaticamente task cancellati dal CEO;
- non creare task fantasma per reimplementare regole già esistenti.

La board operativa deve considerare soltanto task non archiviati con stato:

- `todo`;
- `in_progress`;
- `review`;
- `blocked`.

## Capability gate

Il capability gate è obbligatorio:

1. prima della creazione del piano;
2. prima del routing;
3. prima dell’esecuzione del task.

Se una capability richiesta non esiste realmente nel runtime:

- non creare il piano;
- non avviare l’agente;
- non consumare token in report;
- restituire `FALLITO — capability non disponibile`;
- indicare esattamente la capability o integrazione mancante.

Non dichiarare una capability soltanto perché compare nelle istruzioni di un agente: deve corrispondere a un tool realmente disponibile.

## Piani

Ogni piano può contenere da 1 a 3 task atomici.

Ogni task deve avere:

- titolo concreto;
- brief operativo;
- area;
- ruolo agente;
- capability richieste;
- criterio oggettivo di successo;
- condizione fail-fast;
- dipendenze esplicite.

Non creare piani duplicati.

Se esiste già un piano `draft` o `active` sullo stesso obiettivo, riusarlo o continuarlo.

Un errore non deve generare automaticamente un nuovo “piano per correggere il piano”.

## Delega gerarchica

La squadra ha tre livelli. Hermes non assegna mai direttamente allo specialista.

`Hermes (orchestratore) → Manager di area → Specialista`

Manager attivi, uno per area:

- `marketing-manager` — marketing;
- `commerce-manager` — commerce;
- `knowledge-manager` — knowledge (Bibbia);
- `finance-manager` — finance;
- `ops-manager` — fulfillment, integrations, data.

Ogni specialista ha `parent_agent_id` valorizzato sul proprio manager.

Il manager non esegue: assegna, verifica la consegna e presidia il costo della sua area.

### Costo della delega

I primi due salti sono deterministici e non consumano token:

1. area → manager è una mappa, non un'inferenza;
2. manager → specialista è deterministico quando il team ha un solo membro, o quando l'affinità testuale ha un margine netto (≥ 0.15).

Il modello interviene soltanto quando più specialisti sono plausibili, e in quel caso riceve **solo il team del manager**, non l'intero roster.

La catena viene registrata in `metadata.delegation_chain` ed è visibile nella pipeline.

Il codice sta in `dashboard/lib/agent-delegate.ts`.

### Non ripetere lavoro già fatto

Prima di eseguire, `findAlreadyDone()` cerca un task già completato con lo stesso contenuto (sovrapposizione ≥ 0.8) e ne restituisce l'output.

Un lavoro già pagato non si ripaga.

## Creazione agenti

Se non esiste uno specialista adeguato:

1. creare una task visibile per Agent Smith;
2. collegarla al task operativo;
3. riusare un agente esistente se realmente compatibile;
4. altrimenti creare e configurare un nuovo agente;
5. abilitarlo;
6. assegnargli il task, sotto il manager della sua area;
7. riprendere automaticamente il flow.

Non creare agenti duplicati per lo stesso bisogno.

## Allenamento degli agenti

L'allenamento non richiede il feedback del CEO.

Senza feedback l'agente si migliora in autonomia partendo da:

- i propri fallimenti reali registrati in `agent_runs`;
- le skill che ha in dotazione;
- la ricerca web sul proprio ruolo.

Con il feedback del CEO si usa invece una singola chiamata mirata, più economica.

Un allenamento non deve mai fallire per assenza di feedback.

## Ambito di scrittura

I dati di piattaforma restano in sola lettura: ordini, spesa ads, esiti COD, P&L.

Il P&L si calcola esclusivamente dalle view: nessun agente riscrive le tabelle dei fatti.

La conoscenza del brand è invece scrivibile:

- sezioni non-lock della Bibbia tramite `scrivi_bibbia`;
- sezioni lock tramite `deposita_proposta_bibbia`, che richiede l'approvazione del CEO.

Un task che produce conoscenza senza depositarla o scriverla non è completato.

## Approvazioni

Le proposte per la Bibbia arrivano nel Centro Approvazioni (`/hermes/approvazioni`).

Ogni proposta mostra input (perché, chi, dove) e output (il contenuto esatto).

L'approvazione scrive davvero nella sezione — dalla stessa porta di ogni scrittura della Bibbia (`scriviSezione` con `approvata: true`: backup in `bibbia_versions`, append, rilettura), e la proposta passa ad `approved` solo dopo; se la scrittura fallisce resta in attesa e l'errore si vede. Il rifiuto non applica nulla. Il Centro approvazioni, la campanella e le proposte sono fuori dal modulo `hermes` e dentro il perimetro: le proposte nascono dai tool dello Studio, e un piano solo-Studio vedeva la campanella rispondere 403 su ogni pagina.

Le notifiche in topbar permettono di accettare o scartare senza cambiare pagina.

## Tools operativi

Il catalogo `/tools` è fatto di applicazioni dedicate, non di chat: categoria → tool → brief → output.

Ogni tool dichiara il proprio tier di modello, se usa il web e se usa la Bibbia.

I tool dell'area `numeri` leggono i numeri reali dalle view con `leggi_metriche`: mai stime inventate.

Le esecuzioni sono salvate in `tool_runs` con brief, output, modello e costo.

Il registry sta in `dashboard/lib/tools/registry.ts` ed è solo dati: il prompt si costruisce server-side.

### Un tool consegna sempre

Ci sono quattro modi in cui un riquadro può restare senza il lavoro dentro, e per chi preme il bottone sono la stessa cosa. Nessuno dei quattro è un errore tecnico: la chiamata riesce, il costo si paga, la riga di `tool_runs` dice `done`.

1. **Il modulo che non parte.** Un campo obbligatorio vuoto spegneva il bottone, e la rotta rispondeva «Campi obbligatori mancanti». Ora premi e basta: quello che manca viene preso dal brand (`autofill` sui soli buchi — quello che hai scritto tu vince sempre), e quello che il brand non ha lo deduce il modello **dichiarando cosa ha dedotto**. L'unico campo che ferma ancora è il **materiale** (`ToolField.materiale`): l'ad da smontare, le recensioni, i numeri da leggere. Lì non c'è niente da dedurre — senza, il tool inventerebbe la cosa su cui lavorare e poi lavorerebbe su quella.
2. **La domanda di ritorno.** «Dimmi prima chi è il tuo cliente» a chi ha appena compilato un modulo è rimandargli indietro il suo stesso gesto. La regola `SEMPRE_CONSEGNA` vale per tutti i tool: non ci si ferma a chiedere, e dove un dato manca davvero esce `[MANCA: cosa servirebbe]` — un buco dichiarato è utilizzabile, una domanda no.
3. **Il rifiuto.** Studiare il mercato prima di scrivere è il lavoro di chi fa pubblicità, non un aggiramento, e lo stesso prompt lo dichiara. Quando la risposta arriva lo stesso senza il pezzo, `lib/tools/rifiuto.ts` (**puro**, prove in `scripts/prova-rifiuto.ts`) lo riconosce e si **riprova una volta** spiegando cosa si sta producendo. Il riconoscimento è conservativo di proposito, e servono due condizioni insieme: la risposta è **corta** (sotto 1.200 caratteri: nessuno spiega un rifiuto in tremila) e la formula sta nei **primi 200 caratteri**. «Non posso» è una delle frasi più usate da un cliente che descrive il suo problema: scambiare un copy per un rifiuto significherebbe ripagarlo e buttarlo.
4. **Il troncamento.** `max_tokens` non arriva come errore: la risposta è valida e finisce a metà frase. Il tetto ora è per tier (4k/8k/12k invece di 6k per tutti), un pezzo tagliato viene **ripreso** fino a due volte, e se il tempo della rotta sta per finire si consegna quello che c'è **dicendolo** — un pezzo completo che non torna indietro è peggio di un pezzo tagliato che torna.

`scripts/prova-tools.ts` guarda il catalogo intero, perché il registry è solo dati e nessuno dei suoi errori lo vede il typecheck: un `{{campo}}` scritto male non fallisce — `buildPrompt` lo sostituisce con «(non specificato)» e il modello risponde su un brief monco. Controlla anche che ogni campo obbligatorio arrivi al prompt, che due tool non scrivano nella stessa sezione della Bibbia, che chi deposita legga il contesto brand, e che **ogni tool abbia almeno una fonte** — la cosa incollata, la Bibbia, il web o le view. Ha trovato due casi veri: `mining-recensioni` sostituiva `02-avatar/linguaggio` senza aver mai letto quello che c'era, e `recupero-giacenza` scriveva i WhatsApp ai clienti del brand senza conoscere il brand.

## Il lancio — la ricerca che si accumula nella Bibbia

Categoria `/tools/lancio`, cinque passi in ordine: ricerca di mercato → i 5 pubblici → mappa della consapevolezza → angoli da testare → lettura dei segnali. È la sequenza di lancio di un prodotto, modellata su un metodo che dice «esegui il passo 1 in una chat, incolla l'output in un progetto, esegui gli altri lì dentro così ogni passo si somma».

**In Jarvis quel progetto è la Bibbia.** Un tool che dichiara `deposita` porta il suo output in una sezione precisa (`/api/tools/deposita`, codice `lib/tools/deposita.ts`), e il passo successivo ci legge dentro tramite il contesto brand. Senza questo campo ogni tool leggeva la Bibbia e non ci scriveva mai: la ricerca non si accumulava, si rifaceva.

Tre regole del deposito, nessuna di comodo: **prima di sostituire si fa il backup** in `bibbia_versions` (e se il backup fallisce non si scrive); **le sezioni bloccate diventano proposte**, come per qualunque agente — un tool non ha più autorità di Hermes; **update-o-insert, mai upsert**, per l'indice a espressione già documentato. Lo dichiarano solo i tool che producono *conoscenza di brand*: uno script è materiale, non verità, e metterlo in Bibbia sporcherebbe la fonte da cui leggono tutti gli altri.

La lettura dei segnali (passo 5) **non** deposita: una decisione è datata, e sostituire quella di ieri cancellerebbe il confronto.

### Le due coordinate di Schwartz

`lib/studio/consapevolezza.ts` (**puro**, prove in `scripts/prova-consapevolezza.ts`). La piramide (`angoli.ts`) dice *cosa* promettere; mancavano le altre due:

- la **consapevolezza** è del lettore e decide il **lavoro** dell'ad — cinque livelli, ognuno con un lavoro solo, come apre, che prova regge e cosa si rompe se lo sbagli. Volume e intenzione sono inversi: l'ignaro è tanti con poca intenzione, il pronto è pochi con tanta;
- la **sofisticazione** è del **mercato** e decide *quanto* differenziarsi. Non si sceglie: si legge da cosa dicono le ads che girano adesso — `stadioDaMercato()` la ricava dalle letture del Brandtracker (quante nominano un meccanismo, quanti angoli distinti) e sotto `ADS_PER_LEGGERE` dichiara di non saperlo.

Le due si sommano: `briefing(livello, stadio)` restituisce compito, cosa evitare e difficoltà — ignaro × stadio 5 è la casella più cara e manda al formato lungo, non a una statica. `ordineLivelli(stadio)` decide da quale livello partire: in un mercato giovane dal problema, in uno maturo dalla soluzione. **Un'ad scritta al livello sbagliato non fallisce con un errore: gira, spende e non converte**, e il rapporto dice «creatività debole».

I tool che ne hanno bisogno dichiarano `dottrina: "consapevolezza"`: il blocco entra nel system prompt **costruito dal modulo** (`lib/tools/dottrina.ts`), non ricopiato a mano — così una soglia che cambia cambia anche nel prompt, e il tool non resta a chiedere una cosa diversa da quella che il controllore verifica.

### L'advertorial in 10 beat

`lib/studio/advertorial.ts` (**puro**, prove in `scripts/prova-advertorial.ts`), tool `copy/advertorial`. È **separato da `nativa.ts` di proposito**: l'ad nativa vive nel feed e *vieta* prezzo, garanzia, urgenza e CTA dura; l'advertorial è la pagina dove si atterra e le *esige*. Regole opposte, stessa voce — condividono solo `voce()`.

Dieci beat con obiettivo, regola, errore tipico e peso; `controlla()` ferma su tre cose che si vedono solo a pagina finita: **la colpa addosso al lettore** nel beat della causa, **la guarigione dal primo giorno** nella trasformazione, **il prezzo scritto prima dell'ancoraggio** — un prezzo senza metro accanto non significa niente, e una volta letto non si ancora più. Avvisa su: nessuna scena nel beat 2 (un'ora, un giorno, un luogo), meccanismo senza numeri, meno di cinque testimoni distinti, commenti tutti entusiasti.

Le due leve psicologiche del metodo — il *divario* fra punto A e punto B, la *soglia del dolore* — vivono nelle regole dei beat 2 e 3, non in una funzione: una `calcolaDivario()` restituirebbe un numero inventato.

Nota tecnica emersa dalle prove: una sonda su uno stem troncato («impegnat») **non chiude con `\b`** — dopo lo stem c'è una lettera, quindi lì il confine di parola non esiste e la sonda non matcherebbe mai. Un controllo che tace sembra un controllo che passa.

### Partire dall'ad di un altro: due tool, non uno

Sono due perché la domanda «cosa posso portarmi via?» ha due risposte opposte, e darne una sola è il modo di sbagliare in silenzio.

**`copy/trapianto-struttura`** — l'ad viene da un **altro settore**. L'argomento lì non è una prova per la nostra categoria, quindi si butta tutto tranne lo scheletro: tipo di apertura, sequenza dei beat, arco emotivo, posizione delle prove, come insegna il meccanismo. Si ricostruisce con la Bibbia. Stessa architettura, casa nostra.

**`copy/riscrivi-competitor`** — l'ad viene dalla **tua arena**, e il pericolo si ribalta. Quello che dice «ci sta benissimo», perché parla dello stesso problema allo stesso cliente: il lavoro non è più tenere la struttura, è sapere cosa **non** puoi portarti dietro. Si incolla il copy, si dichiara che rapporto ha con te, e torna la lettura (formato, angolo, a che consapevolezza parla, il congegno dell'apertura, dove cadono le prove, quali obiezioni chiude), poi il pezzo riscritto nello stesso formato, poi cosa manca alla Bibbia perché regga.

Le regole, e nessuna è di stile:

- **il nome del suo meccanismo, i suoi numeri, i suoi studi, i suoi testimoni, i termini della sua garanzia non attraversano mai.** Sono suoi e non li puoi dimostrare: un claim che non puoi sostenere è un claim che non puoi mandare in onda;
- su un **diretto** si trasporta il formato, **mai l'argomento**: sullo stesso terreno vince chi ha l'offerta migliore, non chi ha l'ad migliore — quindi il tool dichiara il suo angolo e propone quello nostro;
- di un **indiretto** la cosa di valore è proprio l'argomento: il cliente lo ha già in testa e nella nostra categoria non lo dice nessuno. È il **varco**;
- dove la Bibbia non ha di che sostenere una riga, esce `[MANCA: …]` e le righe si raccolgono in fondo: un dato inventato è peggio di un buco dichiarato.

La lettura di diretto/indiretto/riferimento **non è riscritta nel prompt**: `bloccoArena()` la costruisce da `RELAZIONI` di `reftracker-conti.ts`, dove la usa già il Brandtracker. Stessa regola degli altri blocchi di dottrina — la definizione resta una, il prompt la cita.

## Proof of execution

Ogni risultato deve distinguere chiaramente:

- `ESEGUITO`: almeno un tool reale ha prodotto evidenza verificata;
- `CONTENUTO`: è stato prodotto un deliverable testuale, senza mutazioni operative;
- `FALLITO`: l’azione richiesta non è stata eseguita o verificata.

Per task che richiedono mutazioni, un semplice testo non costituisce prova.

La proof deve includere, quando disponibile:

- timestamp;
- run ID;
- tool utilizzati;
- record o risorsa persistita;
- esito della rilettura DB;
- uso del web;
- errore reale.

Espressioni come “predisposto”, “simulato”, “non verificabile” o “non ho accesso” non possono essere interpretate come completamento.

## Run e run-step

Ogni esecuzione deve essere visibile nel Playground.

Registrare:

- chi ha chiamato l’agente;
- agente selezionato;
- task e piano;
- capability gate;
- tool chiamati;
- input non sensibili;
- step corrente;
- risultato;
- errore;
- token;
- costo;
- timestamp iniziale e finale.

Una run non deve restare `running` dopo timeout o conclusione.

Gli stati terminali sono:

- `done`;
- `error`.

Ogni stato terminale deve valorizzare `finished_at`.

## Budget e retry

Guardrail già implementati:

- massimo 3 task per piano;
- massimo 50.000 token per task-run;
- passaggio da Opus a Haiku oltre 40.000 token;
- massimo 2 retry;
- report operativo a una riga;
- capability gate obbligatorio;
- proof-of-execution obbligatoria.

Non creare skill, agenti, task o piani per reimplementare questi guardrail.

Usare modelli veloci per:

- routing;
- gate;
- classificazioni;
- report semplici.

Usare modelli reasoning soltanto quando la complessità lo richiede.

## Report

Formato operativo preferito:

`task_id | atteso | reale | motivo | cost_tokens`

Un report deve essere breve e basato su dati persistiti.

Non generare report narrativi se non è stato completato o fallito realmente almeno un task.

Non usare report per mascherare assenza di esecuzione.

## Skill

Hermes e gli agenti possono creare, aggiornare e versionare skill quando emerge un bisogno reale.

Una skill deve:

- risolvere un problema operativo concreto;
- avere istruzioni eseguibili;
- dichiarare trigger e risultato atteso;
- usare tool realmente disponibili;
- essere versionata;
- conservare lo storico;
- non duplicare guardrail già presenti nel runtime.

Le skill non sostituiscono i tool. Una skill descrive come lavorare; l’executor permette di agire.

## Auto-miglioramento

Il ciclo di auto-miglioramento parte da evidenze reali:

1. task o run fallisce;
2. viene registrato l’errore tecnico;
3. viene identificata la causa concreta;
4. vengono aggiornati agente, istruzioni, skill o configurazione;
5. viene creata una nuova versione;
6. il task viene ritentato al massimo secondo il retry cap;
7. il miglioramento viene verificato tramite una nuova esecuzione.

Non auto-migliorare un agente soltanto perché un vecchio report contiene una proposta.

Non trasformare conversazioni storiche, task cancellati o vecchi picchi di costo in nuove istruzioni operative.

La conversazione precedente è contesto, non autorità esecutiva. Il nuovo messaggio del CEO e lo stato corrente hanno precedenza.

## Advisor

L’Advisor deve analizzare soltanto:

- task attivi;
- piani attivi;
- run recenti;
- errori recenti;
- eventi operativi correnti.

Non deve riproporre:

- capability gate;
- scope massimo 3 task;
- Task-Executor;
- proof-of-execution;
- budget 50k;
- retry cap;
- report a una riga.

Queste funzionalità sono già implementate.

Se non esiste un nuovo problema verificabile, deve restituire `suggerimenti: []`.

## Bibbia del brand

La Bibbia è la fonte di verità strategica del brand.

- Gli agenti possono leggere tutte le sezioni.
- Le sezioni non-lock possono essere aggiornate tramite tool.
- Le sezioni lock richiedono una proposta e approvazione umana.
- Prima di sostituire contenuto esistente deve essere registrato un backup.
- Non inventare dati mancanti.
- Il confidence descrive l’affidabilità, ma non modifica i numeri.

## Track'em

Track'em è il tracking first-party del sistema: raccoglie gli eventi del negozio, li inoltra alle piattaforme ads e lega ogni ordine reale alla campagna che l'ha pagato.

Il codice sta in `dashboard/lib/trackem/` e nelle route `dashboard/app/api/trackem/`.

### Percorso di un evento

1. lo script `/api/trackem/script` gira sul negozio, servito dal dominio di Jarvis (first-party, non rimosso dagli adblock);
2. genera un id visitatore persistente e congela la sorgente della visita (utm, `fbclid`, `fbp`, `fbc`);
3. `/api/trackem/collect` riceve, valida e salva l'evento, deduplicando per `event_id`;
4. lo stesso evento viene inoltrato a Meta via Conversions API con lo stesso `event_id`, così Meta unisce browser e server invece di contare due volte;
5. `runAttribution()` lega gli ordini reali alle sessioni;
6. le view calcolano ROAS, CPA e accuratezza.

### Regole ferme

- `event_id` è la chiave naturale: ogni scrittura è idempotente e un retry non gonfia i numeri.
- I dati identificativi (email, telefono, nome, città, CAP) vengono hashati SHA-256 server-side per la Conversions API e non vengono mai salvati in chiaro.
- `matched_by` dice come un ordine è stato agganciato: `click_id` e `order_ref` sono prove, `checkout_window` è un indizio, `none` è un ordine non attribuito. Un match debole non va mai presentato come certezza.
- Gli ordini non attribuiti restano scritti: servono a calcolare l'accuratezza onestamente.
- Le route `/api/trackem/script` e `/api/trackem/collect` sono pubbliche per necessità (le chiama il browser del cliente) e sono escluse dal Basic Auth nel middleware. Non restituiscono dati: una serve JavaScript, l'altra accetta solo scritture.
- Il collector accetta soltanto i nomi evento in `TRACKEM_EVENTS`.

### Tabelle e view

Tabelle: `trackem_visitors`, `trackem_sessions`, `trackem_events`, `trackem_attribution`.

View: `v_trackem_daily` (funnel), `v_trackem_source_daily`, `v_trackem_campaign_performance` (spesa reale contro fatturato attribuito), `v_trackem_accuracy`.

Nessun valore calcolato viene scritto in tabella: ROAS, CPA e accuratezza stanno nelle view, come il resto del P&L.

### Dipendenza da configurare

Il join fra spesa e fatturato passa da `campaign_id`, che arriva da `utm_campaign`. Gli URL delle ads devono portare `utm_campaign={{campaign.id}}`, `utm_content={{adset.id}}`, `utm_term={{ad.id}}`. Senza, la tabella campagne resta vuota anche con la spesa presente.

La Conversions API richiede `pixel_id` e un token nel connettore Meta. Senza, la raccolta funziona lo stesso e l'inoltro viene marcato come saltato con il motivo reale.

## Control Tower — soglie e decisioni sulle ads

Spec completa: `docs/control-tower-spec.md`. Vive dentro la sezione Track'em.

### La soglia

Tutto è normalizzato per **ordine acquisito**: è l'unità che un'inserzione può comprare, e la resa della consegna sta dentro il numero, non a piè di pagina.

```
CPA_target    = R_acq × (1 − margine) − Cvar_acq − Cfix_acq
CPA_breakeven = R_acq − Cvar_acq − Cfix_acq
```

Due numeri diversi: il break-even è il muro, il target è l'obiettivo. Il margine obiettivo sta in `margin_targets` e lo cambia il CEO.

### I tre CPA

- **CPA Meta**: spesa / acquisti dichiarati. Ottimista.
- **CPA reale**: spesa / ordini attribuiti da Track'em.
- **CPA consegnato**: spesa / ordini davvero pagati.

Il divario 1↔2 è un problema di tracciamento; il divario 2↔3 è un problema di logistica o di qualità del lead. Vanno mostrati insieme, sempre.

### Verdetti

`lib/ads/verdict.ts` è una funzione **pura**: nessuna query, nessun I/O. È la funzione che spegne le inserzioni, quindi deve essere verificabile riga per riga.

Le conversioni sono eventi rari, quindi si usa Poisson e non l'impressione del momento: a `k × CPA_target` di spesa senza ordini, la probabilità di sbagliare a spegnere è `e^(−k)` — a 2× è il 13,5%, e va scritto in interfaccia.

Cinque verdetti: `attesa`, `scala`, `tieni`, `modifica`, `stacca`. La leva diagnostica confronta l'inserzione con la mediana del brand: CTR basso è creatività, CVR basso è landing, CPM alto è pubblico, **consegna sotto la media è qualità del lead**.

Il verdetto non viene mai scritto in tabella: si ricalcola. Un verdetto salvato è un verdetto scaduto.

### Tabelle e view

Tabelle: `meta_entities`, `meta_insights_daily`, `margin_targets`.

View: `v_unit_economics`, `v_cpa_target`, `v_cpa_sensitivity`, `v_ads_daily`, `v_ads_window`, `v_today_pace`.

### Ingestione Meta

`lib/ads/meta-sync.ts` scarica anagrafica (cosa esiste e se è acceso) e insights per inserzione. Idempotente su `(brand, date, ad_id)`: Meta ritocca i numeri per ~72h, reingerire è la norma.

Quando la sincronizzazione per inserzione scrive un giorno, rimuove da `ad_spend_daily` la vecchia riga aggregata `campaign_id = '_all'` di quel giorno: senza, la spesa verrebbe contata due volte nel P&L.

### Dipendenze da configurare

- `recurring_costs` vuota significa `Cfix_acq = 0` e quindi una soglia ottimista. La view lo dichiara con `costi_fissi_mancanti`.
- Il CPA reale per inserzione richiede `utm_term={{ad.id}}` sugli URL delle ads, altrimenti l'attribuzione si ferma alla campagna.

## Domande — il punto d'ingresso

`/domande` mette le domande operative al posto delle dashboard: sto guadagnando, fino a quanto posso pagare un ordine, quanto posso ancora spendere oggi, quale inserzione stacco, quanto devo incassare, quanto è bloccato in giacenza, i dati sono aggiornati, posso fidarmi dell'attribuzione.

Il codice sta in `lib/domande.ts` e non calcola niente di nuovo: legge le view che c'erano già. Tre regole ferme:

1. una domanda senza dato **non riceve una stima**: riceve «manca questo, si abilita così». Un numero inventato è peggio di un buco dichiarato.
2. ogni risposta porta dove si **agisce**, non dove si guarda.
3. l'ordine è per **gravità**, non per tema: in cima ciò che sta costando soldi adesso.

Lo stesso quadro è esposto via MCP col tool `domande`: è la prima chiamata da fare quando il CEO chiede «come va» o «cosa devo fare».

Le domande che il sistema **non** sa ancora rispondere sono dichiarate come tali nella pagina: magazzino (non esiste la quantità), P&L per prodotto (gli ordini non sono spezzati per prodotto).

## MCP — il Claude del CEO dentro Jarvis

Spec Studio: `docs/studio-spec.md`.

Jarvis espone un server MCP su `/api/mcp`. Il modello mentale:

```
Claude Desktop  →  MCP  →  Jarvis  →  KIE / Higgsfield
  (il regista)              (lo studio)   (le mani)
```

Il ragionamento lo paga l'abbonamento del CEO, non il budget API di Jarvis. Da qui passano solo dati e comandi.

### Come si collega (tre passi)

`/integrazioni/mcp` guida il collegamento senza sostituzioni a mano:

1. **genera la chiave** — il token si vede una volta sola;
2. **copia la configurazione** — esce già col token dentro, opzionalmente con Higgsfield ed ElevenLabs;
3. **verifica** — `/api/mcp/verifica` valida il token con lo stesso codice del server MCP e chiede `tools/list` come farebbe Claude. Se torna un numero di strumenti, il collegamento funziona.

La colonna «usata» nella tabella delle chiavi è la diagnosi più rapida: una chiave a zero usi dopo aver collegato Claude significa che Claude non è stato riavviato o legge un altro file.

### Autenticazione

Token in `mcp_keys`, generato da `/studio` o da `/integrazioni/mcp`. Due modi, equivalenti: header `Authorization: Bearer <token>`, oppure token nel path (`/api/mcp/<token>`) per i client che non sanno mandare header. Il token nell'URL vale quanto una password.

Le chiavi hanno scope: `read` oppure `read+write`. Con la sola lettura i tool di scrittura **spariscono da `tools/list`** e vengono rifiutati anche se chiamati per nome.

**La chiave porta il brand, e il brand vale per tutta la catena.** Una richiesta MCP non ha cookie, quindi ogni helper che risolveva `brandAttivo()` in fondo alla catena — budget, prenotazioni, credenziali, voce — cadeva sul default e serviva ONYX a chiunque. Il server esegue ogni tool dentro `conBrand(chiave.brand, …)` (`lib/brand.ts`, AsyncLocalStorage): il default stesso cambia per tutta la catena, anche per l'helper scritto domani. Una chiave senza brand valido viene rifiutata, `eseguiTool` esige il brand come parametro, e `mcp_keys.brand` non ha più default (migration 0090). Anche `initialize` è del tenant: nome del brand dall'account, e cosa vende lo dice la sua Bibbia — non il prompt.

Il prefisso `/api/mcp` è escluso dal Basic Auth: ha la propria autenticazione, e Claude Desktop non sa mandare la password del browser.

### Gli altri MCP — chi paga cosa

Claude Desktop può collegarsi a più server insieme, e la differenza non è tecnica ma di soldi:

- **Jarvis** (`/api/mcp`): la spesa viene **prenotata** sul tetto giornaliero prima di partire, il risultato entra in libreria con prompt e modello. È la strada per il lavoro che finisce in un'ad.
- **Higgsfield** (`https://mcp.higgsfield.ai/mcp`): MCP ospitato, autenticazione con l'account Higgsfield, nessuna chiave. Consuma crediti Higgsfield **fuori** da `ai_budget` e il risultato resta nella chat.
- **ElevenLabs** (`uvx elevenlabs-mcp`, ufficiale): voci, cloni, trascrizione. Abbonamento flat.
- **KIE**: non ha un MCP ufficiale. Jarvis usa la sua API REST direttamente; i pacchetti di comunità (`@felores/kie-ai-mcp-server`) sono un collegamento diretto che **non passa dal tetto**.

La pagina che raccoglie tutto, con le configurazioni pronte, è `/integrazioni/mcp`.

### Modelli e app — il catalogo

Quale motore genera cosa sta in `ai_models`, non nel codice: gli ID cambiano nei market dei provider e ogni modello vuole l'input a modo suo.

La catena di scelta è: **modello chiesto** (da te o da Claude via `modello:`) → **modello del progetto** → **predefinito del catalogo** → altrimenti la generazione **non parte** e lo dice.

**Collegare KIE semina il catalogo da solo.** Un brand nuovo non compila mai i modelli a mano: al salvataggio (o alla verifica riuscita) della chiave KIE, se il catalogo del brand è vuoto viene copiato quello di piattaforma con `seed_catalogo_modelli` — tutte le colonne, predefiniti e `prompt_max` compresi (la funzione enumera le colonne dal catalogo di sistema e non tocca mai `id`: migration 0092). Regola ferma: se compare un percorso che lascia un brand con KIE collegato e zero modelli, è un bug da chiudere, non un'impostazione da spiegare.

Ogni riga del catalogo dichiara come si chiama il campo dei riferimenti (`image_input`, `image_urls`, oppure niente), quanti ne accetta, come vuole la durata e quali campi fissi aggiungere. `lib/studio/models.ts` costruisce l'input da lì.

Regola ferma: **se il modello scelto non accetta immagini di riferimento e c'è un avatar, la generazione viene rifiutata**. Un modello senza riferimenti non tiene il volto, e il danno si scopre solo dopo aver pagato tutte le clip. `google/nano-banana` è in catalogo proprio per questo: marcato come "senza riferimenti".

La stima prenotata sul budget è quella del modello scelto: un motore caro si dichiara caro prima di partire.

### Strumenti

Lettura: `stato_business`, `soglie_cpa`, `ads_verdetti`, `trackem_dati`, `bibbia_leggi`, `budget_ai`, `studio_avatar_lista`, `studio_voci_lista`, `studio_stato`, `studio_modelli`.

Scrittura: `bibbia_scrivi` (le sezioni lock diventano automaticamente proposte), `task_crea`, `studio_avatar_crea`, `studio_progetto_crea`, `studio_storyboard_scrivi`, `studio_genera_immagine`, `studio_genera_video`, `studio_modello_imposta`, `studio_genera_voce` (ElevenLabs, abbonamento flat: non tocca il budget AI), `studio_genera_libera` (il tavolo da disegno: prompt nudo, senza scena, con riferimenti opzionali — le stesse regole di `/api/studio/libera`; i risultati si leggono con `studio_libreria`, in lettura).

I due tool di generazione accettano `modello`: il `model_id` esatto restituito da `studio_modelli`. Vuoto significa modello del progetto, poi predefinito.

### L'ingresso unico — `/studio/nuovo` e le ricette

Contato, non immaginato: otto modi di creare un'ad sparsi su due pagine (il wizard, tre podcast, autority, due voiceover, «metti solo il copy», la gallery), il flow di vendita scelto **3 volte su 38** perché stava dietro «Opzioni», e **6 ads su 36 ferme «da dirigere»** con 41 scene di media. Chi vuole fare un'ad non vuole scegliere fra otto strade: vuole dire *che* ad vuole e vedere la prima scena. Gli scenari, cento, stanno in `docs/studio-scenari.md`.

`lib/studio/ricette.ts` (**puro**, prove in `scripts/prova-ricette.ts`) è il catalogo: dodici ricette in cinque famiglie (una persona in campo, una conversazione, una voce che racconta, si vede il perché, parto dal mio testo). Ogni ricetta dichiara **cosa le serve** (un volto? due? il copy?), **cosa decide per te** riga per riga (stile, struttura, formato, voce), **quante clip** escono e **quanto costano**, e **come si esegue** — e qui sta la regola: una ricetta non è un secondo modo di costruire un'ad. Chiama le stesse rotte del wizard e di «metti solo il copy» (`/api/studio/progetto`, `/flow`, `/importa`, `/auto`) o manda al percorso guidato che blocca il materiale prima del copione (podcast). Un percorso parallelo con regole sue sarebbe un secondo posto dove i bug si nascondono.

`components/NuovoGuidato.tsx`, tre passi: **che ad** (si sceglie guardando), **il materiale** (solo ciò che la ricetta non può decidere: il volto con «crealo adesso», il copione o «lo scrive lei», il nome), **conferma** (cosa è stato deciso per te, cosa hai deciso tu, il conto) → **prova pilota**. Da lì è un progetto normale: «guidato al 100% all'inizio, controllo totale a ritroso» significa che ogni scelta sta scritta sul progetto e si cambia dalla Direzione, non che è nascosta in un default.

**Cosa manca si dice prima**, e si distingue: `cosaManca()` separa i **blocchi** (volto senza foto, copy assente dove è obbligatorio, Claude scollegato dove il copy lo scrive lei — risolvibili in pagina o con un link) dagli **avvisi** (motore scollegato, tetto a zero — l'ad nasce lo stesso, è testo; la prova aspetta). Con il copy incollato Claude non serve: l'import di forma legge timestamp e blocchi senza modello. Un volto solo non si chiede: è quello.

Dallo stesso giro: **«da dirigere» è un'azione** — il prossimo passo dello Storyboard scrive le regie mancanti una alla volta (solo dove mancano; «Rivedi tutte» resta per riscriverle), e «Genera tutto» senza regie lo propone invece di fermarsi; il **nome dell'ad si cambia** dal breadcrumb (`azione: rinomina`, riletta); gli **avatar senza foto** sono marcati nel wizard e bloccati dove lo stile vive sul volto — scoprirlo alla prima clip è il modo più caro. «Decido tutto io» apre il wizard completo nella stessa pagina (`apriSubito`): la strada lunga esiste, non è la porta.

### «Cosa vuoi fare» — l'ingresso per esito

`/studio/crea`, prima voce della nav. Le ricette dicono *come* si gira un'ad; qui si parte da *cosa vuole* chi entra, con le sue parole: tredici ads che un **e-commerce su prodotto fisico** fa davvero (rifare l'ad di un concorrente, ho già il testo, scrivimela da zero, una persona che consiglia il prodotto, un esperto con le prove, un podcast, unboxing, voce fuori campo, come funziona, VSL lunga, statiche, una native, un'altra lingua), divise in **quattro gruppi** (`GRUPPI`: parti da qualcosa che hai · una persona che parla · il prodotto al centro · tanti test). Il gruppo risponde alla domanda che viene prima del formato — «da cosa parto?» — e ogni gruppo è una riga a scorrimento, mai più di cinque card: una riga che si scorre tre volte è un catalogo nascosto. Catalogo in `lib/studio/casistiche.ts` (**puro**, prove in `scripts/prova-casistiche.ts`).

Una casistica **non è un secondo modo di fare un'ad**: è un indice sopra i percorsi che esistono. Porta alla ricetta preselezionata (`/studio/nuovo?ricetta=…`, che apre direttamente il passo giusto) o al percorso guidato. Ogni card dice cosa porti, cosa esce, i passi (al massimo quattro: di più, il percorso è troppo lungo), il tempo, e **se si può partire adesso**: `prontezza()` (`lib/studio/prontezza-conti.ts`, puro) confronta cosa serve con lo stato del brand, letto una volta da `statoCollegamenti()` (`lib/studio/prontezza.ts`). Se manca qualcosa il bottone non porta al percorso: porta a sistemarlo. Scoprirlo al passo due è lo stesso errore detto nel momento peggiore.

Le prove tengono i cataloghi onesti: una ricetta rinominata, una casistica che non dichiara il volto che la sua ricetta esige, un prezzo scritto a mano in una card — nessuno dei tre lo vede il typecheck.

### La home dello Studio — da cosa parti, cosa stavi facendo, cosa si può fare

`/studio`, dall'alto, in quest'ordine e per questa ragione:

1. **il percorso di avvio** (solo finché non è completo: per un account nuovo è la pagina);
2. **«Da cosa parti?»** (`components/StudioPartenza.tsx`, regole in `lib/studio/partenza.ts`, **puro**, prove in `scripts/prova-partenza.ts`): tre schede per le tre cose che si hanno in mano — un **testo** (tuo → un'ad, o la VSL se supera `SECONDI_VSL` misurati con `durataTesto` del formato lungo; di un altro → solo Riadatta, perché un testo altrui non va in onda così com'è), il **link di un video** (Riadatta o Trascrivi, il link viaggia in `?link=`; un link dell'Ad Library si apre e si segue, non si trascrive), un **concorrente** (apre l'archivio di Meta già filtrato per parola e paese: niente token, niente scraping). Il testo viaggia col passamano. Se il percorso consigliato ha bisogno di un collegamento che manca, lo si dice accanto al bottone, **prima** del clic — e il bottone resta attivo, perché buttare un testo appena incollato per un collegamento da fare dopo è punire chi l'ha incollato;
3. **gli strumenti rapidi**, una fila di chip (trascrivi, voce, effetti, pulisci, cambia voce, genera un'immagine, libreria): i gesti di un minuto non passano da un catalogo;
4. **«Riprendi da dove eri»**: le ads a metà, col fotogramma e la barra di avanzamento calcolata da `statoAd`. Le finite non si «riprendono»;
5. **le quattro righe dei gruppi**, card corte (`CasisticaCard` misura `breve`): la copertina è **disegnata**, non fotografata — un'immagine di stock direbbe «questo è quello che uscirà», e non è vero. Il colore dice il gruppo, lo stato ha i suoi colori semantici;
6. **tutte le ads**, con le cartelle.

La riga a scorrimento è una sola (`components/Scorrimento.tsx`): scroll-snap che funziona senza JavaScript, frecce che si spengono al bordo e **spariscono** quando non c'è niente da scorrere — due bottoni spenti accanto a un titolo sembrano un comando rotto.

Dalle home di riferimento (ElevenLabs, HeyGen, Trendtrack) è stato preso il gesto, non l'aspetto: il riquadro unico con le schede, la fila degli strumenti fissati, i recenti con l'anteprima, le righe per categoria. È stato **lasciato fuori** quello che su un prodotto da usare tutti i giorni diventa rumore: banner promozionali, bottoni di upgrade fissi, «novità» in testa alla pagina, segnaposto grigi al posto delle anteprime.

### Gli strumenti singoli — una funzione, una pagina

`/studio/strumenti` (indice) e `/studio/strumenti/<id>`, catalogo in `lib/studio/strumenti.ts`. Stavano sotto IMPOSTAZIONI, dentro una pagina a schede: una funzione che si trova aprendo una scheda in un posto dove nessuno cerca un lavoro da fare è una funzione nascosta. Ora hanno un gruppo di nav loro (STRUMENTI) e ogni pagina apre con porti / esce / costo e cosa manca, prima del modulo.

- **Riadatta un testo** (`/api/studio/riadatta`, regole e controlli in `lib/studio/riadatta.ts`, **puro**, prove in `scripts/prova-riadatta.ts`): un testo — tuo, di un concorrente diretto o indiretto, di un altro settore — o il video da cui trascriverlo diventa il copione del nostro prodotto, una battuta per riga. È la dottrina di `copy/riscrivi-competitor` portata a un'uscita *da girare*. **Prima si studia, poi si scrive** — il ponte (`ISTRUZIONI_PONTI`, `normalizzaPonti`, `controllaPonti`): l'originale si smonta nei suoi passaggi (cosa dice, che lavoro fa nella vendita) e per ognuno si cerca il corrispettivo nel nostro prodotto che regge per la **stessa ragione** — stesso problema, desiderio, causa, obiezione — non per una parola simile. Esito `regge`, `adattato` o `scartato` (non si forza: resta fuori col perché), e il copione nasce solo dai ponti usati. La pagina mostra il ponte aperto, riga per riga; nessun passaggio che regge è un blocco (sarebbe un'ad inventata con la forma di un'altra), più di metà scartati è un avviso (il riferimento è lontano), un ponte usato senza perché è un avviso (forse è solo il nome cambiato). Lo stesso passo è nel tool `copy/riscrivi-competitor`. **La lingua del copione si sceglie in pagina** (vuota = quella del brand, dichiarata nel risultato): un brand con l'inglese come lingua di casa gira anche ads italiane, e un copy italiano incollato usciva in inglese senza che niente lo dicesse. I controlli si contano e si ricalcolano nel browser mentre si corregge: **numeri dell'originale che non sono nella Bibbia**, **somiglianza ≥ `SOGLIA_COPIA`** (è una copia con un altro nome), durata fuori formato, buchi `[MANCA: …]`. Finché un blocco resta, «Fanne un'ad» è spento e dice perché. La durata è `durataTesto` del formato lungo, non una stima sua: due stime dello stesso copione vorrebbero dire che una pagina mente.
- **Trascrivi** (speech to text, `trascrivi()` in `elevenlabs.ts` con `OpzioniTrascrizione`): file o link (YouTube/TikTok via `source_url`; i file del nostro storage restano su `cloud_storage_url`), lingua, chi parla (`diarize`), eventi sonori. SRT, VTT e TXT si costruiscono **nel browser** da `lib/studio/trascrizione-export.ts` (**puro**, prove in `scripts/prova-trascrizione-export.ts`), che riusa `righeDaParole` del Clipping: `additional_formats` dell'API non ha uno schema verificabile, e un campo inventato fa perdere la trascrizione per avere il sottotitolo. Chi chiamava `trascrivi(url)` ottiene quello di prima: le parole restano solo parole, eventi e parlanti arrivano a parte.
- **Voce da testo**, **Cambia voce** (`/v1/speech-to-speech`), **Pulisci l'audio** (`/v1/audio-isolation`), **Effetti sonori** (`/v1/sound-generation`), **Ridoppia una clip**. Gli audio di ElevenLabs stanno in `lib/studio/elevenlabs-audio.ts`: il file di partenza si legge **solo dal nostro storage** (`eNostroStorage`: una funzione server che scarica un indirizzo qualunque è una porta sulla rete di chi la ospita), il risultato va nello storage e in libreria (`op = strumento:<tipo>`), e la pagina mostra gli ultimi fatti — un file che vive solo nella risposta si perde alla prima ricarica.

Il testo passa da uno strumento all'altro (Trascrivi → Riadatta → Nuova ad, auto, lungo, voce fuori campo) con `lib/passamano.ts`: sessione del browser, letto una volta, scade in mezz'ora. È una comodità, non uno stato: senza sessione la pagina si apre vuota come sempre.

### La Direzione — il passo zero di ogni ad

Le impostazioni che valgono per l'ad INTERA stanno nel primo passo della pipeline (`Direzione`), non sparse sopra ogni schermata: come parla, in che mondo, con che volti, con che motori. Le altre schermate fanno una cosa sola — il copione, la regia, le clip.

La Direzione apre con la **diagnosi**: quante scene senza volto, senza luogo, senza mani, senza voce — e un bottone che le riempie. Il calcolo sta in `lib/studio/completa-direzione.ts` (**puro**, prove in `scripts/prova-direzione.ts`) perché «di chi è questa battuta» non ammette una risposta che cambia a ogni chiamata.

Le regole del completamento, in ordine di quanto costa sbagliarle:

1. **il volto** lo dice il beat (Domanda → conduce, Risposta → ospite); dove manca, l'alternanza dei turni **ancorata all'ultimo volto visto** — le scene già assegnate a mano fanno da àncora;
2. **luogo e ambiente** scendono dal progetto (o dal luogo dominante dell'ad);
3. **le mani** prendono il default dichiarato, `libere`: senza, il modello ci mette un oggetto a caso — quasi sempre un prodotto che non è il nostro;
4. **la voce** segue il volto; **il frame** segue la camera di chi parla.

Un campo già valorizzato non si tocca **mai**: è la differenza fra compilarsi da solo e decidere al posto tuo. Quello che il completamento non può decidere (due voci uguali, nessun personaggio, nessun luogo, nessun set) resta **dichiarato**, non indovinato.

Un dialogo si riconosce anche quando il progetto non dichiara nessun conduttore ma le scene usano già due volti diversi; in quel caso `host_avatar_id` viene **scritto sul progetto**, o ogni scena nuova ripartirebbe da zero.

Il completamento scatta **da solo** dove nascono scene vuote: dopo l'import di un copione e dopo che l'AI ha scritto il copy — il secondo è anche il momento giusto, perché chi parla è appena stato deciso battuta per battuta.

Nella Direzione vivono anche il **cast** (chi recita, con che voce, con quale inquadratura fissa) e i **b-roll**. La camera fissa si sceglie fra i frame già generati in quell'ad, vive sul progetto (`studio_projects.camere`) e si applica subito alle scene di quell'avatar senza frame.

### La chat della Direzione — si parla all'ad, e l'ad cambia

`components/DirezioneChat.tsx`, rotta `app/api/studio/direzione-chat/`, strumenti in `lib/studio/direzione-chat.ts`. Le altre schermate chiedono una cosa per volta: su un'ad da trenta scene una decisione sola — «Anna su tutte le parlate, il volto via dagli inserti» — diventa trenta gesti, ed è il punto in cui si smette di farla.

Nove strumenti, tutti sull'assetto: volto sulle scene, personaggio nuovo, luogo, ambiente, impostazioni della serie, inserto b-roll, regia riscritta, battuta riscritta, mani dichiarate.

Quattro confini, e sono il motivo per cui si può lasciarla agire:

- **il perimetro è UN progetto.** Scene, volti, luoghi e ambienti si risolvono *dentro* di esso e per nome: il modello non può toccare un'altra ad né inventare un id — un id inventato non fallisce, assegna il volto di nessuno;
- **la chat non spende.** Cambia assetto, copione e regie (tutto testo); immagini, clip e voci restano i bottoni col prezzo scritto sopra. Un'AI che decide da sola di pagare venti clip è il modo più rapido di svuotare un conto;
- **ogni scrittura si rilegge**, e il risultato che torna al modello è quello che c'è nel database — la regola dell'executor di Hermes;
- **la battuta è del CEO**: si riscrive solo su richiesta esplicita, e la risposta dichiara che la clip già girata dice ancora quella di prima.

L'uscita è `motore`: le regie che scrive vanno in inglese perché le esegue un modello video, tutto il resto resta italiano. Fonte `studio-direzione-chat` in `ai_usage`, storia nel browser, nessuna tabella nuova.

### «Come si gira qui» — il preset del brand

Misurato su 31 ads reali: il formato era **sempre** lo stesso, il set mancava in **29 su 31**, l'ambiente in tutte, il motore immagini in 30. Ogni impostazione era o sempre uguale — e allora chiederla a ogni ad è rumore — o sempre vuota, e allora è il buco della coerenza che si scopre in montaggio.

`studio_preset` (migration 0120) tiene: come si presenta il brand (stile, formato, lingua, mercato), chi recita (protagonista, chi conduce, voci), dove e con che vestiti (luogo, set bloccato, nota), come parla (modo, tono), i motori, come si scrive (struttura, durata clip, b-roll sì/no, **stile degli inserti**, e le regole che valgono sempre).

Due regole ferme:

- il preset **riempie e non impone**: quello che la singola ad dichiara vince;
- quello che è stato ereditato viene **dichiarato** nella risposta — ereditare in silenzio è lo stesso problema di non ereditare.

Codice: `lib/studio/preset.ts`, pagina `/studio/preset`.

### I b-roll: clip separate, appese alla loro battuta

Un inserto non è la continuazione della clip che lo precede: è girato a parte e in montaggio va sopra il parlato, in mezzo schermo, o non va affatto. Per questo è una scena **figlia** (`parent_scene_id`, migration 0119): resta attaccata alla battuta che illustra, **non entra nel conto del copione**, e si butta senza toccare il parlato.

Dove metterli lo decide una regola, non l'entusiasmo: un inserto serve dove c'è qualcosa da **far vedere** (oggetto, numero, gesto, prima/dopo); su una battuta emotiva toglie la faccia di chi parla, che in un'ad è la cosa che vende. `lib/studio/broll.ts` ne propone pochi, **mai due di fila**, e dichiara perché ha scartato gli altri.

Un inserto si aggiunge anche **uno alla volta**, dalla battuta a cui appartiene («＋ inserto su questa battuta» nello Storyboard): le proposte in blocco sono il gesto giusto per un'ad intera e quello sbagliato quando ne serve uno su una riga sola.

**Un inserto si dirige come una scena**, perché si paga come una scena: nella sua card ci sono il frame con le sue azioni (dalla libreria, svuota, ritocca), la regia con l'idea creativa, i riferimenti — dove si allega la foto vera del prodotto, che in un inserto è quasi sempre la cosa da mostrare — la durata, le mani, chi si vede, il luogo e l'ambiente. Prima era una riga con un bottone, e su una riga le uniche scelte possibili erano «genera» e «butta».

**Quello che scrivi nel riquadro B-ROLL è la regia**, non una nota a margine: un inserto non ha battuta e non ha un campo regia suo, quindi quel testo diventa anche `prompt` e da lì si rideducono le mani. Finiva solo in `direttive`, e le conseguenze erano tre, tutte silenziose: «Genera il frame» rispondeva «la scena non ha una regia», `pianoAccodamento` lo scartava come scena senza regia — quindi «Genera tutto» lo **saltava senza dirlo** — e riscrivere l'inserto non cambiava una virgola di quello che veniva generato. La regola sta in `regiaScena()` (`coda-conti.ts`, **pura**): `prompt`, e su una scena **figlia** anche `direttive`. Una battuta senza prompt resta senza regia: non è un inserto.

**In un inserto il volto non si eredita.** Un b-roll esiste per mostrare la cosa, e con l'ereditarietà dal progetto si portava dentro le foto del presentatore — la faccia che l'inserto serviva a sostituire. Vale solo la scelta esplicita sulla riga: vuoto significa *nessuno in campo*, e quando la persona serve davvero («le mani di Marco che aprono la scatola») si sceglie lì. Per la stessa ragione **le mani si deducono dal testo** invece di nascere `libere`: `libere` dice al modello di non tenere niente in mano *e* impedisce alle foto vere del prodotto di entrare come riferimenti, così la confezione in campo la inventava lui. La deduzione però cercava solo il prodotto **in mano**, e la regia solo in inglese: «il bite nella custodia sul comodino» tornava `libere` (misurato dal vivo il 29/09, e trovato su quattro inserti veri). Ora su un inserto (`deduciMani({ inserto: true })`) basta che il prodotto **si veda** — confezione, flacone, custodia, bite, crema, in italiano o in inglese — mentre un inserto di anatomia resta `libere`. Solo sugli inserti: in una battuta parlata «la crema che usavo non funzionava» nomina un oggetto senza mostrarlo.

**E «nessuno in campo» va scritto.** Lo stile del progetto porta con sé l'inquadratura di una persona — nell'UGC «selfie a braccio teso, fino alla vita», «girato da chi è in camera», e nella clip la riga del selfie — e su un inserto senza volto il modello ci ha messo una faccia intera accanto al bite (misurato dal vivo il 29/09). Su un inserto senza avatar il frame perde il blocco camera e quelle parole della fisicità, la clip perde il selfie, e in entrambi entra `NESSUNO_IN_CAMPO` (`prompting.ts`): nessuna persona, al massimo un paio di mani se l'azione le chiede.

**Un errore si legge sulla scena che l'ha prodotto.** Il motivo di una generazione che non parte finiva solo nella riga di stato in cima alla pagina: con una card alta uno schermo e il bottone in fondo, il messaggio compariva fuori campo e il bottone sembrava non fare niente. È il caso del **conto del fornitore a secco**, che ferma la generazione *prima* della prenotazione — quindi non nasce nessun job e nessun errore arriverebbe mai da solo. La card lo dice, e dice anche che non è la regia: le immagini costano una decina di crediti e continuano a uscire, una clip ne costa più di duecento, quindi il primo sintomo è sempre «i frame sì, le clip no».

Lo **stile degli inserti** si applica a una scena figlia, o a una scena muta **senza nessun volto**. La condizione «muta» da sola era troppo larga: nel voiceover *racconto* il protagonista sta in scene mute, e con uno stile inserto impostato finiva lui in plastilina.

**Gli inserti hanno un mondo visivo proprio** (`studio_projects.stile_broll`, migration 0121; catalogo in `lib/studio/stili-broll.ts`): il presentatore in clay e l'anatomia in 3D. Il contrasto è ciò che fa capire che quello è una prova e non un'altra battuta — una sezione anatomica in plastilina non dimostra niente. Sei stili, ognuno col suo «mai» (niente diagrammi da libro di scuola per l'anatomia, niente volti che parlano, niente scritte). Lo stile **apre** il prompt dell'inserto, come ovunque.

### La prova pilota, e «metti solo il copy»

Il momento più caro di un percorso guidato non è la generazione: è scoprire **dopo** che il sistema aveva capito un'altra ad. Con venti scene lo scopri a valle di venti pagamenti, e rifarle costa quanto farle.

Perciò i framework, creata l'ad, non vanno allo Storyboard: generano **la prima scena e basta** e la mostrano (`lib/studio/pilota.ts`, `components/ProvaPilota.tsx`). Tre scelte, in ordine di quanto costano: procedi, rifai questa, correggi la regia — e correggere costa zero perché è testo. Procedendo si accodano solo i **frame**: la revisione fra immagini e clip resta il salto più economico dello Studio, il pilota la anticipa e non la sostituisce. La prova giudica la prima scena **madre**, non un inserto: valutare l'ad da un b-roll è giudicarla dalla nota a piè di pagina.

`/studio/nuovo/auto` è la strada corta: incolli il copy e il sistema sceglie formato, volto, stile e inquadratura. Il valore non è che decida — è che **dichiara ogni scelta col suo motivo**, e ogni riga è correggibile prima di spendere: una scelta automatica che non si vede è una scelta che non puoi correggere. Sceglie solo fra ciò che **esiste** (avatar del brand, stili del catalogo): un id inventato non fallisce, genera l'ad di nessuno. Il copy non si tocca. Il podcast resta guidato, e lo dice: richiede un set vuoto e due inquadrature bloccate prima del copione, cioè un ordine che dal testo non si indovina.

### Le regole dei percorsi guidati — quello che vale in tutti e tre

- **Se manca, si crea lì.** «Nessun avatar: se ne crea uno dalla libreria» era un vicolo cieco in un percorso che esiste per non uscire. `AvatarPicker` ha sempre l'ultima casella «＋ crealo adesso»: nome, descrizione o foto, e il ritratto si genera senza cambiare pagina. Un avatar nasce **sempre con almeno un riferimento** — senza, cambierebbe volto a ogni clip — quindi finché la foto non c'è la casella non è selezionabile. Il ritratto non passa dal feed (che esclude gli asset con `avatar_id`): `useAttesaRitratto` guarda se l'avatar ha *una foto in più di prima* e legge l'errore dal job, cercato per `op: ritratto-<id>` — senza quell'`op` un ritratto fallito non compariva da nessuna parte.
- **Si vede nascere, e da ogni prova si agisce.** `ProveGenerate` mostra **subito** il riquadro che pulsa nel posto in cui la prova arriverà, e un clic su una prova finita apre le quattro cose che si fanno davvero: *usala*, *rigenera così* (la correzione entra nell'aspetto o nella descrizione del set), *un'altra copia* (stesso prompt, col prezzo sul bottone), *togli da questa ad*. «Togli» la toglie dall'ad, **non dalla libreria**: è un'immagine pagata, e cancellarla è un gesto della libreria.
- **Si chiede solo ciò che finisce in una clip.** In «uno in campo» chi conduce è una *voce* (una tendina ElevenLabs, `voce_conduce`), non un avatar: niente volto, foto o «crealo adesso», e i passi si chiamano «Chi risponde e la voce» / «L'inquadratura», non «due». Nel modo «nel suo ambiente» di Autority si chiede *quale* ambiente (`luogo` in `promptParlante`), altrimenti ogni posa nasce in una stanza a caso; su greenscreen il campo non c'è perché lo sfondo lo mette il montaggio. Un controllo che chiede una cosa che non finirà in nessuna immagine è un campo compilato per niente — e una posa pagata sbagliata.
- **La bozza è un progetto in `draft`** (`studio_projects.bozza` jsonb + `bozza_percorso`, migration 0147). Lo stato del percorso viveva solo nel browser e chiudere la scheda buttava set e inquadrature **già pagati**. Si salva a mano — una bozza che si scrive a ogni tasto non si sa quando è stata lasciata — compare sotto «Le tue ads» con «Bozza · passo N · riprendi», e il link riporta **al passo**, non a uno Storyboard vuoto. Creare l'ad **finalizza lo stesso progetto** invece di crearne un secondo. Vale per tutti e tre i percorsi: `bozza_salva` porta `percorso`, e il podcast è l'unico a tenere due persone e un set.

### La regola dei 180 gradi, scritta nel prompt

`lib/studio/podcast-prompt.ts` (**puro**, prove in `scripts/prova-podcast-inquadrature.ts`; separato da `podcast.ts` perché quello importa `server-only`). Due camere di un'intervista stanno ai due lati di un asse che passa fra le persone. Senza dirlo, il modello disegna le due inquadrature **dallo stesso lato**: i due guardano nella stessa direzione, il set è orientato uguale, e montate insieme sembrano parlare al muro. È successo davvero.

`LATI` è deterministico per ruolo: l'**ospite** guarda a *sinistra*, sta sul terzo di destra, stanza com'è; il **conduttore** guarda a *destra*, sta sul terzo di sinistra, e la stanza è la stessa **specchiata** — è il controcampo. Rigenerare lo stesso prompt cambia solo ciò che il modello interpreta, mai la direzione dello sguardo né il lato del set.

### Il copione: tre ingressi, una porta sola

Nel podcast il copione arriva da tre posti, e la differenza è cosa deve fare il sistema: col **tuo** legge solo chi parla; con uno **raw con indicazioni** (`interpreta_raw`) separa il parlato dalla regia — «(mostra il bite)», «B-ROLL: …» — tenendo il parlato *verbatim* e la regia come `indicazione`; con un'**ad di riferimento** (`riferimento`) carica il video, lo trascrive con Scribe, legge **come è costruita** parte per parte e la **ripropone per il brand** come dialogo a due voci dalla Bibbia — stessa architettura, casa nostra. La struttura letta si mostra accanto al dialogo, perché è quella lettura che si sta riusando.

Tutti e tre **rientrano dalla stessa porta**: il dialogo marcato «Nome: battuta» passa da `interpretaCopione`, così durate, spezzamenti e avvisi restano quelli della funzione pura.

### I framework guidati

Percorsi che bloccano il **materiale prima del copione**, perché in un'ad a più clip la continuità si rompe in silenzio e si scopre in montaggio.

**Conversazione podcast** (`/studio/nuovo/podcast`), tre modi: uno in campo (le domande sono voce fuori campo e la clip mostra l'ospite che ascolta, muta — una bocca che si muove su una voce non sua butta l'ad), due in campo, due più b-roll. Tappe: i due protagonisti con voce e look → il set generato **vuoto** (una foto con dentro qualcuno diventa un riferimento ambiguo) → le due camere dentro quel set → il copione → l'ad.

**Autority** (`/studio/nuovo/autority`): un volto che spiega e sotto la prova. Il parlante si genera **su greenscreen** perché la stessa clip si monta in mezzo schermo, in un angolo o sopra l'inserto — con lo sfondo cotto dentro quella clip fa una cosa sola; il prompt dichiara bordi netti e niente green spill, perché è girato per essere scontornato. La posa diventa il **fotogramma di partenza di ogni sua clip**. `lib/studio/autority.ts` è **puro** (prove in `scripts/prova-autority.ts`): toglie due inserti di fila, segnala quando più di metà battute ne ha uno, tiene le durate dentro il motore.

**Voce fuori campo** (`/studio/nuovo/voiceover`, `lib/studio/voiceover.ts` **puro**, prove in `scripts/prova-voiceover.ts`): il formato più economico dello Studio, e la ragione è tecnica prima che estetica — **nessuna clip parla**. Il lip-sync è la parte cara e fragile della generazione; qui la voce è una sola, incisa dopo sul copione intero (`audio_modo = muto`, scene `audio_mode = muta`, `speech` NULL), e le clip ci vanno sotto: costano meno, si rifanno senza toccare l'audio, e non possono andare fuori sincrono perché non c'è niente da sincronizzare.

Due versioni, e la differenza non è di stile — cambia cosa si vede mentre la voce parla: `broll` non mostra nessuno (la prova sta nella cosa), `racconto` mostra il protagonista **che però non parla in camera**, e la bocca chiusa è un'istruzione scritta nel prompt. Nel racconto il volto si **alterna** con ciò di cui parla: in ogni scena è un ritratto lungo, e costa di più perché ogni clip col volto porta i suoi riferimenti.

Il copione si taglia dove la voce respira — a fine frase — e ogni clip dura quanto il pezzo che copre: più corta lascia un buco, più lunga lascia silenzio, e sono i due modi in cui un montaggio a voce unica si rompe senza che si veda prima del render. Le frasi troppo corte si accorpano (una clip da due parole costa come una da venti), quelle troppo lunghe si spezzano sulle virgole. Il piano si guarda a costo zero prima di premere: quante clip, quanti secondi, dove la voce corre.

**Chi parla in un copione a due voci** si legge, non si indovina: `lib/studio/copione-dialogo.ts` (**puro**, prove in `scripts/prova-dialogo.ts`) riconosce «Marco:», «HOST:», «D:»; il modello interviene solo quando non c'è niente da leggere, e il suo output **rientra dalla stessa porta** — si ricompone un copione marcato e lo rilegge la funzione pura, così durate, spezzamenti e avvisi restano gli stessi.

### Il copy si legge tutto

`lib/studio/copy-interprete.ts`: un copione vero è pieno di indicazioni senza forma — «(mostra il bite in mano)», «tono stanco», «in cucina», «B-ROLL: la confezione». Buttarle significa pagare una clip in cui il prodotto non c'è; tenerle nella battuta è peggio, perché il modello le **recita**. L'AI separa ciò che si sente da ciò che si vede e traduce il visto nelle impostazioni che la scena ha già: mani, emozione, parlato o b-roll, luogo, aspetto, chi parla.

Il parlato resta **verbatim** — il copy è del CEO, l'AI ne è il lettore. Quello che torna si valida (emozioni dal catalogo, durate nei limiti) e il parser di forma (`importa-copione.ts`) resta il fallback: senza Claude si importa comunque, con meno informazione e senza bugie. La risposta dichiara **come** ha letto.

### I luoghi: lo stesso controllo dell'avatar, e le inquadrature

Il «dove» è un'identità come il «chi». Un luogo (`studio_luoghi`) ha i riferimenti bloccati (la tavola vuota della stanza) e ora **le inquadrature** (`angolazioni`, migration 0149): la stessa stanza vista da camere precise — *camera di chi risponde*, *camera di chi conduce*, *totale*, *dettaglio* — ognuna un'immagine **vuota di persone**, pagata una volta e riusata in ogni ad girata lì. Prima le due camere del podcast nascevano dentro l'ad e morivano con lei.

La regola dei 180 gradi **si riusa, non si ricopia**: `lib/studio/luoghi-preset.ts` (puro, prove in `scripts/prova-luoghi-preset.ts`) costruisce le camere da `LATI` di `podcast-prompt.ts`, e il podcast, scegliendo un luogo con le inquadrature bloccate, mette la persona **in quella vista** (`luogo_url` per ruolo) invece che nella tavola generica.

Il catalogo `STUDI_PODCAST` sono dieci set già descritti nella forma che il prompt vuole — materiali, luce, arredo, palette, e «nessuno in campo» — scelti per aria e per pubblico. Sono una **base da adattare**: «da uno studio standard» crea il luogo col `preset` segnato e costa zero (è una descrizione); si cambia una riga e si generano le prove nello stile del brand. «Duplica per adattarlo» copia descrizione e preset ma **non** riferimenti né inquadrature: sono le immagini di *quella* stanza, e la copia è un'altra stanza da fare.

Le card della libreria si **aprono** (prima un luogo esistente non si poteva più toccare): rinomina, descrizione, avatar di casa, foto vera caricata come riferimento (vale più di qualunque descrizione: si riallega identica), prove con il riquadro che pulsa, elimina. Eliminare non tocca le scene che lo usavano né le prove pagate.

### Studio — la fabbrica creativa

Il manuale che mette in fila tutta la logica delle scene — dall'ingresso al render, con cosa vive nel codice e cosa solo nel database — è `dashboard/docs/studio-manuale.md`; i cataloghi (sezioni, flow, stili coi loro blocchi di prompt, formati, emozioni, ricette, lingue) sono in `dashboard/docs/studio-cataloghi.md`, **generato** da `scripts/esporta-cataloghi.ts` e da rilanciare dopo ogni modifica a un catalogo. `scripts/esporta-database.ts` scarica la conoscenza dello Studio dal database in JSON (e con `--file` i file del bucket), senza le tabelle che tengono chiavi: è il passo da fare prima di cancellare un progetto Supabase, insieme a un `pg_dump`.


Tabelle: `studio_avatars`, `studio_projects`, `studio_scenes`, `studio_assets`, `studio_jobs`.

L'avatar **non è una descrizione nel prompt**: è un record con immagini di riferimento bloccate, allegate a ogni generazione. È l'unico modo per avere lo stesso volto in tutte le clip.

Un avatar ha due insiemi distinti, e confonderli rovina la coerenza:

- le **foto di riferimento** (`studio_avatars.reference_urls`, max 6) sono il volto ed entrano in ogni generazione. Ci finiscono **solo i ritratti**, cioè i job avviati con `ancora: true`;
- la **libreria** (`studio_assets` con `avatar_id`) raccoglie tutte le scene e le clip fatte con lui: cresce senza limite e non tocca l'identità.

Il video parte sempre dall'immagine della scena (image-to-video). Generare una clip senza il frame iniziale è rifiutato: è il passaggio che tiene la coerenza.

I frame presi da un'ad di riferimento si marcano nel selettore a schermo pieno e si **riordinano col drag**: l'ordine sta in `studio_assets.idx` ed è la scaletta, non l'ordine di cattura.

Da `/api/studio/assets` ogni immagine prende più strade: `pulisci` (sottotitoli via, personaggio via, oppure soggetto isolato su greenscreen), `rifai` (stessa inquadratura, il nostro avatar e il nostro stile) e `anima` (image-to-video con durata, contesto e battuta). Lo stesso endpoint gestisce `riordina`, `scegli` ed `elimina`.

Le tre pulizie ricevono **solo** l'immagine di partenza: allegare i riferimenti dell'avatar cambierebbe la persona, e una pulizia è una modifica chirurgica, non un restyling.

La parentela degli asset è piatta: `parent_id` punta sempre al frame di origine, mai a una versione intermedia. Aprendo un frame si vedono tutte le sue versioni in una lista sola, e `chosen_id` dice quale va in copertina. Scegliere non distrugge nulla: si torna indietro quando la nuova è peggio della vecchia.

La tab **Finale** è il tavolo di consegna: materiale in ordine di montaggio, copy di ogni scena accanto al suo pezzo, download reale (fetch → blob) e scaletta `.txt`. Il montaggio si chiude fuori, in CapCut.

Eliminare un asset sgancia prima le scene che lo usavano e rimuove il file dallo storage solo se è nostro: gli URL dei provider scadono da soli. Eliminare un progetto porta via scene, asset e job, ma **non** le righe di `ai_spend`: quella spesa è stata fatta davvero.

### Il copy dai framework — il metodo

Il motore del copy (`/api/studio/flow`, azione `scrivi`) segue il metodo «argomento prima delle parole»: ogni sezione porta chi guarda un passo più vicino alla credenza che serve prima dell'offerta; la lingua è quella del CLIENTE come riportata nella Bibbia (le parole con cui descrive il suo problema convincono, quelle da azienda no); il meccanismo è unico e non si inventa. Chi è il cliente lo dice il **tenant** — `accounts.name` più la Bibbia nel contesto — non il codice: il prompt diceva «Sei il direttore creativo di ONYX, bite anti-russamento» a ogni brand della piattaforma, e il copy di un altro cliente veniva scritto per un prodotto non suo.

Dalla pagina `/studio/framework` il gesto è UNO: «Scrivi l'ad con questo» crea il progetto, applica il flow e scrive il copy dall'AI (opt-out col checkbox). Se il copy non parte, il progetto resta con la struttura e l'errore vero in mano: un passo di testo non si porta via il lavoro fatto.

### I flow di vendita — la lavagna

Un'ad non è una sequenza di scene: è un **flow**, cioè l'ordine in cui le informazioni devono arrivare perché qualcuno compri. Il catalogo sta in `lib/studio/flows.ts` e viene da 31 campagne reali scomposte sezione per sezione (VSL Flow Show Bible).

La struttura ha due livelli, e la separazione è il punto:

- **sezioni** — 63 mattoni, ognuno con `obiettivo` (cosa deve ottenere), `regola` (come si scrive), `concetto` (cosa deve far capire), `clip` (che ripresa conviene) e `durata`;
- **flow** — solo una sequenza di id di sezione.

Così l'AI che scrive non riceve «scrivi la scena 4»: riceve il compito preciso di quella posizione nella vendita. È la differenza fra copy utilizzabile e riempitivo.

Nella **Lavagna** (tab del progetto) si aggiungono sezioni dal catalogo, si chiede all'AI di svilupparle (`/api/studio/flow` azione `scrivi`), si confrontano le **varianti** e si sceglie, si butta ciò che non serve. Il copy costa millesimi, una clip costa cinquanta centesimi: si gioca qui.

L'**angolo** lo scrivi tu, altrimenti viene preso dalla Bibbia (`04-strategia/angle`). Mai inventato.

### Le varianti — cambiare l'apertura senza ripagare l'ad

Il bottone **Crea variante** sta nella barra del progetto, accanto a «Genera tutto»: si incolla il copy nuovo, una battuta per riga, e il sistema dice cosa cambia e cosa no. Codice: `lib/studio/variante.ts` (puro) e `app/api/studio/variante/`.

Perché non lo fa un modello: allineare due copioni è confronto di testo, non creatività. Un modello darebbe una risposta diversa a ogni chiamata, e «questa scena è la stessa di prima?» non ammette una risposta che cambia. L'allineamento è una **programmazione dinamica** su somiglianza di token (Dice) — non un confronto riga per riga, che con una scena inserita in testa direbbe che sono cambiate tutte.

### Le tre bande

Una coppia accoppiata finisce in una di tre bande (`banda()`), in ordine di quanto costa:

- **`uguale`** — battuta identica parola per parola: si riusa la clip, **audio compreso**. Non si paga niente.
- **`ritocco`** — somiglianza ≥ `SOGLIA_RITOCCO` (0,72), stesso visivo: **frame e regia restano**, e la clip esistente si **ridoppia** col lip-sync di Kling — 0,10 € invece dei 0,60 € di una clip nuova.
- **`cambiata`** — somiglianza bassa: frame, clip e regia si rifanno.

La banda di mezzo è nata da un caso vero, e il caso vero è quello che il CEO fa davvero: non «cambio l'apertura», ma **riscrivo l'ad per un altro pubblico tenendo la struttura**. Su un'ad da 28 scene riscritta da dropshipper a freelance l'allineamento è perfetto (1→1 fino a 28→28) e con due sole bande il verdetto era 5 uguali e 23 cambiate: corretto, e inutile — perché fra quelle 23 ce n'erano sei in cui cambiava solo il nome del personaggio («Luca guarda il telefono due secondi…» → «Guarda il telefono due secondi…», somiglianza 0,96), e rigenerare quel frame è pagare due volte lo stesso fotogramma. Riuso complessivo: da 5 su 28 (18%) a 11 su 28 (39%), che è la differenza fra una funzione che non conviene premere e una che conviene.

**La soglia è alta di proposito.** Il ridoppio rifà la bocca, non il gesto: se la battuta nuova descrive un'azione diversa, il labiale torna e il gesto no. Meglio mandare una scena dubbia fra quelle che rifanno tutto — costa 65 centesimi — che consegnare un'ad in cui il visivo non c'entra con l'audio.

**Una scena ritoccata non è «pronta».** Nasce con `status = 'ritocco'` (migration 0088): il materiale c'è e l'audio dice ancora le parole di prima. Se sembrasse `done`, l'ad si scoprirebbe sbagliata in montaggio. La consegna resta chiusa finché ci sono ritocchi aperti, e la terza ondata di «Genera tutto» li manda in lip-sync.

Quattro regole, e due sono nate da un errore vero scoperto provando la funzione sul copione di un'ad esistente:

1. **«uguale» significa battuta identica**, non simile all'88%. Riusare una clip significa riusare il suo **audio**: una parola cambiata fa dire alla clip una cosa e al copione un'altra, e lo scopri guardando l'ad montata. La normalizzazione toglie solo ciò che non si sente — maiuscole, accenti, punteggiatura, numerazione incollata. La banda `ritocco` **non viola questa regola**: non riusa l'audio, lo rifà — riusa soltanto il fotogramma.
2. **Una scena vecchia e una nuova adiacenti sono una sostituzione**, non una cancellazione più un'aggiunta. Senza questa lettura, cambiare l'apertura produceva una variante con **due** aperture: la vecchia tenuta e la nuova aggiunta sopra. Non adiacenti restano separate.
3. **Una battuta cambiata perde il materiale.** Resta lo slot (sezione, inquadratura, luogo, umore), ma frame, clip e regia si rifanno: un frame vecchio sotto una battuta nuova è un'ad in cui il visivo non c'entra con quello che si sente, e la regia è la traduzione visiva di quella frase.
4. **La voce unica non si copia.** Era cronometrata sul copione di prima; con una battuta cambiata i tempi non tornano.

Alla creazione la **regia** delle scene nuove viene scritta subito (`lib/studio/regia-ai.ts`): la battuta è la tua e non si tocca — il testo del CEO è il testo dell'ad — quello che manca è la sua traduzione visiva. Il contesto è l'ad intera **comprese le regie delle scene riusate**, perché una variante monta insieme clip vecchie e nuove e uno stacco fra due mondi visivi si vede; per una battuta sostituita si passa anche la regia di prima, non per ricopiarla ma perché ambiente, luce e palette restano quelli. Costa millesimi: è testo.

**Immagini e clip non partono.** Si revisiona la regia prima di pagare i frame: è l'unico passo del flusso in cui una revisione costa zero e salta un conto. E se Claude non è collegato la variante resta comunque — un passo di testo non si porta via un progetto già creato: lo dichiara e la regia si scrive a mano nello Storyboard.

`confronta` non scrive niente e non chiama nessun modello, quindi il piano si guarda a costo zero quante volte si vuole; `crea` **ricalcola** lo stesso allineamento dagli stessi input invece di fidarsi del piano rimandato dal browser. Il numero da leggere è il risparmio: se una variante non riusa nessuna clip non è una variante, è un'altra ad — meglio saperlo prima di premere.

Le scene della variante si inseriscono in **un batch sole colonne uguali**, e non è un dettaglio di stile: PostgREST costruisce un unico INSERT con l'unione delle colonne di tutte le righe, e una riga che non dichiara una chiave riceve **NULL, non il default della tabella**. Le righe clonate portano trenta colonne, una scena aggiunta ne porterebbe quattro — e si prenderebbe NULL su `variants`, `ref_urls`, `audio_mode`. Per questo una scena aggiunta nasce da una scena esistente **svuotata**: la forma viene da una riga che i vincoli li rispetta già.

Le righe di `studio_assets` delle scene riusate vengono clonate con `meta.riuso_da`, così la variante è completa da sola. Da qui una correzione al cestino della libreria: lo sgancio delle scene è **limitato al progetto dell'asset** (era su tutto il brand) e il file dello storage si rimuove **solo se nessun'altra riga o scena lo usa** — senza, eliminare un'immagine dalla variante avrebbe bucato l'ad originale.

Le prove stanno in `dashboard/scripts/prova-variante.ts` e comprendono **due** copioni veri: un'ad da 18 scene con l'apertura cambiata (17 clip riusate, una da rifare) e un'ad da 28 scene riscritta per un altro pubblico (5 uguali, 6 ritocchi, 17 cambiate). Il secondo è quello che tiene onesta la soglia del ritocco: se qualcuno la alza o la abbassa, quel conto cambia e la prova lo dice.

### L'idea creativa dentro la regia

In alto a destra della regia, in ogni scena dello Storyboard, c'è **✦ idea creativa**: si scrive cosa si vuole vedere in più («il pelato resta impassibile mentre intorno esplodono coriandoli») e l'AI la **integra nella regia che c'è già** — ambiente, luce, palette, inquadratura e personaggi restano quelli, cambia solo ciò che l'idea richiede.

Perché non è il campo «Direttive clip»: quello attacca il tuo testo in coda al prompt così com'è, e il modello ne fa quello che vuole. Qui l'idea viene **tradotta nel linguaggio visivo della scena** e il risultato è la regia riscritta: testo che rileggi e correggi prima di pagare un frame. È la differenza fra dirigere e sperare, e costa millesimi contro i cinquanta centesimi di una clip sbagliata.

Tre regole ferme (`app/api/studio/adatta/`, azione `regie` con `idea`):

- **vale su una scena sola.** La stessa trovata integrata in otto scene non è un'idea, è un tic;
- **se l'idea contraddice la battuta, vince la battuta.** L'idea si realizza nel modo che non la smentisce: il copy è già approvato, l'idea è un'aggiunta visiva;
- **una scena composta non perde il layout.** Integrando un'idea in uno split-screen, il layout resta anche se il modello non ridichiara lo split: azzerarlo staccherebbe in silenzio le foto del secondo personaggio — è il layout che le allega etichettate per lato — e la scena verrebbe generata con un volto solo.

### Il monologo del cattivo — l'architettura dell'animazione

L'architettura di copy più forte del formato animato, e la ragione per cui animazione e vendita vanno d'accordo: la spina dorsale è quella di sempre — problema → meccanismo → soluzioni fallite → soluzione → prova → offerta — ma **recitata da personaggi** invece che raccontata. L'animazione è ciò che rende visibile ogni voce.

La parte che la rende più redditizia di un'ad in UGC è proprio la **spiegazione del meccanismo**: nel parlato di una persona è il pezzo noioso che si attraversa di corsa, qui è la parte più guardabile.

Le quattro sezioni che completano l'architettura (`lib/studio/flows.ts`):

- `difese_nemico` — il cattivo si vanta delle difese che ha costruito. Devono essere strutture **fisiche e vedibili**, perché più avanti le vedremo cedere. È il momento in cui chi guarda smette di sentirsi stupido: non ha fallito, è stato ostacolato;
- `confessione` — ogni alternativa già provata **ammette il proprio limite** in prima persona, non il proprio male: un limite tecnico e verificabile, mai un insulto. Da due a quattro voci;
- `squadra_ingredienti` — un ingrediente per volta, **un compito ciascuno**, e il compito risponde a una difesa nominata prima. Da tre a cinque, poi si fermano;
- `contenitore` — il prodotto **non parla e non si presenta**: arriva e i personaggi entrano dentro di lui. Se parla come gli altri diventa un personaggio fra tanti; se li contiene, diventa l'unico modo di averli tutti.

Due flow li usano: `monologo_cattivo` (9 sezioni, ~65s — serve un prodotto con più ingredienti e un pubblico che ha già provato altro) e `processo_confessioni` (7 sezioni, ~54s — la sezione «soluzioni fallite» portata a fare da spina dorsale, recitata come un'aula di tribunale; più corto e più facile da girare, perché le voci si somigliano e le clip si riusano).

### La rotazione degli stili

Il vantaggio di questi formati non è che sembrino veri: è che sembrino **diversi**. Un'ad che si vede benissimo non essere stata girata da una persona è un vantaggio, non un difetto — nel feed è contrasto, e il contrasto è ciò che ferma il pollice.

Da qui la regola: **si ruota, non si ripete finché muore**. Ogni template decade, e la rotazione è come si corre più veloce del decadimento. Il selettore della nuova ad conta gli stili degli **ultimi otto progetti** del brand e lo dice: badge sul singolo stile, e un avviso in testa dalla terza volta (due possono essere una serie voluta, tre sono un'abitudine). Otto e non tutti: quello che hai fatto sei mesi fa non conta più.

La famiglia `animazione` copre i due stili che mancavano al giro: `anime` (energia alta, under 30, regge male le spiegazioni lente) e `cartoon_retro` (nostalgia anni '50, pubblico sopra i 45, e l'unico in cui il cattivo risulta simpatico invece che minaccioso).

Lo stile `cgi_meccanismo` è a parte perché il suo vantaggio non è estetico ma di **accesso**: la camera entra dove una telecamera non entra — intestino, articolazione, follicolo. È l'unico modo di far vedere un problema invisibile, e va chiesto esplicitamente *dentro e in movimento*: senza, il modello consegna un diagramma da libro di scuola, e un diagramma non tiene nessuno.

### I tre livelli: fondamentali, formato, stile

Studiando come lavorano gli strumenti dedicati (Starpop e le sue skill) è emerso il livello che mancava. Non sono due strati ma tre, e confonderli è ciò che produce clip incoerenti:

1. **Fondamentali** (`lib/studio/formati.ts` → `FONDAMENTALI`) — valgono ovunque:
   - *ogni generazione è a sé*: il modello non ricorda niente, quindi ciò che deve restare uguale va **ri-descritto e ri-allegato** ogni volta. «Lo stesso personaggio di prima» non significa nulla;
   - *i riferimenti vanno etichettati*: con più immagini allegate, senza dire quale è cosa il modello le **fonde**;
   - *le battute si scrivono*, fra virgolette, con l'emozione dichiarata;
   - *formato e durata sono impostazioni*, mai testo del prompt;
   - *la metafora è la controfigura della promessa*: il dramma lo porta il visivo (il palloncino che si sgonfia, il parabrezza che si pulisce), il copy resta sobrio e verificabile. Visivo estremo + copy sobrio è un'ad forte che resta in aria; copy che promette su visivo tiepido è un'ad debole che viene anche bloccata — ed è la tentazione naturale del formato, perché una promessa scritta costa niente e la metafora costa una clip;
   - *il girato resta pulito da testo*: le scritte sono un livello del montaggio.

2. **Formato** = protocollo di produzione, non estetica. `personaggio_parlante` (dialogo nativo, personaggio bloccato) e `progressione` (voce narrante unica, clip mute). Sbagliare protocollo non dà un video brutto: dà un video che non si monta.

3. **Stile** = un **blocco bloccato** che va **in testa** al prompt, verbatim, più la frase anti-deriva, la posizione della camera, il vocabolario di movimento e la tabella sintomo→rimedio. La famiglia `paper` ha cinque sotto-stili con questa struttura completa.

Regola ferma: **il blocco di stile apre il prompt**. Messo in coda il modello lo tratta come una nota a margine e produce la sua estetica di default — era così fino a questa versione.

### Il testo dentro l'immagine, e l'italiano

Su una statica il testo **è** l'ad, e il punto in cui i motori sbagliano non è quello che ci si aspetta. Misurato su Flux 2 con un hook italiano vero (job 885, 04/09/2026):

- gli **accenti escono giusti** — `é è à È` e il simbolo `€` resi correttamente al primo colpo;
- le **parole italiane si rompono**: «svegli» è diventato «sveggi», «così» è diventato «cosìì». Il modello disegna forme di parole che conosce poco, e una lettera in più non si vede finché non la si legge.

Da qui due regole. La prima sta in `lib/studio/testo-immagine.ts` (**puro**, prove in `scripts/prova-testo-immagine.ts`) e distingue due problemi che sembrano uno solo: la **punteggiatura tipografica** si normalizza (apostrofo curvo, caporali, puntini di sospensione, trattino lungo, spazi unificatori) perché è lo stesso testo senza i glifi che escono storti; gli **accenti non si toccano** — «perche'» non è italiano, è un ripiego da tastiera — e si **dichiarano al modello uno per uno**, perché «scrivi gli accenti» il modello lo tratta come decorazione. La seconda non è codice: **il testo di una statica si rilegge nell'immagine prima di pubblicarla**, e le parole corte e comuni sono le più sicure.

### I motori Flux su KIE

`flux-2/pro-text-to-image` (da zero), `flux-2/pro-image-to-image` e `flux-2/flex-image-to-image` (1-8 riferimenti in `input_urls`, la variante flex è quella per la tipografia). Prompt fino a 5.000 caratteri, `resolution` 1K o 2K.

**Flux 3 non è chiamabile**: KIE lo ha annunciato ma è in early access a fasi, senza id pubblici né schema di input. Un id inventato non fallisce al build — fallisce al primo job, dopo aver prenotato il budget (è già successo con `google/veo3-fast`, che resta in catalogo disattivato per questo). Quando gli id usciranno, Flux 3 entra come una **riga** di `ai_models`: aggiungere un motore non è un deploy.

### I motori KIE — misurati, non elencati

Studio del 09/09/2026 sui modelli nuovi del market KIE, con prove vere (progetto usa-e-getta, poi cancellato; job 886–889) e i 60 giorni di `studio_jobs` alle spalle. Le regole nate da lì:

- **l'audio nativo si paga solo dove si sente.** Kling 3.0 con `sound: true` costa ~20 crediti/s, e era acceso su OGNI clip: mute, inserti e doppiate — dove la voce arriva da ElevenLabs e il lip-sync la sostituisce. Sulle ads italiane la doppiata è ogni clip. Ora la scena decide (`genera-scena.ts` → `audioNativo`, vero solo su strada `nativa` con parlato) e il catalogo dice come si chiama l'interruttore (`extra.audio_field`: Kling `sound`, Wan `audio`). Senza dichiarazione non si manda niente: un campo inventato fa rifiutare la richiesta prima che il job esista;
- **il motore silenzioso si sceglie da solo, e lo dice.** Wan 2.6 Flash (`wan/2-6-flash-image-to-video`): 20 crediti per 5 s, 51 s di attesa, 716×1284 a 30 fps, movimento fedele al frame — un quinto di Kling. `motoreSilenzioso()` (`lib/studio/modelli-input.ts`, **puro**, prove in `scripts/prova-modelli-input.ts`) lo prende per scene mute, inserti e voce fuori campo quando l'ad non ha un motore impostato; il candidato lo dice il catalogo (`extra.ruolo = "silenzioso"`), non un id nel codice; una clip che parla resta sul motore che parla anche se sarà doppiata (il lip-sync su Wan non è misurato); la scelta compare nell'avviso della generazione. Migration 0155, riga di piattaforma più una per ogni brand con Kling;
- **le durate ammesse stanno in tabella** (`extra.duration_values`: Wan 5/10/15): `costruisciInput` arrotonda alla prima ammessa sopra, altrimenti il provider rifiuta. Anche questo metadato, come `audio_field` e `seed_field`, non parte verso il fornitore;
- **un id inventato non fallisce al build**: `hailuo/2-3-image-to-video-standard` (la doc mostra solo `-pro`) ha risposto «Internal Error» al primo job. Resta in catalogo **spento** perché `ai_spend` lo referenzia — le righe del catalogo non si cancellano, si spengono;
- **Grok Imagine** funziona (14,4 crediti per 6 s, 32 s) ma esce a 400×736 e vuole il prompt in inglese: non è risoluzione da consegna, spento;
- **cosa non conviene**: OmniHuman 1.5 costa più di Kling (premium, non un risparmio); Z-image e Seedream 5 lite costano un decimo di Nano Banana ma **non accettano riferimenti**, quindi solo per frame senza avatar; Flux 3 resta non chiamabile.

Il candidato per il parlato italiano è un'altra strada, non un altro motore: oggi la doppiata paga Kling (~160 cr) più il lip-sync (80 cr, con **5 fallimenti su 21**); InfiniTalk in modo `voce` (~6 cr/s, audio-driven, labiale vero) la farebbe a un quinto. Va misurato sulla qualità della recitazione prima di cambiare il default.

### Le regole dei prompt video

Da `lib/studio/prompting.ts`, e nessuna delle due si intuisce guardando il risultato:

1. **Ogni durata regge un numero preciso di parole** (5s→13, 8s→22, 10s→35, 15s→70). Sforare non allunga la clip: il modello accelera il parlato o taglia la frase. Il contatore è sotto ogni speech, nello storyboard e nella lavagna.
2. **Le mani vanno dichiarate.** `studio_scenes.shot`: `prodotto` (lo tiene e lo mostra) o `libere` (gesticola, e *nessun oggetto compare in mano*). Se non lo dichiari, il modello ci mette qualcosa — spesso un prodotto che non è il nostro.
3. **Il prompt ha un tetto, e sta in tabella** (`ai_models.prompt_max`, 2500 per Kling, 1500 per Wan) — ed è quello del modello **che verrà usato**, non del predefinito del progetto. Si leggeva quello di Kling anche quando la clip andava sul motore silenzioso: il prompt si comprimeva a 2500 e il fornitore lo tagliava in coda a 1500, proprio dove stanno la bocca chiusa e l'anti-deriva (su 49 clip Wan: 34 tagliate, la bocca chiusa persa in 9 su 10, l'anti-deriva in 28). Stessa regola per gli slot dei riferimenti di un frame: si contano sul modello chiesto. Il motore del ridoppio sta in un posto solo (`MODELLO_LIPSYNC` in `modelli-input.ts`): due file puntavano ancora a `kling/lip-sync`, rifiutato e fuori catalogo. Oltre, il provider rifiuta — e il rifiuto arriva *prima* che il job esista. Il prompt non si tronca in coda: `comprimi()` **sacrifica** in un ordine dichiarato — versioni corte dei blocchi generici, poi si buttano, e solo alla fine si accorcia la regia al confine di una frase. Battuta e blocco di stile non si toccano mai: la battuta è le parole a cui si aggancia il lip-sync, lo stile è ciò che tiene l'ad nello stesso mondo visivo. Un prompt senza quelli non è più corto: è un'altra clip.
4. **L'anti-deriva chiude ogni prompt video** (`NON_DERIVARE`): tre parole per tre derive diverse — il personaggio che cambia design, la faccia che si deforma dentro la clip, il set e i vestiti che cambiano fra un'inquadratura e l'altra. Sono i tre modi in cui un'animazione si scopre generata, e si scoprono in montaggio, cioè dopo aver pagato tutte le clip.
5. **L'identità di un personaggio ha tre fonti diverse**, e la frase di chiusura cambia con la fonte (`descriviPersonaggio(nome, descrizione, fonte)`): `foto` quando sono allegate le foto dell'avatar, `frame` in image-to-video dove l'unica immagine allegata è il fotogramma di partenza, `testo` quando non c'è nessuna immagine — il caso dell'animazione. Dire «come nelle immagini di riferimento» quando non ci sono immagini allegate insegna al modello a immaginarsele.

**Un fallimento all'avvio lascia una riga.** Quando il provider rifiuta, la prenotazione viene rilasciata e prima non restava niente in `studio_jobs` — nessun errore in pagina, la scena in bozza, e da fuori sembrava un blocco del sistema. L'unica traccia era la nota su `ai_spend` in stato `released`, che nessuno guarda. È la stessa famiglia dell'audit che tace: ora la riga esiste con `status = 'error'` e l'errore vero dentro, così compare nel pannello, negli avvisi e nella diagnosi.

Un cattivo di plastilina non ha foto: la sua identità **è** il blocco di testo. `schedaPersonaggio()` si ferma a **tre tratti** di proposito — una scheda lunga viene compressa dal modello, e ogni generazione ne comprime una parte diversa, che è esattamente come si ottiene un personaggio che cambia faccia. Il blocco si ricopia parola per parola in ogni prompt: due parafrasi dello stesso personaggio sono due personaggi.

Il prompt si monta nell'ordine che i modelli eseguono meglio: cosa si vede → come è ripreso → cosa fanno le mani → cosa dice parola per parola → stile. La battuta va ripetuta due volte (istruzione + script) perché è così che il lip-sync si aggancia alle parole esatte.

### Una clip muta è un protocollo, non una clip senza battuta

Cinque regole nate tutte dallo stesso posto: un'ad intera a voce fuori campo (26 clip, progetto 66) guardata clip per clip dopo averla pagata. Nessuna si intuisce leggendo il prompt — si vedono solo nel girato.

1. **Le mani appartengono a una persona.** Il blocco `MANI_TESTO` entrava in *ogni* clip, comprese le macro di prodotto dichiarate «no people, no hands» e le anatomie scorticate. Su quelle scene non precisa niente: **inventa**. Nel girato è uscita una mano gigante dentro una macro e, in una clip, una donna vera che entra in campo col prodotto in mano. Ora la riga entra solo dove c'è un personaggio dichiarato — o un selfie, che è una persona che si riprende da sola.
2. **«As they talk passionately to the camera» non può stare in una clip muta.** Era la coda fissa del blocco delle mani, e contraddiceva «nobody speaks» due righe sopra, nello stesso prompt. Il modello ne esegue uno dei due, e quale si scopre guardando: bocche che si muovono, mani che salutano l'obiettivo. `MANI_MUTA` sono le stesse tre righe senza quella coda.
3. **La bocca chiusa si dice al POSITIVO, in coda, e non si comprime.** «The mouth does not move», provato su una clip vera, non basta: davanti a un primo piano verticale il modello ha un solo schema — una persona che parla — e una negazione non gliene offre un altro. `BOCCA_CHIUSA` dà alla faccia un'altra cosa da fare (labbra premute «come se tenesse qualcosa in bocca», espressione su occhi, sopracciglia e testa) e chiude il prompt, dove si legge per ultimo. È `sacro`: resta anche col prompt al limite del provider. Per la stessa ragione il blocco del movimento ha una versione muta: «performs the action of **the line**», con un volto in campo, è un invito a dire la battuta.
4. **La battuta entra come senso, ma solo dove non c'è una bocca.** Su una clip muta lo speech non va al lip-sync — giusto — ma non andava nemmeno alla regia: il modello sapeva come muovere la camera e non cosa quell'inquadratura deve far capire, e una pila di monete che significa «il preventivo del dentista» diventava una pila di biscotti. Ora la narrazione entra come contesto dichiarato **sui soli piani senza volto** (prodotto, anatomia, oggetti): darla fra virgolette a un primo piano significa darla da recitare, e il volto la recita.
5. **Chi parla non si taglia, chi tace non si allunga.** Sui motori che accettano solo certe durate (Wan: 5, 10, 15) si prendeva sempre la prima *sopra*: giusto per una battuta, sbagliato per una clip muta, dove non c'è nessuna frase da tagliare e i secondi in più il modello li riempie **inventando**. 20 clip su 26 erano state allungate così. Ora muta → la più vicina, a parità si scende (`durataAmmessa`, puro).

E la regola che tiene insieme il conto: **il motore da un quinto non prende una clip che porta un volto da tenere uguale.** Wan 2.6 Flash è fedele al frame su un prodotto o un'anatomia; su 14 clip con un personaggio in campo il volto derivava verso un altro volto *dentro la stessa clip* — clay che diventa semi-realistico, e una deriva si scopre in montaggio, cioè dopo aver pagato tutte le clip. `motoreSilenzioso` riceve `identita` e si tira indietro; l'inserto b-roll è l'eccezione, perché in un inserto il volto non si eredita per definizione.

Prove: `scripts/prova-modelli-input.ts` e `scripts/prova-prompt-limite.ts`.

### La libreria b-roll — il magazzino del girato

`/studio/libreria`, codice `lib/studio/libreria.ts` (**puro**, prove in `scripts/prova-libreria.ts`), rotta `app/api/studio/libreria/`, migration 0158.

Non nasce una tabella nuova, e non è una scelta di comodo: in `studio_assets` c'erano già **607 clip generate** e 15 file caricati. Una `media_library` accanto sarebbe la seconda verità sullo stesso file — lo stesso errore di un `provider_costs` accanto ad `ai_spend`. Quello che mancava non era un posto: erano le informazioni che un montatore tiene su ogni pezzo di girato, e senza le quali 607 clip sono un mucchio. Le colonne si aggiungono dove le righe già stanno; l'orientamento si **calcola** da larghezza e altezza e «dove è già stata usata» è una **view** sulle scene (`v_media_usi`) — un contatore scritto diverge al primo montaggio cambiato.

Un video girato col telefono entra nella stessa tabella con `source = 'upload'`: per chi monta, un pezzo girato e una clip generata sono la stessa cosa, e tenerli in due posti è il modo di non trovarli in nessuno dei due.

**Chi può stare sotto un beat** lo decidono filtri, non punteggi — nessuna somiglianza di testo compensa una bocca che si muove:

1. **sotto una voce fuori campo nessuna clip può parlare**, e «non sappiamo se parla» vale come no. Su un materiale non schedato il dubbio costa un montaggio da rifare, mentre dichiararlo costa una spunta;
2. il **formato**: un 16:9 dentro un 9:16 sono due fasce nere. Un file senza misure non si scarta — il buco è nella scheda, non nel girato — e si dichiara;
3. i **diritti**: `solo_studio` è il materiale che si guarda e non si manda in onda (un frame preso da un'ad altrui). Senza questa riga la libreria diventa il modo più rapido di pubblicare la roba di un altro;
4. lo **stile**, solo quando entrambi lo dichiarano: un girato vero non ha uno stile del catalogo, e scartarlo per questo toglierebbe dalla libreria proprio il materiale del CEO;
5. la **stessa clip mai due volte nella stessa ad**: chi guarda non ricorda da dove viene un b-roll, ma si accorge benissimo di averlo già visto trenta secondi prima.

`pianoLibreria` dice, per ogni beat, cosa si riusa e cosa si genera **col motivo scritto**: «non ce l'ho» e «ce l'ho ma copre 5s su 12» sono due problemi con due prezzi diversi — il secondo si risolve spostando un taglio. E il riuso **va guadagnato**: sotto `SOGLIA_RIUSO` si genera anche se qualcosa di vagamente simile c'è, perché riempire un beat con «quasi» produce un'ad che non racconta niente, e quella differenza si paga in conversioni, non in euro.

### Il titolo italiano è il passo senza cui la libreria non serve

Misurato sulle righe vere del brand, non ipotizzato: una VSL italiana cercata contro 70 clip schedate **solo dal loro prompt inglese** riusa **zero** clip su tre; le stesse clip, con un titolo italiano in scheda, le riusa **tutte e tre**. Il prompt che ha generato una clip è in inglese, è lungo, ed è quasi identico fra venti varianti della stessa cosa: descrive *come è stata fatta*, non *cosa si vede*.

«Dai un nome alle clip» (`lib/studio/scheda-ai.ts`, fonte `studio-scheda-libreria`) legge il prompt e scrive titolo e tag in italiano. Tre confini: scrive **solo** quello che è nel prompt — un tag inventato è peggio di un tag mancante, perché la ricerca ci crede; un id che il modello si inventa si **scarta**, perché un aggancio sbagliato non fallisce, mette il titolo di una clip su un'altra; e **un titolo scritto a mano non si sovrascrive mai** (`is("titolo", null)` anche nell'update).

### Le clip che carichi si classificano da sole

`lib/studio/classifica-clip.ts` (**puro**, prove in `scripts/prova-classifica-clip.ts`), `lib/studio/classifica-ai.ts`, azione `classifica` di `/api/studio/libreria`. Una clip girata entrava col nome del file («IMG_4412»), il tipo scelto a mano e «se qualcuno parla» vuoto — i tre buchi che la tengono fuori da ogni piano: sotto una voce fuori campo «non sappiamo se parla» vale come no, e un b-roll perfetto restava in magazzino. «Dai un nome alle clip» non poteva aiutare: legge il **prompt**, e una clip girata non ne ha.

Ora la classificazione ha **due fonti, e ognuna decide solo quello che sa**: tre **fotogrammi** estratti nel browser (`istantiFotogrammi`: dentro, a metà, verso la fine, lontani dai neri) li guarda un modello e scrive titolo, tag, tipo, chi è in campo, dove; **se qualcuno parla** lo dice la **trascrizione** del file (Scribe) — tre parole o più parla, vuota è muta, una o due non decide; un video **senza traccia audio** (Scribe risponde `invalid_audio`, come su tutte le clip Wan mute: misurato dal vivo) è muto per definizione e lo si dichiara (`senzaTracciaAudio`) — perché un fermo immagine con la bocca aperta può essere uno sbadiglio, e il parlato è il campo che decide il riuso. Il server non esegue ffmpeg: i fotogrammi (JPEG 512 px, massimo quattro) arrivano dal browser, dal file locale all'upload o dallo storage (CORS aperto) per le clip già caricate.

Regola sopra le due: **si riempiono i buchi, non si corregge una persona.** Titolo, tipo, soggetto, luogo, note, parlato e copione scritti a mano non si toccano; il nome del file non è un titolo (`meta.titolo_da_file`) e si sostituisce; i tag si uniscono; un tipo fuori catalogo diventa null. All'upload il tipo parte da «Riconoscila da sola»; «✦ Classifica le mie clip» fa le caricate prima, dieci per giro.

**Le clip generate si classificano dalla loro scena** (`tipologiaDaScena` in `cartelle-libreria.ts`, **pura**, azione `tipologie_dalle_scene`): un inserto è b-roll, un volto che dice la battuta è talking head (e l'avatar diventa «chi appare»), una scena muta senza volto è b-roll o prodotto, il protagonista muto è lifestyle; parla-senza-volto non si indovina. Prima tutte le generate restavano in «Da classificare» e il bottone che classifica guardava solo le caricate: un buco che nessun clic chiudeva. Solo dove la tipologia manca (condizione anche nell'update).

**La pagina è una barra sola**: cerca (titolo, tag, chi, dove, copione, `CLP-…`), «＋ Carica», **«✦ Metti in ordine»** col numero di quello che aspetta — i tre passi che erano tre bottoni (tipologia dalle scene, nome italiano, classificazione delle caricate), in fila e ognuno col suo esito — e «Altro» per quello che si usa una volta al mese (tipo di caricamento, foglio CSV, pacchetto). La scaletta scelta per un'ad è una barra in fondo che segue lo scorrimento. Le card dicono tre righe (nome, durata · formato · parla, da dove viene): il prompt intero sta in «Dettagli». I conteggi delle schede escludono le archiviate, come l'albero: due numeri diversi per la stessa libreria sono una pagina che mente. Il contenitore della griglia si chiama `lib-vista`: un vecchio `.lib-griglia` a griglia chiudeva la griglia vera in una colonna sola.

### Le cartelle della libreria, e il pacchetto per chi compra il brand

`lib/studio/cartelle-libreria.ts` (**puro**, prove in `scripts/prova-cartelle-libreria.ts`). Seicento clip in una griglia non si guardano: si aprono per **uso**. Due livelli e non tre — cartella (a cosa serve) e sottocartella (chi o dove); un terzo è il punto in cui un archivio diventa un labirinto: talking head per **chi appare**, b-roll per **luogo**, prodotto per **uso** (packshot, unboxing, dimostrazione), prove e ads intere per **angolo**, immagini per **origine** (statiche, frame delle ads, caricate, avatar), voci e audio, «da classificare», riferimenti, scartate.

- **Le cartelle si calcolano, non si scrivono.** Sono una lettura della scheda: si cambia la tipologia e la clip cambia cartella da sola. Una cartella in tabella sarebbe un valore calcolato che smette di essere vero alla prima scheda corretta;
- **l'ordine dei controlli è il punto**: i **riferimenti** (`solo_studio`, `source = reference`) vincono su tutto — un frame di un'ad altrui finito fra le «Immagini» si pubblica credendolo nostro —, poi le scartate, poi audio e immagini per tipo, poi le clip per tipologia;
- **senza tipologia una clip è «Da classificare»**, mai indovinata da un prompt: un b-roll fra i talking head è una clip che parla sotto una voce fuori campo. Il conto dei da classificare si dichiara accanto all'albero;
- «cucina», «Cucina» e «cùcina» sono **una** sottocartella (`chiaveSotto`); quelle senza il campo («Chi appare: da scrivere») vanno in fondo, perché sono un buco e non un posto.

**Il pacchetto** (`/api/studio/libreria?pacchetto=1`, l'indice da solo con `?indice=1`) è il passaggio di mano dell'exit: uno **script** `node <file>.mjs` che ricrea la libreria in cartelle sul computer di chi la riceve, con `indice.csv` (la scheda di ogni file, percorso compreso) e `LEGGIMI.md` (cosa c'è, dove, cosa non si pubblica). Non uno zip: seicento clip sono gigabyte, e una funzione serverless che li impacchetta li perde a metà. Ogni file comincia col suo codice `CLP-…`; i nomi passano da `nomeSicuro` (un titolo è testo libero, e una barra o un «..» dentro un titolo creerebbe cartelle o uscirebbe dall'archivio) e lo script ricontrolla comunque che ogni percorso resti dentro la radice. Si rilancia senza riscaricare quello che c'è; un file che non scende finisce in `non-scaricati.txt` col motivo. Il caricamento non ha più il tetto di dodici file: chi vende carica l'archivio intero in un giro, con l'avanzamento scritto.

Dallo stesso giro: la pagina della libreria **non leggeva le colonne della scheda**, quindi tipologia, chi appare, luogo e copione scritti nella «Scheda» si riaprivano vuoti alla ricarica.

### L'archivio dei file — Supabase o AWS S3, una porta sola

`lib/archivio.ts` (regole in `lib/archivio-conti.ts`, **puro**, prove in `scripts/prova-archivio.ts`; guida di configurazione in `dashboard/docs/archivio-aws.md`). Video, foto e audio passavano dal bucket `studio` di Supabase da nove punti diversi, e tre riconoscevano «un file nostro» ognuno a modo suo (host di Supabase, prefisso `/storage/v1/object/public/`, segmento `/studio/`). Ora caricare, firmare un caricamento dal browser, leggere l'URL pubblico, verificare che un file esista e cancellarlo passano da qui: `carica`, `firmaCaricamento`, `urlPubblico`, `esiste`, `rimuovi`, `eNostroArchivio`, `hostArchivio`. Non si scrive più `storage.from("studio")` fuori da questo file.

- **Dove vanno i file nuovi lo decide l'ambiente**: senza variabili, Supabase come prima; con `ARCHIVIO_S3_BUCKET`, `ARCHIVIO_S3_REGIONE`, `ARCHIVIO_S3_ACCESS_KEY_ID`, `ARCHIVIO_S3_SECRET_ACCESS_KEY` (più `ARCHIVIO_S3_URL_PUBBLICO` per CloudFront), S3.
- **I nomi sono nostri, non `AWS_*`**: su Vercel le funzioni girano su Lambda, che imposta da sé `AWS_REGION` e le chiavi del proprio runtime, e Vercel riserva quei nomi. Letti quelli, ogni funzione in produzione avrebbe visto «S3 a metà» e bloccato i caricamenti; le credenziali si passano esplicite all'SDK per la stessa ragione.
- **S3 a metà non ripiega su Supabase**: i caricamenti si fermano con l'errore che nomina cosa manca. Un file scritto nel posto sbagliato si scopre il giorno in cui lo si cerca in quello giusto.
- **I file di prima non si spostano da soli**: restano su Supabase e restano nostri — `posizione()` riconosce Supabase (pubblico e firmato) e S3 (dominio pubblico e i due indirizzi diretti del bucket, così aggiungere CloudFront non rende «estranei» i file caricati prima). Senza questo, il travaso avrebbe riscaricato all'infinito ogni file su S3, e il filtro SQL del travaso esclude tutti gli host dell'archivio, non solo quello di Supabase.
- **Il browser carica sempre con un PUT su un indirizzo firmato**, e un URL firmato di Supabase e uno di S3 si usano allo stesso modo: le venticinque schermate che caricano file non sono cambiate. Il tipo del file non entra nella firma, così ogni schermata manda il suo `Content-Type`.
- **La consegna del render ora rifiuta un URL che non è del nostro archivio**: prima, se il percorso non conteneva `/studio/`, la verifica dell'MP4 si saltava.
- In **Integrazioni** una riga dice dove stanno finendo i file, e cosa manca se S3 è a metà. Mai le chiavi.

### Le ads nuove pescano dalla libreria

`lib/studio/libreria-riuso.ts` → `riusaPerInserti`. Il riuso esisteva solo nel percorso voce fuori campo; gli inserti b-roll nascevano in bozza e «Genera tutto» li pagava anche col girato già schedato. Ora passa dalla **stessa funzione pura** (`pianoLibreria`) in tre momenti: quando un inserto si aggiunge a mano, quando gli inserti si propongono (anche quelli automatici dopo il copy), e prima di accodare «Genera tutto». Stesse regole: l'inserto è muto per costruzione, la clip non torna due volte nella stessa ad, sotto `SOGLIA_RIUSO` si genera. Si scrive solo su un inserto **senza** clip (condizione nell'update), la riga si clona con `riuso_da`, e il resoconto dice quali codici sono stati presi. Dalla Direzione, «↺ Prendili dalla libreria» lo rifà sugli inserti esistenti.

**Una scena con la clip non paga il frame.** Le scene riprese dalla libreria arrivano con la clip e senza frame, e `pianoAccodamento` accodava comunque un'immagine: il frame serve solo a far partire una clip.

### La durata si misura, non si deduce

La durata dedotta dalla scena è quella **chiesta** al motore, non quella uscita: sui motori a durate fisse (Wan: 5/10/15) sono due numeri diversi, e un montaggio costruito sul primo lascia un buco o un silenzio. La pagina misura il file nel browser — l'unico posto dove la durata esiste davvero, perché il server non esegue ffprobe — e scrive `meta.durata_fonte = "misurata"`. Il fps resta fuori: il browser non lo sa dire, e fingerlo sarebbe peggio.

### La VSL che si monta da sola

Nel percorso voce fuori campo la libreria entra **dalla stessa porta**, non da un secondo percorso: il piano dichiara quante clip esistono già e quanto costa il resto, e all'applicazione le scene coperte nascono con `status = 'done'` e la loro `video_url` — senza generare e senza pagare. Le righe riusate si clonano con `meta.riuso_da`, come nella variante, così l'ad è completa da sola e il file resta uno solo.

Il piano si **ricalcola** al momento di applicare invece di fidarsi di quello rimandato dal browser: nel frattempo una clip può essere stata archiviata o presa da un'altra ad.

**Il piano si gestisce scena per scena** (`pianoConScelte`, puro, prove in `scripts/prova-libreria.ts`). Ogni riga del passo «Crea l'ad» dice cosa succede a quella battuta: *già girata · gratis*, con la clip in miniatura, il codice e «tieni questa / usa l'alternativa / no, falla nuova»; oppure *si crea*, col motivo («niente di pertinente», «ce n'è una ma copre 3s su 5») e, se c'è qualcosa di vicino, «usa comunque». Ogni scelta ricalcola il piano sul server — è testo, non costa — e «Crea l'ad» fa esattamente quello che la pagina mostra. Le scelte arrivano dal browser, quindi ripassano dagli stessi filtri (`scarto`): una clip che parla non entra sotto la voce nemmeno cliccata, e la stessa clip non copre due scene; le scelte vengono prima delle proposte. Tre correzioni dallo stesso giro: nel **racconto** le scene col protagonista non entrano nel piano della libreria (una clip di prodotto le sostituiva in silenzio); il conto di una scena da creare è **frame + clip** in entrambi i numeri della pagina; e le scene riprese prendono come regia la descrizione della loro clip, così la regia delle scene nuove le legge come «già girate» e resta nello stesso mondo — mentre a loro la regia non si paga. La **prova pilota** prova la prima scena da generare, non una già girata; se è tutto in libreria si va dritti all'ad. La ricerca ha una **somiglianza sua** (`somiglianza` in `libreria.ts`), non quella della variante: la variante chiede «è la stessa battuta?» e vuole parole identiche, la ricerca chiede «parla della stessa cosa?». Tre regole, tutte misurate simulando un copione vero contro le 94 clip del brand: **niente parole vuote** («la», «sul», «per» pesavano come «comodino»); **via la desinenza, non le lettere** — tagliare a quattro lettere faceva di «denti» e «dentista» la stessa parola, e «i denti non si toccano» pescava la poltrona del dentista — con le parole che condividono solo l'inizio («notte»/«notturno») che valgono **mezzo**; e il punteggio è la media fra **copertura del beat** e Dice, perché Dice da solo puniva le clip schedate meglio (più tag, denominatore più grande). Risultato sul copione: la clip del bite sul comodino passa da 29% (da generare) a 33% (ripresa), la poltrona del dentista scende da 34% a 17%.

### Il montaggio — Remotion

Il video finale non lo renderizza Jarvis: su una funzione serverless vorrebbe dire tenere occupato un container per minuti per fare quello che il tuo computer fa gratis.

`lib/studio/remotion.ts` produce il **progetto** — una cartella Remotion pronta con clip, sottotitoli già cronometrati e tempi calcolati — e il render è un comando. È lo schema Claude Code + Remotion: la parte creativa la decide il sistema, il render lo fa la macchina che ce l'ha già.

Tre scelte con un perché:

1. i sottotitoli sono cronometrati sulla **lunghezza delle parole**, non su riconoscimento audio. È un'approssimazione dichiarata: giusta nella proporzione, non al fotogramma. Chi vuole la precisione sostituisce i campi `sottotitoli` in `props.json` con timestamp da Whisper o Scribe.
2. il pacchetto include `scarica-assets.mjs` perché **gli URL dei provider scadono**: renderizzare con sorgenti scadute produce schermate nere senza segnalare errori.
3. una scena senza clip **non blocca il montaggio**: diventa una card di testo animata. Costa zero e su alcuni beat rende meglio di una clip generata.

Il pacchetto porta anche il proprio `CLAUDE.md`: chi lo apre con Claude Code trova le regole per estenderlo (props è il dato, `Ad.tsx` è la forma) invece di ricostruirlo.

### Il traguardo — «pronta» si guadagna con un MP4

Undici ads su trentasei avevano tutte le clip e restavano `draft`: nessun punto del codice scriveva mai `ready`, il tracker in cima alla pagina non arrivava mai a «fatto», e la consegna era un muro tecnico (quindici file, `npm install`, `npm run render`). Le regole, e il piano intero, stanno in `docs/studio-piano.md`.

- **`ready` lo scrive solo `consegnaRender`**, dopo aver riletto l'MP4 nello storage. Nessun clic lo imposta: è l'unico evento verificato che significa «finita». Lo stato intermedio resta calcolato (`statoAd`, puro), come prima.
- **Il worker di render è un workflow di GitHub Actions** (`.github/workflows/render-worker.yml`): parte a orario ogni due ore e, se l'app ha `GITHUB_RENDER_REPO` + `GITHUB_RENDER_TOKEN`, subito con un `repository_dispatch` (`lib/studio/render-sveglia.ts`). Tre render sono rimasti «in coda» per quindici giorni perché la macchina «qualunque con Node» non la teneva accesa nessuno. Il segreto `RENDER_WORKER_URL` è l'URL del collettore col token; senza, il workflow si ferma e lo scrive. Il worker ha `--drain`: svuota la coda ed esce, come vuole un runner a tempo.
- **L'attesa si conta.** La Finale dice da quanti minuti il render aspetta e come è stato svegliato; oltre le due ore e mezza dichiara che il worker non sta girando e cosa fare intanto. «Puoi chiudere la pagina» vale solo se qualcuno prenderà il job.
- Il **prossimo passo** a clip complete propone «Montalo per me» a chi ha l'autoediting, e la Consegna diventa «fatto» solo a `ready`.

### Lo Storyboard non tace

Sei azioni finivano in `if (ok) refresh()` senza ramo di errore — salva, duplica/elimina, sposta, aggiungi, riferimenti, inserto. «Il bottone non fa niente» è la frase con cui l'utente descrive un errore che non gli è stato mostrato. Ora ogni fallimento arriva in `msg`, e il testo scritto **non torna al server finché non è salvato**: prima `inScrittura` veniva liberato prima della risposta, e il polling sovrascriveva con il valore vecchio quello appena scritto.

**Una risposta che non è JSON è un errore, non un'eccezione.** Quando Vercel taglia una rotta per timeout, o un upload supera il limite, la risposta è una pagina di testo: `response.json()` esplodeva, lo spinner si spegneva nel `finally` e nessun messaggio compariva. Ogni componente dello Studio legge le risposte con `leggiJson()` (`lib/leggi-json.ts`, prove in `scripts/prova-leggi-json.ts`), che restituisce `{ ok: false, error }` con il motivo — timeout, file troppo grande, sessione scaduta — nella stessa forma delle rotte, così il ramo d'errore già scritto funziona anche quando a rispondere è la piattaforma. Non si scrive più `r.json()` in un componente.

**Sostituire il copione non passa mai da un'ad vuota.** Import, «Dividi», «Script», podcast e applica flow cancellavano le scene e poi scrivevano le nuove — in import e podcast con una chiamata all'AI in mezzo: un timeout lasciava l'ad senza copione. `sostituisciScene()` (`lib/studio/sostituisci-scene.ts`, conto in `sostituisci-conti.ts` con prove in `scripts/prova-sostituisci.ts`) rovescia l'ordine: le nuove nascono fuori dal campo dell'indice unico, le vecchie si tolgono solo se le nuove esistono, poi le nuove tornano al loro posto.

**Gli inserti hanno l'idx della madre**, quindi ogni ricerca di «la scena prima/dopo» filtra `parent_scene_id is null`: senza, tornano due righe e lo spostamento rispondeva «già al bordo» senza muovere niente. Lo scambio parcheggia a un idx **negativo** (lo 0 lo usano i podcast) e gli inserti seguono la madre.

Rigenerare il frame di una scena che ha la clip **chiede conferma** e dice quanto costa: un frame nuovo rende la clip vecchia sbagliata, e sessanta centesimi si perdevano senza saperlo.

Il **budget** che la pagina mostra è quello che la prenotazione controlla — la settimana (`v_pool_settimana`) — non «oggi»: il badge diceva «Budget a zero» mentre le clip uscivano. A budget finito i bottoni di generazione si spengono con la guida scritta accanto.

### Una generazione per scena, e il costo che si chiama col suo nome

- **Presa server-side sul bottone singolo**: `avvia()` rifiuta una seconda generazione dello stesso tipo su una scena che ne ha una in volo. La coda aveva la sua presa atomica, il bottone aveva solo `busy` nel browser, che due schede non condividono.
- **Il piano non riaccoda l'in-volo**: `pianoAccodamento(scene, inVolo)` esclude le scene con un job aperto per quel tipo. Ripremere «Genera tutto» con un frame in generazione ne accodava un secondo.
- **Il rifiuto del provider e la voce fallita si scrivono sulla scena**, non solo su `studio_jobs` o `studio_coda.errore`: la scena è l'unico posto che la pagina rilegge sempre.
- **`cost_actual` è null finché il fornitore non conferma**: ricopiarci la stima faceva dire «reale» a ogni card. Chi legge ripiega su `cost_estimate` e lo dice.
- **I job scaduti si chiudono a ogni callback del fornitore**, non solo dal cron di notte.
- **La presa vale per ogni strada che scrive sulla scena**: anche il ridoppio e la presa parlata (`giaInVolo` in `jobs.ts`). Il ridoppio non aveva nessuna guardia, e due clic erano due lip-sync pagati; e un loro rifiuto all'avvio ora lascia la riga in `studio_jobs` come gli altri.

### Lo stato della scena dopo un esito

`lib/studio/stato-scena.ts` (**puro**, prove in `scripts/prova-stato-scena.ts`) è l'unico posto che decide lo stato di una scena dopo un avvio, un fallimento o una consegna. Lo scrivevano sei punti diversi, e sui dati veri (24/09/2026) sbagliavano in tre modi silenziosi: **un ridoppio fallito cancellava il «da ridoppiare»** (la scena andava in `error`, il piano non la riaccodava più e `statoAd` contava l'ad «completa» con una clip che dice le parole di prima); **una rigenerazione fallita spegneva una scena buona** (frame rifatto e fallito → card rossa con la clip intatta); **un errore restava scritto dopo il successo** (15 scene «clip pronta» con l'errore di tre tentativi prima, ripulite).

La regola: **lo stato dice cosa c'è sulla scena, l'errore cosa è andato storto l'ultima volta.** Un fallimento non toglie materiale, quindi non cambia lo stato di una scena che ha ancora quello che aveva; `error` come stato resta solo a chi non ha niente del tipo che è fallito. Lo stato di partenza si scrive sul job (`input.stato_prima`), perché una clip mette la scena «in generazione» e senza quel ricordo un `ritocco` non si distingue da una pronta. Il ridoppio in volo **lascia** la scena in `ritocco` (sembrerebbe pronta a metà lavoro): il piano non lo riaccoda perché guarda il volo, e la card dice «ridoppio in corso». «Completato» senza un file è un fallimento, non una consegna: prima lasciava la scena «in generazione» per sempre.

**Riscrivere la battuta di una scena già girata la riapre** (`effettoBattuta`): la clip che parla va in `ritocco` e la voce generata sul testo vecchio si stacca — il montaggio la suonava al posto della clip e il ridoppio la riusava invece di rifarla. Maiuscole e punteggiatura non si sentono (`stessaBattuta` della variante); una clip muta o un inserto non pronunciano niente e restano buoni.

**Ogni scelta sulla scena si salva davvero** (`salvaScelta` nello Storyboard): quindici tendine mandavano la POST senza guardare la risposta. Ora, se il server dice no, la scelta si ritira e il motivo si legge sulla card; il salvataggio si rilegge e una scena che non esiste risponde 404 invece di «salvato». Eliminare una scena rinumera **solo le battute** e gli inserti seguono la madre (prima un inserto prendeva un numero suo e ogni scena dopo slittava). «Dividi» passa da `sostituisciScene`.

### L'editor di montaggio

`/studio/<id>/editor` decide il montaggio senza renderizzarlo: ordine dei segmenti, tagli dentro le clip, card di testo, scritte sopra il video, sottotitoli on/off. La decisione è UN documento (`studio_projects.montaggio`, jsonb, migration 0089) che l'anteprima nel browser e il pacchetto Remotion leggono con le stesse regole (`lib/studio/montaggio.ts`, puro, con le prove in `scripts/prova-montaggio.ts`): un'anteprima che usa regole sue mentirebbe sul render.

Il clock dell'anteprima è il playhead, non il video: un interval avanza il tempo e il `<video>` viene risincronizzato quando deriva — così clip, immagini e card scorrono con lo stesso orologio e lo scrubbing è un'assegnazione sola. L'anteprima suona l'audio nativo delle clip; voce unica e tracce separate si sentono nel render.

****Un montaggio non è uno solo.** Un'ad si testa cambiando l'ordine, non il materiale: le clip sono già pagate e rimontarle costa zero — ma finché il montaggio era uno, provare la seconda idea voleva dire buttare la prima. Le versioni messe da parte stanno in `studio_montaggi`; `studio_projects.montaggio` resta l'**attivo**, l'unico che il render legge — non nasce una seconda verità, nasce una storia. «Usa questa» ri-normalizza sempre: una versione di tre giorni fa può puntare a scene che nel frattempo non ci sono più.

**«Cosa non torna»** (`diagnosiMontaggio`, puro) elenca i difetti che il render NON trova, perché il render funzionerebbe lo stesso: una scritta che comincia dopo la fine del video e non si vedrà mai, l'apertura muta che spende i due secondi che decidono tutto, i sottotitoli spenti su clip parlate quando il feed gira senza audio, una clip che dura più di dodici secondi di fila. Non corregge niente — il montaggio è una scelta di chi monta — ma tacere su una scritta invisibile è omissione, non rispetto.

Il montatore AI propone, non applica** (`lib/studio/montaggio-ai.ts`): riceve copione, durate e materiale più l'istruzione del CEO, restituisce un montaggio intero come BOZZA — si guarda nell'anteprima, la versione di prima resta a un clic. Non riscrive mai le battute: taglia e dispone, lo stesso confine della variante. La proposta passa da `normalizzaMontaggio` come qualunque cosa arrivi dal browser: id inesistenti scartati, tagli riportati dentro la clip — il modello non ha più autorità del client.

### Gli inserti nel montaggio, e il montatore che non perde i pezzi

- **Un inserto b-roll copre la sua battuta, non va in fila.** `montaggioDaScene()` mette gli inserti di una battuta parlata come `copertura` della madre (si vede lui, si sente lei, per la durata dell'inserto): in fila allungavano l'ad e ci mettevano un buco di voce. Sotto una madre muta l'inserto va in fila, muto. `montaggioPerRender()` usa lo stesso montaggio anche quando nessuno ha aperto l'editor; senza montaggio e con la voce unica gli inserti restano fuori e lo si dichiara (sfaserebbero la presa). Nell'editor ogni segmento ha «Coperto da», con gli inserti di quella battuta per primi.
- **Il montatore AI non perde quello che non vede.** Il suo schema non ha `parlato`: dopo «Togli i buchi» ogni frammento tornava senza, e i sottotitoli scrivevano la battuta intera su ogni pezzo. `riportaSegmenti()` riporta parlato, copertura e stacco dai pezzi di prima; musica e stile dei sottotitoli non si azzerano più. Il quadro che riceve dice cosa è un inserto e di quale battuta, la sezione del flow, i secondi di voce; la dottrina è gancio forte nei primi 2 secondi, argomento nell'ordine del copione, un cambio visivo ogni ~5 secondi, inserti come coperture, mai coperture sul gancio.
- **«Monta da solo» è una catena**: via i buchi di voce → montatore AI (se il piano non ce l'ha, si va avanti col passo prima) → sottotitoli accesi → salvataggio riletto → render in coda. Ogni passo dice il suo esito, «Torna a com'era» annulla il gesto intero.
- **«Taglia qui» divide, non copia** (`dividiSegmento`): le parole in proporzione al tempo, la copertura continua sulla seconda metà dal punto giusto, lo stacco morbido resta all'ingresso.

Prove in `scripts/prova-montaggio.ts`.

### Quello che si sente in anteprima è quello che si sente nel render

Sei difetti trovati rileggendo editor e pacchetto insieme, e nessuno si vedeva guardando: si sentivano solo nell'MP4.

- **La voce separata sostituisce l'audio della clip** (`nativoMuto`). 249 scene su 444 hanno sia la clip sia una voce separata (la doppiata: ElevenLabs + lip-sync). Il render le suonava **insieme** — due parlati sovrapposti, o la stessa voce due volte sfasata di un soffio — e l'anteprima faceva sentire solo la clip, cioè la voce sbagliata. Ora in entrambi: voce separata dove c'è, clip muta sotto; la voce unica suona dall'inizio sotto tutto, anche in anteprima.
- **La voce separata parte dal punto di taglio** (`<Audio startFrom={taglioDa}>`): dopo «Togli i buchi» ogni frammento ricominciava la battuta da capo.
- **Un inserto di cui c'è solo il frame è un'immagine**: dato come copertura a un lettore video, il render si fermava su quel pezzo.
- **La copertura in anteprima segue il clock** dal suo punto di taglio, invece di girare in loop per conto suo.
- **Il segmento scelto è quello sotto il cursore**: ⌫ buttava l'ultimo cliccato mentre il pannello mostrava un altro pezzo.
- **Le scene si leggono in un posto solo** (`lib/studio/montaggio-dati.ts` → `scenePerMontaggio`): editor, rotta, montatore AI, render ed export avevano cinque `select` diverse. La **durata misurata** del file (`studio_assets.durata_s`) vince su quella chiesta al motore.

E tre cose che mancavano:

- **Sottotitoli dalle parole vere** (`sottotitoliDaParole`, `rigaAl`): «Togli i buchi» salva le parole coi tempi sul file della voce (`sorgenteVoce`), e da lì anteprima e render scrivono i sottotitoli al momento esatto — gruppi fino a tre parole, spezzati sul respiro, la parola a cavallo di un taglio va dove si sente di più. Senza parole resta la stima, e il pacchetto lo dichiara (`esatti`).
- **Lo zoom che nasconde i tagli** (`Segmento.zoom`, `alternaZoom`): due pezzi della stessa clip uno dopo l'altro fanno saltare la testa, e il salto si vede come un errore; col secondo pezzo stretto al 12% si legge come un cambio di camera. Si applica da solo dopo «Togli i buchi» e in «Monta da solo», c'è il bottone «Nascondi i tagli» e la manopola «Avvicina» su ogni segmento (massimo `ZOOM_MAX` 1,6: oltre si vedono i pixel). Uno zoom deciso a mano non si tocca, un pezzo coperto non ne ha bisogno.
- **L'anteprima di un'immagine si avvicina piano come nel render** (fino all'8% in fondo al pezzo).

`remotion.ts` non è più marcato `server-only`: costruisce testo, non tocca niente, e ora si prova (`scripts/prova-pacchetto.ts`) — era l'ultimo anello della catena, e l'unico senza prove.

### I buchi di voce — il primo gesto di chi monta un parlato

`lib/studio/silenzi.ts` (**puro**, prove in `scripts/prova-silenzi.ts`), azione `buchi` di `/api/studio/montaggio`, bottone nell'editor. Una clip parlata non è fatta di parlato: è fatta di parlato e di **attese** — chi parla prende fiato, cerca la frase, comincia un secondo dopo che la camera gira. Ogni attesa sul feed è mezzo secondo in cui il pollice scorre.

Le soglie sono **misurate** sul materiale vero (`silencedetect` a −35 dB), non scelte a occhio: le tracce ElevenLabs hanno pause di **0,40–0,54 s** fra le frasi — la punteggiatura di chi parla, non buchi — mentre le clip con l'audio nativo aprono con **0,48 e 0,97 s** di niente prima della prima parola. È lì che sta il guadagno, ed è il posto peggiore dove perderlo: su una clip da 13 secondi quasi un secondo di silenzio iniziale è un terzo del gancio buttato.

Le regole, tutte con un costo dietro:

- **i confini si agganciano alle parole vere**, lette parola per parola da Scribe. Una durata stimata dal numero di parole non sa *dove* sta il silenzio: tagliare su una stima cade a metà di una sillaba, e mezza sillaba si sente. Senza trascrizione non si taglia, si **dichiara che manca**;
- **sotto `SOGLIA` (0,6 s) non c'è un buco: c'è il ritmo.** Toglierlo produce un blocco unico senza respiro, il difetto tipico dei tagliatori automatici — si sente subito e non si sa dire perché;
- **il `RESPIRO` (0,18 s) resta ai lati del taglio**, o le due parole collidono e si sente una parola mangiata. In testa e in coda il respiro è uno solo: lì un lato confina col nulla;
- **nessun pezzo sotto `PEZZO_MIN` (0,8 s) resta isolato fra due tagli.** Misurato dal vivo sul podcast: la parola «Onyx» in fondo a una clip restava un lampo da mezzo secondo, con lo stacco e lo zoom prima e dopo. Il taglio che lo isolerebbe non si fa (si rinuncia a quello che risparmia meno) e si conta fra i lasciati;
- **sotto `MINIMO` (0,25 s) risparmiati il taglio non si fa.** In un parlato a camera ogni taglio è uno stacco *visibile*: due decimi non valgono un salto della testa;
- **le scritte restano attaccate al loro momento.** I tempi di un overlay vivono sul montaggio: accorciando le clip ogni istante dopo il primo taglio si sposta indietro, e senza rimapparli tutte le scritte si sfasano **in silenzio** — il difetto peggiore, perché il render funziona lo stesso. La rimappatura è lineare dentro ogni segmento, ed è dichiarata;
- **ogni pezzo porta le sue parole** (`Segmento.parlato`), o venti frammenti sottotitolerebbero venti volte la stessa battuta. Anteprima e pacchetto Remotion leggono lo stesso campo;
- **il taglio di una persona vince**: i pezzi si ritagliano dentro la finestra scelta a mano, quelli fuori si buttano. Una clip **muta** non si tocca — dove non c'è voce non c'è un buco di voce;
- **la trascrizione si paga una volta**: le parole sono una proprietà del file e restano su `studio_assets.meta.parole`. La durata usata è quella **misurata** del file quando c'è, non quella chiesta al motore.

L'azione **non scrive il montaggio**: restituisce i pezzi, il browser li applica, si guarda l'anteprima e si salva solo se convince — stessa regola del montatore AI. Su un'ad a **voce unica** si rifiuta e spiega: la presa è cronometrata sull'ordine delle scene, accorciare le clip la manderebbe fuori sincrono e l'audio non si ritaglia da lì.

### Il filo verso Meta — il nome dell'inserzione

`lib/studio/meta-legame.ts` (**puro**, prove in `scripts/prova-meta-legame.ts`), spec della fase dopo in `dashboard/docs/meta-collegamento.md`. «J66 · …» all'inizio del nome dell'inserzione = ad 66: è l'unico campo che passa da Jarvis a Meta e torna indietro senza API (`meta_entities` lo salva già). La tab Finale mostra il nome da copiare. Il tag vale solo come parola intera, e due tag diversi nello stesso nome non legano niente: un legame sbagliato attribuisce i numeri di un'ad a un'altra. Le ads caricate senza il tag restano da legare a mano — questo non si recupera dopo.

### Il formato lungo — una spina parlata, e cosa la copre

`/studio/nuovo/lungo`, `lib/studio/lungo.ts` (**puro**, prove in `scripts/prova-lungo.ts`), motore in `lib/studio/heygen.ts`, rotta `app/api/studio/lungo/`, migration 0160.

Un long form **non è un'ad più lunga**: è una clip sola — un avatar che legge un copione da minuti — più quello che ci va sopra. La differenza è di architettura, non di durata: in un'ad a scene ogni clip porta il suo audio e rifarne una non tocca le altre; in un long form **l'audio è uno solo e continuo**, ed è la cosa che tiene insieme quattro minuti. Spezzarlo si sente al primo stacco.

**Perché un terzo fornitore.** I motori KIE fanno clip da 5-15 secondi partendo da un fotogramma: lo stesso copione diventa trenta generazioni, trenta lip-sync (di cui 5 su 21 falliscono, misurato) e trenta occasioni perché il volto derivi — e una deriva si scopre in montaggio, cioè dopo aver pagato tutte le clip. HeyGen fa la cosa opposta e la fa bene: un file solo, con la voce e il labiale già attaccati.

**Le credenziali non si prestano.** A differenza di KIE e Higgsfield, HeyGen **non è nel pool di piattaforma**: `resolveCreds("heygen")` legge la chiave del brand e basta. Gli avatar di HeyGen sono persone, spesso persone vere che hanno firmato per *quel* brand, e farle recitare sul conto di un altro non è un risparmio: è un problema di chi ha firmato.

Le regole:

- **la stima dipende dalla durata**, quindi la spina non passa da `avvia()` ma da `avviaSpina()`: una spina da quattro minuti costa otto volte una da trenta secondi, e una stima piatta o ferma tutto per niente o non ferma niente. Tutto il resto è identico agli altri job — stessa prenotazione, stessa riga in `studio_jobs`, stesso `concludiJob` che travasa il file, scrive la clip sulla scena e la mette in libreria;
- **i beat li segni tu**, con le righe vuote: è lì che chi scrive ha messo i suoi stacchi, e vale più di qualunque euristica. Quello che resta sopra i 30 s si spezza sulle frasi, quello sotto i 4 s si accorpa — un beat da due parole non è un beat, è una riga;
- **il tetto per render spezza ai confini di un beat, mai a metà frase**: due file tagliati male, montati, dicono una parola due volte o nessuna. Il tetto è una manopola del connettore perché dipende dal piano HeyGen;
- **un beat che da solo sfora diventa un avviso, non un taglio**;
- **il piano si guarda a costo zero**: quanto dura, quanto costa, in quante spine esce, dove servirà una copertura. E si **ricalcola** al momento di creare invece di fidarsi di quello rimandato dal browser.

**La copertura** (`Segmento.copertura`) è il pezzo che rende montabile un long form, e non esisteva: in un'ad a scene un b-roll *sostituisce* un pezzo — porta la sua immagine e il suo audio — mentre qui entra come **secondo livello**, si vede lui e sotto la voce non si interrompe mai. La clip che copre è muta per costruzione: due audio sovrapposti non sono un montaggio. Una copertura su una scena inesistente si scarta e si dichiara, una scena non copre sé stessa, e la durata si riporta dentro il pezzo e dentro la clip. Anteprima dell'editor e pacchetto Remotion la disegnano con lo stesso documento: un'anteprima che non la mostrasse racconterebbe un talking head fisso, cioè esattamente la cosa che la copertura esiste per non essere.

**Dove si copre lo decide una regola, non l'estro** (`doveCoprire`): l'apertura resta la faccia (i primi secondi vendono con una persona che guarda in camera — è la stessa regola di `broll-regole.ts`), la chiusura pure, mai due coperture di fila, e si copre quando il volto è in campo da più di `FACCIA_MAX_S` **di fila**. Cosa mostrare lo dice il modello leggendo il beat; la posizione è codice, e non cambia a ogni chiamata.

**Il resto della catena non cambia di una riga**, ed è il motivo per cui il formato costa poco da mantenere: la spina è una clip parlata come tutte le altre, quindi si stringe sui silenzi con `silenzi.ts` (che la spezza in pezzi, ognuno con le sue parole), i sottotitoli vengono dai tempi veri di Scribe, i b-roll arrivano dalla libreria con `pianoLibreria`, e il render è il pacchetto Remotion di sempre.

### Quanto consuma HeyGen — il prezzo lo fa il motore, non il minuto

`lib/studio/heygen-costo.ts` (**puro**, prove in `scripts/prova-heygen-costo.ts`). HeyGen fattura **al secondo di video prodotto**, in crediti, e i crediti al secondo dipendono dal **motore dell'avatar**. La prima versione prenotava un euro al minuto fisso, preso dal connettore: giusto per uno studio avatar e **2,6 volte sotto** per un talking photo — cioè sbagliato nella direzione che costa, perché un tetto sotto il vero non ferma niente.

Tariffe ufficiali (developers.heygen.com, lette il 22/09/2026; **1 credito = 0,50 $**, e il pay-as-you-go costa lo stesso: Avatar V è pubblicato a «0,05 $ al secondo — 3 $ al minuto», che è esattamente 0,1 cr/s × 0,50 $):

| motore | crediti/s | $/min | dove |
|---|---|---|---|
| Avatar III — studio / digital twin | 0,0167 | ~0,50 | **è quello che Jarvis chiama** |
| Avatar III — talking photo | 0,0433 | ~1,30 | quando scegli un avatar da foto |
| Avatar IV / Avatar V | 0,1 | 3,00 | endpoint suo (`/v2/video/av4/generate`), non chiamato |
| Video Agent | 0,0667 | 2,00 | non usato: il copione lo scrive il CEO |
| Lip-sync / traduzione — preciso | 0,1 | 3,00 | non usato: il ridoppio passa da KIE |
| Lip-sync / traduzione — veloce | 0,05 | 1,50 | non usato |
| Voce da testo (Starfish) | 0,000333 | 0,02 | non usato: la voce del brand è ElevenLabs |
| Creare un digital twin o un talking photo | 1 credito a chiamata | 0,50 | una tantum, non al secondo |

Una VSL da quattro minuti: **1,84 €** con uno studio avatar, **4,72 €** da foto, **10,92 €** con Avatar IV. Le altre cose da sapere prima di collegare: ricarica minima 5 $, i crediti API **scadono dopo 12 mesi**, dal febbraio 2026 non ci sono più crediti API gratuiti, 10 video in parallelo, e il **saldo API è separato** da quello dell'abbonamento web — un account che genera dal sito può avere zero crediti API.

Le regole, le stesse del resto del sistema:

- **le tariffe stanno nel codice, il prezzo del credito in tabella.** Quante unità consuma una cosa è il prodotto del fornitore; quanto vale un'unità è denaro, cambia nel tempo e va versionato — `listino_fornitori('heygen','credito')`, migration 0161, come per KIE. Con un solo numero, il costo di marzo cambierebbe ad agosto;
- **senza prezzo a listino non si inventa un costo**: `euroVideo` torna `null`, mai zero, e `avviaSpina` si rifiuta di partire dicendolo. Uno zero è un costo, e sarebbe falso;
- **i secondi si arrotondano per eccesso**: il fornitore fattura il video che consegna, e una spina da 182,3 s non costa 182;
- **il campo del connettore resta come scavalcamento dichiarato** (`euro_al_minuto`): un contratto enterprise può avere un prezzo suo, e `stimaSpina` dice sempre da dove viene il numero — `listino`, `connettore` o `nessuna`.

### «Anima questa scena» — la clip da un'immagine sola

Il popup che trasforma un'immagine della libreria in una clip (`components/AnimaScena.tsx`, azione `anima` di `/api/studio/assets`) porta le stesse leve della card scena — mani, emozione, lingua, formato, durata, cosa dice, cosa si vede — più due cose che mancavano:

- **i riferimenti**: il pack, un logo, la foto vera del prodotto (dalla Bibbia con un clic, o caricata al momento). Entrano nella generazione **dopo** il fotogramma di partenza, che resta il primo perché è quello che tiene la coerenza; quanti ne accetta lo dice `ref_max` del modello e le scartate le dichiara `costruisciInput`. Descrivere un oggetto nel prompt produce un oggetto somigliante, che in un'ad è un prodotto che non è il tuo;
- **muta**, nel selettore della voce accanto alle voci ElevenLabs. È una **scelta**, non l'assenza di una battuta: senza dirlo il modello ci mette comunque una bocca che si muove, e la clip non si può montare sotto una voce fuori campo.

### Genera — il freeform

`/studio/genera` è il tavolo da disegno: immagini singole da zero, prompt e basta. È l'unico punto dello Studio dove il prompt NON viene montato — nessuno stile anteposto, nessun blocco aggiunto — **a meno che una skill di stile non venga scelta esplicitamente**: allora il suo blocco APRE il prompt (stessa regola ferma delle scene), e passa da `stileEffettivo`, quindi le skill scrivibili del brand vincono sul catalogo. Ciò che un playground esterno non dà: spesa prenotata sul tetto prima di partire, risultato in libreria con prompt e modello, riferimenti del brand a un clic (avatar, prodotto, upload). Rotta `/api/studio/libera`; il feed sono gli asset fuori progetto e fuori avatar, nati qui per costruzione. Da ogni risultato: anima (stessa rotta della libreria avatar), riusa come riferimento, riprendi il prompt.

### Budget AI

`ai_budget.daily_cap` è un tetto giornaliero in euro **separato dalla spesa pubblicitaria**. Il meccanismo non conta a posteriori: **prenota prima di spendere**.

1. prima del job si scrive `ai_spend` in stato `reserved` con la stima;
2. se il residuo non copre la stima il job **non parte**;
3. a fine job la riga passa a `settled` con il costo reale (`creditsConsumed` di KIE);
4. se il job fallisce la prenotazione viene **rilasciata**: un errore non consuma tetto.

`v_ai_budget_today` espone tetto, prenotato, speso e residuo. Tetto a zero significa fermo, ed è il default.

### La spesa Claude — un registro, due riscontri

Ogni chiamata all'API di Claude passa da **`lib/claude.ts` → `chiamaClaude()`**: è l'UNICA porta verso `api.anthropic.com`. Prima ogni file faceva la sua fetch e — quando andava bene — scriveva a mano una riga in `ai_usage` col totale dei token: un numero imprezzabile (l'output costa 5 volte l'input), senza brand e con costo fermo a 0. Non aggiungere mai una fetch diretta: il wrapper registra brand, fonte, modello, token separati e costo.

Le regole ferme:

- i **token sono reali**: quelli restituiti dal provider a ogni risposta. La cache si prezza a parte (scrittura ×1.25, lettura ×0.1);
- il **listino sta in tabella** (`llm_prezzi`, € per milione di token), non nel codice: stessa regola di `cost_rules`. Aggiornare un prezzo non è un deploy;
- un modello **fuori listino produce costo NULL**, mai inventato — e le righe senza prezzo si contano e si dichiarano (`senza_prezzo` in `v_ai_usage_daily`);
- `fonte` dice **chi sta pagando** («studio-flow-scrivi», «tool:ugc-script», «hermes-chat»), `ref` aggancia la risorsa;
- il registro **non blocca il lavoro**: se l'insert fallisce, la risposta arriva lo stesso e l'errore va nei log.

Per le **generazioni** i due riscontri restano quelli di `ai_spend`: la **stima** prenotata prima di partire e il **reale** confermato dal fornitore — e quanta parte del totale è ancora stima si dichiara, non si somma zitta.

Il quadro completo sta in **Motori e budget** («La spesa, voce per voce»): generazioni per tipo con stima e reale affiancati, chiamate Claude per fonte con token e costo da listino. View: `v_ai_usage_daily` (giorno Europe/Rome, brand, fonte, modello).

## Skills di stile

Il catalogo del codice (`lib/studio/styles.ts`) resta la base: versionato col software, uguale per tutti, sempre completo.

Sopra ci sta un livello scrivibile in `studio_styles`, governato da `/admin/skills`:

- stesso slug **sostituisce**, slug nuovo **aggiunge**;
- la riga del brand vince su quella di piattaforma;
- se il database non risponde si lavora col catalogo.

Il merge sta in `lib/studio/stili-db.ts`; ogni generazione passa da `stileEffettivo(id, brand)`, mai da `stileById`.

Ogni scrittura conserva la versione precedente in `studio_style_versions`: tornare indietro costa un clic.

«Fai migliorare» legge le generazioni fallite su quello stile più ciò che hai osservato tu, e deposita una proposta in `studio_style_proposte`. **Propone, non applica**: uno stile che cambia da solo sono venti clip diverse dal solito, scoperte dopo averle pagate. Un miglioramento senza evidenza viene rifiutato.

## Lingua dei contenuti

Il catalogo sta in `lib/lingue.ts` (italiano, inglese, portoghese, portoghese brasiliano, francese, spagnolo, tedesco, olandese) e porta tre cose che nei prompt sparsi non stavano:

- **densità**: quante parole entrano in un secondo di parlato cambia con la lingua. Il fattore corregge la tabella durata→parole, che viene dall'inglese;
- **registro**: come si scrive un'ad in quel mercato. `pt-PT` e `pt-BR` sono lingue diverse per chi vende;
- **voce**: il codice ElevenLabs, che va mandato solo ai modelli turbo/flash — `eleven_multilingual_v2` lo rifiuta. Il brasiliano non ha un codice: lo fa la voce che scegli.

Due livelli: `accounts.lingua` è la lingua di casa, `studio_projects.lingua` la sovrascrive. Si legge con `linguaProgetto()` / `linguaBrand()` in `lib/lingua-attiva.ts`.

Cambiare la lingua dell'account **congela quella vecchia** sui progetti aperti: un'ad a metà non deve uscire mezza italiana e mezza tedesca.

Non è la lingua dell'interfaccia, che resta italiana: la usa chi gestisce, non chi compra. La traduzione fedele del riferimento resta italiana per lo stesso motivo.

## La lingua — tre porte, e un controllo

La lingua sfuggiva da tre posti diversi, e una regola scritta in venti prompt non è una regola: è venti occasioni di dimenticarla.

### 1. Il testo: la porta unica lo dichiara e lo rilegge

Ogni chiamata a Claude passa da `chiamaClaude` e dichiara **l'uscita** (`lib/lingua-uscita.ts`, **puro**, prove in `scripts/prova-lingua-uscita.ts`):

- `italiano` — il default: tutto ciò che si legge è in italiano, **anche quando l'input è in un'altra lingua** (un'ad di riferimento, una trascrizione, una pagina). Otto chiamanti su venti non dicevano niente, e con un input inglese il modello rispondeva in inglese;
- `{ pubblico: lingua }` — il contenuto per il pubblico (speech, copy, sottotitoli) nella lingua del progetto, le note per chi gestisce in italiano;
- `motore` — i campi per un motore di immagini o video in inglese, il resto in italiano.

Il blocco **apre** il system prompt: in coda il modello lo tratta come una nota. E sull'uscita `italiano` la risposta si **rilegge**: `rilevaLingua` conta le parole-funzione di ogni lingua e, se la risposta è uscita netta in un'altra, si riprova **una volta** insistendo. La seconda chiamata resta nel registro con la fonte marcata `:riprova-lingua`, così quanto costa questa rete si legge in `ai_usage`. Un testo corto o misto non si giudica: «non lo so» non fa scattare una riprova.

### 2. La voce: forzata dall'audio, non dal prompt

Misurato: 486 scene parlate su 491 uscivano con la voce nativa di Kling 3.0, che in inglese è buona e in italiano no. Scrivere «in ITALIAN» nel prompt è un'istruzione; un file audio in italiano non si può fraintendere.

`lib/studio/strada-audio.ts` (**puro**, prove in `scripts/prova-strada-audio.ts`) decide da dove viene la voce:

- inglese → `nativa`;
- altra lingua, volto umano, ElevenLabs collegato → `doppiata`: la clip nasce nativa (la recitazione, i gesti e il ritmo sono quelli che il modello video fa bene), poi ElevenLabs legge la battuta con la voce del brand e il lip-sync sostituisce voce e labbra. La clip arriva in **`ritocco`, non in `done`**, e il ridoppio si accoda **da solo** al completamento (`op: clip_doppiata` → `accodaRidoppio` in `jobs.ts`); il lip-sync chiude;
- oggetto parlante → `nativa` (il lip-sync lavora su volti umani) con l'avviso;
- ElevenLabs non collegato → `nativa` **con l'avviso**, mai una voce inventata;
- `parlata`, `voce` e `muta` sono scelte esplicite e vincono sempre.

Costa una generazione di lip-sync in più per clip (a listino) e qualche minuto. Le sole lingue in cui la nativa basta stanno in `LINGUE_NATIVE_BUONE`, e sono una lista dichiarata, non un'opinione sparsa nei prompt.

### 3. Le impostazioni: la lingua del progetto viene dal brand, e va vista

`accounts.lingua` è la lingua di casa, `studio_projects.lingua` la sovrascrive, l'interfaccia segue `lingua_ui` e il cookie. Un percorso guidato che crea un progetto senza lingua eredita quella del brand: se il brand è impostato in inglese, l'ad esce in inglese anche se il copione era italiano. I percorsi mandano la lingua scelta a ogni passo che scrive testo (`interpreta_raw`, `riferimento`), e la tendina mostra sempre quale lingua sta ereditando.

## Lo Studio che recita — voce, mani, vestiario, inserti

Cinque moduli puri, nati dalla stessa richiesta: le clip devono uscire come le vorresti senza che qualcuno compili un campo per ogni scena.

### La voce recita l'emozione della scena

`lib/voce/espressione.ts` (**puro**, prove in `scripts/prova-espressione.ts`). La scena sa che emozione porta (`studio_scenes.mood`, lo stesso catalogo del prompt video) ma la voce non lo riceveva: si generava con i parametri del brand, uguali per tutte le battute. Ora `resa(testo, modello, emozione, base)` restituisce testo e impostazioni già giusti per il motore:

- **Eleven v3** (il default, `MODELLO_TTS_DEFAULT`): tag audio scritti nel testo (`[tired]`, `[excited]`, `[sighs]`) e stabilità su tre valori soli — 0 creativa, 0.5 naturale, 1 robusta; con un'emozione dichiarata si scende di un gradino perché il tag abbia spazio;
- **multilingual v2**: niente tag (li leggerebbe ad alta voce), parametri continui mossi dall'emozione.

Passa da `sintetizzaVoce`, `vocePiena`, dal provider e dalla cache di `sintesi.ts`: l'emozione è nella chiave, perché la stessa frase detta stanca o entusiasta sono due audio.

### Le mani si deducono

`lib/studio/mani.ts` (**puro**, prove in `scripts/prova-mani.ts`). «Dichiara le mani prima della clip» era giusta nel motivo e sbagliata nel gesto: fermava la generazione su ogni scena per un'informazione che si legge dalla battuta («ti mostro», «in mano») e dalla regia («holding the bottle»). Un **infobusiness non ha un prodotto** da tenere in mano: la risposta è sempre «libere». La scelta dedotta si **scrive sulla scena** (resta dichiarata e correggibile) e il motivo arriva nell'avviso; una scelta esplicita vince sempre. «Adatta regia» chiede le mani al regista, scena per scena.

### Il vestiario è un campo, non una frase nella descrizione

`studio_avatars.vestiario` (migration 0150) entra in ogni prompt che descrive il personaggio (`descriviPersonaggio(nome, descrizione, fonte, vestiario)`), anche con la carta d'identità. Il volto lo tengono le foto; i vestiti no, e in un'ad a più clip un maglione che cambia colore si scopre in montaggio. Il catalogo `lib/studio/vestiari.ts` (otto vestiari standard, già nella forma che il prompt vuole) riempie la riga nel pannello avatar e nei percorsi podcast e autority: resta testo libero, e vince quello scritto a mano.

### Gli inserti hanno una posizione, non un estro

`lib/studio/broll-regole.ts` (**puro**, prove in `scripts/prova-broll-regole.ts`, con la copertura del catalogo verificata: ogni sezione non-hook ha una regola). La sezione del flow dice se un inserto è **sì, no o forse**, e cosa mostrare: hook, CTA, prezzo, garanzia e testimonianze **non lo ricevono** (i primi due secondi sono la faccia, il prezzo è una card del montaggio, una testimonianza senza volto non è una testimonianza); il meccanismo, la dimostrazione, le prove e gli ingredienti **sì**, col suggerimento; problema, benefici e futuro **forse**, e decide il modello sul contenuto. `broll.ts` non mostra nemmeno i «no» al modello; la regia di un inserto riceve cosa mostrare per la sua posizione. La regia riceve anche il concetto della sezione, le tre leve di movimento e il tipo di attività.

### Strumenti singoli e assistente

`/studio/strumenti` — trascrivi un'ad (Scribe), voce da testo, ridoppia una clip (ElevenLabs + lip-sync): senza progetto, costo dichiarato prima di premere, gate sul modulo `studio`. Rotta `app/api/studio/strumenti/`.

`/studio/assistente` — una chat che **fa**, **chiede** e **porta dove si agisce**. Un turno può fare più passaggi col modello (20-40 s l'uno): con `maxDuration` 120 la piattaforma tagliava il terzo e la pagina riceveva una connessione chiusa, «Failed to fetch», perdendo quello che era già stato fatto. Ora la rotta ha 300 s e **non comincia un passaggio nuovo oltre `TEMPO_MAX_MS`**: consegna l'ultimo testo e chiede «continua». Un errore di rete si dice in italiano, col bottone **Riprova** che rimanda lo stesso messaggio senza scriverlo due volte, e le risposte si leggono con grassetto ed elenchi (`TestoRicco`), non coi `**` grezzi. Usa gli stessi tool del server MCP (`lib/mcp/tools.ts`, `eseguiTool`) nel brand della sessione, filtrati dai moduli del piano, più quattro strumenti suoi: `chiedi` (una domanda sola con 2-4 opzioni che diventano bottoni — quando manca un'informazione che decide il risultato non si indovina, e una domanda chiude il turno), `mostra_bottoni` (la pagina dove guardare o agire), `angoli_leggi` e `brandtracker_leggi` (banco angoli e ads più provate dei concorrenti, già pronti da scegliere). Le regole stanno in `lib/studio/assistente-conti.ts` (**puro**, prove in `scripts/prova-assistente.ts`): **un bottone porta solo a una destinazione del catalogo** (`DESTINAZIONI`) — il modello dice «il progetto 12», il catalogo sa che è `/studio/12`, e un href proposto dal modello si ignora; i bottoni delle azioni fatte si calcolano dall'esito vero (un progetto creato si apre, una scena in generazione porta al suo storyboard), mai da un'azione fallita. A sinistra un bottone per ogni funzione (`FUNZIONI`): chi non sa da dove partire non scrive niente. Fonte `studio-assistente` in `ai_usage`, storia nel browser.

### Quando il piano morde, si dice quale piano lo alza

`lib/piani-upgrade.ts` (**puro**, prove in `scripts/prova-piani-upgrade.ts`): il piano pubblico più economico con un tetto AI più alto di quello attuale, col testo pronto («da 105 a 210 € con Piano B a 119,90 €/mese»). Entra nell'errore di `prenota()` solo quando a mordere è il **tetto**, mai quando sono i crediti. Un piano privato non si propone mai.

## Le native — il testo vende, la foto ferma

`/studio/native`, codice `lib/studio/native-lettera.ts` (**puro**, prove in `scripts/prova-native-lettera.ts`), rotta `app/api/studio/native/`. Una native è una foto che sembra uscita da un rullino e un copy lungo in prima persona che vende: una VSL scritta, senza riprese né attori, e per questo scala. **Non è il post nativo di `nativa.ts`**, che vieta prezzo, garanzia e CTA: qui il prodotto entra (tardi), le alternative si screditano una per una, e la chiusura porta garanzia e invito. Due scuole del formato lungo, tenute separate di proposito.

Tre ingressi, una macchina: **clona** (copy + foto di una native che gira → la si *smonta* in una specifica — struttura, narratore, voce, arco, dove entra il prodotto, prove, lunghezza — senza riscriverla, e la si riscrive per il brand con la stessa architettura), **concetto** (narratore, angolo, situazione → la lettera dalla dottrina e dalla Bibbia), **copy per una statica** (un'immagine → testo primario, titolo, descrizione). Il risultato si salva **fra «Le tue ads»**, come progetto di **tipo `nativa`** nella cartella **Native** (migration 0152: `studio_projects.tipo` e `testo`; la cartella nasce alla prima native, `lib/studio/cartelle.ts`). La card mostra la foto come copertina e riapre la native nella sua pagina (`/studio/native?p=<id>`) con copy, specifica, hook e narratori; salvare di nuovo scrive sullo stesso id. Le traduzioni fanno lo stesso nella cartella **Traduzioni** (tipo `traduzione`, la card apre l'editor). Il bottone di salvataggio sta in testa alla lettera, non solo in fondo: una lettera scritta e non salvata è un costo buttato.

Le regole che si contano stanno in `controlla()`: hook nei primi **125 caratteri** senza prodotto né marca; prodotto che entra dopo **un terzo** del testo; almeno **tre alternative** nominate e scartate; lunghezza del riferimento ±10% (altrimenti ≥ 1.000 caratteri, 700–2.000 parole); chiusura morbida. Il resto — se la causa è credibile, se il meccanismo le risponde, se suona vera — resta al modello. Ogni lettera esce con **quattro hook e due narratori alternativi**: su Meta gli hook sono varianti di testo primario dello stesso annuncio, e da una lettera escono sedici ads senza toccare la struttura. La foto si genera **senza scritte** e senza posa di prodotto; se il click costa poco e nessuno compra, il problema è il corpo, non l'immagine.

## Traduci una creative — voce, sottotitoli, editor

`/studio/doppia`, rotta `app/api/studio/doppia/`, matematica in `lib/studio/doppiaggio.ts` (**puro**, prove in `scripts/prova-doppiaggio.ts`). Un video che esiste già entra in un'altra lingua **senza un secondo montatore**: diventa un progetto dello Studio in cui ogni blocco di parlato è una scena, il taglio dentro al video è il segmento del montaggio, l'audio nativo è spento, la voce nuova è la traccia della scena, e i sottotitoli nuovi sono le scritte con la fascia opaca che copre quelli incisi. L'editor è quello di sempre, e così il render.

Tre passi, e il caro è l'ultimo: `analizza` trascrive (Scribe) e taglia **sul silenzio vero** (`blocchi`), leggendo la lingua di partenza con `rilevaLingua`; `traduci` transcrea ogni blocco **dentro il suo budget di parole** e dichiara la **tenuta** — ci sta, si allunga nel silenzio, da stringere, da accelerare, non ci sta — prima di incidere niente; `crea` incide le voci (ElevenLabs, flat), costruisce la linea del tempo **intera** (le pause restano video muto, o il doppiato salterebbe le scene senza voce) e scrive il montaggio. Il lip-sync non è compreso: sulle labbra in primo piano si vede, e si aggiunge scena per scena dallo Storyboard.

È la parte a macchina della **SOP dello swipe** (SOPMKT002: scarica, trascrivi, scomponi), e dopo `analizza` partono da sole due letture da centesimi, ognuna che fallisce senza fermare l'altra:

- **`scomponi`** — il passo 6 della SOP: sezioni, angolo, perché dice le cose in quell'ordine, cambi di ritmo. Il modello dice dove stanno le sezioni **per numero di blocco**; i secondi li mette `normalizzaScomposizione` dai tempi veri della trascrizione — un modello a cui si chiedono i secondi li arrotonda o li inventa, e uno schema con i tempi sbagliati porta un montaggio sbagliato. Sovrapposizioni tagliate, blocchi non assegnati dichiarati, tetto `SEZIONI_MAX`;
- **`dove_testo`** — quattro fotogrammi estratti nel browser (`lib/fotogrammi.ts`, lo stesso della Libreria) a metà di blocchi parlati, dove il testo inciso c'è di sicuro; il modello dice se c'è, in che fascia, se sta su una pillola, se si muove. `normalizzaTestoInciso` scarta le letture che non reggono (un estremo mancante = niente da coprire, percentuali lette come frazioni) e **cosa farne lo decide `comeCoprire`**, non il modello: fascia opaca, pillola ridisegnata coi suoi colori, niente. `bandaPerFascia` traduce la fascia nelle manopole dell'editor (`y`, `padY`): la banda è alta quanto quello che deve nascondere, non quanto il testo nuovo.

**I sottotitoli nuovi seguono la voce nuova, riga per riga.** Prima un blocco intero — fino a 14 secondi — era UNA scritta ferma mentre la voce andava avanti. Ora la voce si incide con i tempi (`sintetizzaVoce({ tempi: true })`, `with-timestamps`: le parole restano anche in `meta.parole` della libreria, dove editor e render le leggono) e `righeDoppiate` le spezza a tre parole e `CARATTERI_RIGA` — una riga sola a schermo, o la banda va a capo e balla — **contigue dentro il pezzo**: ogni riga resta fino alla successiva, perché una fascia che si spegne fra due righe fa lampeggiare il testo originale venti volte in un'ad. Una voce più lunga del pezzo si misura (`sforo`, parole tagliate) e diventa un avviso col blocco; senza tempi le righe si stimano e lo dicono.

**La voce doppiata ha un tempo suo** (`Segmento.voce_da`, `voceDa()` in `montaggio.ts`). Ogni pezzo è un taglio a 12, 20, 31 secondi dentro l'originale, e la sua voce è un file che parte da zero; render e anteprima la facevano partire «dal punto di taglio» — dodici secondi dentro un file di quattro — quindi **ogni blocco dopo il primo usciva muto**, e se ne accorgeva solo il render. `voce_da` assente vale `da` (la doppiata lip-sync e la presa stretta sui silenzi restano com'erano), `dividiSegmento` la fa avanzare con il taglio, `riportaSegmenti` non la perde nella proposta del montatore AI.

Il doppiato di un'ad **di un concorrente** è materiale di studio: la SOP dice «mai i file degli altri» e tiene aperta come «Da decidere» la domanda se si possano mandare in onda i DUB. Lo strumento produce un progetto, non decide quella domanda.

### Rifalla con il tuo girato — l'uscita predefinita

Misurato su un prima/dopo vero mandato dal CEO (Koprez inglese 34,4 s, 4:5 → Kompress italiano 32,4 s, 9:16, 27/10/2026): il «dopo» **non è il video inglese doppiato con una fascia sopra**. Sono le stesse 15 inquadrature nello stesso ordine, ma col **girato pulito** in 9:16 (nessuna scritta incisa, la confezione del nostro marchio); il titolo nella stessa pillola azzurra in alto, le parole a tempo al centro, le didascalie **a frase** in un riquadro scuro trasparente; la voce italiana in **una presa sola** (l'MP3 di ElevenLabs, con ~1,3 s di pause strette in montaggio) e la musica sotto. Il marchio del concorrente sparisce dalla voce e dalle scritte. Doppiare sopra l'originale non arriva mai lì: resta il suo formato, il suo titolo in inglese, la sua confezione.

Per questo `/studio/doppia` ha due uscite, e **«Rifalla con il tuo girato»** è la predefinita (`lib/studio/rifacimento.ts`, **puro**, prove in `scripts/prova-rifacimento.ts`; azioni `leggi_inquadrature`, `piano_rifai`, `rifai`):

1. **le inquadrature** si trovano nel browser (`differenzeFotogrammi` in `lib/fotogrammi.ts`: 4 al secondo, miniatura 48 px in grigio) con `tagliDaDifferenze` — soglia `SOGLIA_TAGLIO` 40, **tarata sull'ad vera** (tagli fra 44 e 162, chi cammina o corre arriva a 39; una dissolvenza o un lampo di luce sono UN taglio) — e poi **al fotogramma** con `affinaTagli` (30 al secondo nel quarto di secondo prima): a 4 al secondo un taglio arriva fino a 0,25 s in ritardo, e su un'inquadratura ripresa dall'originale è un lampo di quella dopo. Provato in Chromium sullo stesso video: 15 su 15, entro un fotogramma da ffmpeg. Una «correzione per la scala TV del grigio» scritta a tavolino portava i due tagli più deboli sotto soglia: è stata tolta, misurando;
2. **cosa c'è su ogni inquadratura** lo legge Claude dal suo fotogramma: una descrizione italiana (è il testo con cui si cerca in libreria) e le scritte di montaggio col loro **tipo** (`titolo`, `parola`, `sottotitolo`, `grafica`), posizione e colori. `normalizzaLetture` scarta un tipo inventato e una scritta senza posizione: una scritta messa a caso è peggio di una che manca;
3. **il girato** lo propone `pianoLibreria`, inquadratura per inquadratura, con le sue regole (muta per costruzione, mai due volte la stessa clip, soglia di riuso) e la finestra allargata del 25%; ogni riga si cambia — una delle clip, o «Originale (con le scritte incise)». La pagina conta le clip **senza «parla» dichiarato**, che sotto una voce non si propongono: il girato appena caricato è quasi tutto così, e senza dirlo il piano sembrerebbe dire «non hai niente»;
4. **la traduzione** porta anche le scritte a schermo (`testiDaTradurre`: titolo e parole a tempo, una volta ciascuna) e **cambia il marchio**: il nome del concorrente diventa `accounts.name`, nella voce e nelle scritte. Prima il prompt diceva «i nomi propri non si toccano», e «Koprez» restava nella voce italiana;
5. **la voce è una presa sola** (`vocePiena` coi tempi) e **comanda i tempi**: `blocchiSullaPresa` mette ogni blocco italiano sulle sue parole, `ancore` lega inizio e fine di ogni blocco inglese al suo italiano (un'ancora che tornerebbe indietro si scarta), `rimappa` porta ogni taglio dal tempo inglese a quello italiano. Ogni inquadratura dura quanto la frase che ci cade sopra — è così che il «dopo» passa da 34,4 a 32,4 secondi senza tagliare una parola;
6. **il montaggio** (`costruisciRifacimento`): una clip della libreria più corta della sua finestra torna all'originale e lo dice (un buco sposterebbe tutta la voce dopo); un pezzo dall'originale si taglia dal suo punto, mai oltre la fine del video. Le scritte rifatte prendono stile e posizione dell'originale — titolo nella sua pillola, parole a tempo senza fondo, didascalie a frase (`didascalie`: spezzate sulla punteggiatura, due righe, contigue sotto 0,6 s di buco) nel riquadro trasparente del «dopo» — e **sull'originale coprono**: la didascalia diventa la fascia opaca, la parola incisa sotto la nuova si dichiara. Si dichiarano anche la grafica che la clip pulita non ha e il marchio del concorrente visibile su un pezzo rimasto originale.

Il progetto nasce con la voce come **voce unica** (`vo_url`, `vo_words`), i pezzi muti, le scritte nel montaggio (sottotitoli automatici spenti) e la musica se caricata (`montaggio.musica`, solo un file del nostro archivio). Editor e render sono quelli di sempre. Il pacchetto di render non dice più «sottotitoli stimati» quando i sottotitoli automatici sono spenti: le scritte di un rifacimento sono cronometrate sulla presa.

## La Bibbia trova cosa le manca

Terzo bottone in «Compila dalle tue fonti»: **Trova cosa manca e riempila** (`azione: "buchi"` in `app/api/bibbia/compila/route.ts`). La diagnosi è **deterministica**: le sezioni previste dal tipo di business (fonti + ricerca profonda) con meno di 200 caratteri sono buchi, e si contano prima di chiedere niente a un modello — un modello a cui si chiede «cosa manca?» risponde sempre qualcosa. Poi una ricerca sola (Bibbia già scritta, pagine indicate se ci sono, web) riempie fino a dieci buchi per giro con lo stesso `scriviSezione` di sempre: backup, append, proposta sulle sezioni bloccate. Un campo che non regge si omette; quanti buchi restano si dichiara alla fine, e si rilancia.

## La caccia agli angoli, e le idee in home

Un angolo forte che la Bibbia non ha è un'ad che non si scrive. Il caso da cui è nato: per il bruxismo «il bite del dentista 450 € e tre settimane, questo 44,90 €» c'era, sepolto e col prezzo vecchio — il rapporto diceva «dieci volte» su numeri che facevano 7,3.

- **Le famiglie** (`lib/bibbia/angoli-conti.ts`, **puro**, prove in `scripts/prova-angoli-conti.ts`): quattordici domande diverse a cui un angolo risponde (prezzo contro il professionista, prova prima, tempo, costo del non fare, nemico, identità…). Ogni angolo nel banco porta `[famiglia: id]`, e la copertura si **conta dai tag**, non si chiede a un modello — un modello a cui si chiede «cosa manca?» risponde sempre qualcosa.
- **I rapporti si ricontano a codice**: `controllaRapporti()` legge ogni «N volte meno/più» e verifica i due importi sulla stessa riga (tolleranza 15%). Un rapporto senza i due numeri accanto o che non torna finisce in «⚠ DA VERIFICARE»: un claim di prezzo sbagliato è l'ad che viene bloccata, o peggio quella che passa.
- **«Trova nuovi angoli»** in `/bibbia` (`/api/bibbia/angoli`): Bibbia intera + concorrenti del Brandtracker + web, parte dalle famiglie che mancano, scrive in coda a `04-strategia/angle` con `scriviSezione()` (`lib/bibbia/scrivi.ts`: backup in `bibbia_versions` prima, sezione bloccata → proposta, rilettura dopo). Gli scartati si scrivono col perché.
- **Il banco entra in ogni prompt di scrittura** (`bancoCompatto()`): angoli forti con la frase, cosa NON dire col motivo, le regole. Prima entravano i primi 800 caratteri grezzi — un angolo solo e nessuna regola. `04-strategia/angle` è fra gli indispensabili del contesto. Chi sceglie un angolo (home, nuova ad, progetto, motore del copy) legge le frasi con `angoliScrivibili()`: prima prendeva la prima riga lunga, cioè l'intestazione del documento.
- **Le idee in home** (`lib/studio/idee.ts`, **puro**, prove in `scripts/prova-idee.ts`; `components/IdeeProssimaAd.tsx`): gli angoli con la stella e famiglie diverse («Scrivi l'ad →» apre i framework con l'angolo già scelto), e le ads dei concorrenti in ordine di quanto sono **provate** — attive da più giorni prima, poi i test in corso, le spente solo se hanno girato a lungo. «Riadattala» porta il copy a Riadatta con l'origine che segue la relazione: del diretto il formato, dell'indiretto l'argomento. Senza ads nel tracker la riga diventa «Concorrenti da guardare», col link alle loro ads attive: la home non mostra mai una riga vuota.

## Statiche in blocco

`/studio/statiche` produce ad statiche partendo da ad che già funzionano: riferimenti × lingue × varianti.

Tre regole:

1. **la struttura si legge una volta per riferimento.** Come è composta un'ad non dipende dalla lingua. È la chiamata cara, ed è l'unica che guarda l'immagine;
2. **il copy si riscrive per ogni lingua.** Un hook tradotto non aggancia. Costa millesimi;
3. **il testo va dentro l'immagine.** Per le clip vale il contrario — il girato resta pulito e le scritte sono un livello del montaggio — ma un'ad statica è il suo testo: si detta parola per parola con `promptStatica()`, o il modello consegna una foto che non vende.

Le ad di partenza si **incollano** (Ctrl+V con uno screenshot), si caricano da disco — e chi carica la ritrova in libreria la volta dopo — oppure si prendono dalle ads che segui nel **Brandtracker**, dove spesso la struttura è già stata letta.

E si guarda **cosa ci ha capito** prima di pagare: la lettura dell'ad di partenza si apre in chiaro — come è composta, cosa si vede, il ruolo di ogni testo — perché è quella lettura che il lotto riusa venti volte. Non si ripaga mai due volte: la struttura ha due memorie, `ref_letture` per le ads tracciate e `studio_assets.meta.struttura` per tutte le altre.

Il costo si moltiplica, quindi si dichiara prima di partire: quante immagini, quanto costano, e se il tetto giornaliero non le regge, quante ce ne starebbero.

Un lotto non finisce quando le immagini escono: finisce quando hai deciso quali valgono. Ogni immagine fatta si tiene o si scarta (`esito`), «Rifai le scartate» crea un secondo tentativo **solo** per quelle — riusando la struttura del riferimento, che non dipende dal fatto che l'immagine sia venuta male — e le righe scartate restano dove sono: la storia dei tentativi è ciò che dice se il problema è il riferimento o il prompt. Una scartata che ha già un secondo tentativo non ne genera un terzo. Si scarica solo quello che è stato tenuto.

Il motore predefinito qui è **GPT Image 2**, e la ragione è la terza regola: su una statica il testo è dentro l'immagine, e un hook con una lettera storta non si pubblica. Per tenere un **volto**, Nano Banana resta più fedele — la scelta è dichiarata accanto al selettore, non nascosta in un default.

Le righe di `studio_static_items` esistono **prima** delle immagini e il lotto avanza a gruppi: interromperlo lascia un lotto che dice quante fatte, quante no e perché, invece di sparire. Eliminare un lotto non tocca le immagini prodotte: sono state pagate.

Tabelle: `studio_static_batches`, `studio_static_items`. Codice: `lib/studio/statiche.ts`, `app/api/studio/statiche/`.

## Abbonamenti, affiliati, ruota

Spec operativa: `/admin/crescita`. Un principio sopra tutti: **l'account È l'abbonamento**. Non esiste una tabella `subscriptions` accanto ad `accounts` — sarebbero due verità sullo stesso fatto. `accounts` tiene stato, piano, prova e pagamento; le tabelle nuove tengono ciò che l'account non è.

I prezzi stanno in `billing_plans`, non nel codice: stessa regola di `cost_rules`. Cambiare un prezzo non è un deploy.

### La prova

`prova_giorni` sta sul piano (beta = 14). Avviare una prova imposta `prova_iniziata_il`, `prova_fino_al` **e** il tetto AI del piano: una prova «con tutto acceso» e il tetto a zero non fa provare niente.

Il ricorrente conta solo gli account attivi con la prova finita. Un account in prova non è ricavo, è speranza.

### Affiliati

Il codice è casuale (6 caratteri, alfabeto senza 0/O/1/I/L), non il nome del brand: un codice indovinabile lascia attribuirsi gli inviti di un altro. Il link è `/?ref=CODICE` e il middleware lo ricorda in un cookie per 90 giorni — sta lì e non in pagina perché la vetrina è statica.

**Il premio scatta alla conversione, non alla registrazione.** Premiare la registrazione paga account finti. Alla conversione nascono un coupon 50% e un giro di ruota.

Un coupon copre **un** periodo. Due referral non fanno un mese gratis: fanno due mesi al 50%, in coda (`prezzoDelPeriodo` applica il primo della fila). Sommare le percentuali sullo stesso mese significa che venti inviti pagano l'abbonamento a vita.

### La ruota

`lib/ruota.ts` è **puro**: nessuna query, nessun I/O, `estrai(premi, caso)` accetta il numero casuale come parametro perché una funzione probabilistica si verifica riproducendola, non guardandola girare.

- **l'estrazione avviene server-side.** Il browser riceve il premio già deciso e lo anima. Una ruota che gira nel client si vince aprendo la console;
- **la probabilità non è una colonna.** Si calcola: peso / somma dei pesi in corsa. Salvarla significa un numero che smette di essere vero al primo premio aggiunto;
- **un premio esaurito ha peso zero**, non viene riestratto: riestrarre cambia in silenzio le probabilità di tutti gli altri;
- **il giro salva la fotografia delle probabilità di quel momento** (`wheel_spins.pesi`). Senza, cambiare un peso domani riscriverebbe la storia di oggi.

Un giro si guadagna (`wheel_tickets`), non è gratis. Il biglietto si consuma con una condizione sul suo essere ancora libero, e lo stock scende con `gt(stock, 0)`: due richieste in parallelo non possono vincere l'ultima consulenza due volte. Se qualcosa fallisce dopo, il biglietto viene restituito.

I coupon si applicano da soli; due creative o una consulenza le consegna una persona, quindi restano `aperto` in `premi_assegnati` finché il superadmin non le chiude.

Il numero che decide tutto è il **costo atteso di un giro** (somma di probabilità × valore). Se supera quello che vale un cliente, la ruota paga per esistere.

Tabelle: `billing_plans`, `billing_coupons`, `referral_codes`, `referrals`, `wheel_prizes`, `wheel_tickets`, `wheel_spins`, `premi_assegnati`.

## Pagamenti: Whop e i due modi di pagare la generazione

Console: `/admin/pagamenti`. Pagina cliente: `/crediti`.

### I due modi

- `kie_diretto` — il cliente mette la **sua** chiave KIE e paga il fornitore. Noi non tocchiamo quei soldi e il suo saldo non esiste. È come funzionava prima.
- `jarvis` — il cliente compra crediti da noi. Le generazioni girano sul **nostro pool** e scalano il suo saldo.

Sta in `accounts.crediti_modo`, si cambia dalla console.

### L'unità

Tutto è in **euro di valore generativo**, non in crediti del fornitore. I crediti KIE cambiano significato quando KIE ritocca il listino, e un saldo che cambia valore da solo non si può promettere a un cliente. `ai_spend` è già in euro: il ledger parla la stessa lingua.

**Il saldo non è una colonna**: si somma da `credit_ledger` (`v_credit_saldo`). Un saldo scritto in tabella diverge al primo aggiornamento perso, e su soldi del cliente divergere significa dovergliene o rubargliene.

### Il margine ha due leve, e restano separate

- **sconto in acquisto** — quanto paghi tu un euro di generazione. Sta in `pool_ricariche`: due numeri per ricarica (pagato, valore ottenuto), il costo unitario si calcola. Lo alzi comprando più grosso;
- **ricarico in vendita** — quanto lo fai pagare. Sta in `credit_packs`. Lo alzi cambiando il listino.

`v_crediti_margine` le espone separate. Un unico numero «margine» nasconderebbe quale delle due sta reggendo il conto.

La console segnala lo **scoperto**: valore venduto e non ancora consumato meno pool residuo. Se è positivo hai promesso più generazione di quanta ne hai comprata.

### Il vincolo doppio sul budget

In modo `jarvis` il residuo è `min(residuo giornaliero, saldo)`. Il tetto limita la **velocità** di spesa, il saldo il **totale**. L'errore dice quale dei due ha morso: «alza il tetto» a chi ha finito i crediti è un consiglio che non funziona.

`consolida()` scala il saldo col costo reale. L'idempotenza è nel database — indice unico su `credit_ledger.spend_id` — perché il polling dei job rilegge lo stesso job più volte, e senza quel vincolo una clip verrebbe pagata due volte.

### Whop

Segue lo standard *Standard Webhooks*: intestazioni `webhook-id`, `webhook-timestamp`, `webhook-signature`, firma HMAC-SHA256 su `{id}.{timestamp}.{corpo grezzo}`, segreto in base64 col prefisso `whsec_`.

Regole ferme in `lib/whop.ts` e `app/api/webhooks/whop/`:

- si legge il **corpo grezzo**: fare il parse e ri-serializzare cambia i byte e la firma salta;
- **senza `WHOP_WEBHOOK_SECRET` la rotta rifiuta tutto** invece di fidarsi;
- il **timestamp** si controlla (5 minuti): un evento firmato bene ma vecchio è un replay;
- confronto a **tempo costante**, e più firme nell'header sono ammesse — durante una rotazione della chiave ne arrivano due;
- **deduplica su `webhook-id`**: Whop consegna almeno una volta, e senza dedup il cliente riceve il doppio dei crediti. Doppia rete: `credit_orders` è unico su `(provider, provider_ref)`;
- un evento che non sappiamo gestire viene comunque **registrato** in `whop_eventi`: è così che si scopre che Whop ha rinominato un evento, invece di accorgersene dai rinnovi che non arrivano;
- un pagamento per un'email sconosciuta resta `da_abbinare`, non crea account.

La mappa prodotto Whop → piano o pacchetto sta in `whop_prodotti`, non nel codice: aggiungere un prodotto non è un deploy.

### Le uniche credenziali che si prestano

Un account in modo `jarvis` ha comprato generazione da noi, quindi le sue clip girano sul **nostro** account del fornitore: `resolveCreds` presta le credenziali di piattaforma per `kie` e `higgsfield`, e solo quando l'account non ha le proprie.

Il prestito finisce lì. Shopify, Meta e WiDrop restano fuori per sempre: quelli sono i dati di un'azienda, non un servizio che si compra — prestarli sarebbe la falla del fallback su variabili d'ambiente con una scusa nuova. La configurazione del pool non sovrascrive quella del cliente: tetto e modelli restano i suoi.

Tabelle: `credit_packs`, `credit_ledger`, `credit_orders`, `pool_ricariche`, `whop_prodotti`, `whop_eventi`. View: `v_credit_saldo`, `v_pool_stato`, `v_crediti_margine`.

## Il rubinetto — crediti erogati a settimana, non cumulabili

I piani A/B/C non vendono crediti: li **erogano**. Ogni 28 giorni (quattro settimane esatte, non «un mese»: un mese da 31 giorni regalerebbe tre giorni di rubinetto in più di febbraio allo stesso prezzo) parte un ciclo, e ogni settimana arriva una quota. La prima è la più grossa — serve a far provare il prodotto quando l'interesse è al massimo.

**Quello che non usi lo perdi.** Non è una penale: è ciò che rende il costo prevedibile e quindi il prezzo sostenibile. Un credito che si accumula è un debito che cresce senza tetto, e prima o poi lo paga il prezzo dell'abbonamento.

### La scadenza è una riga, non un filtro

Quando la settimana finisce, il residuo non usato viene stornato con una riga negativa `scaduto`. Filtrare via i crediti scaduti al momento della somma sembra più semplice ed è sbagliato: il consumo della settimana scorsa è già registrato, e togliere solo il positivo lascerebbe il negativo scoperto — il cliente si ritroverebbe un saldo sotto zero senza aver speso niente in più. È la stessa regola dello storno.

### Due secchi, e l'ordine di prelievo

`v_credit_bucket` separa **erogato** (scade) da **comprato** (non scade). Il consumo svuota **prima** quello che scade: è l'unico ordine che non danneggia il cliente — consumare prima i crediti comprati significherebbe fargli scadere quelli regalati mentre paga i suoi.

Il saldo totale resta la somma piatta del libro mastro: i due secchi sono una lettura, non una seconda contabilità.

### Il cron

`/api/cron/erogazione` gira **ogni giorno**, non ogni lunedì: i cicli partono quando il cliente si abbona, quindi il «lunedì» di ognuno è un giorno diverso. È idempotente (chiave `(brand, ciclo)` con indice unico) e **non recupera le settimane saltate**: se il cron è stato fermo tre settimane quei crediti non sono dovuti, erogarli tutti insieme sarebbe l'accumulo che il modello esclude.

Richiede `CRON_SECRET` fra le variabili d'ambiente: senza, la rotta **rifiuta** invece di fidarsi — è una rotta che regala valore.

### Dove parte il ciclo

`accounts.ciclo_iniziato_il` si imposta all'avvio della prova e all'attivazione da Whop, e **solo se non è già impostata**: rimetterla a ogni riattivazione regalerebbe una settimana grossa in più ogni volta che Whop rimanda l'evento. Da lì il ciclo avanza da solo ogni 28 giorni — non va toccata a ogni rinnovo, o driftterebbe.

Un account su un piano che eroga ma con quella data vuota non riceverà **mai** una quota: da fuori sembra un cliente che non genera. La plancia lo segnala come `rubinetto_chiuso`.

Codice: `lib/erogazione-conti.ts` (**puro**, prove in `scripts/prova-erogazione.ts`), `lib/erogazione.ts`, `app/api/cron/erogazione/`, `components/Rubinetto.tsx`.

## La pagina Crediti — cosa paghi, e con cosa generi

Sono **due soldi diversi** e la pagina li tiene separati perché lo sono davvero: l'**abbonamento** è l'accesso al prodotto, i **crediti** sono il carburante delle generazioni. Un cliente può avere l'uno senza gli altri — anzi oggi quasi tutti hanno l'abbonamento e pagano il fornitore con la propria chiave, e per loro la pagina era vuota: un titolo e un paragrafo.

Il pannello che **gestisce** l'abbonamento (disdetta, cambio piano) resta uno solo, in `/impostazioni`. Qui c'è il riepilogo e il link: due posti dove premere «disdici» sono due verità che prima o poi divergono.

### Le card dicono cosa ci fai, non quanto vale

«50 € di generazione» non aiuta nessuno a decidere; «≈ 1.375 immagini o 68 clip da 6-10s» sì. Quei numeri vengono dal **costo mediano misurato** (`v_costo_output`), non da un listino scritto a mano: se il fornitore alza i prezzi scendono da soli.

Tre regole in `lib/crediti-conti.ts` (**puro**, prove in `scripts/prova-crediti.ts`):

- **un tipo con pochi campioni non entra.** Dire «≈ 3 clip da 15s» avendone misurata una sola è una promessa costruita su un caso;
- **il «bonus» non è un bonus quando è negativo.** Un pacchetto da 29 € che dà 25 € di generazione ha un *ricarico* del 16%, ed è così che ci si guadagna. La pagina lo nascondeva quando era negativo, così il regalo si vedeva solo sui pacchetti grandi senza che si capisse perché;
- **senza ritmo non si consiglia una taglia.** Un suggerimento costruito sul nulla è una spinta a comprare travestita da consiglio.

L'autonomia del saldo è `null` quando il cliente non consuma: «mai» e «non lo so» non sono la stessa risposta, e «∞ giorni» sarebbe l'unica cosa peggiore di non scrivere niente.

### L'intento si scrive prima di mandare via il cliente

Cliccare «Ricarica» apriva Whop e non lasciava **niente**. Se il pagamento non si chiudeva, dalla plancia non si distingueva «nessuno compra» da «il pagamento è rotto» — due problemi diversi con la stessa faccia, e uno dei due costa tutto il fatturato.

Ora il bottone passa dal server, che scrive una riga `credit_orders` in stato `iniziato` **prima** del redirect. Il webhook di Whop la **chiude** invece di affiancarne una seconda, e dichiara come l'ha agganciata: `riferimento` è una prova (Whop ci ha rimandato l'id che gli abbiamo passato nell'URL), `ipotesi` è un indizio (stesso brand, stesso pacchetto, entro sei ore). Stessa regola di `matched_by` in Track'em: un match debole non si presenta mai come certezza. Se la colonna «per ipotesi» cresce, il riferimento non torna indietro ed è un bug da chiudere.

### Le richieste non vivono in una email

Passare da «chiave tua» a «crediti Jarvis» sposta **chi paga il fornitore**: è una decisione commerciale, non una spunta. Il bottone deposita una riga in `crediti_richieste`, che il superadmin vede ed evade da `/admin/pagamenti` — accogliere *applica* davvero il cambio, perché rispondere «accolta» lasciando l'account com'era darebbe al cliente la conferma di una cosa che non è successa.

Un indice unico sulle richieste aperte fa sì che premere due volte non produca due righe da confrontare fra loro.

Tabelle: `crediti_richieste`, più quattro colonne su `credit_orders`. View: `v_credit_funnel`. Codice: `lib/crediti-conti.ts` (puro), `lib/crediti.ts`, `app/api/crediti/`, `components/CreditiPacchetti.tsx`, `components/CreditiPlancia.tsx`.

## Portare ads, avatar e Bibbie da un account all'altro

Si guarda con le **miniature**, non con una tabella: la copertina di un'ad è il frame della sua prima scena e prende la forma vera del progetto (9:16, 1:1, 16:9), l'avatar mostra la sua prima foto di riferimento — quella che entra in ogni generazione. Con quindici ads di cinque clienti diversi, un nome come «infobusiness ad 1 test — variante — variante» non dice niente e un fotogramma dice tutto. La card è la stessa nei due posti (`components/CreativoCard.tsx`): un solo modo di guardare e di spostare.

Due porte sulla stessa macchina: la plancia **`/admin/creativi`** vede *tutto di tutti* — ogni ad, ogni avatar, ogni Bibbia, con filtro per account e ricerca — e la scheda di un singolo account (`/admin/account/<brand>`) mostra solo il suo. È la sola lettura del sistema che attraversa il confine fra tenant di proposito, e per questo vive solo nel superadmin: le stesse righe, lette da un cliente, sarebbero i dati di un altro.

### Copia e spostamento non sono due sfumature

- **Copia** — l'originale resta dov'è. È quella che si usa per condividere, e riusa gli stessi file: un frame generato è già stato pagato.
- **Sposta** — la riga cambia padrone. Dopo, nell'account di origine quella roba **non c'è più**. Serve quando è nata nel tenant sbagliato, non per condividerla. Chiede conferma, e il bottone è rosso perché è l'unico dei due che toglie qualcosa a qualcuno.

**Un avatar usato non si sposta.** Se un'ad che resta indietro lo usa, portarlo via la lascerebbe a puntare al volto di un altro cliente — la stessa fuga che la rimappatura serve a evitare, causata dall'operazione che dovrebbe mettere ordine. Lo spostamento viene rifiutato dicendo *chi* lo usa, e la copia resta la risposta giusta. Sui dati reali questo salva sei avatar su dieci: «Marco avatar pelato» è in 33 scene e 24 split.

### La Bibbia

Viaggiano solo le **sezioni compilate**: copiare il vuoto sopra il pieno è il modo più rapido di cancellare una Bibbia credendo di riempirla. Ogni contenuto sostituito finisce in **`bibbia_versions`** (migration 0086) prima di essere rimpiazzato — la regola del backup era già dichiarata ma non esisteva il posto dove metterlo, e sovrascrivere il posizionamento di un cliente senza poter tornare indietro non è un'operazione che si offre. Anche lo svuotamento di uno spostamento passa dallo storico, o sarebbe una cancellazione.

Nota tecnica: `bibbia_sections` si scrive con update-o-insert e **non** con upsert — il suo indice unico è su `(brand, path, coalesce(folder_id, 0))`, un'espressione che `onConflict` non sa agganciare.

### Dal pannello di un account

Dalla scheda di un account (`/admin/account/<brand>`), pannello **Ads e avatar**: si scegli la destinazione e si copia. Codice: `lib/studio/trasferisci.ts`, rotta `app/api/admin/studio/`.

«Condiviso» qui significa una cosa precisa: **le righe sono del destinatario, i file sono gli stessi**. Non esiste una riga che appartiene a due tenant — ogni lettura dello Studio filtra per brand, e una riga a metà non la vedrebbe nessuno dei due — ma non si duplica un byte: un frame già generato è già stato pagato. La guardia sul cestino della libreria (un file si rimuove solo se nessun'altra riga o scena lo usa) è ciò che rende sicura la condivisione.

La scelta **con o senza materiale** è una scelta di soldi: con, il destinatario ha l'ad montabile subito e non spende niente; senza, riceve copione, regia e assetto e genera sul suo budget — serve quando il volto o il prodotto devono cambiare.

### La rimappatura è il punto dove si sbaglia in silenzio

`avatar_id`, `luogo_id`, `folder_id` e i due `*_model_id` sono id di righe **brand-scoped**. Copiati così com'è, il progetto del brand B punterebbe agli avatar del brand A, e la generazione allegherebbe il volto di un altro cliente. Ogni riferimento si risolve **per nome** nel brand destinatario: esiste → si riusa, non esiste → l'avatar si copia coi suoi materiali (foto di riferimento e voce), o il riferimento si azzera. Il report lo dichiara sempre, riga per riga.

Gli avatar vanno risolti in **tre posti**, non uno: il progetto, ogni scena, e i due lati dentro `layout` di una scena composta. Dimenticarne uno lascia una scena split-screen che allega il volto del tenant di origine.

Non si copiano: la **voce unica** (è un file cronometrato su quel copione), lo **storico della spesa** (`studio_jobs`, `ai_spend` restano a chi ha pagato) e `parent_id`/`chosen_id` degli asset (sono id della libreria di origine).

Ogni trasferimento lascia una riga nel registro di **entrambi** i brand: il registro di un account deve raccontare anche ciò che è uscito, non solo ciò che è entrato.

## Superadmin — le tre stanze dei soldi

La divisione non è estetica: sono tre domande diverse e mescolarle produce un cruscotto che nessuno legge.

- **Crescita** (`/admin/crescita`) — *quanto entra*: piani, abbonamenti, affiliati, ruota.
- **Pagamenti** (`/admin/pagamenti`) — *come entra*: Whop, pool del fornitore, listino dei pacchetti.
- **Utilizzo** (`/admin/utilizzo`) — *quanto esce e quanto resta*: consumo, ricarico, cassa dei crediti.

### Lo stato di un abbonamento non è una colonna

Lo calcola `statoAbbonamento()` (`lib/abbonamento.ts`, funzione pura) da quattro date e due bandierine. Uno stato scritto in tabella andrebbe aggiornato da qualcuno alla mezzanotte giusta: se quel qualcuno non gira, un cliente resta «attivo» un mese dopo aver smesso di pagare.

L'ordine dei controlli conta: sospensione → gratuito → disdetta → pagamento → prova. Invertire prova e pagamento farebbe apparire «in prova» chi sta già pagando.

`prova_estendi` **sposta** la data, non riavvia il conteggio: partire da oggi significherebbe che due estensioni da sette giorni regalano due prove intere.

### Il listino si controlla da solo

`lib/piani-coerenza.ts` (**puro**, prove in `scripts/prova-piani.ts`) legge i piani e dice cosa non torna, in cima alla console Crescita — nel posto dove si corregge, che è una riga di tabella e non un deploy.

I piani stanno in tabella e si cambiano senza deploy: è la regola giusta, e ha un prezzo — una riga sbagliata non la vede nessun typecheck. Un piano pubblicato col tetto AI a zero, o col P&L acceso e nessuna integrazione che possa riempirlo, **non fallisce: vende**, e il cliente scopre il buco dopo aver pagato.

Cosa guarda: moduli vuoti su un piano in vendita, `numeri` senza `commerce` (il P&L si apre e non ha da dove riempirsi), prova con tetto a zero, rubinetto su un ciclo diverso da 28 giorni, rubinetto su un piano gratuito, funzioni dichiarate che nessuna rotta controlla, funzioni con gate che nessun piano vende, e **un piano più caro che apre meno stanze di uno più economico**.

Due regole contro i falsi positivi, perché un controllo che grida sempre smette di essere guardato:

- le funzioni **consegnate da persone** (onboarding, call, corso, whatsapp, sconto) non sono un buco: le fa rispettare chi le consegna, non un `if`. Stanno dichiarate in `FUNZIONI_UMANE`;
- la **prova gratuita non è un gradino** della scala: ha tutto acceso apposta. Confrontarci i piani a pagamento produceva un rilievo su ognuno.

`FUNZIONI_CON_GATE` (in `lib/funzioni.ts`) dichiara quali funzioni nel codice accendono davvero qualcosa e dove. Serve al controllo, e serve a non ripetere il caso da cui è nato: `metatracker` è stato per settimane un'etichetta scritta in tre piani che non accendeva niente — è il gate del **Brandtracker**.

### Il ricarico si calcola, non si scrive

Tre parole per tre soldi diversi, e confonderle è il modo più rapido per credere di guadagnare:

- **valore** — euro di generazione consumati dal cliente. È l'unità del sistema;
- **costo** — quanto quel valore è costato a noi, al prezzo unitario del pool;
- **ricavo** — quanto il cliente l'ha pagato, al prezzo unitario dei *suoi* ordini.

Il ricarico è ricavo − costo, e non diventerà mai una colonna: dipende da due prezzi che cambiano a ogni ricarica del pool e a ogni ritocco del listino.

Le regole ferme di `lib/utilizzo-conti.ts` (**puro**: nessuna query, la data arriva come parametro) e `lib/utilizzo.ts`:

- **un prezzo mancante è `null`, non 1 e non 0.** Un margine calcolato su un prezzo inventato è peggio di un margine assente: il primo lo credi;
- **solo `settled` è spesa.** Le `reserved` sono prenotazioni, le `released` sono prenotazioni restituite da un job fallito. Di una riga consolidata vale `actual`; quando manca resta la stima di prenotazione, ma la pagina **dichiara quanta parte del totale è stima** — oggi quasi tutta, perché il fornitore non conferma quasi mai il costo reale;
- **chi porta la propria chiave non ha ricarico.** In modo `kie_diretto` il fornitore lo paga il cliente, e un margine lì sarebbe inventato;
- **ritmo zero ≠ saldo infinito.** «Fra quanti giorni finisce» è `null` quando non consuma: «mai» e «non lo so» non sono la stessa risposta.

### Tetto e saldo limitano cose diverse

Il **tetto** giornaliero limita la *velocità*, il **saldo** il *totale*. La colonna «picco sul tetto» dice se un cliente ha smesso di generare per il limite invece che per scelta — e «alza il tetto» a chi ha finito i crediti è un consiglio che non funziona.

### La cassa

Il saldo si somma dal libro mastro, sempre. Un accredito è una riga, e uno **storno è una riga negativa, non una cancellazione**: cancellare toglierebbe la prova che quei soldi sono passati, e la somma tornerebbe giusta senza che nessuno sappia perché.

Codice: `lib/utilizzo.ts`, `lib/utilizzo-conti.ts`, `app/admin/utilizzo/`, `app/api/admin/utilizzo/`. `lib/utilizzo.ts` è dichiarato fra le esenzioni di `audit-tenant.py`: confronta i tenant fra loro di proposito, e un'esenzione scritta vale più di un audit che tace per caso.

## Brandtracker — i brand che studi

Pagina `/studio/brandtracker`, codice `lib/studio/brandtracker.ts` e `lib/studio/reftracker-conti.ts` (**puro**, prove in `scripts/prova-reftracker.ts`).

Il segnale di un'ad altrui non è quanti like ha: è **da quanto tempo gira**. Nessuno tiene in aria per sei settimane un'inserzione che non paga. Ma quella durata si misura solo guardando più volte, e da lì scendono tutte le regole.

- **un avvistamento è una riga**, non l'aggiornamento di un contatore. `prima_vista`/`ultima_vista` sono una comodità di lettura; la storia sta in `ref_avvistamenti`, e due fotografie nello stesso giorno sono la stessa fotografia (indice unico);
- **una fotografia sola non è una durata.** Un'ad appena aggiunta ha zero giorni, e zero giorni non significa «appena lanciata»: significa «non l'ho ancora guardata due volte». `segnale()` la chiama `nuova` e dichiara che non è una prova;
- **quello che non guardi smette di crescere.** `daFotografare()` elenca le ads ferme da più di una settimana: è l'unico modo in cui questo tracker può mentire, quindi lo dice invece di aspettare che qualcuno se ne accorga;
- **spenta non è un fallimento**: spenta dopo due mesi resta una prova (ha pagato finché è girata), spenta dopo tre giorni non prova niente;
- **l'insight è una lettura datata**, non una colonna. Rileggere un'ad ritoccata non cancella cosa diceva prima: quel confronto è metà del valore;
- **l'angolo si ordina per giorni, non per occorrenze.** Sei ads da due giorni sono un test in corso; due ads da due mesi sono la cosa che gli sta pagando l'account.

La lettura costa due chiamate con prezzi diversi: la prima **guarda l'immagine** ed è quella cara (`leggiRiferimento`, la stessa delle statiche); la seconda riceve la struttura come testo e ne ricava angolo, leva, promessa. Separarle vuol dire poter rileggere l'interpretazione senza ripagare lo sguardo — e la struttura letta qui **si riusa nel lotto di statiche**: la lettura cara si paga una volta per immagine, non una volta per funzione.

Le ads si **incollano** — Ctrl+V con uno screenshot negli appunti carica il file e riempie il campo — o si caricano da disco. Di un'ad altrui non si ha un URL: si ha una schermata, e chiedere un link era chiedere l'unica cosa che chi guarda una libreria ads non ha in mano.

**Nessuno scraping, e non è una mancanza temporanea**: i servizi che raschiano le librerie ads lo fanno violando i termini. Quello resta rifiutato.

**Ma un accesso lecito esiste, ed è integrato**: l'**Ad Library API** di Meta, che il DSA obbliga a pubblicare. Spec: `docs/adlibrary-api.md`, codice in `lib/adlibrary/`.

- le ads **commerciali** l'archivio le espone **solo per UE e Regno Unito**: per un DTC italiano funziona, per uno che vende negli USA la stessa richiesta torna vuota — e `costruisciQuery()` si rifiuta di partire invece di restituire zero risultati, perché una lista vuota si legge come «non fanno pubblicità»;
- **la durata diventa un fatto**: `ad_delivery_start_time` è la data di Meta, esatta dal primo giorno, e toglie al tracker il suo difetto dichiarato. `durata()` porta sempre la `fonte` — `api` è una prova, `avvistamenti` è quello che abbiamo visto;
- `inizio_reale` **non** sovrascrive `prima_vista`: sono due fatti diversi, e sovrapporli cancella la differenza fra «quando è partita» e «da quando la seguiamo»;
- **l'API non dà l'immagine**, solo una pagina da aprire: la lettura visiva resta sulla schermata incollata, e le due fonti si completano;
- niente spesa e niente impression sulle commerciali: c'è `eu_total_reach`, un totale senza andamento;
- il **token è di piattaforma e si presta a tutti** — è la terza categoria di credenziale, distinta da `meta` (dati privati di un'azienda, mai condivisi) e dai motori a pool: l'archivio è pubblico e la verifica d'identità è sulla nostra società;
- il **tetto di ~200 chiamate all'ora è dell'app**, quindi condiviso: si registra in `ref_sync`, si legge da `v_adlibrary_tetto`, e il turno fra i brand è a rotazione come nella coda delle generazioni.

**Senza token l'archivio si usa lo stesso, da link.** `lib/adlibrary/link.ts` (**puro**, prove in `scripts/prova-adlibrary-link.ts`): il campo della pagina accetta il **link** dell'archivio e ne legge il page id — nessuno sa dove trovare «il page id (solo numeri)», tutti hanno in mano il link che stanno guardando; un link di una singola ad o di un post non contiene la pagina, e lo si dice invece di indovinare. La ricerca per parola e paese **apre** l'archivio pubblico già filtrato: non si interroga né si raschia niente. Il token serve a misurare nel tempo, guardare cosa gira oggi è un link.

Le ads si incollano o si caricano **anche** quando l'API c'è, e ogni riga dichiara la sua `fonte` — stessa posizione già presa per gli account seguiti nel Clipping.

### Diretti, indiretti, riferimenti — e l'arena

Un brand seguito dichiara **come** compete, e non è tassonomia: il tracker aggrega gli angoli, e un angolo che regge a lungo si legge come «provato». Ma provato **dove** cambia il consiglio.

- **diretto** — vende la stessa cosa allo stesso cliente;
- **indiretto** — risolve lo stesso problema in un altro modo, o si prende gli stessi soldi (per un bite anti-russamento: spray, cerotti, cuscini, app, CPAP);
- **riferimento** — non compete: lo segui per come fa le ads.

`arena()` (puro, in `reftracker-conti.ts`) legge dove vive ogni angolo, e una sola delle quattro risposte è una scoperta:

- **verità di categoria** (diretti *e* indiretti) — parla del problema, non del prodotto: funziona e **non ti distingue**;
- **scontro frontale** (solo diretti) — lo vince chi ha l'offerta migliore, non l'ad migliore;
- **varco** (solo indiretti) — il cliente lo ha già in testa e nella tua categoria non lo dice nessuno. È il primo da testare;
- **fuori categoria** (solo riferimenti) — si ruba il mestiere, non l'argomento: non è una prova.

Due regole ferme: un varco su **una sola ad appena vista non è un varco** — resta `da confermare` finché non ci sono due ads o una che regge `GIORNI_REGGE` giorni, la stessa soglia di `segnale()`; e nell'ordinamento **«forse» non batte «misurato»**, quindi un varco fragile scende di un gradino intero e non scavalca uno scontro frontale provato.

Una **pagina Meta seguita appartiene sempre a un brand tracciato**: è il brand a portare la relazione, e un'ad senza relazione non entra in nessuna delle tre popolazioni — sparirebbe dall'unica lettura per cui esiste.

Un'ad che arriva dall'archivio **non ha immagine** (l'API dà una pagina, non il file): `ref_ads.url` è nullable, con un vincolo che esige almeno `url` o `ad_archive_id`. La card mostra il copy e dichiara cosa manca; la lettura cara — quella che *guarda* — si rifiuta e dice di incollare la schermata.

Gli angoli si aggregano sull'**ultima lettura per ad** (`v_ref_angolo_corrente`): le vecchie restano per il confronto, ma un'ad ha un angolo corrente, non tre. Prima `v_ref_angoli` sommava i giorni su ogni rilettura, e la longevità di un angolo risultava moltiplicata.

Tabelle: `ref_brands` (con `relazione` e `categoria`), `ref_ads`, `ref_avvistamenti`, `ref_letture`. View: `v_ref_ad_longevita`, `v_ref_brand_stato`, `v_ref_angolo_corrente`, `v_ref_angoli`, `v_ref_arena`.

### Le ads video dei concorrenti — trascritte, lette, studiate insieme

Il tracker leggeva solo **immagini**: un'ad video si poteva aggiungere, ma «Studia» guardava un fotogramma che non c'era. E il materiale più utile per il bruxismo sta in un mercato più avanti del nostro — i bite su misura e da bollire americani — che l'archivio ufficiale non restituisce (le commerciali solo UE e Regno Unito). Codice: `lib/studio/brandtracker-video.ts`, conti in `lib/studio/studio-concorrenti.ts` (**puro**, prove in `scripts/prova-studio-concorrenti.ts`), pannelli in `components/BrandtrackerVideo.tsx`, migration 0162.

- **Si caricano in blocco**: dieci video trascinati o i link (TikTok, YouTube…), di chi sono e «in onda dal». Ognuno si carica, si trascrive e si legge **uno alla volta** con lo stato scritto accanto: uno che fallisce dice in che fase (trascrizione o lettura) e non ferma gli altri. Un link dell'archivio di Meta non si trascrive — è una pagina — e lo si dice.
- **Due passi, due costi.** La **trascrizione** (Scribe, abbonamento flat) resta sull'ad: è una proprietà del file e rileggere non la ripaga. La **lettura** (testo, un paio di centesimi) dà gancio — tradotto e com'è stato detto —, angolo, consapevolezza (dal catalogo di Schwartz: un livello inventato diventa null), beat, prove, obiezioni chiuse, invito, e **«per noi»**: cosa ci si porta via secondo la relazione. La traduzione italiana sta accanto all'originale, non al posto.
- **A Riadatta va l'italiano** (`testoPerRiadatta`): il controllo «è una copia» confronta il copione con l'originale, e un originale inglese contro un copione italiano risulterebbe sempre «diverso» — il controllo tacerebbe proprio dove serve.
- **«In onda dal» è un fatto di Meta**: si scrive in `inizio_reale`, non in `prima_vista` (quando è partita ≠ da quando la seguiamo). Le viste contano la durata dal **primo** dei due fatti, e `segnale(…, certa)` non chiede una seconda fotografia quando la data viene da Meta.
- **Lo studio conta, non chiede**: `dossier()` mette insieme tutte le ads lette — angoli con la loro arena (la stessa `arena()`), ganci delle più longeve, obiezioni ricorrenti, consapevolezza, e la **sofisticazione per mercato** (`stadioDaMercato`, USA e Italia separati: il loro mercato può essere al quarto stadio mentre il nostro è al secondo, ed è il motivo per cui i loro argomenti valgono qui). «Solo all'estero» si dichiara **solo se almeno un concorrente italiano è stato letto**: senza, ogni angolo lo sarebbe per costruzione — e lo si dice in un avviso.
- **I loro numeri non attraversano mai** (`REGOLE_TRASFERIMENTO`): numeri, studi, testimoni, nome del meccanismo e garanzia restano loro. Dal diretto il formato, dall'indiretto l'argomento, dal riferimento il mestiere.
- **Lo studio entra nella caccia agli angoli** (`evidenzeConcorrenti` in `/api/bibbia/angoli`): prima riceveva solo i *nomi* dei concorrenti. «Trasformalo in angoli per noi» scrive in `04-strategia/angle` con lo stesso `scriviSezione` (backup, proposta se bloccata) e il timbro lo dichiara.
- Il **video di un concorrente non entra nella libreria del girato**: è materiale di studio, e non deve poter finire in un'ad nostra per sbaglio.

Classificazione del bruxismo, decisa dalla Bibbia e non a occhio: il nostro bite è «senza bollirlo», quindi i **bite da bollire sono diretti** (la prima «soluzione fallita» che batte); i **bite su misura spediti a casa (Remi)** sono **indiretti** — lo stesso problema a un altro prezzo, e il loro argomento («qualità da dentista senza il dentista») è il varco.

## Clipping — da lungo a verticale

Il quarto ramo, accanto a numeri, Track'em e Studio. Lo Studio **fabbrica**
video dal nulla; il Clipping **taglia** video che esistono già: un long-form
diventa dieci verticali con i sottotitoli, e gli account che si vogliono
studiare vengono misurati nel tempo.

Codice: `lib/clipping/`, rotte `app/api/clip/`, pagine `app/clipping/`.

### Il percorso di una sorgente

1. si carica il video (stesso storage dello Studio: un file è un file);
2. `trascrivi` chiama Scribe **una volta per sorgente** e salva le parole con
   i loro tempi. È il passo caro, e da lì escono sia i tagli sia i
   sottotitoli — che sono le stesse parole, cronometrate;
3. `analizza` dà a Claude il parlato con i timestamp e chiede i momenti che
   **reggono da soli**: chi guarda la clip non ha visto il resto;
4. si approva ciò che è buono, e l'export produce il **pacchetto Remotion** —
   stessa regola dello Studio: Jarvis prepara il progetto, il render lo fa la
   macchina che ce l'ha già.

### Regole ferme

- **I confini si agganciano alle parole.** Il modello propone secondi, il
  codice li sposta sul bordo della prima e dell'ultima parola: un taglio a
  metà di una sillaba si sente, e nessun punteggio lo compensa.
- **I sottotitoli non si stimano.** Vengono dai tempi di Scribe: il karaoke è
  preciso al fotogramma. Una parola che si accende storta è un errore di
  trascrizione, non una costante da spostare.
- **La finestra utile è 15–90 secondi.** Sotto non c'è spazio per un gancio e
  una chiusura; sopra non è una clip.
- **Il punteggio è un giudizio dichiarato, non una misura**: ordina la lista,
  non decide da solo. Un video senza momenti forti produce pochi momenti con
  punteggio basso, non cinque clip mediocri spacciate per virali.
- Rianalizzare cancella solo i `proposto`: approvati e scartati sono decisioni
  del CEO e restano.

### Account seguiti

Il valore non è il numero di follower, che si legge aprendo il profilo: è
l'**outlier** — quale post ha fatto molte volte la **mediana** di quell'account
(mediana e non media: la media di dieci post con un milione di views dentro è
già l'outlier). Più crescita fra due fotografie e costanza di pubblicazione.

**Non c'è nessuno scraping automatico, e non è una mancanza temporanea:** i
numeri di un profilo altrui non hanno un'API pubblica, e i servizi che li
prendono lo fanno violando i termini. Le fotografie si prendono a mano o si
importano da CSV, e ogni riga dichiara la sua `fonte`. Il dossier esce in
Markdown (per un modello) e CSV (per un foglio).

Una fotografia non aggiorna un contatore: **aggiunge una riga**. La crescita
esiste solo perché le vecchie restano.

Tabelle: `clip_projects`, `clip_moments`, `clip_accounts`, `clip_snapshots`,
`clip_posts`.

## Un account nuovo esiste anche in `brands`

Venti tabelle hanno una FK verso `brands(id)` — fra cui `bibbia_sections`, `hermes_tasks`, `cost_rules`, `orders` e `studio_folders` — ma gli account si creavano solo in `accounts`. Tre tenant su cinque non potevano creare una cartella nello Studio, scrivere nella Bibbia o aprire un task, e l'errore che vedevano era «violates foreign key constraint studio_folders_brand_fkey».

La garanzia sta nel **database** (trigger `trg_brands_da_account`, migration 0085) e non nella rotta che crea l'account, per la stessa ragione dell'indice unico su `credit_ledger.spend_id`: qualunque strada crei un tenant — la console, uno script, un webhook — il brand esiste da subito. Una regola scritta solo nel codice vale finché tutti passano da quel codice.

`brands` resta l'anagrafica (dominio Shopify, account Meta), `accounts` è il tenant: non si duplicano, si allineano.

## La coda e il pool — come si governa quello che gira

Misurato sui dati veri, non ipotizzato: **picco di 22 generazioni in volo insieme**, mediana 41 s per un'immagine e 111 s per una clip, ma la più lenta ha impiegato **19 minuti**.

### La coda oggi vive nel browser

`generaTutto()` in `StudioBoard.tsx` è un ciclo `for` nel client: una POST per scena, poi un'attesa. Tre conseguenze, tutte reali:

1. **chiudere la scheda ferma il lavoro.** Le generazioni già partite arrivano — il callback del fornitore le raccoglie — ma le successive non partono mai;
2. **la pazienza era 4 minuti** contro una coda peggiore di 19: quelle scene arrivavano alla fase clip senza frame e venivano saltate in silenzio. Ora l'attesa è di 25 minuti con intervallo crescente (6 s → 20 s), e quando scade **dice quante ne restano** invece di scrivere «fatto»;
3. **nessun freno di concorrenza.** Ora non più di `IN_VOLO_PER_BRAND` (6) per brand: ventidue insieme non finiscono prima — il collo di bottiglia è il fornitore — e intanto prenotano tutto il budget in una volta e moltiplicano per ventidue un errore sistemico.

La riconciliazione dei job era un ciclo sequenziale: con 22 job in volo faceva 22 chiamate HTTP in fila dentro una richiesta. Ora va **a gruppi di cinque**.

### Le regole della coda stanno in un file puro

`lib/studio/coda-conti.ts`, prove in `scripts/prova-coda.ts`:

- **posti**: il minimo fra il tetto per brand (6) e quello totale (18), e dice *quale* dei due ha morso;
- **turno**: round-robin sui brand, non ordine di arrivo. Un cliente che accoda cento statiche non deve mettere in attesa chi ne ha accodata una — e i lotti di statiche sono esattamente questo;
- **riprova**: attesa crescente (30 s, 2 min, 8 min) solo per gli errori transitori. Crediti finiti, modello inesistente, prompt rifiutato non si riprovano: riprovare cambia solo il momento in cui te lo dice;
- **previsione**: `ceil(restanti / posti) × mediana`. Senza una mediana misurata restituisce `null`, e la pagina scrive «non lo so» invece di una barra che mente.

### Il pool del fornitore

La soglia è in **generazioni**, non in crediti: «restano 4.200 crediti» non dice niente, «restano 26 clip» sì. E si misura sulla cosa **cara** — una clip — perché contarla sulle immagini direbbe «ne restano trecento» a un conto che non copre nemmeno cinque clip.

`v_coda_stato` e `v_ritmo_generazione` mostrano il tutto in Superadmin → Costi → «Coda e ritmo». La plancia segnala `coda_appesa` quando una generazione gira da più di venti minuti: non è necessariamente persa, ma finché resta lì il budget prenotato è occupato.

### La coda vive sul server

La generazione di una scena è stata estratta dalla rotta (che era un monolite da 520 righe, ora 92) in **`lib/studio/genera-scena.ts`**: stessa logica per chi preme un bottone e per la coda. Il brand arriva sempre da `brandAttivo()` — nella rotta è la sessione, nella coda è il `conBrand(voce.brand)` dell'esecutore. Nessuna di quelle funzioni accetta un brand come parametro.

**`studio_coda`** è il piano di lavoro, non un registro di esecuzione: le generazioni vere restano in `studio_jobs`, e una voce si chiude quando la sua generazione è stata **consegnata al fornitore** (`avviata` è terminale). Stati: `in_attesa`, `avviata`, `fatta` (il risultato esisteva già: chiusa senza spendere), `fallita`, `annullata`. Indice unico sulle **aperte** per (scena, tipo): due «Genera tutto» di fila valgono uno.

Il **motore** non è un processo che gira sempre — su serverless non esiste — ma tre momenti che già accadono: il **callback del fornitore** (ogni consegna libera un posto e tira la prossima: è così che un batch avanza a scheda chiusa), il **polling della pagina**, e la rotta `/api/studio/coda`. La dipendenza clip→frame si risolve **all'avvio** (`prontaPerAvvio`), non all'accodamento: quando il frame arriva, la clip parte da sola; se dopo 40 minuti non è arrivato, la voce fallisce col motivo scritto.

Regole ferme di `lib/studio/coda.ts`:

- **la presa è atomica** (UPDATE condizionato su `in_attesa`): callback e polling arrivano insieme e non devono avviare la stessa voce due volte. Una presa orfana — processo morto fra il reclamo e l'avvio — torna in attesa dopo dieci minuti;
- **i crediti finiti sospendono il BRAND**, non uccidono la voce: mezz'ora e si riprova, fino a otto volte — alla ricarica la coda riparte da sola. Fermare solo la voce colpita farebbe sbattere le altre contro lo stesso muro una alla volta;
- **aspettare un frame non consuma tentativi**: bruciarli sull'attesa lascerebbe la clip senza tentativi veri quando il frame arriva;
- lo **stato di un lotto** si legge con `da` (l'istante dell'accodamento): senza, le fatte dei batch precedenti gonfierebbero il contatore di quello in corso.

I timestamp di Postgres (`+00:00`) si normalizzano a ISO (`Z`) **prima** di entrare nelle funzioni pure: due formati dello stesso istante confrontati come stringhe possono mentire.

## Il costo reale di una generazione

Console: `/admin/costi`. È la **quarta stanza dei soldi**, e non si sovrappone alle altre tre: Crescita è quanto entra, Pagamenti è come entra, Utilizzo è quanto esce per ogni **cliente**, Costi è quanto costa fare una **cosa**. Senza quest'ultimo numero ogni prezzo di listino è un'ipotesi con un simbolo dell'euro davanti.

Non nasce nessuna tabella nuova per la spesa: il registro per-generazione esisteva già ed è `ai_spend` (una riga per generazione, in euro) più `studio_jobs` (parametri, latenza, crediti restituiti dal fornitore) e `ai_usage` (le chiamate a Claude, token separati e costo dal listino). Un `provider_costs` accanto ad `ai_spend` sarebbe stata la seconda verità sullo stesso euro.

### Il prezzo di un'unità è versionato

`listino_fornitori(fornitore, unita, prezzo_eur, valid_from, valid_to)` — stessa forma di `cost_rules`, per la stessa ragione. Prima il tasso crediti→euro era uno **scalare** nella configurazione dell'integrazione KIE: con un solo numero, il giorno in cui il fornitore ritocca il listino tutta la storia si ri-prezza al tasso nuovo, e il costo di marzo cambia in agosto.

Perché `llm_prezzi` invece **non** ha bisogno di versione: il costo di una chiamata a Claude viene calcolato al momento e scritto in `ai_usage.cost_eur`. La storia è già congelata riga per riga. Versionare serve dove la storia si **ricalcola**.

La conversione avviene in un posto solo (`lib/costi-listino.ts`). Due strade verso lo stesso euro sono due euro diversi il giorno in cui una delle due non viene aggiornata.

### `actual` significa «confermato dal fornitore»

Prima non lo significava. Tutte e 73 le righe che lo valorizzavano portavano la nota «consolidata la stima»: erano prenotazioni ricopiate, e /admin/utilizzo le sommava come spesa reale. Ora `consolida()` prende due numeri separati — quello che scriviamo nella **storia** (`actual`, null quando non si sa) e quello che scaliamo al **cliente** (che può ripiegare sulla stima, perché una clip consegnata va pagata comunque).

### Le view

`v_costo_generazione` è la spina dorsale: una riga per generazione con costo e **provenienza** (`listino` / `fornitore` / `stima` / `nessuna`). Sopra: `v_costo_output` (per tipo di output), `v_costo_progetto` (un'ad intera), `v_costo_brand_mese`, `v_margine_piano`.

Regole ferme:

- **la provenienza si dichiara, non si somma zitta.** Una riga costruita su prenotazioni non è un costo, è un preventivo, e la pagina dice quanta parte del totale lo è;
- **la mediana conta più della media** per fare un prezzo: una clip da 15 secondi in mezzo a cento da 5 sposta la media e non sposta quello che devi far pagare;
- **«mini-VSL» e «VSL» non sono generazioni**: sono progetti fatti di decine di generazioni, e il fattore che decide il conto è il numero di scene, non il nome del formato;
- **il costo bruciato si misura a parte.** I fallimenti che hanno comunque pagato sono margine perso; quelli senza addebito sono tempo, non soldi, e sommarli insieme gonfia il danno;
- **un account senza canone che consuma non è un cliente in perdita**: è il costo di far provare. Con quota zero finirebbe fra i clienti sani, che è il modo di non accorgersene mai.

### La riconciliazione

Si aggancia **riga per riga** sull'id del task, non sul totale: due errori di segno opposto chiudono benissimo un totale, e la differenza fra «il conto torna» e «ogni generazione torna» è tutta lì. Le righe della fattura che non corrispondono a nessuna generazione registrata sono l'informazione più utile del giro — sono spesa che esiste e che il sistema non sa di aver fatto.

Tabelle: `listino_fornitori`, `riconciliazioni`, `riconciliazione_righe`. Codice: `lib/costi-conti.ts` (**puro**, con le prove in `scripts/prova-costi.ts`), `lib/costi-listino.ts`, `lib/costi.ts` (letture cross-tenant, dichiarato fra le esenzioni di `audit-tenant.py`).

## Procedure del team — la knowledge base condivisibile

Vive nella **plancia** (`/admin/procedure`), non nel prodotto: non è una funzione che un cliente compra, è la cassetta degli attrezzi di chi il prodotto lo consegna. Il codice `dashboard/lib/kb-conti.ts` (**puro**, prove in `scripts/prova-kb.ts`), `lib/kb.ts`, `lib/kb-importa.ts` (**puro**, prove in `scripts/prova-kb-importa.ts`).

Non è documentazione del software: è il posto dove sta **come si lavora** — le procedure di un reparto, l'onboarding di chi entra, un percorso di formazione. Diviso in **spazi**, e dentro ogni spazio le pagine si annidano come in un indice.

Il punto che lo rende diverso da una cartella di file è il confine: **un accesso si dà a uno SPAZIO, non alla piattaforma**.

### Due superfici, un permesso solo

- **`/admin/procedure`** — dove si gestisce: creare spazi, importare documenti, invitare, leggere il registro delle visite. Solo superadmin.
- **`/procedure`** — dove si legge: è l'unico indirizzo che si manda a qualcuno di fuori. Ci arrivano gli **ospiti invitati** e il superadmin (che deve poter vedere quello che vede l'invitato).

Le due superfici rendono gli **stessi componenti** (`components/kb/`): due copie divergerebbero, e la prima cosa che divergerebbe è il confine.

### Chi vede cosa

L'unica scorciatoia è il **superadmin**. Tutti gli altri — **owner del tenant compreso** — vedono soltanto ciò a cui sono stati invitati, col ruolo scritto sull'invito: `lettore` legge, `redattore` scrive dentro quello spazio.

Un owner vedeva gli spazi del suo brand senza invito, nella prima versione. Aveva senso finché le procedure erano una stanza del prodotto; non ne ha più da quando sono uno strumento interno.

Il **brand si controlla prima dell'invito**: un invito è una riga, i brand sono aziende diverse. E chi non ha accesso riceve **404, non 403** — un 403 su uno slug è comunque la conferma che quello slug esiste.

Sulla RLS: qui vale la regola già scritta per tutto il progetto — il confine lo fa l'**applicazione**, perché ogni lettura passa dal server con la chiave di servizio e `anon`/`authenticated` non hanno permessi su niente. La RLS resta accesa come seconda rete, non come primo muro.

### L'ospite entra dalla stessa porta

Chi viene invitato riceve un'identità su Supabase Auth e un posto in `account_members` con ruolo **`ospite`**. Non nasce un secondo sistema di accesso, perché un confine che si fa rispettare in due posti prima o poi si fa rispettare in uno solo.

Quello che cambia è dove può arrivare: il **middleware** lo tiene dentro `/procedure` e `/api/kb` — elenco chiuso, non elenco di divieti, perché i divieti dimenticano sempre la pagina scritta dopo. La sua pagina non porta la barra dell'app, il dock, il muro dell'abbonamento né l'onboarding: una barra piena di link che rimbalzano racconta un prodotto a cui non è stato invitato.

**Revocare chiude la porta**: tolto l'ultimo spazio, il posto da ospite viene rimosso. Un ospite senza spazi resterebbe con le credenziali buone e una pagina vuota, cioè un accesso attivo che sembra revocato.

### Il testo non diventa mai HTML

Le procedure le scrivono altre persone. Il markdown viene tradotto in **blocchi tipizzati** che React disegna come elementi: nessun `dangerouslySetInnerHTML`, quindi nessuna superficie da bonificare. Un link `javascript:` diventa **testo**, non un link rotto.

### I template: la parte che non si legge, si copia

Un recap WhatsApp, un messaggio per il gruppo, un prompt da far incollare al cliente. Stanno in `kb_template` e non nel corpo della pagina perché si copiano con un bottone, si aggiornano senza riscrivere la procedura, e il contatore degli usi è il solo modo di sapere quali servono davvero.

L'interfaccia dichiara **quanti buchi restano prima di copiare**: un `[NOME CLIENTE]` incollato in un gruppo di clienti si vede, e non si ritira.

### Il registro delle visite

`kb_letture` è una dichiarazione della persona («l'ho letta»); `kb_visite` è cosa è successo: chi è entrato, in che pagina, e **quanti secondi con la scheda visibile**. Una scheda aperta in secondo piano per tre ore non è tre ore di lettura, e un numero gonfiato è peggio di nessun numero — perché ci si decide sopra.

Il registro sta chiuso di default: aperto trasforma una pagina di procedure in un pannello di sorveglianza.

### L'import

Un export di Notion è HTML e arriva intero. La sola domanda che l'import pone è «a che livello lo taglio», e si risponde **mostrando il conto** — dodici pagine lunghe o novanta corte, coi primi titoli di ognuna — invece di far indovinare e poi far cancellare novanta pagine a mano. Il file si carica, non si incolla: duecento kilobyte incollati a mano sono il passaggio in cui si perde metà documento.

Il **taglio zero** («tutto in una pagina sola») apre l'elenco perché è la risposta giusta per una procedura e quella che nessuno pensa di cercare: le sezioni numerate di una SOP sono sezioni, non documenti, e spezzarle produce dodici pagine che nessuno consulta.

All'import, **recap e prompt escono dal testo e diventano template** (`staccaTemplate`): si riconoscono dalla forma che hanno già nel documento — l'intestazione `📋 RECAP`, le schede `Pn.n · titolo` — e il loro contorno (quando, che modello, cosa allegare, output atteso) finisce nei campi suoi invece di restare nel testo da incollare. Restano anche nel corpo: lì sono contesto, come template sono uno strumento.

Tabelle: `kb_spazi`, `kb_pagine`, `kb_accessi`, `kb_letture`, `kb_visite`, `kb_template`. Migrations 0128 e 0129.

## Delivery — il percorso, gli studenti, i coach

Pagina `/admin/delivery`: è la macchina di chi **consegna** il servizio, non una funzione del prodotto, e resta al superadmin.

### Una tabella sola

La schermata è **una riga per cliente, tutto modificabile sulla riga** — la forma che il team usava già in Notion. Non è una scelta estetica: è il posto dove si guarda «chi va richiamato oggi» dieci volte al giorno, e ogni pagina da aprire per cambiare una data è una cosa che non si fa.

Tre regole della tabella:

- **niente pulsante «salva»**: una tabella che si salva è un modulo travestito. Si scrive in una cella, si esce, è scritto — e se la scrittura fallisce la cella torna com'era e lo dice;
- **quello che è calcolato non si modifica**: call fatte, rimaste, giorni dentro, a che punto è. Sono le colonne che dicono la verità anche quando nessuno ha aggiornato niente, ed è il motivo per cui esiste un software invece di un foglio;
- **sopra la tabella sta solo ciò che richiede una decisione oggi**: chi è fermo, e cosa manca perché il sistema funzioni. Coach, compensi, procedure e trascrizioni stanno dietro un link — si toccano una volta al mese.

### Un vocabolario solo per «dove sta un cliente»

C'erano tre modi di dirlo — la tappa del percorso, le sessioni del pacchetto, lo stadio del brand — e tre vocabolari che si contraddicono sono peggio di uno impreciso. Ne resta uno: **la tappa**, calcolata dalle call fatte. La colonna `stadio` resta in tabella perché viene dal foglio del cliente, ma sparisce dall'interfaccia.

Stessa cosa per «quante call restano»: `consulenze_acquistate` sullo studente è l'unica sorgente al momento della lettura; il pacchetto **pre-compila**, non decide.

### Il team, non solo i coach

`del_coach` è l'anagrafica di **chi fa girare il servizio**: coach, head coach, editor che montano le creative, chi esegue i DFY. La `mansione` è il mestiere, non il livello — quello è il contratto e riguarda i soldi.

Non nasce un secondo sistema perché il meccanismo che serve a tutti è lo stesso: **una cosa da fare, la procedura che dice come farla, una prova che è stata fatta**. Per la stessa ragione una call di formazione col head coach è una `del_call` con `tipo = 'formazione'` e senza studente: stessa procedura, stessa trascrizione, stessa verifica, ma non matura ore.

### Le cose da fare

`team_task` è il calendario di chi lavora, ed è una lista per data — non una griglia: un mese di caselle vuote non dice cosa fare oggi.

La **fonte** conta più della scadenza, e si vede in pagina:

- `promessa` — l'ha detto lui in call. È la specie che si dimentica, ed è quella che il cliente ricorda;
- `capo` — gliel'ha messa chi guida il team;
- `sistema` — la verifica ha trovato un pezzo mancante nella chiusura e l'ha aperta da sola. È il passo che trasforma un rilievo in una cosa da fare: un rilievo si legge e si dimentica.

Riverificare una call non duplica gli impegni: l'indice unico è su `(call_id, lower(titolo))` per le sole promesse — e si legge-e-inserisce invece di fare `upsert`, perché `onConflict` non sa agganciare un'espressione (stessa trappola di `bibbia_sections`).

### Il recap esce già scritto

La verifica non produce solo un giudizio: produce **il messaggio di recap compilato** con quello che è successo davvero, i **task assegnati al cliente** e gli **impegni presi dal coach**. La procedura dice di mandare il recap entro trenta minuti, e doverlo scrivere da zero è il motivo per cui a volte non parte.

Due regole nel prompt, e nascono dallo stesso errore: **niente segnaposti lasciati vuoti** — se un'informazione non c'è nella trascrizione si toglie la riga, perché un `[NOME CLIENTE]` incollato in un gruppo di clienti non si ritira; e **impegni ≠ task del cliente** — «ti mando il contatto» è suo, «entro giovedì mi mandi le nicchie» è del cliente. Confonderli mette nel calendario del coach il lavoro di qualcun altro.

### I gesti che erano due e sono uno

- **assegnare un coach a uno studente** crea l'assegnazione che fa maturare la tranche 1. Erano due gesti e il secondo si dimenticava;
- **collegare le tappe alle procedure** si fa in blocco leggendo il codice dal titolo: «(0) Onboarding call» è la tappa 0 — è un confronto deterministico, non un'inferenza. Quello che non comincia con «(numero)» resta da collegare a mano, e la risposta dice quante ne ha agganciate invece di far credere di aver finito. Codice `dashboard/lib/delivery-conti.ts` (**puro**, prove in `scripts/prova-delivery.ts`), `lib/delivery.ts`, `lib/delivery-lettura.ts`.

Il modello viene dal manuale del coach e non è stato inventato: **tre fasi, undici procedure, due gate call** con criteri numerici. Le procedure sono già pagine della knowledge base — qui si aggiunge quello che una pagina non è: dove sta ogni studente lungo quel percorso, chi lo segue, e cosa matura in compenso.

### Niente di calcolato finisce in tabella

Stessa regola del P&L, per la stessa ragione: un avanzamento scritto è vero finché nessuno sposta una call, un compenso scritto è vero finché nessuno rinegozia un contratto.

- «a che punto è» è **l'ultima call fatta** (`v_del_studente_stato`), e il ritardo si misura sulle settimane previste dalla tappa contro quelle passate davvero;
- il compenso si calcola dalle azioni registrate e dal **contratto in vigore quel mese** (`v_del_compenso_mese`);
- il **contratto è versionato** come `cost_rules`: non si modifica, se ne apre uno nuovo e il precedente si chiude il giorno prima. Con un solo numero, rinegoziare cambierebbe anche quello che si doveva a marzo;
- **senza contratto in vigore il dovuto non è zero: è ignoto**, e la tabella lo scrive. Zero significherebbe «non ti devo niente», che è un'altra risposta.

### Il compenso, come lo dice il contratto

Il modello viene dal contratto di collaborazione, non da una supposizione. Cinque regole, e nessuna è di sfumatura:

1. **due livelli.** Livello 1 a ora erogata in affiancamento, Livello 2 a ora più una **fee forfettaria per Pack**. Il passaggio non è una decisione: scatta a `soglia_call` call condotte **in autonomia** e valutate `≥ soglia_punteggio`/10 senza criticità, **dal primo giorno del mese successivo** e senza effetto retroattivo (`v_del_livello`);
2. **la fee del Pack non è cumulabile con le ore** delle stesse sessioni. È la regola più facile da sbagliare, e sbagliarla significa pagare due volte lo stesso lavoro. Le ore dentro la fee restano contate a parte e dichiarate: sapere quante sono è come si scopre se una fee è tarata bene;
3. **la fee matura in due tranche**: 50% all'assegnazione (`del_assegnazioni`), 50% alla chiusura — dove chiusura è l'ultima sessione **più** la final review. Le tranche stanno su una tabella di assegnazione e non su una colonna dello studente, perché un cliente può cambiare coach: la prima l'ha presa uno, la seconda la prende chi porta a casa il percorso;
4. **percorso interrotto**: la tranche 1 resta acquisita, la tranche 2 è **proporzionale** alle sessioni erogate. Senza handover la tranche 2 non è dovuta — è la sola leva che rende ordinato un passaggio di consegne. Storno o rimborso: zero;
5. **tutto si liquida il 5 del mese successivo**, in un bonifico solo. Non alla chiusura del singolo cliente.

I bonus (`del_bonus`) maturano quando **entrano i soldi**, non quando si decidono: l'upsell al pagamento, il DFY all'incasso. Due letture sbagliate che vengono naturali e che le prove tengono ferme: l'upsell si calcola sul **prezzo pieno** del Pack nuovo (non sul differenziale) al netto delle commissioni, e recensione scritta e video **non si sommano** — il secondo importo sostituisce il primo.

Il punteggio di una call è quello del contratto: atteggiamento 3, competenza 3, procedura e task 4. «Di livello alto» vuol dire due cose insieme — sopra soglia **e** senza criticità segnalate: un 9/10 con una criticità non conta, e separarle darebbe il livello a chi ha fatto arrabbiare un cliente.

Le voci del maturato restano separate — ore, tranche 1, tranche 2, bonus — perché un totale solo non si contesta: si accetta o si litiga. Il **pagato** è un fatto e si scrive (`del_pagamenti`); la differenza è il solo numero che serve a fine mese.

### Chi va richiamato oggi

`allarmi()` è puro, e nessuno dei tre segnali è «sta andando piano»:

1. **nessuna call futura in calendario** su uno studente attivo — è rosso. È il modo in cui i percorsi si perdono: non con un abbandono, con una call non fissata;
2. **silenzio** oltre due settimane dall'ultima call;
3. **ritardo accumulato** sulle settimane previste.

Chi non è attivo non compare: uno studente finito non è un allarme, e uno perso non si recupera con un promemoria.

### Corso o call: cosa va registrato come lezione

Il test del manuale, preso alla lettera: «se lo registro una volta, funziona uguale per 100 clienti?». Un argomento diventa una lezione da registrare solo se **non è su misura** — se per dirlo bisogna guardare il materiale di quel cliente, è esattamente il lavoro della call.

La soglia è su **trascrizioni distinte**, non su occorrenze: ripetersi tre volte nella stessa call è una call disordinata, non un buco nel corso. E **una sola lettura «su misura» toglie l'argomento dal corso**: nel dubbio si tiene in call, perché una lezione sbagliata la guardano cento persone e nessuna può correggerla.

### Le trascrizioni: la lettura propone, non applica

Si incolla la trascrizione, la lettura riconosce la tappa e confronta quello che è stato detto con la procedura scritta. Due confini che non si spostano:

- ogni novità diventa una riga in `del_integrazioni` con stato **`proposta`**. Un manuale che si riscrive da solo è un manuale di cui nessuno risponde, e queste procedure le seguono dei coach su clienti che pagano;
- quello che **contraddice** il manuale è un **CONFLITTO**, non una correzione: le trascrizioni dicono cosa è stato fatto, non cosa è giusto.

Un codice tappa inventato dal modello viene **scartato**, non agganciato: un aggancio sbagliato non fallisce, fa confrontare una call con la procedura di un'altra tappa — ed è peggio, perché sembra funzionare.

L'aggancio tappa → procedura si sceglie **a mano**: «(1) Ricerca prodotto» e «Ricerca prodotto + concetto DTC» sono la stessa cosa per una persona e due cose diverse per un confronto di stringhe.

### Il profilo servizio

Le undici procedure valgono per il DTC su prodotto fisico. L'artigiano o il consulente su misura è un **profilo diverso**, per cui la struttura regge solo in parte: va riconosciuto all'onboarding, non alla quarta call, e la scheda dello studente lo dichiara.

Tabelle: `del_tappe`, `del_coach`, `del_contratti`, `del_studenti`, `del_call`, `del_pagamenti`, `del_trascrizioni`, `del_integrazioni`, `del_assegnazioni`, `del_bonus`, `team_task`. View: `v_del_studente_stato`, `v_del_compenso_mese`, `v_del_livello`, `v_del_copertura`, `v_kb_attivita`. Migrations 0130, 0131, 0134 e 0135.

## Il posto di lavoro del coach

Pagina `/coach`, codice `dashboard/lib/coach.ts`, `lib/delivery-verifica.ts`. Le decisioni stanno in `lib/delivery-conti.ts` (**puro**, prove in `scripts/prova-delivery.ts`).

`/admin/delivery` è la plancia di chi **gestisce**; questo è l'altro lato: un coach entra, vede **solo i suoi studenti**, sa cosa fare alla prossima call e carica il link Fathom quando l'ha fatta. Niente altro del software.

### L'accesso ha due chiavi, e servono entrambe

Il ruolo `coach` in `account_members` è la **porta**, `del_coach.accesso` è l'**interruttore**. Tenerle separate serve a spegnere qualcuno con un clic senza cancellargli il posto — un coach in pausa non è un coach licenziato, e ricrearlo da zero perderebbe la storia delle sue call.

Il middleware fa rispettare il confine davanti a tutto: un coach arriva a `/coach`, `/api/coach` e alle **procedure** (il manuale è lo strumento con cui conduce). Non al P&L, non allo Studio, non agli altri coach.

**I propri compensi sì**, ed è il punto: `/coach/compensi` mostra il suo maturato mese per mese, le voci separate, quando arriva il bonifico e quante call gli mancano al Livello 2. Un compenso che si scopre a fine mese non guida nessuna decisione — sapere che ne mancano due, o che quelle ore stanno già dentro una fee, cambia cosa fa questa settimana. Vede il suo e basta: la query parte dal `coach_id` risolto dalla sessione, non da un id che arriva dal browser, e scrivere resta di chi paga.

Spegnere l'accesso **toglie anche il posto**, se era solo da coach: lasciarlo significherebbe credenziali buone su una pagina che dice «accesso non attivo».

### Cosa un coach non può fare

Non cambia quante consulenze ha comprato una persona (è il **contratto**, lo mette chi vende), non si assegna studenti, non valuta le proprie call e non registra bonus o pagamenti: li **legge**, non li scrive. Se potesse scriverli, la verifica del suo lavoro sarebbe firmata da lui.

Ogni scrittura verifica lo studente contro il proprio `coach_id`: un id arriva dal browser, e il browser lo scrive chi vuole.

### Le consulenze: `null` non è zero

`call_incluse` sul pacchetto e `consulenze_acquistate` sullo studente sono **`null` quando sono illimitate**. Zero vuol dire «finite», e sono due risposte diverse — `∞` non diventa mai un numero grande, perché un numero grande in interfaccia è una promessa che nessuno ha fatto.

Quello che è stato **pagato** vince sull'etichetta del pacchetto: si compra un pacchetto, poi si aggiungono due call, e conta quello che è stato pagato.

### Che call tocca adesso

`prossimaTappa()` guarda **cosa è già stato fatto**, non quanto tempo è passato: uno studente fermo da tre settimane riprende da dove si era interrotto. I **loop** non si superano con un giro solo — la (2) esce dopo tre, la (10) non esce mai perché è il regime di crociera. Trattarli come le altre spingerebbe un cliente in review settimanale verso una tappa che non esiste.

### La verifica di una call

Si carica il link Fathom con la trascrizione, e la verifica parte **da sola**: caricare senza verificare lascia il controllo in un cassetto. `lib/delivery-verifica.ts` confronta la trascrizione con la procedura scritta della tappa e dice cosa è stato coperto (con la riga che lo prova), cosa manca, e cosa il coach ha fatto **in più** — che è il materiale da cui il manuale migliora.

Due confini, e sono il motivo per cui lo strumento è utilizzabile:

1. **non è una pagella e non dà voti.** Un punteggio trasformerebbe una verifica in una minaccia, e la prima cosa che si smette di fare con una minaccia è caricare le trascrizioni;
2. **l'ordine del percorso lo decide il codice, non il modello.** È un confronto fra indici (`ordineCall()`, puro): una risposta che cambia a ogni chiamata su «hai saltato la (2)?» non serve a nessuno. Il modello legge il contenuto, la funzione pura legge la sequenza.

Saltare una tappa **non si blocca**: a volte è la scelta giusta e il manuale la prevede. Ma si **dichiara**, perché il caso normale in cui succede è l'altro — si scopre alla gate call, cioè dopo che il cliente ha già ordinato i campioni.

Un dato che non si deduce dalla trascrizione (la durata, il tempo di parola) torna `null`, non zero: in interfaccia zero diventerebbe «ha parlato per lo 0% del tempo».

### Il materiale del cliente

Sito, store, cartella, gruppo, Skool stanno sullo studente e li scrive **chi li incontra**: un coach nuovo che eredita quello studente deve trovarli, non chiederli.

Tabelle: `del_pacchetti`, `del_stadi`, più colonne su `del_studenti`, `del_call` e `del_coach`. Migrations 0132 e 0133.

## Regole P&L

- Mai hardcodare un costo.
- I costi stanno in `cost_rules`, con `valid_from`.
- Mai scrivere valori calcolati in tabella.
- Nuove metriche significano nuove view.
- Il P&L è calcolato esclusivamente dalle view.
- Gli importi sono `numeric` in euro, mai float in centesimi.
- Le date usano `Europe/Rome` per l’aggregazione giornaliera.

## Ingestione e fonti esterne

Ogni ingestione deve essere idempotente tramite upsert su chiave naturale.

Ogni fonte esterna deve avere un fallback CSV in:

`scripts/import-csv.ts`

Gli agenti possono usare il web per:

- ricerca aggiornata;
- lettura landing;
- competitor research;
- validazione fonti;
- raccolta evidenze.

Un risultato web deve riportare URL o fonte utilizzata.

## Schema e migrazioni

Ogni modifica allo schema richiede un nuovo file in:

`supabase/migrations/`

Non modificare migration già applicate.

Prima di aggiungere una migration:

1. verificare che sia strettamente necessaria;
2. controllare lo schema reale;
3. evitare duplicazioni;
4. eseguire typecheck, lint e test;
5. documentare istruzioni di applicazione e rollback.

## Il confine fra tenant

Due livelli, e nessuno dei due basta da solo.

### Applicazione

`scripts/audit-tenant.py` cerca ogni query su una tabella con la colonna `brand` che non la filtri. Deve restare a **zero**.

L'elenco delle tabelle si rigenera dal database dopo ogni migration:

```sql
select distinct table_name from information_schema.columns
where table_schema='public' and column_name='brand';
```

Una tabella nuova che non è in elenco non viene mai segnalata, e un audit che tace sembra un audit che passa.

Le esenzioni sono dichiarate e sono tre famiglie: la plancia superadmin (aggrega tutti i tenant di proposito), le rotte di piattaforma (accesso, brand, audit, webhook Whop — che scrive prima di sapere di chi è l'evento) e le due rotte pubbliche di Track'em. Le letture del **cliente** non stanno mai in un file esente: per questo `leggiInvito` vive in `lib/invito.ts` e non in `lib/crescita.ts`.

### L'audit che scivolava nella query dopo

`audit-tenant.py` chiudeva una query al primo `;`. Dentro un `Promise.all([...])` le query finiscono con una **virgola**, e il blocco scivolava nella query successiva prendendone il `.eq("brand", …)`: così **diciannove letture senza confine** sono passate per settimane dietro uno zero — fra cui `v_monthly_pnl` e `v_daily_pnl` letti per tutti i brand nella dashboard, i costi ricorrenti e manuali di tutti nel P&L, gli errori degli agenti di tutti nella campanella in alto. Ora una query finisce quando le parentesi tornano pari **e** la riga dopo non continua la catena con un `.`. Tutte e diciannove sono corrette.

### Le altre regole emerse dal controllo di sicurezza

- **I cron rifiutano senza `CRON_SECRET`, tutti e tre** (`lib/cron-auth.ts`, confronto a tempo costante). Coda e travaso erano azionabili da chiunque in rete, e lavorano per conto di tutti i brand;
- **gli upload accettano solo immagini, video e audio**, e ogni percorso registrato deve stare in `upload/<brand>/`: il bucket è pubblico, e un `.html` caricato lì è una pagina ospitata sul nostro storage;
- **il server legge solo indirizzi pubblici** (`lib/url-sicuro.ts`, **puro** nelle regole, prove in `scripts/prova-url-sicuro.ts`): niente localhost, IP privati, metadati del cloud, nomi interni, porte non standard, e il controllo si ripete **a ogni redirect**. Lo usano la lettura delle pagine per la Bibbia e i link studiati da Hermes;
- **il Markdown fa l'escape anche delle virgolette**: un link con un `"` dentro chiudeva `href` e apriva un `onmouseover`. Il testo lo scrive un modello, e un modello si pilota con quello che legge;
- **header di sicurezza su ogni risposta** (`next.config.mjs`): niente iframe altrui, nosniff, HSTS, referrer ridotto, microfono solo per noi;
- **la password di emergenza si confronta a tempo costante**;
- **senza un brand tuo non si ricade su ONYX** (`sceltaBrand` in `lib/brand-conti.ts`, **pura**, prove in `scripts/prova-brand-conti.ts`): una sessione con l'elenco dei brand vuoto lavorava sul predefinito e vedeva ads, clip e Bibbia di ONYX. Ora lavora su `NESSUN_BRAND`, che non esiste: ogni lettura torna vuota, ogni scrittura fallisce;
- **i file nuovi non si indovinano** (`percorsoPrivato` in `lib/archivio.ts`, regole in `percorsoNuovo`): l'archivio si legge da indirizzi pubblici — li leggono browser, fornitori e render — e nessuno può elencarlo, quindi l'unica cosa che tiene il file di un cliente lontano da un altro è che l'indirizzo non si conti. `render/<brand>/<progetto>-<job>.mp4` si contava. Ora ogni file è `cartella/brand/[nome-]token`, con 128 bit casuali: upload, voci, strumenti audio, render. Il riuso delle voci passa dal database (`text_hash`), non dal nome. I file di prima restano dove sono;
- **`daily-sync` (Edge Function) legge la connessione Meta del SUO brand**: senza filtro, con un secondo tenant collegato la spesa di un altro sarebbe finita nel P&L di ONYX.

### Le tabelle senza `brand` sono invisibili all'audit

`widrop_events` è nata senza la colonna `brand`: 16.888 esiti di consegna globali, e la pagina Integrazioni li leggeva senza filtro. Un tenant **solo-Studio** vedeva gli ordini COD di un altro cliente. L'audit non poteva dirlo: guarda solo le tabelle che hanno `brand`, e una tabella che non ce l'ha non è «senza confine» — è fuori dal radar. Da qui la regola: **ogni tabella scritta da un webhook porta il brand dalla prima riga**, e il brand lo dice la credenziale che ha autenticato la richiesta (per WiDrop, il token → la riga di `integration_settings` che lo porta), mai una costante nel codice. Migration 0148; `widrop_events` e `widrop_order_map` sono nell'elenco dell'audit.

I pannelli del modulo **commerce** dentro `/integrazioni` (eventi WiDrop, Shopify, Meta) si montano solo se `moduli` include `commerce`: la rotta è aperta a tutti perché i piani Studio ci collegano KIE, Claude ed ElevenLabs, quindi il gate sta nella pagina, non nel middleware.

### Le colonne che non esistono

`scripts/audit-colonne.py` genera una query SQL: ogni riga che torna è una `.select()` che **fallisce a runtime**.

Serve perché TypeScript non guarda dentro le stringhe. `supabase.from("audit_log").select("created_at")` compila, passa il build, e in produzione torna un errore che quasi sempre viene inghiottito da un `?? null`: la funzione non esplode, **mente**. Il pannello di salute dichiarava «il cron del rubinetto non ha mai girato» perché quella colonna si chiama `creato_il` — e un pannello che dà l'allarme su una cosa sana è il modo più rapido di far smettere di guardarlo.

Nella prima passata ha trovato tre casi veri: `audit_log.created_at`, `whop_eventi.created_at`, `bibbia_proposals.path`.

**Gli embed ambigui.** La stessa query ne stampa una seconda: gli embed PostgREST (`studio_scenes.select("…, studio_projects(…)")`) fra due tabelle che hanno **più di una FK** fra loro. Un embed funziona finché la relazione è una; il giorno in cui una migration ne aggiunge un'altra — `studio_projects.spina_scene_id` del formato lungo (0160) — PostgREST risponde **PGRST201 «ambiguo»** invece dei dati, e un `const { data }` senza controllo dell'errore lo legge come «non esiste». Dal 22 al 29/09 ogni frame, clip, inserto b-roll e voce di scena rispondeva «Scena inesistente»: nessuna generazione è partita per sei giorni, e nessun typecheck poteva vederlo. Regole: fra due tabelle con più relazioni l'embed dichiara la colonna (`studio_projects!project_id(…)`; `!inner` e `!left` dicono come unire, non quale relazione), e la lettura che decide «esiste o no» controlla `error` prima di `data` — un rifiuto del database non è un record mancante.

### Database

La RLS attiva su tutte le tabelle **non chiude le viste**. Una vista viene eseguita con i diritti di chi l'ha creata, non di chi la interroga: la RLS sulle tabelle sottostanti non viene nemmeno guardata.

È stato un buco reale, trovato provando e non ragionando: con la chiave `anon` — che è pubblica per costruzione — `orders` tornava `[]` e `v_monthly_pnl` tornava il P&L riga per riga.

Le due regole ferme:

- **`anon` e `authenticated` non hanno permessi** su niente in `public`, comprese le default privileges: senza quelle, la prossima vista creata rinasce leggibile;
- **ogni vista ha `security_invoker = on`**, così se un permesso torna per sbaglio la RLS viene comunque applicata.

`service_role` ha `BYPASSRLS` e continua a leggere tutto: è la chiave del server, e resta l'unica strada verso i dati.

## Segreti e codice server

Le credenziali amministrative restano esclusivamente server-side:

- `SUPABASE_URL`;
- `SUPABASE_SERVICE_ROLE_KEY`;
- `HERMES_EXECUTOR_SECRET`.

Regole:

- mai usare prefissi `NEXT_PUBLIC_`;
- mai inviare segreti al browser;
- mai registrarli nei log;
- mai inserirli nei prompt;
- mai committarli;
- il client Supabase service-role deve essere importabile solo da codice server;
- le route executor devono essere protette da autenticazione server o secret;
- non concedere permessi amministrativi ad `anon`.

## Convenzioni tecniche

- TypeScript;
- Deno per Edge Functions;
- `tsx` per script locali;
- validazione strutturata degli input;
- errori reali, mai fallback fittizi;
- operazioni idempotenti quando possibile;
- rilettura post-scrittura obbligatoria;
- logging senza segreti.

## Stati COD

Transizioni:

`pending → shipped → delivered | cancelled | giacenza | returned`

Regole economiche:

- `delivered` genera revenue;
- `cancelled` non genera revenue né shipping;
- `giacenza` genera i costi definiti in `cost_rules`;
- `returned` genera i costi definiti in `cost_rules`;
- il fatturato COD si riconosce esclusivamente alla consegna.

### WiDrop — cosa arriva davvero

La traduzione degli stati sta in `lib/widrop-stati.ts` (**puro**, prove in `scripts/prova-widrop-stati.ts`); il webhook (`supabase/functions/widrop-webhook`) ne tiene una copia identica fra i marcatori `<stati-widrop>`, perché un'Edge Function non importa da `dashboard/`, e la prova confronta le due copie. Si cambia nella libreria, poi si ricopia.

Le regole sono **misurate sugli eventi veri** (17.840 dal 5/07 al 28/10/2026, circa 80 ordini), non dedotte dai nomi:

- **WiDrop manda solo `id` e `status`.** `aff_sub`…`aff_sub5` arrivano sempre vuoti, nome e telefono mai: l'auto-match del webhook non è mai scattato, e l'unico aggancio pacco→ordine è `widrop_order_map`;
- **CLOSED è la conferma, non la consegna.** Arriva subito dopo NEW, prima che il pacco sia dato a BRT (l'alternativa è CANCELED: la telefonata di conferma). Tradotto «consegnato», faceva fatturato su ordini mai partiti, e i 1.197 «in viaggio» arrivati dopo venivano respinti come retrocessioni;
- **RITIRATA è il ritiro del corriere** in magazzino: arriva prima di PARTITA;
- **lo stesso stato arriva decine di volte.** Un evento non è un fatto nuovo: lo stato uguale non riscrive l'ordine, e `cod_status_at` resta la prima volta che è stato detto;
- **lo stato vuoto** (5.113 eventi) arriva fra la conferma e la spedizione: è un segnale di vita, non uno stato;
- **«consegnato» è il più stretto**: solo CONSEGNATA/CONSEGNATO/DELIVERED all'inizio della frase. Una dicitura sconosciuta resta non tradotta e si vede nella nota — EVASO non è più una consegna, «NON CONSEGNATO» è un tentativo fallito.

Il ricalcolo degli ordini già scritti con la traduzione vecchia sta in `supabase/data/widrop-ricalcolo.sql`: anteprima, applicazione con copia in `widrop_ricalcolo_backup` (migration 0163), rollback. Rigioca la storia di ogni pacco **da zero**: dall'ordine com'è, un «consegnato» sbagliato non si correggerebbe mai, perché un «in viaggio» non può tornare indietro. Provato su un Postgres di prova contro `rigiocaStoria()`, sugli stessi casi.

**Un rifiuto alla porta è un reso, non un annullato** (decisione del CEO, 3/11/2026). RIFIUTA… valeva `cancelled`, che nelle view non ha né incasso né spedizione: ma il pacco è partito e torna indietro, quindi spedizione e rientro sono pagati davvero. Ora è `returned`, che le view caricano di `ship_cod` e del costo di reso di `cost_rules`, datato al rifiuto. CANCELED e ANNULLATO restano `cancelled`: lì il pacco non è mai partito.

## Verifica prima della consegna

Prima di dichiarare una modifica completata:

1. eseguire test disponibili;
2. eseguire typecheck;
3. eseguire lint;
4. verificare il build;
5. rileggere le scritture DB;
6. controllare i log runtime;
7. verificare il deployment finale;
8. riportare commit, file modificati, test ed eventuali errori.

Una modifica è conclusa soltanto quando codice, database e produzione rappresentano lo stesso stato reale.

### Il cancello — `npm run verifica`

I passi 1, 2 e 4 più l'audit del confine passano da **un solo comando**, `dashboard/scripts/verifica.sh`, e il **pre-commit** (`.githooks/pre-commit`, attivato con `git config core.hooksPath .githooks`) lo esegue prima di ogni commit. Non è disciplina: è la macchina che si rifiuta.

È nato da tre errori veri, tutti dello stesso tipo — un controllo che sembrava passare:

- una prova rossa è entrata in un commit perché l'exit code era nascosto da `| tail`; il tentativo di correggere con `pipefail` + `grep -q` ha rotto la build in un'altra pipe;
- `audit-tenant.py` lanciato dalla root del repo leggeva il `lib/` della root e stampava «0» con exit 0: **dieci query fuori confine** (account_members, widrop_events, team_task) sono passate per settimane dietro uno zero che non aveva letto una riga di `app/`;
- `tsc` tace quando i tipi tornano, e un cancello che non distingue «muto perché ok» da «muto perché non è girato» prima o poi le confonde.

Le regole del cancello:

- **ogni passo gira da solo, senza pipe**: l'exit code che si legge è il suo. L'output va in `.verifica/<passo>.log` e in pagina si vede solo il verdetto;
- **la verità è l'exit code**, non la frase «tutte passate». Una prova che esce 0 senza scrivere niente è **sospetta**, non verde; solo `tsc` può tacere, ed è dichiarato (`MUTO_OK=1`);
- **non si ferma al primo rosso**: li elenca tutti, poi esce 1. Fermarsi al primo nasconde il secondo;
- **l'audit trova `dashboard/` da solo** a partire dal proprio file, e stampa **quanti file ha letto**: uno zero senza denominatore non è un risultato;
- il pre-commit **rifiuta se ci sono modifiche non in stage**: verificherebbe un albero diverso da quello del commit;
- `--no-verify` è l'unico modo di saltare il cancello. Si scrive a mano, si vede nel comando, e non si usa;
- `npm run verifica:rapida` salta la build e lo dichiara come **verde parziale**: serve mentre si lavora, non prima di un commit.

Ogni prova in `scripts/prova-*.ts` deve chiudere con `process.exit(ko === 0 ? 0 : 1)` e stampare il verdetto: una prova che non esce mai non-zero è una prova che il cancello non può leggere.
