// «Cosa vuoi fare?» — le ads che un e-commerce fa davvero, in quattro gruppi.
//
// File PURO — prove in `scripts/prova-casistiche.ts`.
//
// Il catalogo delle ricette dice COME si gira un'ad; questo dice COSA vuole
// chi entra, con le sue parole. Nessuno arriva pensando «mi serve il
// framework»: arriva pensando «voglio rifare l'ad di quel concorrente per il
// mio prodotto». La pagina parte da lì e porta allo strumento giusto, al
// passo giusto — una casistica non è un secondo modo di fare un'ad, è un
// indice sopra i percorsi che esistono già.
//
// Ogni casistica dichiara:
//  - cosa porti e cosa esce, prima di tutto;
//  - i passi, in quattro righe al massimo: se servono più passi, il percorso
//    è troppo lungo, non la descrizione;
//  - cosa deve essere collegato (`serve`) e cosa la rende migliore (`meglio`):
//    la pagina lo confronta con lo stato del brand e lo dice prima del clic.
//
// Il focus è l'e-commerce su prodotto fisico: tutto quello che qui si chiama
// «prodotto» si tiene in mano, si spedisce, si apre.

import type { Collegamento } from "./prontezza-conti";

/**
 * I gruppi della home e di «Cosa vuoi fare»: si legge una riga, non un
 * catalogo. Il gruppo risponde alla domanda che viene PRIMA del formato —
 * «da cosa parto?» — ed è l'ordine in cui la pagina li mostra.
 */
export type IdGruppo = "esiste" | "persona" | "prodotto" | "test";

export const GRUPPI: { id: IdGruppo; titolo: string; nota: string }[] = [
  { id: "esiste", titolo: "Parti da qualcosa che hai", nota: "un'ad che gira, il tuo testo, un video da portare in un'altra lingua" },
  { id: "persona", titolo: "Una persona che parla", nota: "un volto credibile, sempre lo stesso, dalla clip breve alla VSL" },
  { id: "prodotto", titolo: "Il prodotto al centro", nota: "si vede la cosa: il pacco, il dettaglio, come funziona dentro" },
  { id: "test", titolo: "Tanti test, subito", nota: "immagini, native e copy da zero: per trovare il gancio prima di girare" },
];

export type Casistica = {
  id: string;
  gruppo: IdGruppo;
  /** il desiderio, in prima persona: è il titolo della card */
  titolo: string;
  icona: string;
  /** quando conviene, in una riga */
  quando: string;
  porti: string;
  esce: string;
  passi: string[];
  href: string;
  /** la ricetta di /studio/nuovo che apre, se ne apre una */
  ricetta?: string;
  serve: Collegamento[];
  meglio: Collegamento[];
  tempo: string;
  costo: string;
};

export const CASISTICHE: Casistica[] = [
  {
    id: "concorrente", gruppo: "esiste", titolo: "Rifaccio l'ad di un concorrente per il mio prodotto", icona: "⇆",
    quando: "Hai visto un'ad che gira da settimane e vuoi la tua versione, senza copiarla.",
    porti: "Il testo della sua ad, oppure il video",
    esce: "Il copione per il tuo prodotto, poi l'ad",
    passi: ["Incolli il testo o carichi il video", "Dici chi è: diretto, indiretto, altro settore", "Leggi la riscrittura e i controlli", "Un clic: diventa un'ad"],
    href: "/studio/strumenti/riadatta",
    serve: ["claude"], meglio: ["elevenlabs", "kie"],
    tempo: "5 minuti", costo: "centesimi per il testo, poi le clip",
  },
  {
    id: "copione", gruppo: "esiste", titolo: "Ho già il testo: fammi l'ad", icona: "✦",
    quando: "Il copione è scritto e non vuoi rispondere a nessuna domanda.",
    porti: "Il copione, così com'è",
    esce: "Formato, volto e stile scelti per te, e la prima scena da guardare",
    passi: ["Incolli il testo", "Guardi le scelte, ognuna col suo perché", "Correggi quello che non ti torna", "Vedi la prima scena prima di pagare il resto"],
    href: "/studio/nuovo/auto", ricetta: "copy_pronto",
    serve: ["kie"], meglio: ["claude"],
    tempo: "5 minuti", costo: "≈ 9 clip",
  },
  {
    id: "da-zero", gruppo: "test", titolo: "Scrivimi l'ad da zero sul mio prodotto", icona: "✎",
    quando: "Hai il prodotto e la Bibbia, non ancora il copy.",
    porti: "Niente: il prodotto lo legge dalla Bibbia",
    esce: "Una struttura di vendita provata, con il copy già scritto",
    passi: ["Scegli la struttura (problema → soluzione, prima/dopo…)", "Il copy lo scrive l'AI dalla Bibbia", "Leggi e correggi sezione per sezione", "Generi le scene"],
    href: "/studio/framework",
    serve: ["claude", "kie"], meglio: [],
    tempo: "10 minuti", costo: "centesimi per il copy, poi le clip",
  },
  {
    id: "ugc", gruppo: "persona", titolo: "Una persona che consiglia il prodotto", icona: "🎥",
    quando: "L'ad UGC classica: un volto credibile che racconta perché lo usa.",
    porti: "Un volto (o lo crei lì) e, se vuoi, il copione",
    esce: "Un'ad parlata in verticale, stesso volto in ogni clip",
    passi: ["Scegli o crei il volto", "Incolli il copione, o lo scrive l'AI", "Guardi la prima scena", "Generi il resto"],
    href: "/studio/nuovo?ricetta=persona_parla", ricetta: "persona_parla",
    serve: ["kie", "avatar"], meglio: ["elevenlabs", "claude"],
    tempo: "10 minuti", costo: "≈ 8 clip",
  },
  {
    id: "unboxing", gruppo: "prodotto", titolo: "Apro il pacco e mostro il prodotto", icona: "📦",
    quando: "Il prodotto si vende meglio visto: la confezione, il dettaglio, il gesto.",
    porti: "La foto vera del prodotto (dalla Bibbia o caricata)",
    esce: "Un unboxing in verticale con il tuo prodotto in mano",
    passi: ["Scegli se c'è un volto o solo le mani", "Il copy lo scrivi tu o lo scrive l'AI", "Guardi la prima scena", "Generi il resto"],
    href: "/studio/nuovo?ricetta=unboxing", ricetta: "unboxing",
    serve: ["kie"], meglio: ["claude", "avatar"],
    tempo: "10 minuti", costo: "≈ 6 clip",
  },
  {
    id: "voce-prodotto", gruppo: "prodotto", titolo: "Voce fuori campo sulle immagini del prodotto", icona: "🎙",
    quando: "Il formato più economico: nessuna clip parla, la voce è una sola.",
    porti: "Il copione",
    esce: "Clip mute del prodotto sotto una voce unica, già montabili",
    passi: ["Incolli il copione", "Il sistema lo taglia dove la voce respira", "Riusa le clip che hai già in libreria", "Genera solo quelle che mancano"],
    href: "/studio/nuovo?ricetta=voce_broll", ricetta: "voce_broll",
    serve: ["kie", "elevenlabs"], meglio: ["claude"],
    tempo: "10 minuti", costo: "le clip mute costano meno",
  },
  {
    id: "come-funziona", gruppo: "prodotto", titolo: "Faccio vedere come funziona", icona: "🔬",
    quando: "Il prodotto agisce dove non si vede (dentro il corpo, dentro il materiale).",
    porti: "Niente, o il copione se ce l'hai",
    esce: "Un'animazione in cui la camera entra e il meccanismo si vede",
    passi: ["Parte già con la struttura giusta", "Il copy lo scrive l'AI dalla Bibbia", "Guardi la prima scena", "Generi il resto"],
    href: "/studio/nuovo?ricetta=meccanismo_dentro", ricetta: "meccanismo_dentro",
    serve: ["kie"], meglio: ["claude"],
    tempo: "10 minuti", costo: "≈ 8 clip",
  },
  {
    id: "vsl", gruppo: "persona", titolo: "Una VSL lunga letta da un presentatore", icona: "🗣",
    quando: "Il copione supera il minuto: la voce non deve interrompersi mai.",
    porti: "Il copione lungo",
    esce: "Un video unico con voce e labbra, e i punti dove mettere i b-roll",
    passi: ["Incolli il copione, con le righe vuote fra i blocchi", "Scegli presentatore e voce", "Guardi quanto dura e quanto costa", "Crei: i b-roll ci vanno sopra"],
    href: "/studio/nuovo/lungo", ricetta: "lungo_avatar",
    serve: ["heygen"], meglio: ["kie"],
    tempo: "5 minuti + render", costo: "il prezzo al minuto si vede prima di creare",
  },
  {
    id: "statiche", gruppo: "test", titolo: "Immagini statiche per Meta", icona: "▦",
    quando: "Vuoi testare tanti ganci in fretta partendo da ads che già funzionano.",
    porti: "Le ads di riferimento (screenshot o dal Brandtracker)",
    esce: "Un lotto di statiche col tuo testo dentro, in più lingue e varianti",
    passi: ["Incolli le ads di partenza", "Guardi come le ha lette", "Scegli lingue e varianti: il costo si vede prima", "Tieni le buone, rifai le scartate"],
    href: "/studio/statiche",
    serve: ["kie", "claude"], meglio: [],
    tempo: "5 minuti", costo: "si vede prima di partire",
  },
  {
    id: "lingua", gruppo: "esiste", titolo: "La mia ad in un'altra lingua", icona: "🌍",
    quando: "Un'ad che funziona in Italia, da provare su un altro mercato.",
    porti: "Il video dell'ad",
    esce: "Voce e sottotitoli nella lingua nuova, poi l'editor",
    passi: ["Carichi il video", "Leggi la traduzione blocco per blocco", "Incidi le voci", "Rifinisci nell'editor"],
    href: "/studio/doppia",
    serve: ["elevenlabs"], meglio: ["claude"],
    tempo: "10 minuti", costo: "nell'abbonamento ElevenLabs",
  },
  {
    id: "esperto", gruppo: "persona", titolo: "Un esperto che spiega, con le prove sotto", icona: "🎓",
    quando: "Il prodotto ha un meccanismo da dimostrare e serve qualcuno di credibile che lo spieghi.",
    porti: "Un volto e il copione",
    esce: "Il parlante in primo piano e, sotto ogni affermazione, la prova che compare",
    passi: ["Scegli o crei il volto", "Incolli il copione: le indicazioni visive diventano inserti", "Guardi la prima scena", "Generi il resto"],
    href: "/studio/nuovo?ricetta=autority_prove", ricetta: "autority_prove",
    serve: ["kie", "avatar"], meglio: ["elevenlabs", "claude"],
    tempo: "10 minuti", costo: "≈ 10 clip",
  },
  {
    id: "podcast", gruppo: "persona", titolo: "Una conversazione, come un podcast", icona: "🎙",
    quando: "L'argomento regge meglio come domanda e risposta che come monologo.",
    porti: "Uno o due volti e il copione a due voci",
    esce: "Un'intervista con set e camere bloccati: stessa stanza, stessi vestiti in ogni clip",
    passi: ["Scegli chi parla", "Generi il set vuoto e le camere", "Incolli il copione: capisce chi parla", "Generi le clip"],
    href: "/studio/nuovo/podcast", ricetta: "podcast_due",
    serve: ["kie", "avatar"], meglio: ["elevenlabs", "claude"],
    tempo: "15 minuti", costo: "≈ 12-16 clip",
  },
  {
    id: "native", gruppo: "test", titolo: "Una native: foto vera e testo lungo che vende", icona: "✉",
    quando: "Vuoi scalare senza girare: una lettera in prima persona sotto una foto da rullino.",
    porti: "Una native che gira, oppure solo l'idea",
    esce: "La lettera, quattro ganci da testare e la foto senza scritte",
    passi: ["Incolli una native o descrivi l'idea", "Leggi la lettera e i controlli", "Scegli i ganci da testare", "Generi la foto"],
    href: "/studio/native",
    serve: ["claude"], meglio: ["kie"],
    tempo: "5 minuti", costo: "centesimi per il testo, una foto",
  },
];

/**
 * Le cose che servono in ogni casistica ma non sono un'ad: si mostrano
 * accanto, perché sono il punto di partenza o di arrivo di molte delle dieci.
 */
export const DI_SUPPORTO: { titolo: string; nota: string; href: string }[] = [
  { titolo: "Studia i concorrenti", nota: "le ads che girano da più tempo, e il loro angolo", href: "/studio/brandtracker" },
  { titolo: "Trascrivi un video", nota: "il testo di un'ad altrui, con chi parla e i tempi", href: "/studio/strumenti/trascrivi" },
  { titolo: "Tutti i formati", nota: "animazioni, plastilina, il cattivo che parla, decido tutto io", href: "/studio/nuovo" },
];

/** Le casistiche di un gruppo, nell'ordine del catalogo. */
export const delGruppo = (g: IdGruppo): Casistica[] => CASISTICHE.filter((c) => c.gruppo === g);

export const casistica = (id: string | null | undefined): Casistica | null =>
  CASISTICHE.find((c) => c.id === id) ?? null;
