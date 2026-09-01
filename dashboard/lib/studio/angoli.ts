// La piramide dei bisogni applicata alle ads, e i 23 angoli che ci stanno sopra.
//
// Fonte: The Ad Angles Series (Vol. 01 paura, Vol. 02 identità, Vol. 03
// podcast, Vol. 04 listicle) più la guida sulla piramide — ads reali di
// health, beauty e pets con il loro tempo in aria misurato.
//
// **Perché serviva un catalogo separato da `flows.ts`.** Un flow dice *in che
// ordine* arrivano le informazioni; un angolo dice *a quale bisogno* l'ad sta
// parlando. Sono due assi diversi e si moltiplicano: la stessa struttura
// «causa nascosta → meccanismo → prova» venduta al piano del corpo è un'ad da
// tre settimane, venduta al piano dell'identità è un'ad da tre anni. Metterli
// nello stesso elenco avrebbe costretto a scegliere quale dei due perdere.
//
// ── Il numero che tiene insieme tutto ─────────────────────────────────────
//
// Ordinando per giorni in aria esce un ordine, e non è casuale:
//
//   più il piano è basso, più il clic è veloce e più storia devi pagare;
//   più il piano è alto, più il clic è lento e meno devi dimostrare.
//
// L'ad da 1.000 giorni al piano del corpo si compra quel tempo con due minuti
// di racconto per spettatore. Quella da 921 giorni al piano dello status lo
// ottiene con una riga. Non è una gerarchia di qualità: è il prezzo diverso
// che due piani chiedono per la stessa longevità.
//
// ── Una cosa che il catalogo NON reintroduce ──────────────────────────────
//
// Le guide dicono «dai a ogni hook 2–3 volte il CPA obiettivo di spesa prima
// di ucciderlo». È **la stessa regola** del Control Tower, dove
// `margin_targets.kill_multiple` (default 2) è il moltiplicatore di Poisson
// del brand: a `k × CPA_target` senza ordini la probabilità di sbagliare a
// spegnere è `e^(−k)`. Riscriverla qui come costante avrebbe creato una
// seconda soglia che diverge alla prima ritaratura. Si usa quella che c'è.
//
// Solo dati e funzioni pure: questo file attraversa il confine client/server.
// Le prove stanno in `scripts/prova-angoli.ts`.

// ─────────────────────────────────────────────────────────────
// I cinque piani
// ─────────────────────────────────────────────────────────────

export type PianoId = "corpo" | "sicurezza" | "appartenenza" | "status" | "diventare";

export type Piano = {
  id: PianoId;
  /** 1 = il piano terra */
  livello: number;
  nome: string;
  /** cosa vende, in una riga */
  vende: string;
  clic: "il più veloce" | "veloce" | "medio" | "lento" | "il più lento";
  /** quanto ci mette a logorarsi su un pubblico */
  logoramento: string;
  /** quanta prova serve per essere creduti qui */
  prova: "pesante" | "ricevute" | "bassa" | "quasi nessuna";
  /** la corsa più lunga misurata su questo piano, con l'ad che l'ha fatta */
  corsa: string;
  quando: string;
  attenzione: string;
};

/**
 * I piani, dal basso in alto.
 *
 * Quasi tutti i concorrenti si accalcano sui primi due, perché è lì che stanno
 * i clic veloci. Dal terzo in su c'è meno traffico, meno concorrenza e
 * creatività che non muore — ed è anche dove le regole di Meta smettono di
 * mordere, perché un club di ricette e una sauna in giardino non hanno niente
 * da dichiarare.
 */
export const PIANI: Piano[] = [
  {
    id: "corpo", livello: 1, nome: "Corpo", vende: "Il dolore che sparisce, la funzione che torna.",
    clic: "il più veloce", logoramento: "settimane, a volte mesi", prova: "pesante",
    corsa: "1.985 giorni — Red Rock, clinica del dolore cronico, storia completa",
    quando: "Traffico freddo con un problema urgente e nominabile, e un prodotto con un meccanismo vero.",
    attenzione: "Qui vivono tutte le regole sulle affermazioni sanitarie: «sostiene» e «agisce su» scalano, i verbi di guarigione fanno chiudere l'account.",
  },
  {
    id: "sicurezza", livello: 2, nome: "Sicurezza", vende: "La protezione da una minaccia che non fa ancora male.",
    clic: "veloce", logoramento: "mesi", prova: "ricevute",
    corsa: "1.264 giorni — Suavecito, la versione morbida che non promette niente",
    quando: "Categorie dove la sfiducia è già accesa: cibo per animali, detersivi, ingredienti cosmetici.",
    attenzione: "La minaccia si punta contro il prodotto sullo scaffale, mai contro chi guarda. Senza una fonte citabile, «non vogliono che tu lo sappia» è contenuto sensazionalistico.",
  },
  {
    id: "appartenenza", livello: 3, nome: "Appartenenza", vende: "Compagnia. Nessuno compra da solo.",
    clic: "medio", logoramento: "circa un anno", prova: "bassa",
    corsa: "1.547 giorni — quattro anni su una mossa sola: «non sei l'unica, per questo ho fatto il club»",
    quando: "Chi ha già rifiutato il messaggio «aggiustati», e ogni prodotto che può portare un rituale quotidiano.",
    attenzione: "La chiusura è un invito, non un comando. Una vendita dura su questo piano uccide la sensazione che l'ha fatto funzionare.",
  },
  {
    id: "status", livello: 4, nome: "Status", vende: "Essere visti, riconosciuti, avere ragione.",
    clic: "lento", logoramento: "più di un anno", prova: "bassa",
    corsa: "995 giorni — Select Saunas; 921 giorni — Inner Mileage, specchio puro",
    quando: "Mercati affollati dove ogni affermazione è già stata fatta due volte: lo status è l'unica corsia che nessuno può copiare, perché parla di chi compra e non del prodotto.",
    attenzione: "Si nomina il tratto, mai la condizione. «Per quelli che sentono tutto troppo» passa, «la tua ansia» viene segnalato.",
  },
  {
    id: "diventare", livello: 5, nome: "Diventare", vende: "La persona che sta per diventare.",
    clic: "il più lento", logoramento: "anni", prova: "quasi nessuna",
    corsa: "620 giorni — 8WeeksOut, che vende un titolo e non un corso",
    quando: "Traffico caldo, retargeting, campagne di marca, e ogni prodotto con una curva di risultati.",
    attenzione: "Il diventare resta comportamentale, non fisico. E il clic è lento: traffico freddo in cima alla piramide è il modo elegante di bruciare un budget.",
  },
];

export const pianoById = (id: string | null | undefined): Piano | null =>
  PIANI.find((p) => p.id === id) ?? null;

// ─────────────────────────────────────────────────────────────
// I quattro archi
// ─────────────────────────────────────────────────────────────

export type Arco = {
  id: string;
  nome: string;
  /** i battiti, nell'ordine in cui devono arrivare */
  battiti: string[];
  /** la regola che tiene in piedi l'arco: è quella che si sbaglia */
  regola: string;
  /** come si vede che l'arco si è rotto, guardando la ritenzione */
  rottura: string;
};

export const ARCHI: Arco[] = [
  {
    id: "paura", nome: "Paura",
    battiti: ["paura", "non è colpa tua", "meccanismo", "controllo"],
    regola:
      "La paura compra i primi tre secondi, non l'acquisto. Chi guarda deve uscire dall'ad MENO spaventato "
      + "di come è entrato: ora conosce la causa vera, e la causa ha un rimedio con un nome. Un hook di paura "
      + "senza risoluzione è un'ad d'ansia — bel CPM, funnel morto.",
    rottura:
      "La ritenzione cade dove la paura è al massimo: il ribaltamento è arrivato tardi. Si sposta avanti il "
      + "ribaltamento, non si ammorbidisce l'hook. Il vincitore da 429 giorni trasferisce la colpa al 28% dell'ad.",
  },
  {
    id: "identita", nome: "Identità",
    battiti: ["visto", "distanza", "rituale", "appartenenza"],
    regola:
      "Si apre riconoscendo chi guarda, non cosa gli fa male, e si chiude con un invito. Le ads di paura "
      + "comandano («smetti di riposare»), quelle di identità invitano («spero che ti unisca a noi»). Una "
      + "chiusura imperativa su un arco di identità lo spezza proprio sul CTA: hai passato un minuto a far "
      + "sentire qualcuno visto, e poi gli hai dato un ordine.",
    rottura:
      "Hook forte e salvataggi a zero: l'ad descrive qualcuno che quel pubblico non vuole essere in pubblico. "
      + "Su questo arco il numero che conta non è il CTR, sono i salvataggi e le condivisioni.",
  },
  {
    id: "podcast", nome: "Podcast",
    battiti: ["drop-in", "tensione", "meccanismo da insider", "atterraggio morbido"],
    regola:
      "La conversazione vende il MECCANISMO, la sovrimpressione vende il PRODOTTO. Ogni battuta che diventa "
      + "una promozione uccide l'illusione di origliare su cui gira tutto il formato. Si scrive il dialogo con "
      + "il prodotto cancellato, e la vendita si rimette solo nella grafica e nella didascalia.",
    rottura:
      "Apertura forte e ritenzione che crolla di netto dove entra il prodotto: la promozione è finita nel "
      + "parlato. Si rimonta, non si rigira.",
  },
  {
    id: "listicle", nome: "Listicle",
    battiti: ["il conteggio", "la lacuna", "l'assaggio", "il clic"],
    regola:
      "L'ad non vende il prodotto: vende il CLIC. Un lavoro per strato — i numeri dell'ad costruiscono "
      + "credibilità, i numeri della pagina costruiscono la classifica. Quando l'ad comincia a classificare "
      + "sta facendo il lavoro della pagina in un decimo dello spazio; quando la pagina rilancia l'hook invece "
      + "di classificare, hai pagato un clic sprecato.",
    rottura:
      "CTR alto e rimbalzo alto sulla pagina: l'ad ha promesso una lista che la pagina non consegna. Si "
      + "sistema la prima schermata della pagina, non l'ad.",
  },
];

export const arcoById = (id: string | null | undefined): Arco | null =>
  ARCHI.find((a) => a.id === id) ?? null;

// ─────────────────────────────────────────────────────────────
// I ventitré angoli
// ─────────────────────────────────────────────────────────────

export type Rischio = "basso" | "basso-medio" | "medio" | "alto";

export type Angolo = {
  id: string;
  nome: string;
  /** l'arco a cui appartiene */
  arco: string;
  /**
   * Il piano della piramide su cui vende.
   *
   * `null` per i due angoli che non sono bisogni ma **strati**: si appoggiano
   * a un altro angolo invece di reggersi da soli. Dichiararli con un piano
   * finto li avrebbe fatti testare come se lo fossero.
   */
  piano: PianoId | null;
  rischio: Rischio;
  /** il modello da riempire: è un canovaccio, non una frase da incollare */
  modello: string;
  /** a chi parla e quando conviene */
  quando: string;
  /** come si rompe, e cosa lo fa segnalare */
  guardrail: string;
  /** l'ad vera che lo corre, col tempo in aria misurato */
  prova?: string;
};

export const ANGOLI: Angolo[] = [
  // ── Paura ───────────────────────────────────────────────────────────────
  {
    id: "causa_nascosta", nome: "La causa nascosta", arco: "paura", piano: "corpo", rischio: "basso",
    modello: "Il vero motivo per cui [sintomo] torna sempre non ha niente a che fare con [causa che incolpano].",
    quando: "Chi ha già provato tre prodotti che non hanno funzionato: riformula ogni fallimento come «stavi curando il problema sbagliato». Paura e speranza in una mossa sola.",
    guardrail: "Prevende il meccanismo: una volta che la causa era «nascosta», ha senso solo un prodotto costruito su quella vera. Se non ce l'hai, l'angolo si sgonfia alla prima domanda.",
    prova: "The Xstance (solette) — 429 giorni in aria",
  },
  {
    id: "accumulatore_silenzioso", nome: "L'accumulatore silenzioso", arco: "paura", piano: "sicurezza", rischio: "medio",
    modello: "Ogni [gesto quotidiano], [processo invisibile] succede — e non lo vedrai per [tempo].",
    quando: "Pubblico che non sa di avere il problema: quest'angolo lo crea. Il più caro da far girare e quello col tetto più alto.",
    guardrail: "Il danno si attacca all'oggetto e all'abitudine, mai al corpo di chi guarda.",
  },
  {
    id: "ingrediente_nemico", nome: "L'ingrediente nemico", arco: "paura", piano: "sicurezza", rischio: "basso-medio",
    modello: "[Ingrediente] è dentro [prodotto che usa ogni giorno]. Ecco cosa fa dopo [tempo].",
    quando: "Converte gli scettici perché la prova sta su un'etichetta in cucina: l'ad finisce e vanno a controllare.",
    guardrail: "Si nominano ingredienti e categorie, mai marche rivali: un nome fa arrivare guai di piattaforma e lettere di avvocati.",
    prova: "Fresh Frenchie (cibo per cani) — 402 giorni, con la paura detta da un cliente e non dal brand",
  },
  {
    id: "punto_di_non_ritorno", nome: "Il punto di non ritorno", arco: "paura", piano: "corpo", rischio: "alto",
    modello: "Dopo [età o traguardo], [processo] diventa [X] volte più difficile da invertire.",
    quando: "Una finestra biologica che si chiude. La leva d'urgenza più forte delle sei, e la più facile da farsi segnalare.",
    guardrail: "Resta biologico e in terza persona. Una finestra che si chiude su un PROCESSO passa la revisione; «stai finendo il tempo» detto a una PERSONA no.",
  },
  {
    id: "falso_amico", nome: "Il falso amico", arco: "paura", piano: "corpo", rischio: "medio",
    modello: "L'[abitudine sana] su cui giuri è il motivo per cui [sintomo] non se ne va.",
    quando: "Il pattern interrupt più difficile: ribalta una convinzione di cui chi guarda va fiero, e tutto lo sforzo già investito ha bisogno di un posto nuovo dove andare.",
    guardrail: "Si incolpa il consiglio, mai la persona: «hai fatto esattamente quello che ci hanno detto tutti».",
    prova: "AMEŌN (skincare) — 142 giorni; Kiierr (capelli) — 138 giorni",
  },
  {
    id: "tradimento_categoria", nome: "Il tradimento della categoria", arco: "paura", piano: "sicurezza", rischio: "medio",
    modello: "[Autorità] ha segnalato [composto] nel [anno]. Quasi nessun marchio di [categoria] ha cambiato niente.",
    quando: "Il nemico è l'industria. Quarant'anni di direct response ci sono girati sopra: chi guarda l'ha già visto quaranta volte, e oggi funziona con le ricevute, non con l'indignazione.",
    guardrail: "«Non vogliono che tu lo sappia» senza una fonte è contenuto sensazionalistico. Un ente citato e un numero verificabile scalano.",
    prova: "Women's Wellness (detersivo) — 135 giorni, punteggio 100",
  },

  // ── Identità ────────────────────────────────────────────────────────────
  {
    id: "specchio_identita", nome: "Lo specchio", arco: "identita", piano: "status", rischio: "basso",
    modello: "Sei quella che [tratto che tutti fraintendono]. Non è mai stato il difetto.",
    quando: "Il pattern interrupt più forte del gruppo: nessuno scorre oltre una descrizione accurata di sé stesso.",
    guardrail: "Si nomina il tratto, mai la condizione: «per quelli che sentono tutto troppo» passa, «la tua ansia» è un attributo personale e viene segnalato.",
    prova: "Inner Mileage — 921 giorni, punteggio 91; Freedom Flowers — 384 giorni di puro specchio",
  },
  {
    id: "oggetto_compagno", nome: "L'oggetto compagno", arco: "identita", piano: "appartenenza", rischio: "basso",
    modello: "[Prodotto] è [il ruolo che sostiene] che si presenta [nel momento difficile].",
    quando: "Il prodotto è una presenza, non uno strumento. Promette compagnia, e la compagnia non è un risultato: passa la revisione senza affermare niente.",
    guardrail: "Il compagno promette di esserci, mai di curare una condizione nominata.",
    prova: "ZOX (bracciali) — 407 giorni, punteggio 91",
  },
  {
    id: "voto_quotidiano", nome: "Il voto quotidiano", arco: "identita", piano: "diventare", rischio: "basso-medio",
    modello: "Un [gesto da 10 secondi] ogni mattina. È tutta la pratica.",
    quando: "Un rituale ripetuto diventa un'identità. Gli oggetti battono i consumabili, perché stanno in vista e ricordano di farlo.",
    guardrail: "Senza rituale non c'è storia di ritenzione: il rituale è il motore del secondo acquisto.",
    prova: "Veinci (gioielli) — 650 giorni",
  },
  {
    id: "se_futuro", nome: "Il sé futuro", arco: "identita", piano: "diventare", rischio: "medio",
    modello: "Fra [90 giorni] sei la persona che [comportamento nuovo e preciso]. Comincia da [una cosa sola].",
    quando: "Il diventare con una data sopra. Il più forte in salute e fitness, e il più vicino alla linea della compliance.",
    guardrail: "La trasformazione resta comportamentale: «diventa quello che si allena nei giorni storti» scala, le promesse prima-e-dopo sul corpo muoiono in revisione.",
    prova: "Nutrition Solutions — 640 giorni, con la virata dal corpo alla testa",
  },
  {
    id: "distintivo", nome: "Il distintivo", arco: "identita", piano: "status", rischio: "medio",
    modello: "Per quelli che [identità], questo è il vostro [distintivo].",
    quando: "Identità portata in pubblico. La versione più tagliente vende crescita personale a chi la crescita personale la prende in giro.",
    guardrail: "Il regalo e il pubblico allergico alla sincerità sono la sua casa. Se nessuno lo condivide, non è un distintivo.",
    prova: "Tailorsgift — 505 giorni, punteggio 100",
  },
  {
    id: "permesso", nome: "Il permesso", arco: "identita", piano: "status", rischio: "basso-medio",
    modello: "Hai passato [anni] a occuparti di tutti gli altri. Questa è [la cosa piccola] che è solo tua.",
    quando: "Chi si mette per ultimo: genitori, caregiver, stagioni di regali, liste email fredde da svegliare.",
    guardrail: "È un permesso, non una ricompensa condizionata: «te lo sei meritato SE» rimette la persona sotto esame.",
  },

  // ── Podcast: le sedie ───────────────────────────────────────────────────
  {
    id: "sedia_campione", nome: "La sedia del campione", arco: "podcast", piano: "status", rischio: "medio",
    modello: "[Autorità] non ha bisogno di fare pubblicità. È esattamente per questo che questa funziona.",
    quando: "Mercati dove le affermazioni da sole sono morte: il nome È il meccanismo.",
    guardrail: "I nomi veri vogliono contratti veri. E se il volto è generato, non deve somigliare a nessuna persona reale: copiare una faccia vera è impersonificazione, e chiude l'account, non l'ad.",
    prova: "Zapply — 46 giorni, l'unica sopravvissuta di tre sorelle uscite insieme",
  },
  {
    id: "ribaltamento_mito", nome: "Il ribaltamento del mito", arco: "podcast", piano: "corpo", rischio: "basso-medio",
    modello: "Hai sentito parlare di [cosa]. Nessuno ti ha detto [inversione].",
    quando: "Categorie con una verità stabilita: più è stabilita, più il ribaltamento ferma lo scorrimento. Fa sentire chi guarda la persona sveglia della stanza, ed è per questo che viene salvato.",
    guardrail: "Il ribaltamento ha bisogno di un fatto che lo autorizzi entro una frase, o si legge come provocazione gratuita.",
    prova: "Naked Harvest — 45 giorni, punteggio 91",
  },
  {
    id: "confessione_origliata", nome: "La confessione origliata", arco: "podcast", piano: "sicurezza", rischio: "medio",
    modello: "«…ed è lì che ho smesso del tutto di consigliare [categoria] ai miei clienti.»",
    quando: "Bacini di retargeting ormai insensibili alle affermazioni dirette. Si apre a metà frase, sulla riga più compromettente, come se l'avesse lasciata uscire il montatore.",
    guardrail: "La confessione tira verso il denigratorio: si nominano categorie e pratiche, mai marchi rivali.",
  },
  {
    id: "fuga_di_notizie", nome: "La fuga di notizie", arco: "podcast", piano: "sicurezza", rischio: "medio",
    modello: "Ho lavorato in [settore] per [X] anni. Ecco cosa non finisce sull'etichetta.",
    quando: "Il tradimento della categoria con le cuffie: la sedia del podcast trasforma l'accusa in informazione riservata.",
    guardrail: "Ricevute, non sensazioni: un composto nominato e un numero verificabile passano la revisione, «lo stanno nascondendo» no.",
  },
  {
    id: "reazione_host", nome: "La reazione del conduttore", arco: "podcast", piano: null, rischio: "basso",
    modello: "[L'ospite dice il meccanismo.] Conduttore: «Aspetta. Ripeti quel numero.»",
    quando: "Non è un angolo, è uno strato: si appoggia sopra il ribaltamento o la fuga di notizie. La pausa stupita del conduttore è prova sociale incisa dentro la clip, ed è il pezzo che si riguarda.",
    guardrail: "Da solo non regge niente: senza un meccanismo sotto, la reazione è una faccia stupita davanti al nulla.",
  },

  // ── Listicle ────────────────────────────────────────────────────────────
  {
    id: "domanda_confronto", nome: "La domanda del confronto", arco: "listicle", piano: "sicurezza", rischio: "basso",
    modello: "Quelli da [poco]. Quelli da [medio]. Quelli «premium» da [tanto]. Cosa stai pagando davvero.",
    quando: "Chi sta già confrontando: l'ad entra nel giro di shopping mentre è in corso e lascia la domanda aperta apposta.",
    guardrail: "La pagina deve rispondere davvero: promettere qualcosa che la pagina non regge brucia la fiducia appena costruita.",
    prova: "Prime Men's Health (ERODUS) — 13 giorni, punteggio 100, con l'hook nella descrizione del link",
  },
  {
    id: "classifica_con_ricevute", nome: "La classifica con le ricevute", arco: "listicle", piano: "sicurezza", rischio: "medio",
    modello: "[Autorità] ha segnalato [composto] nel [anno]. Abbiamo classificato i [N] marchi che hanno davvero cambiato.",
    quando: "Categorie dove la sfiducia è accesa: la classifica incanala la rabbia in una scelta.",
    guardrail: "Le ricevute devono essere verificabili. Un'indignazione presa in prestito senza fonte è un rilievo per contenuto sensazionalistico.",
    prova: "Women's Wellness — 135 giorni, punteggio 100, con funnel a listicle",
  },
  {
    id: "conto_alla_rovescia", nome: "L'assaggio numerato", arco: "listicle", piano: null, rischio: "basso",
    modello: "Abbiamo classificato [N] [categoria]. Il numero 3 è quello che nessuno si aspetta.",
    quando: "Uno strato, non un bisogno: il numero dichiarato e l'ordine nascosto chiedono di essere completati. Il clic più a buon mercato del formato.",
    guardrail: "Il numero 3 deve sorprendere davvero: una rivelazione prevedibile insegna al pubblico a saltare la lista successiva.",
  },
  {
    id: "avviso_scelta_sbagliata", nome: "L'avviso sulla scelta sbagliata", arco: "listicle", piano: "sicurezza", rischio: "medio",
    modello: "Quasi tutti prendono il numero [X] dallo scaffale, e se ne pentono alla seconda settimana.",
    quando: "Categorie dove ogni opzione sembra identica. L'avversione alla perdita vende il clic, la classifica vende la correzione.",
    guardrail: "La «scelta sbagliata» è una categoria o una caratteristica, mai un marchio nominato.",
  },
  {
    id: "linea_del_tempo", nome: "La linea del tempo", arco: "listicle", piano: "diventare", rischio: "basso-medio",
    modello: "Settimana 1: [cambiamento modesto]. Settimana 3: [se ne accorge qualcun altro]. Settimana 6: [il risultato].",
    quando: "Consumabili e tutto ciò che ha una curva di risultati. La struttura a progressione abbassa le aspettative all'inizio, e questo si legge come onestà.",
    guardrail: "La settimana 1 modesta È il motore di credibilità: gonfiarla fa leggere tutta la linea come pubblicità.",
    prova: "ERODUS — 13 giorni, punteggio 100: la linea del tempo nel corpo dell'ad, la domanda del confronto nella descrizione del link",
  },
  {
    id: "unico_vincitore", nome: "L'unico che passa", arco: "listicle", piano: "sicurezza", rischio: "medio",
    modello: "Abbiamo messo [N] [categoria] alla prova di [criteri]. Ne è passato uno.",
    quando: "Bacini di retargeting che hanno già visto la lista intera: la rivelazione è il seguito.",
    guardrail: "«Testato» implica un test: o si nominano i criteri, o si toglie il verbo.",
  },
];

export const angoloById = (id: string | null | undefined): Angolo | null =>
  ANGOLI.find((a) => a.id === id) ?? null;

export const angoliDiArco = (arco: string): Angolo[] =>
  ANGOLI.filter((a) => a.arco === arco);

export const angoliDelPiano = (piano: PianoId): Angolo[] =>
  ANGOLI.filter((a) => a.piano === piano);

/** Gli strati: si appoggiano a un altro angolo invece di reggersi da soli. */
export const strati = (): Angolo[] => ANGOLI.filter((a) => a.piano == null);

// ─────────────────────────────────────────────────────────────
// La scala — un prodotto, cinque ads
// ─────────────────────────────────────────────────────────────

export type Gradino = {
  piano: Piano;
  angoli: Angolo[];
  /** perché salire o scendere qui */
  motivo: string;
};

/**
 * Un piano sotto e un piano sopra quello che stai correndo.
 *
 * È la macchina di angoli più veloce di tutta la serie: quando un vincitore
 * comincia a morire, non si riscrive l'ad — si sposta di un piano. Sotto ci
 * sono clic più a buon mercato che alimentano la macchina, sopra c'è l'ad che
 * l'anno prossimo starà ancora girando.
 *
 * Il test è: controllo attuale + un piano sotto + un piano sopra, a budget
 * uguale. Quale piano il mercato abbia libero non si indovina, e non serve
 * indovinarlo: costa tre hook scoprirlo.
 */
export function scala(pianoCorrente: PianoId): { sotto: Gradino | null; sopra: Gradino | null } {
  const p = pianoById(pianoCorrente);
  if (!p) return { sotto: null, sopra: null };
  const gradino = (livello: number, motivo: string): Gradino | null => {
    const q = PIANI.find((x) => x.livello === livello);
    return q ? { piano: q, angoli: angoliDelPiano(q.id), motivo } : null;
  };
  return {
    sotto: gradino(p.livello - 1, "Clic più a buon mercato: alimenta la macchina e allarga la porta d'ingresso."),
    sopra: gradino(p.livello + 1, "Il clic è più lento, ma è l'ad che fra un anno starà ancora girando."),
  };
}

/** La scala intera su un prodotto: un angolo per piano, dal basso in alto. */
export function scalaIntera(): { piano: Piano; angoli: Angolo[] }[] {
  return [...PIANI]
    .sort((a, b) => a.livello - b.livello)
    .map((piano) => ({ piano, angoli: angoliDelPiano(piano.id) }));
}

// ─────────────────────────────────────────────────────────────
// Leggere il cruscotto per piano
// ─────────────────────────────────────────────────────────────

export type Sintomo =
  | "ctr_alto_conversione_bassa"
  | "ctr_basso_conversione_alta"
  | "vincitore_che_si_spegne"
  | "cpa_ok_niente_salvataggi";

export type Lettura = {
  sintomo: Sintomo;
  /** cosa sta dicendo il numero */
  significato: string;
  mossa: string;
  /** il piano dove spostarsi, quando la mossa è uno spostamento */
  verso: PianoId | null;
};

const SIGNIFICATI: Record<Sintomo, { significato: string; mossa: string; salto: number | "alti" | null }> = {
  ctr_alto_conversione_bassa: {
    significato: "Il piano è troppo basso per il prezzo: il clic da dolore non paga un prodotto premium.",
    mossa: "Tieni l'hook e alza il piano sulla pagina di atterraggio.",
    salto: +1,
  },
  ctr_basso_conversione_alta: {
    significato: "Il piano è troppo alto per il traffico freddo: cliccano solo quelli già pronti.",
    mossa: "Aggiungi davanti un hook di un piano più basso per allargare la porta.",
    salto: -1,
  },
  vincitore_che_si_spegne: {
    significato: "Il piano è bruciato su questo pubblico, non il prodotto.",
    mossa: "Stesso prodotto, un piano più su. Vita nuova.",
    salto: +1,
  },
  cpa_ok_niente_salvataggi: {
    significato: "Sei al piano del corpo o della sicurezza: nessuno condivide una paura che riguarda sé stesso.",
    mossa: "I piani condivisibili sono dal terzo in su, ed è portata gratuita che stai lasciando lì.",
    salto: "alti",
  },
};

/**
 * Cosa dice un numero che sembra rotto, letto per piano.
 *
 * Non decide niente sulle soglie: quelle restano di chi guarda il cruscotto e
 * del Control Tower. Qui si traduce soltanto un sintomo in un piano.
 */
export function lettura(sintomo: Sintomo, pianoCorrente: PianoId): Lettura {
  const s = SIGNIFICATI[sintomo];
  const p = pianoById(pianoCorrente);
  const salto = s.salto;
  let verso: PianoId | null = null;
  if (p != null) {
    if (salto === "alti") {
      // I piani condivisibili partono dal terzo: a chi ci sta gia' non si dice
      // di andarci, o il consiglio diventa rumore.
      verso = p.livello < 3 ? "appartenenza" : null;
    } else if (typeof salto === "number") {
      const meta = p.livello + salto;
      verso = PIANI.find((x) => x.livello === meta)?.id ?? null;
    }
  }
  return { sintomo, significato: s.significato, mossa: s.mossa, verso };
}

/**
 * Il cheat code della compliance, che è un effetto collaterale della piramide.
 *
 * I primi due piani portano ogni regola sulle affermazioni; dal terzo in su le
 * affermazioni quasi non esistono — un club di ricette e una sauna in giardino
 * non hanno niente da dichiarare. Più si sale, più l'account è al sicuro.
 */
export function rischioAccount(piano: PianoId): "alto" | "medio" | "basso" {
  const p = pianoById(piano);
  if (p == null) return "medio";
  return p.livello === 1 ? "alto" : p.livello === 2 ? "medio" : "basso";
}
