// Le guide della vetrina.
//
// Non sono articoli di marketing travestiti: sono i passi veri che si fanno
// dentro Jarvis, nell'ordine in cui vanno fatti, con il modo di verificare che
// siano andati a buon fine e i due o tre errori che capitano davvero.
//
// Regola ferma: se un passo dipende da qualcosa che il software non ha ancora,
// sta scritto qui — non lo si scopre a metà installazione.

export type Guida = {
  slug: string;
  titolo: string;
  sottotitolo: string;
  /** quanto ci vuole davvero, non quanto suona bene */
  durata: string;
  /** cosa devi già avere prima di iniziare */
  prima: string[];
  passi: { titolo: string; testo: string }[];
  /** come sai che ha funzionato */
  verifica: string;
  /** i modi in cui va storta, e perché */
  intoppi: { sintomo: string; causa: string }[];
  /** in quale piano serve */
  piano: string;
};

export const GUIDE: Guida[] = [
  {
    slug: "prima-ad",
    titolo: "Dalla prima ad di riferimento al montaggio",
    sottotitolo:
      "Il percorso completo dentro lo Studio: avatar, riferimento, copione, scene, clip, voce e pacchetto di montaggio.",
    durata: "un pomeriggio la prima volta, un'ora dalla seconda",
    prima: [
      "Un avatar con le sue foto di riferimento",
      "Le foto vere del prodotto nella Bibbia",
      "Crediti sui motori generativi e un tetto giornaliero impostato",
    ],
    passi: [
      {
        titolo: "Crea l'avatar prima di tutto",
        testo:
          "L'avatar non è una frase nel prompt: è un record con le sue immagini di riferimento, allegate a ogni generazione. È l'unico modo per avere lo stesso volto in tutte le clip. Nelle foto di riferimento vanno solo i ritratti; tutto il resto finisce in libreria e non tocca l'identità.",
      },
      {
        titolo: "Carica l'ad di riferimento",
        testo:
          "Viene trascritta da sola e, se è in un'altra lingua, tradotta fedelmente. I frame li marchi tu a schermo pieno e li riordini trascinandoli: l'ordine è la scaletta, non l'ordine in cui li hai catturati. Ogni frame porta il pezzo di copy che copre.",
      },
      {
        titolo: "Sistema il copione",
        testo:
          "Lo riscrivi, lo incolli già fatto o lo fai adattare al tuo mercato. Poi scegli quanto durano le clip e il testo si divide in scene parola per parola, sui confini di frase. Un pezzo corto prende una scena più corta, in automatico.",
      },
      {
        titolo: "Decidi scena per scena",
        testo:
          "Chi c'è, con che stato d'animo, con quale voce, mani libere o col prodotto, parlata o muta. E se serve la composizione avanzata: due mondi affiancati o due piani in profondità, col divisorio e i personaggi che trascini dove vuoi.",
      },
      {
        titolo: "Genera immagine, poi clip",
        testo:
          "La clip parte sempre dall'immagine della scena: è il passaggio che tiene la coerenza, e generare un video senza il frame iniziale viene rifiutato. Ogni generazione prenota il budget prima di partire; se il tetto non copre la stima, non parte.",
      },
      {
        titolo: "Chiudi con la voce e scarica il pacchetto",
        testo:
          "Una voce unica per tutta l'ad fissa i tempi veri. Il pacchetto di montaggio esce con clip, sottotitoli già cronometrati e scaletta: il render lo fa il tuo computer, gratis, invece di occupare un server per minuti.",
      },
    ],
    verifica:
      "Nella tab finale trovi il materiale in ordine di montaggio, il copy di ogni scena accanto al suo pezzo e il download reale dei file. Da lì si chiude fuori, in CapCut o con il progetto di montaggio incluso.",
    intoppi: [
      {
        sintomo: "Il volto cambia da una clip all'altra",
        causa:
          "Il modello scelto non accetta immagini di riferimento. Il sistema rifiuta la generazione invece di uscire con un'altra faccia — va cambiato motore dal catalogo.",
      },
      {
        sintomo: "Un file scaricato è vuoto o il montaggio esce nero",
        causa:
          "Gli URL dei provider scadono. Il materiale va scaricato mentre è vivo: il pacchetto include lo script che lo fa prima del render.",
      },
      {
        sintomo: "La battuta viene detta di corsa",
        causa:
          "Troppe parole per la durata scelta. Ogni durata regge un numero preciso di parole e il contatore è sotto ogni battuta: sforare non allunga la clip, accelera il parlato.",
      },
    ],
    piano: "Studio · la base",
  },
  {
    slug: "collega-lo-store",
    titolo: "Collegare lo store e vedere il primo P&L",
    sottotitolo:
      "Le creative le giri comunque; qui si scopre se stanno pagando. Senza ordini veri, ogni altro numero è un'opinione.",
    durata: "15 minuti",
    prima: [
      "Accesso admin allo store (Shopify o il gestionale che usi)",
      "Sapere quanto ti costa il prodotto e quanto paghi di spedizione",
    ],
    passi: [
      {
        titolo: "Apri Integrazioni → Shopify e incolla le credenziali",
        testo:
          "Servono il dominio del negozio e un token di app privata con permesso di lettura sugli ordini. Le credenziali restano sul server: non passano mai dal browser e non finiscono nei log.",
      },
      {
        titolo: "Importa lo storico",
        testo:
          "La prima sincronizzazione porta dentro gli ordini passati. È idempotente: se la lanci due volte non duplica niente, perché ogni ordine ha la sua chiave naturale e viene aggiornato al posto di essere riscritto.",
      },
      {
        titolo: "Compila i costi",
        testo:
          "Costo del prodotto, spedizione, commissioni, costo di giacenza e di reso. Ogni costo ha una data di inizio validità: se cambi fornitore a marzo, gennaio resta calcolato con il costo di gennaio. Nessun costo va scritto nel codice, mai.",
      },
      {
        titolo: "Guarda le Domande, non la dashboard",
        testo:
          "La prima pagina utile non è un grafico: è «sto guadagnando», «fino a quanto posso pagare un ordine», «quanto devo ancora incassare». Ogni risposta porta dove si agisce.",
      },
    ],
    verifica:
      "Il P&L mostra ricavi, costi e margine per il periodo scelto, e i numeri tornano con quello che vedi nel pannello dello store. Se un costo manca, la pagina lo dichiara invece di stimarlo.",
    intoppi: [
      {
        sintomo: "Il margine sembra troppo alto",
        causa:
          "Mancano i costi ricorrenti: senza, la soglia è ottimista e il sistema lo segnala con «costi fissi mancanti».",
      },
      {
        sintomo: "Il fatturato non torna con Shopify",
        causa:
          "Se vendi in contrassegno è corretto: qui il ricavo si riconosce alla consegna, non all'ordine. Un ordine spedito ma non consegnato non è ancora fatturato.",
      },
    ],
    piano: "Add-on Analitica",
  },
  {
    slug: "collega-meta",
    titolo: "Collegare Meta e mettere i parametri sugli URL",
    sottotitolo:
      "La spesa entra da sola. Il pezzo che quasi tutti dimenticano sono i parametri sugli URL: senza, la spesa non si lega mai al fatturato.",
    durata: "20 minuti",
    prima: [
      "Un account pubblicitario Meta con accesso admin",
      "Il permesso di modificare gli URL delle inserzioni",
    ],
    passi: [
      {
        titolo: "Integrazioni → Meta Ads: token e ad account",
        testo:
          "Il collegamento scarica due cose diverse: l'anagrafica (cosa esiste e se è acceso) e gli insight giorno per giorno, per singola inserzione.",
      },
      {
        titolo: "Lascia che reingerisca gli ultimi giorni",
        testo:
          "Meta ritocca i numeri per circa 72 ore: reingerire è la norma, non un errore. La scrittura è idempotente sulla coppia giorno + inserzione, quindi la spesa non si somma due volte.",
      },
      {
        titolo: "Metti i parametri sugli URL delle ads",
        testo:
          "Sull'URL di destinazione servono il parametro della campagna, quello del gruppo e quello dell'annuncio, nella forma dinamica di Meta. È il join fra spesa e fatturato: senza il parametro dell'annuncio l'attribuzione si ferma alla campagna.",
      },
      {
        titolo: "Imposta il margine obiettivo",
        testo:
          "Da qui escono le due soglie: il break-even, che è il muro, e il target, che è l'obiettivo. Entrambe per ordine acquisito, così sono confrontabili con quello che paghi davvero.",
      },
    ],
    verifica:
      "La pagina Inserzioni mostra la spesa per singola ad e, accanto al CPA dichiarato da Meta, il CPA reale. Se la colonna del CPA reale è vuota, mancano i parametri sugli URL.",
    intoppi: [
      {
        sintomo: "La tabella per campagna è vuota anche con la spesa presente",
        causa: "Manca il parametro della campagna sugli URL: il legame passa da lì e non da altro.",
      },
      {
        sintomo: "La spesa sembra raddoppiata su un giorno",
        causa:
          "È già gestito: quando la sincronizzazione per inserzione scrive un giorno, la vecchia riga aggregata di quel giorno viene rimossa. Se lo vedi comunque, la reingestione di quel giorno lo risolve.",
      },
    ],
    piano: "Add-on Analitica",
  },
  {
    slug: "installa-trackem",
    titolo: "Installare Track'em sul negozio",
    sottotitolo:
      "Una riga di script servita dal tuo dominio, e ogni ordine reale torna alla campagna che l'ha pagato.",
    durata: "30 minuti",
    prima: [
      "Poter modificare il tema o il gestore di tag dello store",
      "L'identificativo del pixel Meta e un token per l'invio server-side",
    ],
    passi: [
      {
        titolo: "Autorizza il dominio",
        testo:
          "Il tracciamento è ancorato ai domini che registri: un altro sito non può scrivere sui tuoi dati. Si aggiunge dalla pagina di installazione.",
      },
      {
        titolo: "Incolla lo script nel tema",
        testo:
          "Lo script arriva dal dominio di wizzadd.ai e gira sul tuo negozio: è first-party, quindi continua a raccogliere dove gli script di terze parti vengono bloccati. Genera un identificativo di visitatore persistente e congela la sorgente della visita.",
      },
      {
        titolo: "Metti pixel e token nel connettore Meta",
        testo:
          "Servono per l'inoltro server-side. Lo stesso evento va a Meta con lo stesso identificativo del browser: le due copie si uniscono invece di contarsi due volte. Senza il token la raccolta funziona lo stesso e l'inoltro viene marcato come saltato, con il motivo vero.",
      },
      {
        titolo: "Fai un ordine di prova",
        testo:
          "Poi guarda l'accuratezza: dice quanti ordini sono agganciati e come. Prova d'aggancio, indizio o nessun match — e un indizio non viene mai presentato come certezza.",
      },
    ],
    verifica:
      "Il funnel giornaliero si popola (visite, checkout, acquisti) e l'ordine di prova compare nell'attribuzione con il modo in cui è stato agganciato.",
    intoppi: [
      {
        sintomo: "Gli eventi arrivano ma nessun ordine è attribuito",
        causa:
          "Gli ordini non attribuiti restano scritti apposta: servono a calcolare l'accuratezza. Se sono tutti così, manca il legame fra ordine e sessione — di solito i parametri sugli URL delle ads.",
      },
      {
        sintomo: "Gli acquisti risultano doppi su Meta",
        causa:
          "Il pixel del tema sta inviando l'acquisto con un identificativo diverso dal nostro. Un evento, una chiave: se l'identificativo non è lo stesso, Meta non può unirli.",
      },
    ],
    piano: "Add-on Track'em",
  },
  {
    slug: "soglie-e-verdetti",
    titolo: "Leggere le soglie e decidere cosa staccare",
    sottotitolo:
      "Tre CPA che non dicono la stessa cosa, due soglie che non vanno confuse, cinque verdetti con la probabilità di sbagliare scritta accanto.",
    durata: "10 minuti di lettura",
    prima: ["Meta collegato e almeno una settimana di spesa", "Il margine obiettivo impostato"],
    passi: [
      {
        titolo: "Guarda i tre CPA insieme, mai uno solo",
        testo:
          "Il CPA dichiarato da Meta è ottimista. Il CPA reale è la spesa divisa per gli ordini che Track'em ha agganciato. Il CPA consegnato è la spesa divisa per gli ordini davvero pagati. Il divario fra il primo e il secondo è un problema di tracciamento; fra il secondo e il terzo è logistica o qualità del lead.",
      },
      {
        titolo: "Distingui il muro dall'obiettivo",
        testo:
          "Il break-even è quanto puoi pagare un ordine senza perderci; il target è quanto puoi pagarlo restando al margine che vuoi tu. Sopra il target stai vendendo peggio di come vorresti; sopra il break-even stai pagando per vendere.",
      },
      {
        titolo: "Fidati della statistica, non dell'impressione",
        testo:
          "Le conversioni sono eventi rari: spendere due volte il CPA target senza un ordine non è sfortuna, è un segnale — con il 13,5% di probabilità di sbagliare a spegnere, ed è scritto in interfaccia invece di essere nascosto.",
      },
      {
        titolo: "Usa la leva diagnostica",
        testo:
          "Il confronto con la mediana del brand dice dove intervenire: click bassi è creatività, conversione bassa è la landing, costo per mille alto è il pubblico, consegna sotto la media è qualità del lead. Sono quattro rimedi diversi.",
      },
    ],
    verifica:
      "Ogni inserzione ha un verdetto — attesa, scala, tieni, modifica, stacca — con il perché e i numeri che lo generano. Il verdetto non è salvato da nessuna parte: si ricalcola, perché un verdetto salvato è scaduto.",
    intoppi: [
      {
        sintomo: "Tutto è «attesa»",
        causa: "Spesa ancora troppo bassa per decidere. Il sistema preferisce dirlo che tirare a indovinare.",
      },
      {
        sintomo: "Il CPA consegnato non c'è",
        causa: "Mancano gli esiti di consegna: senza gli stati del COD la terza colonna non può esistere.",
      },
    ],
    piano: "Add-on Analitica + Track'em",
  },
  {
    slug: "claude-via-mcp",
    titolo: "Collegare il tuo Claude a wizzadd.ai",
    sottotitolo:
      "Chiedi come vanno i numeri e comandi lo Studio dalla chat. Il ragionamento lo paga il tuo abbonamento, non il budget del software.",
    durata: "10 minuti",
    prima: ["Claude Desktop installato", "Un account wizzadd.ai attivo"],
    passi: [
      {
        titolo: "Genera la chiave",
        testo:
          "Dal pannello dei collegamenti. Il token si vede una volta sola. Ogni chiave ha un ambito: in sola lettura gli strumenti di scrittura spariscono dall'elenco e vengono rifiutati anche se chiamati per nome.",
      },
      {
        titolo: "Copia la configurazione",
        testo:
          "Esce già col token dentro, senza sostituzioni a mano. Puoi aggiungere nello stesso file gli altri server che usi — sono conti separati, e la pagina dice quale spesa passa dal tetto di wizzadd.ai e quale no.",
      },
      {
        titolo: "Verifica il collegamento",
        testo:
          "Un pulsante valida il token con lo stesso codice del server e chiede l'elenco degli strumenti come farebbe Claude. Se torna un numero, il collegamento funziona.",
      },
      {
        titolo: "Parti dalla domanda giusta",
        testo:
          "La prima chiamata da fare è quella che restituisce il quadro operativo: cosa sta costando soldi adesso, in ordine di gravità. Da lì si scende nei numeri o si comanda una generazione.",
      },
    ],
    verifica:
      "La colonna «usata» nella tabella delle chiavi passa da zero. Una chiave a zero usi dopo aver collegato Claude significa che Claude non è stato riavviato, o che sta leggendo un altro file di configurazione.",
    intoppi: [
      {
        sintomo: "Claude non vede gli strumenti",
        causa: "Va riavviato dopo aver salvato la configurazione: l'elenco viene letto all'avvio.",
      },
      {
        sintomo: "Gli strumenti di scrittura non compaiono",
        causa: "La chiave è in sola lettura. È voluto: l'ambito non si aggira, si genera una chiave diversa.",
      },
    ],
    piano: "Add-on Agenti AI",
  },
];

export const guidaBySlug = (slug: string) => GUIDE.find((g) => g.slug === slug) ?? null;
