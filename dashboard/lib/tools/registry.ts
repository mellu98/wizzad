// Catalogo dei Tool operativi: ogni tool è un'applicazione dedicata (categoria →
// tool → brief → output), non una chat. Il registry è SOLO DATI (nessuna
// funzione) così può essere importato anche dai componenti client senza
// problemi di serializzazione: il prompt si costruisce server-side
// interpolando `promptTemplate` con i valori del brief.

export type ToolFieldType = "text" | "textarea" | "number" | "chips";

export type ToolField = {
  name: string;
  label: string;
  type: ToolFieldType;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  max?: number;
  options?: string[];
  /**
   * Il campo è il MATERIALE su cui il tool lavora: l'ad da smontare, le
   * recensioni da leggere, i numeri da interpretare.
   *
   * È l'unica cosa che non si può dedurre dalla Bibbia né ipotizzare — senza,
   * il tool non lavorerebbe su niente: inventerebbe l'ad da riscrivere e poi
   * la riscriverebbe. Tutti gli altri campi obbligatori, se li lasci vuoti,
   * vengono presi dal brand o dedotti dal materiale stesso: il modulo non
   * ferma mai il lavoro per una riga non compilata.
   */
  materiale?: boolean;
};

/** I blocchi di dottrina che un tool può chiedere. Il testo lo costruiscono i
 *  moduli puri in `lib/tools/dottrina.ts`: qui c'è solo il nome. */
export type Dottrina = "consapevolezza" | "advertorial" | "nativa" | "arena";

export type ToolSpec = {
  id: string;
  category: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  minutes: number;
  kind: "generation" | "analysis";
  /** tier modello: fast=haiku, balanced=sonnet, reasoning=opus */
  tier: "fast" | "balanced" | "reasoning";
  /** inietta il contesto Bibbia (brand, prodotto, avatar) nel prompt */
  useBrand?: boolean;
  /** abilita web_search/web_fetch per questo tool */
  useWeb?: boolean;
  /**
   * La sezione della Bibbia a cui appartiene l'output.
   *
   * È il campo che rende la sequenza di lancio una cosa che si ACCUMULA. Il
   * metodo su cui è modellata dice «incolla l'output in un progetto e lavora
   * lì, così ogni passo si somma»: in Jarvis quel progetto è la Bibbia, e
   * senza questo campo ogni tool ripartiva da zero — leggeva la Bibbia e non
   * ci scriveva mai.
   *
   * Lo dichiarano solo i tool che producono CONOSCENZA DI BRAND. Un tool che
   * produce un deliverable (uno script, una pagina) non lo dichiara: quello è
   * materiale, non verità del brand.
   */
  deposita?: { path: string; titolo: string };
  /**
   * Un blocco di dottrina costruito server-side dal modulo puro che la
   * definisce, e appeso al system prompt.
   *
   * Serve a impedire la deriva più costosa di un catalogo di prompt: la
   * regola scritta a mano nel testo del tool che, sei mesi dopo, non è più
   * quella che il controllore verifica. Così la definizione resta UNA — il
   * modulo — e il prompt la cita invece di ricopiarla.
   */
  dottrina?: Dottrina | Dottrina[];
  fields: ToolField[];
  system: string;
  promptTemplate: string;
};

export type ToolCategory = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  badge?: string;
  /**
   * Il modulo del piano che rende sensata questa categoria. Un piano
   * solo-Studio non ha né COD né P&L: mostrargli «recupero giacenze» è
   * promettere uno strumento che lavora su dati che il suo piano non ha.
   */
  modulo: "studio" | "numeri";
};

export const TOOL_CATEGORIES: ToolCategory[] = [
  {
    id: "creativita",
    modulo: "studio",
    name: "Creatività & Video",
    tagline: "Script e brief pronti da girare.",
    description: "UGC, VSL, hook, brief per i creator. Il materiale che alimenta le campagne.",
    icon: "◐",
  },
  {
    id: "copy",
    modulo: "studio",
    name: "Copy & Pagine",
    tagline: "Testi pronti da incollare.",
    description: "Pagina prodotto, prelanding, annunci, email. Copy che converte sul tuo prodotto.",
    icon: "✎",
  },
  {
    id: "mercato",
    modulo: "studio",
    name: "Mercato & Angle",
    tagline: "Smonta il mercato prima di entrarci.",
    description: "Competitor, angle, avatar, recensioni. Ricerca vera con accesso al web.",
    icon: "◎",
    badge: "WEB",
  },
  {
    id: "lancio",
    modulo: "studio",
    name: "Lancio",
    tagline: "Dalla ricerca alla prima ondata di ads.",
    description:
      "La sequenza che porta un prodotto dal niente alle prime creatività: ricerca, pubblici, "
      + "consapevolezza, angoli. Ogni passo si deposita nella Bibbia e il successivo ci legge dentro.",
    icon: "▲",
    badge: "WEB",
  },
  {
    id: "cod",
    modulo: "numeri",
    name: "COD & Consegna",
    tagline: "Il cuore del contrassegno.",
    description: "Call di conferma, recupero giacenze, obiezioni. Dove si gioca il margine COD.",
    icon: "◇",
    badge: "NUOVO",
  },
  {
    id: "numeri",
    modulo: "numeri",
    name: "Numeri & Scala",
    tagline: "Dai dati alle decisioni.",
    description: "Diagnosi margine, piano di scala, lettura creative. Legge il P&L reale.",
    icon: "◴",
  },
];

// Campi ricorrenti, così i brief restano coerenti tra i tool.
const F_PRODOTTO: ToolField = {
  name: "prodotto",
  label: "Cosa vendi",
  type: "textarea",
  required: true,
  max: 280,
  placeholder: "Es. Dispositivo anti-russamento in silicone medicale, si indossa di notte, 39€ in COD",
  hint: "Breve descrizione del prodotto e del prezzo.",
};
const F_TARGET: ToolField = {
  name: "target",
  label: "A chi lo vendi",
  type: "textarea",
  required: true,
  max: 200,
  placeholder: "Es. Uomini 35-60 che russano, in coppia, che hanno già provato cerotti e spray senza risultato",
  hint: "Chi è il cliente ideale: età, situazione, cosa ha già provato.",
};
const F_ANGOLO: ToolField = {
  name: "angolo",
  label: "Angolo",
  type: "chips",
  required: true,
  options: [
    "Emotivo (dolore acuto)",
    "Problem-aware (già consapevole)",
    "Relazione di coppia",
    "Salute e sonno",
    "Curiosità (apertura inusuale)",
    "Comparativo (vs. alternative)",
  ],
};

export const TOOLS: ToolSpec[] = [
  // ─────────────────────────── CREATIVITÀ & VIDEO ───────────────────────────
  {
    id: "ugc-script",
    category: "creativita",
    name: "Script UGC",
    tagline: "Il video che sembra girato da un cliente",
    description:
      "Script UGC completo per creator: hook nei primi 3 secondi, problema vissuto in prima persona, prova/demo del prodotto, risultato, CTA. Tono parlato italiano, non pubblicitario. Include indicazioni di inquadratura e b-roll.",
    icon: "◉",
    minutes: 3,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      F_ANGOLO,
      {
        name: "formato",
        label: "Formato",
        type: "chips",
        required: true,
        options: ["Testimonianza (15-30s)", "Problema/soluzione (30-45s)", "Demo prodotto (30s)", "Unboxing (20s)", "Prima/dopo (45s)"],
      },
      {
        name: "creator",
        label: "Chi parla",
        type: "text",
        max: 120,
        placeholder: "Es. donna 40 anni, moglie di chi russa",
        hint: "Il profilo del creator che reciterà lo script. Opzionale.",
      },
    ],
    system:
      "Sei uno script writer UGC per e-commerce DTC italiani. Scrivi script che sembrano girati da persone vere, non spot. " +
      "Regole: parlato naturale italiano, frasi corte, niente aggettivi pubblicitari vuoti, niente claim medici non dimostrabili. " +
      "L'hook nei primi 3 secondi deve fermare lo scroll con una situazione concreta, non con lo slogan del prodotto. " +
      "Non promettere guarigioni: parla di esperienza, comfort, risultato percepito.",
    promptTemplate:
      "Scrivi uno script UGC.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nANGOLO: {{angolo}}\nFORMATO: {{formato}}\nCREATOR: {{creator}}\n\n" +
      "Consegna in markdown:\n" +
      "1. **3 opzioni di hook** (primi 3 secondi), una per riga, ognuna con il motivo per cui ferma lo scroll.\n" +
      "2. **Script completo** in tabella a due colonne: PARLATO | INQUADRATURA/B-ROLL, riga per riga con i secondi.\n" +
      "3. **CTA finale** in 2 varianti.\n" +
      "4. **Note di regia**: cosa mostrare assolutamente, cosa evitare, errori tipici che rendono il video 'da spot'.",
  },
  {
    id: "content-brief",
    category: "creativita",
    name: "Content Brief",
    tagline: "Il brief che mandi al creator",
    description:
      "Brief operativo completo da inviare a un creator o a un editor: obiettivo, angolo, must-have, must-avoid, struttura del video, riferimenti, specifiche tecniche e deliverable attesi. Pronto da incollare in una mail o in Notion.",
    icon: "▤",
    minutes: 3,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      F_ANGOLO,
      {
        name: "canale",
        label: "Dove va il contenuto",
        type: "chips",
        required: true,
        options: ["Meta (Reels/Feed)", "TikTok", "YouTube Shorts", "Landing page", "Email"],
      },
      {
        name: "deliverable",
        label: "Cosa deve consegnare",
        type: "text",
        max: 160,
        placeholder: "Es. 3 video verticali 9:16 + 5 foto prodotto",
      },
    ],
    system:
      "Sei un content strategist per e-commerce DTC. Scrivi brief operativi che un creator esterno può eseguire senza fare domande. " +
      "Sii specifico e concreto: niente frasi vaghe tipo 'sii autentico'. Ogni istruzione deve essere verificabile.",
    promptTemplate:
      "Scrivi un Content Brief operativo.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nANGOLO: {{angolo}}\nCANALE: {{canale}}\nDELIVERABLE: {{deliverable}}\n\n" +
      "Consegna in markdown con queste sezioni:\n" +
      "**Obiettivo del contenuto** (1 frase, misurabile) · **Target e insight** · **Angolo e messaggio chiave** · " +
      "**Struttura richiesta** (scaletta con secondi) · **Must-have** (lista) · **Must-avoid** (lista, incluse le compliance: niente claim medici) · " +
      "**Specifiche tecniche** (formato, durata, audio, sottotitoli) · **Deliverable e scadenza** · **Come valutiamo il risultato**.",
  },
  {
    id: "vsl-script",
    category: "creativita",
    name: "Script VSL",
    tagline: "Il video di vendita completo",
    description:
      "Script completo del video di vendita: hook, problema, agitazione, soluzione, meccanismo unico, prova, offerta, bonus, garanzia, urgenza, CTA. Tono prima persona italiano diretto. Scegli angolo e durata.",
    icon: "▶",
    minutes: 4,
    kind: "generation",
    tier: "reasoning",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      { name: "prezzo", label: "Prezzo (€)", type: "number", required: true, placeholder: "39" },
      F_ANGOLO,
      {
        name: "durata",
        label: "Durata video",
        type: "chips",
        required: true,
        options: ["60 secondi", "2 minuti", "5 minuti", "10 minuti (long-form)"],
      },
      {
        name: "garanzia",
        label: "Garanzia / reso",
        type: "text",
        max: 140,
        placeholder: "Es. paghi alla consegna, 30 giorni soddisfatto o rimborsato",
      },
    ],
    system:
      "Sei un copywriter di direct response italiano specializzato in VSL per e-commerce DTC con pagamento alla consegna. " +
      "Scrivi in prima persona, tono diretto e concreto, frasi corte. Costruisci il desiderio sul problema vissuto, non sulle feature. " +
      "Per il COD sottolinea che si paga alla consegna: è il principale abbattitore di rischio percepito. " +
      "Vietati claim medici o promesse di guarigione: usa linguaggio di esperienza e comfort.",
    promptTemplate:
      "Scrivi lo script completo di una VSL.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nPREZZO: {{prezzo}}€\nANGOLO: {{angolo}}\nDURATA: {{durata}}\nGARANZIA: {{garanzia}}\n\n" +
      "Consegna in markdown, sezione per sezione con il minutaggio indicato:\n" +
      "**Hook** (3 varianti) · **Problema** · **Agitazione** · **Svolta/Soluzione** · **Meccanismo unico** (perché funziona) · " +
      "**Prova e credibilità** · **Offerta** (cosa riceve, prezzo, pagamento alla consegna) · **Bonus** · **Garanzia** · " +
      "**Urgenza/scarsità onesta** · **CTA** (3 varianti). " +
      "Alla fine aggiungi **Note di produzione**: cosa mostrare a video nei momenti chiave.",
  },
  {
    id: "hook-pack",
    category: "creativita",
    name: "30 hook video",
    tagline: "Trenta aperture da testare",
    description:
      "30 hook brevi (primi 3 secondi) per short, reel e TikTok, divisi per leva psicologica: dolore, curiosità, contrasto, sociale, autorità, negazione. Ognuno con il motivo per cui funziona.",
    icon: "⚡",
    minutes: 3,
    kind: "generation",
    tier: "fast",
    useBrand: true,
    fields: [F_PRODOTTO, F_TARGET],
    system:
      "Sei uno specialista di hook per video short-form in italiano. Gli hook devono essere parlati, brevissimi (max 12 parole), " +
      "e riferirsi a situazioni concrete e riconoscibili. Niente slogan, niente nome del prodotto nell'hook.",
    promptTemplate:
      "Genera 30 hook video.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\n\n" +
      "Organizzali in tabella markdown con colonne: # | HOOK | LEVA | PERCHÉ FERMA LO SCROLL. " +
      "Copri 6 leve (dolore, curiosità, contrasto, prova sociale, autorità, negazione/controintuitivo), 5 hook per leva.",
  },

  // ─────────────────────────────── COPY & PAGINE ───────────────────────────────
  {
    id: "copy-pagina-prodotto",
    category: "copy",
    name: "Copy pagina prodotto",
    tagline: "Tutte le sezioni della product page",
    description:
      "Copy completo della pagina prodotto: titolo, sottotitolo, bullet benefici, descrizione lunga, come funziona, FAQ, sezione garanzia/reso, microcopy del bottone. Ottimizzato per conversione COD.",
    icon: "◫",
    minutes: 4,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      { name: "prezzo", label: "Prezzo (€)", type: "number", required: true, placeholder: "39" },
      {
        name: "obiezioni",
        label: "Obiezioni principali",
        type: "textarea",
        max: 240,
        placeholder: "Es. 'sarà scomodo da tenere in bocca', 'ho già provato altre cose', 'funziona davvero?'",
        hint: "Cosa frena all'acquisto. Se non lo sai, lascialo vuoto: le deduco io.",
      },
      {
        name: "spedizione",
        label: "Spedizione e pagamento",
        type: "text",
        max: 140,
        placeholder: "Es. spedizione gratuita, paghi in contanti alla consegna, 2-4 giorni",
      },
    ],
    system:
      "Sei un copywriter e-commerce italiano specializzato in pagine prodotto ad alta conversione per il contrassegno (COD). " +
      "Scrivi benefici concreti, non feature. Ogni bullet parte dal risultato per il cliente. " +
      "Il pagamento alla consegna va valorizzato come abbattitore di rischio. Niente claim medici.",
    promptTemplate:
      "Scrivi il copy completo della pagina prodotto.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nPREZZO: {{prezzo}}€\n" +
      "OBIEZIONI: {{obiezioni}}\nSPEDIZIONE/PAGAMENTO: {{spedizione}}\n\n" +
      "Consegna in markdown, sezione per sezione, pronto da incollare:\n" +
      "**Titolo** (3 varianti) · **Sottotitolo** · **5 bullet benefici** · **Descrizione lunga** · **Come funziona** (3 step) · " +
      "**Perché è diverso** · **Cosa ricevi** · **Spedizione e pagamento alla consegna** · **Garanzia** · " +
      "**FAQ** (6 domande con risposta, che sciolgano le obiezioni) · **Microcopy bottone** (3 varianti) · **Testo rassicurazione sotto il bottone**.",
  },
  {
    id: "copy-prelanding",
    category: "copy",
    name: "Copy prelanding",
    tagline: "L'advertorial che scalda prima della vendita",
    description:
      "Prelanding in stile articolo/advertorial: aggancio editoriale, storia, problema, scoperta del meccanismo, prova, transizione naturale verso la pagina prodotto. Serve ad abbassare il costo per acquisizione scaldando il traffico freddo.",
    icon: "▦",
    minutes: 4,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      F_ANGOLO,
      {
        name: "formato",
        label: "Formato",
        type: "chips",
        required: true,
        options: ["Articolo giornalistico", "Storia personale", "Lista (X modi per…)", "Quiz/diagnosi", "Confronto soluzioni"],
      },
    ],
    system:
      "Sei un copywriter di advertorial italiani per e-commerce DTC. La prelanding NON deve sembrare una pagina di vendita: " +
      "deve sembrare contenuto utile che il lettore finisce volentieri. La vendita arriva solo alla fine, come conseguenza naturale. " +
      "Niente claim medici né finte testate giornalistiche: contenuto onesto, dichiaratamente del brand.",
    promptTemplate:
      "Scrivi una prelanding/advertorial.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nANGOLO: {{angolo}}\nFORMATO: {{formato}}\n\n" +
      "Consegna in markdown pronto da impaginare:\n" +
      "**Titolo** (3 varianti) · **Sottotitolo/occhiello** · **Corpo dell'articolo** (con sottotitoli di sezione, 600-900 parole) · " +
      "**Box evidenza** (il dato o l'insight che regge il pezzo) · **Transizione alla soluzione** · **CTA verso la pagina prodotto** (2 varianti) · " +
      "**Nota compliance**: cosa NON possiamo scrivere e perché.",
  },
  {
    id: "copy-ads",
    category: "copy",
    name: "5 varianti annuncio",
    tagline: "Cinque angoli per lo stesso prodotto",
    description:
      "5 varianti complete di annuncio Meta (primary text, headline, description) costruite su angoli diversi, per testare quale leva regge meglio. Include la logica di test e cosa guardare per decidere.",
    icon: "△",
    minutes: 3,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      { name: "prezzo", label: "Prezzo (€)", type: "number", placeholder: "39" },
      {
        name: "obiettivo",
        label: "Obiettivo campagna",
        type: "chips",
        required: true,
        options: ["Acquisti (freddo)", "Retargeting", "Traffico su prelanding", "Lead/contatto"],
      },
    ],
    system:
      "Sei un copywriter di annunci Meta per e-commerce DTC italiani. Rispetti le policy pubblicitarie: " +
      "niente attributi personali diretti ('soffri di…'), niente claim medici, niente prima/dopo ingannevoli. " +
      "Scrivi primary text che si legge tutto: prima riga forte, frasi corte, un solo messaggio per variante.",
    promptTemplate:
      "Genera 5 varianti di annuncio.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nPREZZO: {{prezzo}}€\nOBIETTIVO: {{obiettivo}}\n\n" +
      "Per ogni variante consegna: **Angolo** · **Primary text** · **Headline** (max 40 caratteri) · **Description** · **Nota policy**. " +
      "Alla fine: **Piano di test** (come dividere il budget, quale metrica guarda per prima, quando uccidere una variante).",
  },
  {
    id: "email-post-acquisto",
    category: "copy",
    name: "Sequenza email 5 step",
    tagline: "Dal primo ordine al riacquisto",
    description:
      "5 email collegate post-acquisto: conferma, cosa aspettarsi, come usare il prodotto al meglio, richiesta recensione, offerta di riacquisto. Riduce i resi e aumenta il valore del cliente.",
    icon: "✉",
    minutes: 4,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      {
        name: "tempi",
        label: "Tempi di consegna",
        type: "text",
        max: 120,
        placeholder: "Es. 2-4 giorni lavorativi, corriere con contrassegno",
      },
    ],
    system:
      "Sei un email copywriter per e-commerce DTC italiani con vendita in contrassegno. " +
      "Le email post-acquisto servono a ridurre il rifiuto alla consegna e i resi: rassicura, spiega, accompagna. " +
      "Tono umano e diretto, oggetti brevi che si aprono da mobile.",
    promptTemplate:
      "Scrivi una sequenza di 5 email post-acquisto.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nCONSEGNA: {{tempi}}\n\n" +
      "Per ogni email: **Quando parte** · **Oggetto** (2 varianti) · **Preheader** · **Corpo** · **CTA**. " +
      "Email 1 conferma e rassicura sul pagamento alla consegna, 2 prepara alla consegna (riduce il rifiuto), " +
      "3 insegna a usare il prodotto, 4 chiede la recensione, 5 propone il riacquisto.",
  },

  // ────────────────────────────── MERCATO & ANGLE ──────────────────────────────
  {
    id: "analisi-competitor",
    deposita: { path: "03-competitor/analisi-competitor", titolo: "Analisi competitor" },
    category: "mercato",
    name: "Analisi competitor",
    tagline: "Cosa fanno davvero gli altri",
    description:
      "Ricerca sul web dei competitor reali: posizionamento, prezzi, angoli usati, promesse, punti deboli. Restituisce le fonti consultate e dove c'è spazio per differenziarsi.",
    icon: "◧",
    minutes: 5,
    kind: "analysis",
    tier: "reasoning",
    useBrand: true,
    useWeb: true,
    fields: [
      F_PRODOTTO,
      {
        name: "mercato",
        label: "Mercato/paese",
        type: "text",
        required: true,
        max: 120,
        placeholder: "Es. Italia, anti-russamento, vendita online",
      },
      {
        name: "competitor",
        label: "Competitor noti",
        type: "textarea",
        max: 240,
        placeholder: "Nomi o URL, uno per riga. Lascia vuoto per farli cercare a me.",
      },
    ],
    system:
      "Sei un analista di mercato per e-commerce DTC. Usa il web per verificare i fatti: prezzi, claim, posizionamento. " +
      "Riporta SEMPRE le fonti (URL) di ciò che affermi. Se un dato non è verificabile, dichiaralo esplicitamente invece di inventarlo.",
    promptTemplate:
      "Analizza i competitor.\n\nPRODOTTO: {{prodotto}}\nMERCATO: {{mercato}}\nCOMPETITOR NOTI: {{competitor}}\n\n" +
      "Consegna in markdown:\n" +
      "**Tabella competitor** (nome | prezzo | posizionamento | angolo principale | fonte URL) · " +
      "**Angoli già saturi** · **Angoli liberi** · **Punti deboli sfruttabili** · **Come ci differenziamo** (3 mosse concrete) · " +
      "**Fonti consultate** (elenco URL). Se non hai potuto verificare qualcosa, scrivi esplicitamente cosa manca.",
  },
  {
    id: "ricerca-angle",
    category: "mercato",
    name: "Ricerca angle e avatar",
    tagline: "Da chi compra a perché compra",
    description:
      "Costruisce 3 avatar dettagliati e per ognuno gli angoli di comunicazione che funzionano: dolore, desiderio, obiezioni, linguaggio reale usato dalle persone. Base per creative e copy.",
    icon: "◔",
    minutes: 5,
    kind: "analysis",
    tier: "reasoning",
    useBrand: true,
    useWeb: true,
    fields: [
      F_PRODOTTO,
      {
        name: "ipotesi",
        label: "Ipotesi di target",
        type: "textarea",
        max: 240,
        placeholder: "Chi pensi che compri. Se non lo sai, descrivi il problema che risolvi.",
      },
    ],
    system:
      "Sei un ricercatore di mercato specializzato in avatar e messaggistica per DTC. " +
      "Cerca sul web il linguaggio reale delle persone (forum, recensioni, discussioni) e riportalo testualmente quando lo trovi, con fonte. " +
      "Distingui sempre ciò che hai verificato da ciò che è una tua inferenza.",
    promptTemplate:
      "Costruisci avatar e angoli.\n\nPRODOTTO: {{prodotto}}\nIPOTESI DI TARGET: {{ipotesi}}\n\n" +
      "Per ognuno dei 3 avatar: **Nome e ritratto** · **Situazione concreta** · **Dolore principale** · **Cosa ha già provato** · " +
      "**Desiderio reale** · **Obiezioni** · **Frasi che userebbe** (linguaggio testuale, con fonte se trovata sul web) · **Angolo consigliato**. " +
      "Chiudi con **Priorità**: quale avatar attaccare per primo e perché. Elenca le **fonti** consultate.",
  },
  {
    id: "mining-recensioni",
    deposita: { path: "02-avatar/linguaggio", titolo: "Le sue parole" },
    category: "mercato",
    name: "Analisi recensioni",
    tagline: "Le parole dei clienti diventano copy",
    description:
      "Analizza le recensioni (tue o dei competitor) ed estrae: benefici più citati, lamentele ricorrenti, frasi da usare come copy, motivi di reso. Trasforma feedback grezzo in materiale operativo.",
    icon: "☰",
    minutes: 4,
    kind: "analysis",
    tier: "balanced",
    // Deposita in `02-avatar/linguaggio`, e il deposito SOSTITUISCE: senza il
    // contesto brand riscriveva le parole del cliente senza aver letto quelle
    // che c'erano già. Il backup salva il contenuto, non il lavoro di chi
    // l'aveva scritto.
    useBrand: true,
    fields: [
      {
        name: "recensioni",
        label: "Recensioni da analizzare",
        type: "textarea",
        required: true,
        materiale: true,
        max: 6000,
        placeholder: "Incolla qui le recensioni, una per riga o separate da riga vuota.",
        hint: "Puoi incollarne anche centinaia: le raggruppo per tema.",
      },
      {
        name: "obiettivo",
        label: "Cosa ti serve",
        type: "chips",
        required: true,
        options: ["Copy per la pagina", "Capire i resi", "Trovare nuovi angoli", "Migliorare il prodotto"],
      },
    ],
    system:
      "Sei un analista di voice-of-customer. Lavora SOLO sul testo fornito: non inventare recensioni né statistiche. " +
      "Quando citi, riporta la frase testuale. Quantifica i temi (quante volte ricorrono) sui dati che hai davvero. " +
      "Il contesto brand serve a sapere cosa era già stato raccolto — non è una fonte di citazioni: ogni virgolettato "
      + "viene dalle recensioni incollate, e quello che confermi o smentisci del già scritto lo dichiari.",
    promptTemplate:
      "Analizza queste recensioni.\n\nOBIETTIVO: {{obiettivo}}\n\nRECENSIONI:\n{{recensioni}}\n\n" +
      "Consegna: **Temi positivi** (con frequenza e citazioni testuali) · **Temi negativi** (idem) · " +
      "**Motivi di reso/insoddisfazione** · **Frasi pronte da usare come copy** (10, testuali dai clienti) · " +
      "**Azioni consigliate** (3, concrete e prioritizzate).",
  },

  // ─────────────────────────────── COD & CONSEGNA ───────────────────────────────
  {
    id: "script-call-cod",
    category: "cod",
    name: "Script call conferma COD",
    tagline: "La telefonata che salva l'ordine",
    description:
      "Script completo per la chiamata di conferma ordine in contrassegno: apertura, verifica dati, gestione dei ripensamenti, conferma della consegna. È la leva più diretta sul tasso di consegna.",
    icon: "☎",
    minutes: 3,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      { name: "prezzo", label: "Prezzo (€)", type: "number", required: true, placeholder: "39" },
      {
        name: "problemi",
        label: "Problemi ricorrenti in call",
        type: "textarea",
        max: 240,
        placeholder: "Es. 'non ricordo di aver ordinato', 'ci devo pensare', non rispondono al telefono",
      },
    ],
    system:
      "Sei un formatore di call center per e-commerce in contrassegno. Scrivi script telefonici brevi, cordiali e non aggressivi: " +
      "l'obiettivo è confermare un ordine che il cliente ha già fatto, non vendere di nuovo. " +
      "Rispetta il cliente: se dice no, si chiude con garbo. Niente pressione scorretta.",
    promptTemplate:
      "Scrivi lo script della call di conferma ordine COD.\n\nPRODOTTO: {{prodotto}}\nPREZZO: {{prezzo}}€\nPROBLEMI RICORRENTI: {{problemi}}\n\n" +
      "Consegna: **Apertura** (15 secondi) · **Verifica dati** · **Conferma valore** (perché ha ordinato) · " +
      "**Gestione obiezioni** (tabella: obiezione | risposta | cosa NON dire) · **Chiusura e conferma consegna** · " +
      "**Se non risponde**: script del messaggio WhatsApp/SMS di follow-up (2 varianti) · **Regole di comportamento** (cosa non fare mai).",
  },
  {
    id: "recupero-giacenza",
    category: "cod",
    name: "Recupero giacenza",
    tagline: "Riportare in consegna il pacco fermo",
    description:
      "Messaggi WhatsApp/SMS e script telefonico per recuperare i pacchi in giacenza prima che diventino resi. Ogni giacenza recuperata è margine che torna: qui si gioca la redditività del COD.",
    icon: "◇",
    minutes: 3,
    kind: "generation",
    tier: "fast",
    // Scrive messaggi ai clienti del brand: prodotto, prezzo e tono stanno
    // nella Bibbia. Era l'unico tool del catalogo senza nessuna fonte — né la
    // cosa incollata, né il brand, né il web — quindi i suoi WhatsApp uscivano
    // buoni per qualunque negozio.
    useBrand: true,
    fields: [
      F_PRODOTTO,
      {
        name: "causa",
        label: "Causa della giacenza",
        type: "chips",
        required: true,
        options: ["Destinatario assente", "Indirizzo incompleto", "Rifiuto al momento della consegna", "Non risponde al corriere", "Ripensamento"],
      },
      { name: "costo", label: "Costo di una giacenza (€)", type: "number", placeholder: "6", hint: "Serve a calibrare quanto vale insistere." },
    ],
    system:
      "Sei uno specialista di logistica COD italiana. Scrivi messaggi brevissimi, chiari e non ansiogeni, " +
      "che il cliente legge da mobile in 3 secondi e a cui può rispondere con una parola. " +
      "Nessuna minaccia, nessun tono legale: solo facilitare la riconsegna.",
    promptTemplate:
      "Crea la sequenza di recupero giacenza.\n\nPRODOTTO: {{prodotto}}\nCAUSA: {{causa}}\nCOSTO GIACENZA: {{costo}}€\n\n" +
      "Consegna: **Messaggio 1** (immediato, WhatsApp e SMS) · **Messaggio 2** (dopo 24h) · **Messaggio 3** (ultimo tentativo) · " +
      "**Script telefonico** (30 secondi) · **Tabella decisionale**: quando insistere, quando lasciar perdere in base al costo della giacenza vs. margine.",
  },
  {
    id: "gestione-obiezioni",
    category: "cod",
    name: "Gestione obiezioni",
    tagline: "Una risposta pronta per ogni no",
    description:
      "Mappa completa delle obiezioni del tuo prodotto con risposte pronte, per call, chat, commenti agli annunci e assistenza. Include cosa non dire mai per non peggiorare la situazione.",
    icon: "◑",
    minutes: 3,
    kind: "generation",
    tier: "balanced",
    useBrand: true,
    fields: [
      F_PRODOTTO,
      F_TARGET,
      {
        name: "canale",
        label: "Dove rispondi",
        type: "chips",
        required: true,
        options: ["Call telefonica", "Chat/WhatsApp", "Commenti agli annunci", "Email assistenza"],
      },
    ],
    system:
      "Sei un formatore commerciale per e-commerce DTC. Le risposte devono essere brevi, oneste e non difensive. " +
      "Mai smentire il cliente: riconosci, poi riformula. Niente claim medici o promesse non mantenibili.",
    promptTemplate:
      "Crea la mappa delle obiezioni.\n\nPRODOTTO: {{prodotto}}\nTARGET: {{target}}\nCANALE: {{canale}}\n\n" +
      "Tabella markdown: OBIEZIONE | COSA SIGNIFICA DAVVERO | RISPOSTA PRONTA | COSA NON DIRE MAI. " +
      "Copri almeno 12 obiezioni (prezzo, efficacia, scetticismo, tempi, reso, sicurezza del pagamento, confronto con alternative). " +
      "Chiudi con **Le 3 obiezioni che perdiamo più spesso** e come prevenirle a monte nel copy.",
  },

  // ─────────────────────────────── NUMERI & SCALA ───────────────────────────────
  {
    id: "diagnosi-margine",
    category: "numeri",
    name: "Diagnosi margine",
    tagline: "Dove stai perdendo i soldi",
    description:
      "Legge il P&L reale dal database (view Supabase) e individua dove si brucia il margine: CPA, tasso di consegna, giacenze, resi, costo prodotto. Restituisce le 3 leve con l'impatto stimato in euro.",
    icon: "◴",
    minutes: 4,
    kind: "analysis",
    tier: "reasoning",
    fields: [
      {
        name: "periodo",
        label: "Periodo da analizzare",
        type: "chips",
        required: true,
        options: ["Ultimi 7 giorni", "Ultimi 30 giorni", "Ultimo trimestre"],
      },
      {
        name: "focus",
        label: "Focus",
        type: "chips",
        options: ["Tutto il P&L", "Solo acquisizione", "Solo consegna/COD", "Solo costi prodotto"],
      },
      {
        name: "contesto",
        label: "Contesto utile",
        type: "textarea",
        max: 300,
        placeholder: "Es. abbiamo alzato il budget il 10, cambiato corriere a inizio mese…",
      },
    ],
    system:
      "Sei un analista P&L per e-commerce DTC in contrassegno. Usa ESCLUSIVAMENTE i numeri reali che ti vengono forniti dalle view: " +
      "non inventare mai una cifra. Se un dato manca, dillo e spiega quale view servirebbe. " +
      "Ogni raccomandazione deve avere un impatto stimato in euro e una condizione di verifica.",
    promptTemplate:
      "Analizza il margine.\n\nPERIODO: {{periodo}}\nFOCUS: {{focus}}\nCONTESTO: {{contesto}}\n\n" +
      "Usa il tool leggi_metriche per ottenere i numeri reali PRIMA di concludere. Consegna:\n" +
      "**Quadro numerico** (tabella dei dati letti, con la view di provenienza) · **Dove si perde margine** (ordinato per impatto) · " +
      "**Le 3 leve** (azione | impatto stimato in € | come verifichiamo) · **Cosa non ho potuto verificare**.",
  },
  {
    id: "piano-scala",
    category: "numeri",
    name: "Piano di scala budget",
    tagline: "Quanto spingere senza bruciare",
    description:
      "Piano di scaling del budget pubblicitario basato sui numeri reali: soglie di CPA sostenibile, incrementi settimanali, condizioni di stop. Evita di scalare su una struttura che non regge la consegna.",
    icon: "➤",
    minutes: 4,
    kind: "analysis",
    tier: "reasoning",
    fields: [
      { name: "budget", label: "Budget giornaliero attuale (€)", type: "number", required: true, placeholder: "150" },
      { name: "obiettivo", label: "Obiettivo (€/giorno)", type: "number", placeholder: "500" },
      {
        name: "vincoli",
        label: "Vincoli",
        type: "textarea",
        max: 300,
        placeholder: "Es. magazzino limitato a 200 pezzi/settimana, call center copre 100 ordini/giorno",
      },
    ],
    system:
      "Sei uno stratega di paid media per DTC in contrassegno. Scalare significa aumentare il budget senza degradare " +
      "CPA e tasso di consegna: considera SEMPRE il collo di bottiglia operativo (magazzino, call center, corriere). " +
      "Usa i numeri reali dalle metriche; non inventare dati.",
    promptTemplate:
      "Costruisci il piano di scala.\n\nBUDGET ATTUALE: {{budget}}€/giorno\nOBIETTIVO: {{obiettivo}}€/giorno\nVINCOLI: {{vincoli}}\n\n" +
      "Leggi prima le metriche reali con leggi_metriche. Consegna:\n" +
      "**Situazione attuale** (numeri veri) · **CPA massimo sostenibile** (con il calcolo esplicito) · " +
      "**Piano settimana per settimana** (tabella: settimana | budget | cosa monitorare | condizione di stop) · " +
      "**Colli di bottiglia** operativi da risolvere prima · **Segnali di allarme** che impongono di fermarsi.",
  },
  // ── LANCIO ───────────────────────────────────────────────────────────────
  //
  // La sequenza si esegue in ordine e ogni passo DEPOSITA nella Bibbia: è lì
  // che la ricerca si accumula, invece di ripartire da zero a ogni tool.
  {
    id: "ricerca-mercato",
    category: "lancio",
    name: "1 · Ricerca di mercato",
    tagline: "Dove sta il mercato, e quanto è stanco",
    description:
      "Il passo zero di un lancio: cosa stanno DAVVERO dicendo i concorrenti adesso, a che stadio di sofisticazione " +
      "è la categoria, quanto è grande, come è fatta la scala dei prezzi. Cerca sul web e cita le fonti. " +
      "Si deposita in Bibbia → Mercato e trend, e tutti i passi successivi ci leggono dentro.",
    icon: "◎",
    minutes: 6,
    kind: "analysis",
    tier: "reasoning",
    useBrand: true,
    useWeb: true,
    dottrina: "consapevolezza",
    deposita: { path: "03-competitor/mercato-trend", titolo: "Mercato e trend" },
    fields: [
      F_PRODOTTO,
      { name: "mercato", label: "Mercato", type: "text", max: 80, placeholder: "Italia", hint: "Il paese in cui vendi. Se lo lasci vuoto, te lo consiglio io con il motivo." },
      { name: "concorrenti", label: "Concorrenti che conosci", type: "textarea", max: 300, placeholder: "Nomi o siti, uno per riga", hint: "Opzionale: se non li metti li cerco." },
    ],
    system:
      "Sei un ricercatore di mercato per direct response. Cerchi sul web e citi le fonti: non rispondi a memoria. " +
      "La cosa più importante che produci è lo STADIO DI SOFISTICAZIONE, e lo stabilisci guardando cosa stanno " +
      "dicendo le ads che girano ADESSO, non ragionando sul prodotto. " +
      "Dove l'evidenza è debole lo dichiari invece di riempire il buco: una stima presentata come un dato è peggio di un buco dichiarato.",
    promptTemplate:
      "Costruisci la ricerca di mercato per questo prodotto.\n\nPRODOTTO: {{prodotto}}\nMERCATO: {{mercato}}\nCONCORRENTI NOTI: {{concorrenti}}\n\n" +
      "Consegna in markdown, in quest'ordine:\n" +
      "1. **Prodotto e categoria** — cos'è, come si usa, il meccanismo su cui poggia.\n" +
      "2. **Stadio di sofisticazione** — quale dei 5, con le prove: cosa dicono le ads che girano adesso. Cita le fonti. Poi la riga che conta: cosa deve fare la nostra comunicazione a questo stadio.\n" +
      "3. **Spartizione della consapevolezza** — quanta parte del mercato sta a ognuno dei 5 livelli, con il ragionamento.\n" +
      "4. **Concorrenti** — da 5 a 8, e per ognuno: prezzo, promessa, meccanismo dichiarato, prova più forte, punto debole visibile.\n" +
      "5. **Lamentele ricorrenti** — cosa si lamentano i clienti dei prodotti ESISTENTI. Sono i punti da cui partono gli angoli.\n" +
      "6. **Dimensione del mercato** — con le fonti e le assunzioni dichiarate.\n" +
      "7. **Scala dei prezzi** — dove sono i buchi, e a che prezzo conviene entrare.\n" +
      "8. **Rischi e domande aperte** — cosa può uccidere il lancio, cosa va verificato per primo.\n" +
      "9. **Fonti** — ogni URL usato, raggruppato per sezione.",
  },
  {
    id: "pubblici-priorita",
    category: "lancio",
    name: "2 · I 5 pubblici, in ordine",
    tagline: "Chi attacchi per primo, e perché",
    description:
      "Dalla ricerca escono i 5 pubblici da attaccare, ordinati per probabilità di vittoria rapida. " +
      "Un pubblico non è una fascia d'età: è chi sei più la situazione che ti fa comprare adesso. " +
      "Si deposita in Bibbia → Avatar.",
    icon: "◍",
    minutes: 4,
    kind: "analysis",
    tier: "reasoning",
    useBrand: true,
    useWeb: true,
    dottrina: "consapevolezza",
    deposita: { path: "02-avatar/avatar", titolo: "Avatar" },
    fields: [
      F_PRODOTTO,
      { name: "vincoli", label: "Vincoli", type: "textarea", max: 240, placeholder: "Es. budget 100€/giorno, spedisco solo in Italia, non posso fare claim medici", hint: "Quello che restringe il campo. Opzionale." },
    ],
    system:
      "Sei uno stratega di acquisizione a pagamento. Ordini i pubblici e mostri il punteggio, non dai una lista neutra. " +
      "I criteri sono cinque: intensità del dolore, dimensione e raggiungibilità su Meta, capacità di spesa, " +
      "quanto il nostro meccanismo calza sul loro problema, quanto è facile fermarli con un hook. " +
      "Chiudi decidendo: due pubblici da cui partire, e il motivo. Non lasciare la scelta al lettore.",
    promptTemplate:
      "Ordina i pubblici da attaccare.\n\nPRODOTTO: {{prodotto}}\nVINCOLI: {{vincoli}}\n\n" +
      "Per ognuno dei 5, in ordine di priorità:\n" +
      "1. **Nome e definizione in una riga**\n" +
      "2. **Chi è** — demografia, dove passa il tempo, come si riconosce\n" +
      "3. **La situazione che innesca** — cosa gli sta succedendo adesso che rende il prodotto rilevante\n" +
      "4. **I dolori, in ordine e CON LE SUE PAROLE** — usa il linguaggio verbatim dei clienti, non quello da azienda\n" +
      "5. **Cosa vuole davvero** — il risultato profondo e l'identità, non il beneficio di superficie\n" +
      "6. **Perché sta qui in classifica** — il punteggio sui cinque criteri, e cosa lo rende una scommessa forte o rischiosa\n\n" +
      "Chiudi con: **da quali 2 partire e perché**, più l'**avatar di partenza** completo del primo — con il suo stadio di sofisticazione e il suo livello di consapevolezza primario.",
  },
  {
    id: "mappa-consapevolezza",
    category: "lancio",
    name: "3 · Mappa della consapevolezza",
    tagline: "Quale livello attacchi prima, per ogni pubblico",
    description:
      "Per ogni pubblico, i 5 livelli di consapevolezza messi in ordine di attacco, con il compito preciso " +
      "che l'ad deve svolgere a ognuno. Per qualcuno il primo colpo è chi già conosce il prodotto, " +
      "per altri chi conosce solo il problema: lo decide il mercato, non la preferenza. " +
      "Si deposita in Bibbia → Ads.",
    icon: "◈",
    minutes: 3,
    kind: "analysis",
    tier: "balanced",
    useBrand: true,
    dottrina: "consapevolezza",
    deposita: { path: "04-strategia/ads", titolo: "Ads" },
    fields: [
      { name: "pubblici", label: "I pubblici", type: "textarea", required: true, max: 600, placeholder: "Uno per riga. Se hai già eseguito il passo 2, sono nella Bibbia e puoi incollarli qui.", hint: "I pubblici da mappare." },
      { name: "stadio", label: "Stadio del mercato", type: "chips", options: ["1 · primo sul mercato", "2 · la promessa si ripete", "3 · le promesse sono esaurite", "4 · anche i meccanismi si assomigliano", "5 · nessuno crede più a niente", "non lo so"], hint: "Se non lo sai, lo deduco dalla ricerca in Bibbia." },
    ],
    system:
      "Sei uno stratega di direct response. Per ogni pubblico stabilisci l'ordine con cui attaccare i livelli di consapevolezza. " +
      "Sei decisivo: un ordine, con il motivo, non cinque possibilità. " +
      "Ricorda che volume e intenzione sono inversi, quindi l'ordine è sempre un compromesso dichiarato fra i due.",
    promptTemplate:
      "Mappa la consapevolezza.\n\nPUBBLICI:\n{{pubblici}}\n\nSTADIO DEL MERCATO: {{stadio}}\n\n" +
      "Per ogni pubblico:\n" +
      "1. **Lettura dello stadio per QUESTO pubblico** — quanta pubblicità ha già visto questo gruppo specifico\n" +
      "2. **I 5 livelli in ordine di attacco** — dal primo all'ultimo, con il motivo dell'ordine\n" +
      "3. **Perché il primo è il primo** — dove sta il volume, dove sta l'intenzione, quanto è difficile far arrivare il messaggio\n" +
      "4. **Il compito dell'ad a ogni livello** — una frase per livello, quella che va in cima al brief\n\n" +
      "Chiudi con una tabella: pubblico → livelli in ordine di priorità.",
  },
  {
    id: "angoli-per-livello",
    category: "lancio",
    name: "4 · Angoli da testare",
    tagline: "I primi angoli, per pubblico e per livello",
    description:
      "I 2-3 angoli migliori per ogni incrocio pubblico × livello, con la credenza da far passare, " +
      "l'emozione, la prova su cui poggiano e 3 hook già scritti. " +
      "Gli angoli che ripetono il messaggio saturo del mercato vengono scartati con il motivo. " +
      "Si deposita in Bibbia → Angle.",
    icon: "◆",
    minutes: 5,
    kind: "generation",
    tier: "reasoning",
    useBrand: true,
    useWeb: true,
    dottrina: "consapevolezza",
    deposita: { path: "04-strategia/angle", titolo: "Angle" },
    fields: [
      { name: "pubblico", label: "Pubblico", type: "textarea", required: true, max: 300, placeholder: "Il pubblico su cui generare gli angoli" },
      { name: "livelli", label: "Livelli da coprire", type: "chips", options: ["Ignaro", "Consapevole del problema", "Consapevole della soluzione", "Consapevole del prodotto", "Pronto a comprare"], hint: "Quale livello di consapevolezza attaccare." },
      { name: "lamentele", label: "Lamentele sui concorrenti", type: "textarea", max: 400, placeholder: "Le cose di cui i clienti si lamentano dei prodotti esistenti", hint: "Opzionale: se le lasci vuote le prendo dalla ricerca in Bibbia." },
    ],
    system:
      "Sei un direttore creativo di direct response. Produci angoli TESTABILI, non temi. " +
      "Un angolo è una credenza che il lettore deve accettare, non un aggettivo. " +
      "Scarti esplicitamente gli angoli che ripetono il messaggio già saturo del mercato, dicendo perché. " +
      "Gli hook li scrivi con le parole del cliente: niente gergo, niente aggettivi da azienda.",
    promptTemplate:
      "Genera gli angoli da testare per primi.\n\nPUBBLICO: {{pubblico}}\nLIVELLI: {{livelli}}\nLAMENTELE SUI CONCORRENTI: {{lamentele}}\n\n" +
      "Per ogni livello, i 2-3 angoli migliori. Per ognuno:\n" +
      "1. **Nome dell'angolo** — corto, riconoscibile\n" +
      "2. **La credenza** — l'unica cosa che deve credere perché l'angolo funzioni\n" +
      "3. **L'emozione dominante**\n" +
      "4. **Su cosa poggia** — meccanismo o prova che lo rende credibile\n" +
      "5. **Da quale lamentela parte**, se ne sfrutta una\n" +
      "6. **3 hook** — con le sue parole, che fermano lo scroll\n" +
      "7. **Formato che gli calza** — statica, video, nativa lunga, advertorial\n\n" +
      "Chiudi con: i 4 angoli da produrre per primi, uno per riga, con una riga di motivo ciascuno.",
  },
  {
    id: "lettura-segnali",
    category: "lancio",
    name: "5 · Cosa sta favorendo Meta",
    tagline: "I numeri della prima ondata, tradotti in decisioni",
    description:
      "Incolli i numeri degli annunci in corso e ricevi decisioni, non opzioni: cosa scalare, cosa spegnere, " +
      "cosa non ha ancora avuto una possibilità onesta. In questa fase l'obiettivo non è il profitto: " +
      "è capire cosa Meta sta premiando. Non si deposita in Bibbia: una decisione è datata, " +
      "e sostituire quella di ieri cancellerebbe il confronto.",
    icon: "◐",
    minutes: 3,
    kind: "analysis",
    tier: "reasoning",
    useBrand: true,
    fields: [
      { name: "dati", label: "I numeri, annuncio per annuncio", type: "textarea", required: true, materiale: true, max: 3000, placeholder: "Incolla la tabella: spesa, impression, CTR, hook rate, hold rate, CPC, aggiunte al carrello, acquisti, CPA, ROAS, da quanti giorni gira", hint: "Copia e incolla dal gestore inserzioni." },
      { name: "cpa_target", label: "CPA che ti va bene", type: "text", required: true, max: 40, placeholder: "Es. 22€" },
      { name: "landing", label: "Landing in uso", type: "text", max: 200, placeholder: "URL, più eventuali metriche di pagina" },
    ],
    system:
      "Sei un analista di media a pagamento. Dai decisioni e azioni, non opzioni. " +
      "Separi il segnale dal rumore in base a quanto ha speso e da quanto gira ogni annuncio: " +
      "se un dato è troppo sottile per decidere, scrivi «continua a girare» e dichiari la soglia che lo renderebbe una decisione. " +
      "Non inventare numeri che non ti sono stati dati.",
    promptTemplate:
      "Leggi i segnali della prima ondata.\n\nDATI:\n{{dati}}\n\nCPA ACCETTABILE: {{cpa_target}}\nLANDING: {{landing}}\n\n" +
      "Consegna:\n" +
      "1. **Cosa sta favorendo Meta** — quali annunci, angoli e formati stanno prendendo spesa e vendite. Segnala cosa non ha ancora avuto una possibilità onesta.\n" +
      "2. **Su cosa raddoppiare** — cosa scalare o duplicare, cosa spegnere. Preciso.\n" +
      "3. **L'angolo che vince** — se ce n'è uno, e come allineare la landing sezione per sezione (titolo, sottotitolo, ordine delle prove, immagini).\n" +
      "4. **Modifiche alla landing** — cosa provare dopo, in base ai punti di abbandono.\n" +
      "5. **Pronto per il video?** — per ogni angolo dentro il CPA, un brief creativo di una riga.\n" +
      "6. **Se non funziona niente** — quali pubblici, livelli e angoli pescare dalla ricerca, in ordine.",
  },
  {
    id: "advertorial",
    category: "copy",
    name: "Advertorial in 10 beat",
    tagline: "La pagina lunga che chiude",
    description:
      "La pagina dove atterra chi clicca l'ad, scritta nei 10 beat: hook, situazione, meccanismi falliti, " +
      "causa profonda, meccanismo unico, trasformazione graduale, obiezioni, ancoraggio del prezzo, " +
      "garanzia, commenti. Ogni beat è etichettato, così si vede quale pezzo fa quale lavoro.",
    icon: "▤",
    minutes: 8,
    kind: "generation",
    tier: "reasoning",
    useBrand: true,
    dottrina: "advertorial",
    fields: [
      F_PRODOTTO,
      F_TARGET,
      { name: "nemico", label: "Il nemico comune", type: "text", max: 160, placeholder: "Es. l'industria che vende cerotti che non funzionano", hint: "Contro cosa si schiera tutta la pagina. Opzionale: se lo lasci vuoto lo ricavo dalla Bibbia." },
      { name: "causa", label: "La causa profonda", type: "textarea", max: 300, placeholder: "Il vero motivo per cui niente ha funzionato finora", hint: "Se non la sai, la propongo io dalla ricerca — ma controllala: è il perno di tutta la pagina." },
      { name: "prezzi", label: "Cosa costano le alternative", type: "textarea", max: 300, placeholder: "Es. dentista 900€, clinica del sonno 1400€, apparecchio su misura 2200€", hint: "Serve per l'ancoraggio: senza questi numeri il nostro prezzo non significa niente." },
    ],
    system:
      "Sei un copywriter di direct response che scrive advertorial lunghi. " +
      "Scrivi in prima persona con la voce del cliente, come una persona vera che racconta, non come un'azienda. " +
      "Linguaggio semplicissimo, frasi che scorrono. Numeri sempre in cifre. Niente trattini lunghi. " +
      "Niente frasi di una parola sola: spezzano il ritmo e suonano da pubblicità. Niente P.S.",
    promptTemplate:
      "Scrivi l'advertorial completo.\n\nPRODOTTO: {{prodotto}}\nA CHI: {{target}}\nNEMICO COMUNE: {{nemico}}\n" +
      "CAUSA PROFONDA: {{causa}}\nCOSA COSTANO LE ALTERNATIVE: {{prezzi}}\n\n" +
      "Prima di scrivere, dichiara in UNA riga: avatar, desiderio, nemico comune, causa profonda, la credenza da far passare. " +
      "Poi 3 titoli fra cui scegliere. Poi la pagina intera, con ogni beat etichettato così: [BEAT 4 — CAUSA PROFONDA].",
  },
  {
    id: "trapianto-struttura",
    category: "copy",
    name: "Trapianto di struttura",
    tagline: "Un'ad di un ALTRO settore, il nostro contenuto",
    description:
      "Incolli un'ad che sta girando bene, anche di un'altra categoria. Ne estraggo lo SCHELETRO — tipo di apertura, " +
      "sequenza dei beat, arco emotivo, dove cadono le prove, come insegna il meccanismo — e lo riempio con la ricerca " +
      "del tuo brand. Stessa architettura, casa nostra: niente di quello che dice resta.",
    icon: "◫",
    minutes: 6,
    kind: "generation",
    tier: "reasoning",
    useBrand: true,
    dottrina: "nativa",
    fields: [
      { name: "donatore", label: "L'ad che funziona", type: "textarea", required: true, materiale: true, max: 8000, placeholder: "Incolla qui il testo dell'ad. Può essere di qualunque settore.", hint: "Di cosa parla non conta: quello che prendiamo è come è costruita." },
      { name: "formato", label: "Cosa devo produrre", type: "chips", required: true, options: ["Ad nativa (post lungo)", "Script video", "Advertorial (pagina)"] },
      F_TARGET,
      { name: "livello", label: "Livello di consapevolezza", type: "chips", options: ["Ignaro", "Consapevole del problema", "Consapevole della soluzione", "Consapevole del prodotto", "Pronto a comprare"] },
    ],
    system:
      "Sei un analista di direct response. Lavori in due tempi e li mostri tutti e due. " +
      "Prima SEPARI: cosa è specifico di quella categoria e va buttato, cosa è struttura e si trasporta. " +
      "Poi TRAPIANTI: stessa sequenza di beat, stesso tipo di apertura, stesso arco emotivo, stessa posizione delle prove, " +
      "stessa lunghezza entro il 10%, ma ogni scena, dettaglio e parola sono del nostro brand. " +
      "Se una riga potesse essere messa accanto all'originale e riconosciuta come riscrittura, riscrivila più a fondo.",
    promptTemplate:
      "Trapianta questa struttura.\n\nAD DONATRICE:\n{{donatore}}\n\n" +
      "DA PRODURRE: {{formato}}\nA CHI: {{target}}\nLIVELLO: {{livello}}\n\n" +
      "PARTE A — **Cosa si butta**: prodotto, claim, nomi e dettagli che valgono solo per quella categoria. Elenco breve.\n\n" +
      "PARTE B — **Lo scheletro**: tipo di apertura e perché ferma lo scroll (il congegno, non l'argomento); " +
      "la sequenza dei beat numerata con il peso in parole di ognuno; l'arco emotivo con il punto più basso e la svolta; " +
      "i cerchi aperti e dove si chiudono; come insegna il meccanismo; dove cadono le prove; quali obiezioni anticipa e in che punto; " +
      "le 3-5 mosse che fanno il lavoro pesante e che la ricostruzione DEVE mantenere.\n\n" +
      "PARTE C — **Il pezzo nuovo**, completo, che segue lo scheletro beat per beat con il nostro contenuto.",
  },

  // Il fratello del trapianto, e la differenza non è di sfumatura: là l'ad
  // viene da UN'ALTRA categoria, quindi l'argomento non è una prova e si butta
  // tutto tranne lo scheletro. Qui viene dalla TUA arena, e il pericolo si
  // ribalta — quello che dice «ci sta benissimo», perché parla dello stesso
  // problema allo stesso cliente. Il lavoro non è più tenere la struttura: è
  // sapere cosa NON puoi portarti dietro.
  {
    id: "riscrivi-competitor",
    category: "copy",
    name: "Riscrivi l'ad di un concorrente",
    tagline: "Il suo formato, il tuo prodotto",
    description:
      "Incolli il copy o l'ad di un concorrente diretto o indiretto. La smonto — formato, angolo, a che " +
      "consapevolezza parla, dove cadono le prove, che obiezioni chiude — e te la riscrivo nello stesso formato " +
      "col tuo prodotto e la tua ricerca. Quello che è suo e non puoi sostenere (meccanismo, numeri, testimoni, " +
      "garanzia) non attraversa, e ti dico cosa ho dovuto cambiare e perché.",
    icon: "⇆",
    minutes: 6,
    kind: "generation",
    tier: "reasoning",
    useBrand: true,
    dottrina: ["arena", "consapevolezza"],
    fields: [
      {
        name: "originale", label: "Il suo copy o la sua ad", type: "textarea", required: true, materiale: true, max: 8000,
        placeholder: "Incolla il testo dell'annuncio, del post o della pagina.",
        hint: "Il testo, non uno screenshot: qui si lavora sulle parole. Per leggere un'immagine c'è il Brandtracker.",
      },
      {
        name: "rapporto", label: "Chi è, rispetto a te", type: "chips", required: true,
        options: ["Concorrente diretto", "Concorrente indiretto"],
        hint: "Cambia cosa si può riusare: di un diretto si prende il formato, di un indiretto anche l'argomento. "
          + "Se l'ad viene da un altro settore usa «Trapianto di struttura»: lì si tiene solo lo scheletro.",
      },
      {
        name: "formato", label: "In che formato lo rivuoi", type: "chips", required: true,
        options: ["Lo stesso formato dell'originale", "Ad nativa (post lungo)", "Script video", "Advertorial (pagina)", "Testo primario Meta"],
      },
      F_TARGET,
      {
        name: "differenza", label: "In cosa sei diverso da lui", type: "textarea", max: 300,
        placeholder: "Es. il suo è in gel e va rifatto ogni notte, il nostro è un bite che dura un anno",
        hint: "Facoltativo, ma su un concorrente diretto è la riga che decide tutto: senza, resta la stessa ad con un altro nome.",
      },
      { name: "livello", label: "Livello di consapevolezza", type: "chips", options: ["Ignaro", "Consapevole del problema", "Consapevole della soluzione", "Consapevole del prodotto", "Pronto a comprare"] },
    ],
    system:
      "Sei un analista di direct response che riscrive per un altro brand della stessa arena. " +
      "Lavori in due tempi e li mostri tutti e due: prima LEGGI l'originale, poi RISCRIVI. " +
      "Non traduci e non parafrasi: una riga che, messa accanto all'originale, si riconosce come riscrittura va rifatta più a fondo. " +
      "La struttura si trasporta, il contenuto no. " +
      "Non dai giudizi sull'originale e non spieghi il metodo: il CEO vuole il pezzo pronto e la lista di cosa è cambiato.",
    promptTemplate:
      "Riscrivi questa per il nostro brand.\n\nLA SUA AD:\n{{originale}}\n\n" +
      "CHI È: {{rapporto}}\nFORMATO RICHIESTO: {{formato}}\nA CHI PARLIAMO: {{target}}\n" +
      "LIVELLO: {{livello}}\nIN COSA SIAMO DIVERSI: {{differenza}}\n\n" +
      "PARTE A — **Come è fatta la sua**: che formato è; l'angolo in una frase; a che livello di consapevolezza parla; "
      + "il congegno dell'apertura (perché ferma lo scroll, non di cosa parla); la sequenza dei beat numerata col peso in parole; "
      + "come insegna il meccanismo; dove cadono le prove e di che tipo sono; quali obiezioni chiude e in che punto; come chiude.\n\n"
      + "PARTE B0 — **Il ponte**: per ogni passaggio della sua (cosa dice e che lavoro fa) il corrispettivo nel NOSTRO prodotto che "
      + "regge per la STESSA RAGIONE — stesso problema, desiderio, causa o obiezione, non una parola simile — con una riga di perché; "
      + "se il nostro prodotto non ha niente che lo sostenga, il passaggio resta fuori e lo dici. Il copy nuovo nasce solo dai ponti che reggono.\n\n"
      + "PARTE B — **Cosa passa e cosa no**, tre elenchi corti: (1) si trasporta — struttura, ritmo, posizione delle prove; "
      + "(2) non attraversa — quello che è suo e non possiamo sostenere, riga per riga col motivo; "
      + "(3) l'angolo: se è un DIRETTO dichiara il suo e proponi quello nostro con la ragione per cui è diverso — usare il suo "
      + "significa vincere solo se abbiamo l'offerta migliore; se è un INDIRETTO puoi tenerlo, e dichiara perché nella nostra "
      + "categoria non lo dice nessuno.\n\n"
      + "PARTE C — **Il copy nuovo**, completo e pronto da incollare nel formato richiesto, senza commenti dentro. "
      + "Stessa lunghezza dell'originale entro il 10% se il formato è lo stesso.\n\n"
      + "PARTE D — **Prima di mandarlo in onda**: le righe `[MANCA: …]` raccolte in elenco, cioè cosa serve alla Bibbia "
      + "perché questo pezzo regga; e una riga sola che dice se stiamo entrando in uno scontro frontale o in un varco.",
  },

];

export function toolsByCategory(categoryId: string): ToolSpec[] {
  return TOOLS.filter((tool) => tool.category === categoryId);
}

export function findTool(categoryId: string, toolId: string): ToolSpec | undefined {
  return TOOLS.find((tool) => tool.category === categoryId && tool.id === toolId);
}

export function findCategory(categoryId: string): ToolCategory | undefined {
  return TOOL_CATEGORIES.find((category) => category.id === categoryId);
}
