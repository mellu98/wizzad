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
};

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
    category: "mercato",
    name: "Analisi recensioni",
    tagline: "Le parole dei clienti diventano copy",
    description:
      "Analizza le recensioni (tue o dei competitor) ed estrae: benefici più citati, lamentele ricorrenti, frasi da usare come copy, motivi di reso. Trasforma feedback grezzo in materiale operativo.",
    icon: "☰",
    minutes: 4,
    kind: "analysis",
    tier: "balanced",
    fields: [
      {
        name: "recensioni",
        label: "Recensioni da analizzare",
        type: "textarea",
        required: true,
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
      "Quando citi, riporta la frase testuale. Quantifica i temi (quante volte ricorrono) sui dati che hai davvero.",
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
