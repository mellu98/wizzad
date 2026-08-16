// Le pagine «capacità» del sito.
//
// Sono dati, non componenti: una pagina di prodotto è sempre la stessa forma
// — che problema risolve, come funziona, cosa NON fa, cosa serve per usarla —
// e cambiarne una non deve significare toccare il layout delle altre.
//
// Regola ferma, come sulla home: qui dentro si scrive solo ciò che il
// software fa davvero. Le cose non ancora fatte hanno la loro sezione, e ci
// stanno per intero.

export type Capacita = {
  slug: string;
  nome: string;
  icona: string;
  tagline: string;
  /** una riga nel menu a tendina */
  menu: string;
  titolo: string;
  sottotitolo: string;
  /** i blocchi «come funziona» */
  passi: { titolo: string; testo: string }[];
  /** le regole ferme di questa capacità */
  regole: string[];
  /** cosa serve avere per usarla davvero */
  serve: string[];
  /** quello che ancora non fa */
  limiti: string[];
  /** in quale piano sta */
  piano: string;
  /** la riga di chiusura: cambia per capacità, altrimenti tutte le
      pagine finiscono promettendo la stessa cosa */
  chiusura: string;
};

export const CAPACITA: Capacita[] = [
  {
    slug: "studio",
    nome: "Studio",
    icona: "▶",
    tagline: "Dall'ad di riferimento al montaggio, con la stessa faccia in tutte le clip",
    menu: "Avatar, copione, scene, clip e voce — la fabbrica creativa",
    titolo: "La fabbrica delle ads,\ncon la memoria del tuo brand.",
    sottotitolo:
      "Carichi l'ad che vuoi battere, la smonti, la riscrivi per il tuo mercato e la giri con il tuo personaggio. Il volto non cambia da una clip all'altra perché non è una frase nel prompt: è un record con le sue foto, allegate a ogni generazione.",
    passi: [
      {
        titolo: "Il riferimento diventa materiale",
        testo:
          "Trascrizione automatica, traduzione fedele quando serve, e i frame li marchi tu. Ogni frame porta il pezzo di copy che copre, tagliato sui tempi veri del parlato — e si può ripulire da sottotitoli, watermark o dal presentatore incollato in un angolo.",
      },
      {
        titolo: "Il copione si divide in scene",
        testo:
          "Scegli quanto durano le clip — 3, 5, 8, 10 secondi — e il testo approvato si spezza parola per parola sui confini di frase. Un pezzo corto prende una scena più corta, in automatico. Poi l'AI scrive la regia di ogni scena leggendo tutta la sequenza.",
      },
      {
        titolo: "Ogni scena ha le sue scelte",
        testo:
          "Chi c'è, con che stato d'animo, con quale voce, con le mani libere o col prodotto, parlata o muta. E se serve, la composizione avanzata: due mondi affiancati o due piani in profondità, col divisorio e i personaggi che trascini dove vuoi.",
      },
      {
        titolo: "Si esce col montaggio pronto",
        testo:
          "Una voce unica per tutta l'ad fissa i tempi veri; il pacchetto di montaggio esce con clip, sottotitoli cronometrati e scaletta. Il render lo fa la tua macchina, gratis, invece di occupare un server.",
      },
    ],
    regole: [
      "Ogni generazione prenota il budget prima di partire: se il tetto non copre la stima, non parte.",
      "Un errore rilascia la prenotazione: sbagliare non consuma il tetto del giorno.",
      "Il video parte sempre dall'immagine della scena: è ciò che tiene la coerenza.",
      "Se il modello scelto non accetta immagini di riferimento e c'è un avatar, la generazione viene rifiutata invece di uscire con un altro volto.",
    ],
    serve: [
      "Un avatar con le sue foto di riferimento",
      "Le foto vere del prodotto nella Bibbia, per le scene che lo mostrano",
      "I crediti dei motori generativi (restano tuoi e visibili) e un tetto giornaliero",
    ],
    limiti: [
      "Il montaggio finale non viene renderizzato dal server: esce come progetto pronto, da chiudere sul tuo computer o in CapCut.",
      "Gli URL dei provider scadono: il materiale va scaricato mentre è vivo, e l'interfaccia lo ricorda.",
    ],
    piano: "La base — 99 €/mese",
    chiusura: "La prossima ad\nla giri oggi.",
  },
  {
    slug: "clipping",
    nome: "Clipping",
    icona: "✂",
    tagline: "Un video lungo diventa dieci verticali, coi sottotitoli sui tempi veri",
    menu: "Da long-form a clip verticali, e gli account che studi",
    titolo: "Il materiale che hai già,\ntagliato dove regge.",
    sottotitolo:
      "Lo Studio fabbrica ads dal nulla; il Clipping taglia i video che esistono già. Carichi un long-form — intervista, podcast, live — e ne escono i momenti che reggono staccati dal resto, montati coi sottotitoli precisi al fotogramma.",
    passi: [
      {
        titolo: "La sorgente si trascrive una volta",
        testo:
          "Parola per parola, coi tempi. È il passo caro e si paga una volta sola per sorgente: da quella trascrizione escono sia i tagli sia i sottotitoli, che sono le stesse parole cronometrate.",
      },
      {
        titolo: "Il modello propone i momenti",
        testo:
          "Legge il parlato cronometrato e cerca i pezzi che funzionano da soli: gancio nei primi due secondi, chiusura su un punto. Ogni proposta porta il perché e un punteggio dichiarato — che ordina la lista, non decide al posto tuo.",
      },
      {
        titolo: "Tu approvi, il codice taglia bene",
        testo:
          "I confini si agganciano ai bordi delle parole: il modello propone secondi, il codice li sposta sull'attacco della prima e sulla fine dell'ultima. Un taglio a metà di una sillaba si sente, e nessun punteggio lo compensa.",
      },
      {
        titolo: "Il montaggio, con l'anteprima che non mente",
        testo:
          "Stile dei sottotitoli, una parola alla volta o a righe, titolo, marchio e inquadratura. L'anteprima riproduce la finestra vera e accende la parola giusta al millisecondo giusto: lo stesso oggetto che disegna l'anteprima finisce nel render.",
      },
    ],
    regole: [
      "I sottotitoli non si stimano: vengono dai tempi della trascrizione, quindi il karaoke è preciso al fotogramma.",
      "La finestra utile è 15–90 secondi: sotto non c'è spazio per un gancio e una chiusura, sopra non è una clip.",
      "Rianalizzare cancella solo le proposte: approvati e scartati sono decisioni tue e restano.",
      "Sugli account seguiti non c'è scraping: i numeri si inseriscono a mano o via CSV, e ogni riga dichiara da dove viene.",
    ],
    serve: [
      "ElevenLabs collegato, per la trascrizione parola per parola",
      "Claude collegato, per la ricerca automatica dei momenti (i tagli a mano funzionano comunque)",
      "Un video lungo con una traccia parlata",
    ],
    limiti: [
      "Il modello non guarda il video: legge il parlato. È il modo onesto di farlo a questo costo, e va saputo prima.",
      "Il render finale lo fa la tua macchina: esce un progetto di montaggio pronto, una composizione per clip.",
      "I numeri dei profili altrui non hanno un'API pubblica: le fotografie degli account seguiti si prendono a mano o via CSV.",
    ],
    piano: "Incluso nella base",
    chiusura: "Il materiale buono\nce l'hai già.",
  },
  {
    slug: "analitica",
    nome: "Analitica e Control Tower",
    icona: "◴",
    tagline: "Il P&L vero, e la soglia oltre cui un'inserzione perde soldi",
    menu: "Il conto economico dagli ordini reali, e i verdetti sulle ads",
    titolo: "I numeri che decidono,\ncalcolati dagli ordini veri.",
    sottotitolo:
      "Colleghi Meta e lo store e il conto si fa da solo: consegnato, giacenze, resi, incassato. Sopra ci sta la Control Tower, che dice fino a quanto puoi pagare un ordine e quali inserzioni stanno sotto il muro.",
    passi: [
      {
        titolo: "Il P&L si calcola, non si scrive",
        testo:
          "Ricavi, costo del prodotto, spedizione, spesa ads, commissioni: tutto arriva dalle view sui dati reali, con i costi presi da tabella e validi da una data. Nessun valore calcolato viene salvato: se cambi un costo, la storia si ricalcola coerente.",
      },
      {
        titolo: "Il COD misurato come si deve",
        testo:
          "Il fatturato si riconosce alla consegna, non all'ordine. Giacenze e resi hanno i loro costi, e la resa della consegna entra dentro il numero — non a piè di pagina. È la differenza fra sembrare in utile e esserlo.",
      },
      {
        titolo: "Due soglie, non una",
        testo:
          "CPA break-even è il muro; CPA target è l'obiettivo col margine che decidi tu. Entrambe per ordine acquisito, così sono confrontabili con quello che paghi davvero.",
      },
      {
        titolo: "Cinque verdetti sulle inserzioni",
        testo:
          "Attesa, scala, tieni, modifica, stacca. Le conversioni sono eventi rari, quindi si usa la statistica giusta: a due volte il CPA target senza ordini, la probabilità di sbagliare a spegnere è il 13,5% — ed è scritta in interfaccia, non nascosta.",
      },
    ],
    regole: [
      "Nessun costo è scritto nel codice: stanno in tabella, con validità nel tempo.",
      "Un verdetto non viene mai salvato: si ricalcola, perché un verdetto salvato è scaduto.",
      "La funzione che decide di spegnere un'inserzione è pura e verificabile riga per riga.",
      "Se mancano i costi fissi la soglia lo dichiara: meglio un numero dichiarato incompleto che uno ottimista.",
    ],
    serve: [
      "Il collegamento a Meta (spesa e anagrafica delle inserzioni)",
      "Gli ordini dallo store, con gli stati di consegna del COD",
      "I costi ricorrenti, se vuoi la soglia col peso delle spese fisse",
    ],
    limiti: [
      "Il P&L è per brand e per giorno, non per singolo prodotto: gli ordini non sono spezzati per riga.",
      "Il magazzino non c'è: il sistema non sa quanto stock hai e non lo stima.",
    ],
    piano: "Add-on — +79 €/mese",
    chiusura: "Il primo numero vero,\nlo stesso giorno.",
  },
  {
    slug: "trackem",
    nome: "Track'em",
    icona: "◎",
    tagline: "Tracciamento first-party, e ogni ordine torna alla sua campagna",
    menu: "Eventi dal tuo dominio, attribuzione onesta degli ordini veri",
    titolo: "Sai quale inserzione\nha pagato quell'ordine.",
    sottotitolo:
      "Lo script gira sul tuo dominio, quindi gli adblock non lo tolgono di mezzo. Gli eventi vanno a Meta con lo stesso identificativo del browser — niente doppi conteggi — e gli ordini veri tornano alla campagna che li ha generati.",
    passi: [
      {
        titolo: "First-party, servito da te",
        testo:
          "Lo script arriva dal dominio del tuo negozio, non da un terzo: è il motivo per cui continua a funzionare dove gli altri smettono di raccogliere.",
      },
      {
        titolo: "Un evento, contato una volta",
        testo:
          "Ogni evento ha una chiave naturale e viene inoltrato a Meta con lo stesso identificativo: browser e server si uniscono invece di sommarsi. Riprovare non gonfia i numeri.",
      },
      {
        titolo: "L'attribuzione dice come",
        testo:
          "Click id e riferimento d'ordine sono prove; il telefono è un aggancio forte; la finestra di checkout è un indizio; nessun match resta «non attribuito». Un indizio non viene mai presentato come certezza.",
      },
      {
        titolo: "L'accuratezza è un numero",
        testo:
          "Quanti ordini sono agganciati e come: sta in una view, si guarda, e dice quanto puoi fidarti del resto della pagina.",
      },
    ],
    regole: [
      "I dati identificativi vengono cifrati lato server e non sono mai salvati in chiaro.",
      "Gli ordini non attribuiti restano scritti: servono a calcolare l'accuratezza onestamente.",
      "Il tracciamento è ancorato ai domini registrati: un altro sito non può scrivere sui tuoi dati.",
    ],
    serve: [
      "Lo script installato sullo store (una riga)",
      "I parametri campagna sugli URL delle ads, per legare la spesa al fatturato",
      "Il collegamento Meta con il pixel, per l'inoltro server-side",
    ],
    limiti: [
      "Il CPA reale per singola inserzione richiede il parametro dell'annuncio sugli URL: senza, l'attribuzione si ferma alla campagna.",
      "Senza i parametri campagna la tabella per campagna resta vuota anche con la spesa presente — e lo dice.",
    ],
    piano: "Add-on — +49 €/mese",
    chiusura: "Sai da dove\narriva ogni ordine.",
  },
  {
    slug: "agenti",
    nome: "Agenti e Bibbia",
    icona: "◈",
    tagline: "Esecuzioni verificate, e la conoscenza che alimenta tutto",
    menu: "Hermes, task con prova di esecuzione, Bibbia del brand, MCP",
    titolo: "Un agente che dice «fatto»\nsolo dopo averlo riletto.",
    sottotitolo:
      "Hermes non produce piani da leggere: esegue, e ogni esecuzione lascia una traccia — quali strumenti ha usato, cosa ha scritto nel database, quanto è costata. La Bibbia del brand è la conoscenza da cui parte ogni cosa.",
    passi: [
      {
        titolo: "Prima si controlla se si può",
        testo:
          "Nessun piano parte senza che le capacità richieste esistano davvero nel sistema. Se manca un'integrazione, il lavoro non parte e ti viene detto esattamente cosa manca — invece di consumare token per scoprirlo alla fine.",
      },
      {
        titolo: "L'esecuzione lascia le impronte",
        testo:
          "Ogni run registra chi l'ha chiesta, quale agente ha lavorato, quali strumenti sono stati chiamati, l'errore vero se è andata male, e il costo. Espressioni come «predisposto» o «simulato» non contano come completato.",
      },
      {
        titolo: "La Bibbia comanda i contenuti",
        testo:
          "Posizionamento, prodotto, avatar, angoli: da qui arriva il contesto di ogni copy e di ogni generazione. Le sezioni bloccate si cambiano solo con la tua approvazione, dal Centro Approvazioni, e prima di sovrascrivere c'è un backup.",
      },
      {
        titolo: "Il tuo Claude, dentro il sistema",
        testo:
          "Via MCP colleghi Claude ai dati e allo Studio: chiedi come vanno i numeri e comandi le generazioni dalla chat. Il ragionamento lo paga il tuo abbonamento, non il budget del software.",
      },
    ],
    regole: [
      "Un task senza prova reale non può diventare «fatto».",
      "Massimo tre task per piano, un tetto di token per esecuzione e due tentativi: i guardrail non si negoziano.",
      "Le credenziali restano sul server: nessun segreto arriva al browser, nei log o nei prompt.",
      "Le chiavi MCP hanno un ambito: in sola lettura gli strumenti di scrittura spariscono del tutto.",
    ],
    serve: [
      "Una chiave Anthropic nelle integrazioni",
      "La Bibbia compilata almeno su brand, prodotto e avatar",
      "Per l'accesso da Claude: una chiave MCP generata dal pannello",
    ],
    limiti: [
      "Gli agenti non riscrivono i dati di piattaforma: ordini, spesa, esiti COD e P&L restano in sola lettura.",
      "L'accesso è per workspace: utenti separati con permessi diversi arrivano con l'autenticazione per-utente.",
    ],
    piano: "Add-on — +79 €/mese",
    chiusura: "Il lavoro fatto,\ncon la prova accanto.",
  },
];

export const capacitaBySlug = (slug: string) => CAPACITA.find((c) => c.slug === slug) ?? null;
