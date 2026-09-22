// Le ricette: i modelli guidati di un'ad.
//
// **Puro**: nessuna query, nessun I/O, nessun `server-only`. Le prove stanno
// in `scripts/prova-ricette.ts`.
//
// Il problema che risolve è contato, non immaginato: otto modi diversi di
// creare un'ad sparsi su due pagine (il wizard, tre podcast, autority, due
// voiceover, «metti solo il copy», la gallery dei framework), e in 90 giorni
// il flow di vendita è stato scelto 3 volte su 38 — il resto è partito dai
// «7 beat» perché la scelta stava dietro «Opzioni». Chi vuole fare un'ad non
// vuole scegliere fra otto strade: vuole dire CHE ad vuole e vedere la
// prima scena.
//
// Una ricetta risponde a questo. Dichiara:
// - cosa serve davvero (un volto? il copy?), e null'altro viene chiesto;
// - cosa decide per te — stile, struttura, formato, voce — e lo SCRIVE,
//   perché una scelta automatica che non si vede è una scelta che non si
//   può correggere;
// - come si esegue: le stesse rotte di sempre (`/api/studio/progetto`,
//   `/api/studio/auto`, i percorsi guidati). Una ricetta non è un secondo
//   modo di costruire un'ad: è una mano sulla spalla verso il primo.
//
// «Guidato al 100% all'inizio, controllo totale a ritroso»: la ricetta porta
// alla prova pilota (una immagine, pochi centesimi), e da lì l'ad è un
// progetto normale — Direzione, Lavagna, Storyboard — dove ogni scelta fatta
// qui si vede e si cambia.

import { battuteFlow, durataFlow, flowById } from "./flows";

export type Formato = "9:16" | "1:1" | "16:9";

export type Famiglia = "persona" | "conversazione" | "voce" | "spiegazione" | "copy";

export const FAMIGLIE: { id: Famiglia; nome: string; sub: string }[] = [
  { id: "persona", nome: "Una persona in campo", sub: "Un volto ricorrente che parla: prova sociale. Vive sulle foto dell'avatar." },
  { id: "conversazione", nome: "Una conversazione", sub: "Intervista o podcast: set e camere bloccati prima del copione." },
  { id: "voce", nome: "Una voce che racconta", sub: "Nessuna clip parla: la voce è una sola, incisa dopo. Il formato più economico." },
  { id: "spiegazione", nome: "Si vede il perché", sub: "Animazione e materia: il meccanismo diventa guardabile, e nel feed è contrasto." },
  { id: "copy", nome: "Parto dal mio testo", sub: "Il copy è tuo: il sistema decide solo come girarlo, e te lo dice." },
];

export type Esecuzione =
  /** un progetto normale: stile, struttura e formato già decisi */
  | { tipo: "progetto"; stile: string; flow: string | null; formato: Formato }
  /** «metti solo il copy» con le scelte già prese: passa da /api/studio/auto */
  | { tipo: "auto"; framework: "voiceover_broll" | "voiceover_racconto" | "autority"; stile: string; formato: Formato; stile_broll?: string | null }
  /** un percorso guidato che blocca materiale prima del copione: si va lì */
  | { tipo: "guidato"; href: string }
  /** il wizard completo, per chi vuole decidere tutto */
  | { tipo: "personalizza" };

export type Ricetta = {
  id: string;
  nome: string;
  icona: string;
  /** una riga: cosa si vede nel feed */
  tagline: string;
  /** quando conviene: si legge prima di scegliere */
  quando: string;
  famiglia: Famiglia;
  serve: {
    /** «si»: senza un volto con foto non si parte; «due»: ne servono due */
    avatar: "si" | "due" | "no" | "facoltativo";
    /** «obbligatorio»: la ricetta legge il tuo testo; «facoltativo»: vuoto = lo scrive l'AI dalla Bibbia */
    copy: "obbligatorio" | "facoltativo" | "no";
  };
  esecuzione: Esecuzione;
  /** quante clip escono di solito: il conto prima di partire */
  clip: number;
  /** durata tipica dell'ad, in secondi */
  durata: number;
  /** cosa decide per te, riga per riga: si mostra PRIMA di creare */
  decide: string[];
  /** l'anteprima della vetrina (`/sito/marquee/<id>.webp`), se esiste */
  anteprima?: string;
};

const BEAT_STANDARD = 7;

export const RICETTE: Ricetta[] = [
  {
    id: "persona_parla", nome: "Una persona che parla", icona: "🎥",
    tagline: "Il tuo avatar racconta problema, prova e offerta, come un video girato col telefono.",
    quando: "La prima ad di quasi tutti: prova sociale, ripresa a mano, luce vera. Regge qualunque prodotto.",
    famiglia: "persona",
    serve: { avatar: "si", copy: "facoltativo" },
    esecuzione: { tipo: "progetto", stile: "ugc", flow: null, formato: "9:16" },
    clip: BEAT_STANDARD, durata: 40,
    decide: [
      "Stile UGC: ripresa a mano, luce vera, niente set",
      "Sette blocchi di vendita: gancio, problema, agitazione, dimostrazione, prova, offerta, invito",
      "Copy dalla tua Bibbia con le parole dei clienti — se non lo incolli tu",
      "Verticale 9:16, per Reels e TikTok",
      "Voce: la clip parla da sola in inglese; nelle altre lingue viene doppiata con la voce del brand",
    ],
    anteprima: "ugc",
  },
  {
    id: "autority_prove", nome: "Un esperto e le prove", icona: "🎓",
    tagline: "Un volto credibile spiega, e sotto ogni affermazione compare la prova: anatomia, macro, schermo.",
    quando: "Quando il prodotto ha un meccanismo da dimostrare. Il tuo copy comanda: ogni indicazione visiva diventa un inserto.",
    famiglia: "persona",
    serve: { avatar: "si", copy: "obbligatorio" },
    esecuzione: { tipo: "auto", framework: "autority", stile: "ugc", formato: "9:16", stile_broll: "anatomia_3d" },
    clip: 10, durata: 45,
    decide: [
      "Il parlante è su fondo verde: la stessa clip si monta in mezzo schermo, in un angolo, sopra la prova",
      "Le prove hanno un mondo visivo loro (anatomia 3D): il contrasto dice che è una prova, non un'altra battuta",
      "Mai due inserti di fila; il copy resta parola per parola tuo",
      "Verticale 9:16",
    ],
  },
  {
    id: "unboxing", nome: "Apro il pacco", icona: "📦",
    tagline: "Mani, scatola, prodotto: la scoperta guidata dal tatto.",
    quando: "Prodotto fisico con una confezione che vale la pena mostrare. Con o senza volto.",
    famiglia: "persona",
    serve: { avatar: "facoltativo", copy: "facoltativo" },
    esecuzione: { tipo: "progetto", stile: "unboxing", flow: null, formato: "9:16" },
    clip: BEAT_STANDARD, durata: 35,
    decide: [
      "Stile unboxing: inquadrature strette, mani in campo, il prodotto entra dalla scatola",
      "Sette blocchi di vendita, il prodotto in mano nelle scene di dimostrazione",
      "Copy dalla Bibbia se non lo incolli tu",
      "Verticale 9:16",
    ],
    anteprima: "unboxing",
  },
  {
    id: "podcast_singolo", nome: "Intervista, uno in campo", icona: "🎧",
    tagline: "Si vede l'ospite che risponde; le domande sono una voce fuori campo.",
    quando: "Una camera sola, metà delle clip da pagare. Il set e l'inquadratura si bloccano prima del copione.",
    famiglia: "conversazione",
    serve: { avatar: "si", copy: "obbligatorio" },
    esecuzione: { tipo: "guidato", href: "/studio/nuovo/podcast?modo=singolo" },
    clip: 12, durata: 60,
    decide: [
      "Un luogo generato vuoto, poi la camera dell'ospite dentro quel luogo",
      "Chi parla si legge dal copione («Marco:»); le domande diventano voce fuori campo",
      "Ogni clip parte dallo stesso fotogramma: vestiti, luce e posizione non cambiano",
    ],
    anteprima: "podcast",
  },
  {
    id: "podcast_due", nome: "Conversazione a due", icona: "🎙",
    tagline: "Due volti, due camere fisse, si stacca dall'uno all'altro.",
    quando: "Quando l'ad è un dialogo vero. Serve un secondo avatar con le foto.",
    famiglia: "conversazione",
    serve: { avatar: "due", copy: "obbligatorio" },
    esecuzione: { tipo: "guidato", href: "/studio/nuovo/podcast?modo=conversazione" },
    clip: 16, durata: 70,
    decide: [
      "Le due camere rispettano la regola dei 180 gradi: l'ospite guarda a sinistra, chi conduce a destra",
      "Stesso luogo, stessi vestiti, stessa inquadratura per tutta l'ad",
      "Chi parla si legge dal copione; dove non è scritto lo deduce Claude e tu ricontrolli",
    ],
    anteprima: "podcast",
  },
  {
    id: "voce_broll", nome: "Voce fuori campo, nessuno in campo", icona: "🎙️",
    tagline: "Una voce racconta e sotto scorre ciò di cui parla: prodotto, mani, numeri.",
    quando: "Il formato più economico: nessuna clip parla, quindi niente lip-sync e niente fuori sincrono. Il tuo copy decide le scene.",
    famiglia: "voce",
    serve: { avatar: "no", copy: "obbligatorio" },
    esecuzione: { tipo: "auto", framework: "voiceover_broll", stile: "ugc", formato: "9:16" },
    clip: 9, durata: 40,
    decide: [
      "Il copione si taglia dove la voce respira, e ogni clip dura quanto il pezzo che copre",
      "Le clip sono mute e girano sul motore silenzioso (un quinto del prezzo)",
      "La voce è una sola, incisa dopo sul copione intero",
      "Verticale 9:16",
    ],
  },
  {
    id: "voce_racconto", nome: "Voce fuori campo, con il protagonista", icona: "📖",
    tagline: "La stessa voce, ma si vede la persona a cui la storia è successa.",
    quando: "Storia in prima persona. Il protagonista NON parla in camera: la bocca chiusa è scritta nel prompt.",
    famiglia: "voce",
    serve: { avatar: "si", copy: "obbligatorio" },
    esecuzione: { tipo: "auto", framework: "voiceover_racconto", stile: "ugc", formato: "9:16" },
    clip: 10, durata: 45,
    decide: [
      "Il volto si alterna con ciò di cui parla: ritratti lunghi e inserti",
      "Le clip sono mute; la voce è una sola, incisa dopo",
      "Verticale 9:16",
    ],
  },
  {
    id: "clay_spiegazione", nome: "Plastilina che spiega", icona: "🧱",
    tagline: "Il problema e il meccanismo modellati in clay: si vede benissimo che non è girato, ed è il vantaggio.",
    quando: "Lo stile più usato dai brand della piattaforma. Nessun volto da tenere coerente: economico e veloce da iterare.",
    famiglia: "spiegazione",
    serve: { avatar: "no", copy: "facoltativo" },
    esecuzione: { tipo: "progetto", stile: "clay_pulita", flow: null, formato: "9:16" },
    clip: BEAT_STANDARD, durata: 35,
    decide: [
      "Stile clay pulita: materia, luce da set, camera fissa — il blocco di stile apre ogni prompt",
      "Sette blocchi di vendita; il copy dalla Bibbia se non lo incolli tu",
      "Nessun avatar: il personaggio è di plastilina e la sua identità è un blocco di testo ricopiato in ogni clip",
      "Verticale 9:16",
    ],
    anteprima: "clay-pulita",
  },
  {
    id: "meccanismo_dentro", nome: "La camera entra dentro", icona: "🔬",
    tagline: "Intestino, articolazione, via aerea: il problema invisibile visto da dentro e in movimento.",
    quando: "Quando il vantaggio non è estetico ma di accesso: una telecamera lì non entra. Non è un diagramma da libro di scuola.",
    famiglia: "spiegazione",
    serve: { avatar: "no", copy: "facoltativo" },
    esecuzione: { tipo: "progetto", stile: "cgi_meccanismo", flow: "problema_visivo", formato: "9:16" },
    clip: battuteFlow("problema_visivo") || BEAT_STANDARD, durata: durataFlow("problema_visivo") || 35,
    decide: [
      "Stile CGI del meccanismo: dentro e in movimento, chiesto esplicitamente",
      "Struttura «Problema visivo + meccanismo»: si vede il problema, poi come il prodotto lo risolve",
      "Copy dalla Bibbia se non lo incolli tu",
      "Verticale 9:16",
    ],
  },
  {
    id: "cattivo_animato", nome: "Il monologo del cattivo", icona: "🎭",
    tagline: "Il problema è un personaggio che si vanta delle sue difese; gli ingredienti arrivano uno per uno a smontarle.",
    quando: "Prodotto con più ingredienti e un pubblico che ha già provato altro. La spiegazione del meccanismo diventa la parte più guardabile.",
    famiglia: "spiegazione",
    serve: { avatar: "no", copy: "facoltativo" },
    esecuzione: { tipo: "progetto", stile: "clay_puppet", flow: "monologo_cattivo", formato: "9:16" },
    clip: battuteFlow("monologo_cattivo") || 9, durata: durataFlow("monologo_cattivo") || 65,
    decide: [
      "Stile clay puppet: i personaggi hanno tre tratti ciascuno, ricopiati parola per parola in ogni clip",
      "Struttura in nove sezioni: difese del nemico, confessioni delle alternative, la squadra degli ingredienti, il contenitore",
      "Copy dalla Bibbia se non lo incolli tu",
      "Verticale 9:16",
    ],
    anteprima: "clay-puppet",
  },
  {
    id: "copy_pronto", nome: "Ho il copy: decidi tu come girarlo", icona: "✦",
    tagline: "Incolli il testo e basta: formato, volto, stile e inquadratura li sceglie lui, e ti dice perché.",
    quando: "Quando il copione è già scritto e non vuoi rispondere a nessuna domanda. Ogni scelta è dichiarata e correggibile prima di spendere.",
    famiglia: "copy",
    serve: { avatar: "facoltativo", copy: "obbligatorio" },
    esecuzione: { tipo: "guidato", href: "/studio/nuovo/auto" },
    clip: 9, durata: 40,
    decide: [
      "Legge il copy e propone il formato (voce fuori campo o esperto con prove), il volto, lo stile e l'inquadratura",
      "Ogni riga porta il suo perché e si corregge prima di creare",
      "La prima scena si vede prima di generare il resto",
    ],
  },
  {
    // L'unica ricetta che NON produce un'ad a scene: qui la clip è una sola e
    // dura minuti. Sta nella famiglia «persona» perché è quello che si vede —
    // un volto che parla — e quello che decide se conviene è la lunghezza del
    // copione, non lo stile.
    id: "lungo_avatar", nome: "Un video lungo, letto da un avatar", icona: "🗣",
    tagline: "Un avatar legge il copione INTERO in un file solo: la voce non si interrompe mai, e i b-roll ci vanno sopra.",
    quando: "Quando il copione supera il minuto: una VSL, una spiegazione, un video per la landing. Con le clip da 5-15 secondi lo stesso copione sono trenta generazioni e trenta occasioni perché il volto derivi.",
    famiglia: "persona",
    serve: { avatar: "no", copy: "obbligatorio" },
    esecuzione: { tipo: "guidato", href: "/studio/nuovo/lungo" },
    // Una clip sola: è esattamente il punto del formato.
    clip: 1, durata: 180,
    decide: [
      "La spina è UN file: l'audio è continuo e non si spezza mai fra una scena e l'altra",
      "I beat li segnano le righe vuote del tuo copione: è lì che si appende una copertura",
      "Dice prima quanto dura, quanto costa e dove servirà un b-roll sopra",
      "Serve HeyGen collegato: è il motore che regge un copione intero",
    ],
  },
  {
    id: "personalizza", nome: "Decido tutto io", icona: "⚙",
    tagline: "Il wizard completo: ventinove stili, quaranta strutture, lingua e mercato, cartella.",
    quando: "Quando sai già cosa vuoi. Le altre ricette portano qui comunque, dopo la prima scena.",
    famiglia: "copy",
    serve: { avatar: "facoltativo", copy: "facoltativo" },
    esecuzione: { tipo: "personalizza" },
    clip: BEAT_STANDARD, durata: 40,
    decide: [],
  },
];

export const ricettaById = (id: string | null | undefined): Ricetta | null =>
  RICETTE.find((r) => r.id === id) ?? null;

export const ricettePerFamiglia = (f: Famiglia): Ricetta[] => RICETTE.filter((r) => r.famiglia === f);

/** Lo stato del brand che decide cosa manca: si legge una volta, sul server. */
export type StatoBrand = {
  /** il motore delle generazioni è collegato (KIE o crediti Jarvis) */
  kie: boolean;
  /** Claude è collegato: scrive il copy e legge il copione */
  claude: boolean;
  /** il tetto della settimana è sopra zero e non è finito */
  budgetOk: boolean;
  /** quanti avatar hanno almeno una foto di riferimento */
  avatarConFoto: number;
};

export type Manca = {
  id: "avatar" | "avatar_due" | "copy" | "claude" | "kie" | "budget";
  testo: string;
  /** dove si sistema, quando non si sistema qui */
  href: string | null;
  /** si risolve dentro la pagina (un volto da creare, un testo da incollare) */
  inPagina: boolean;
};

/**
 * Cosa manca per questa ricetta, diviso in ciò che FERMA e ciò che AVVISA.
 *
 * Un blocco impedisce di creare: senza il volto una ricetta «con persona»
 * genererebbe l'ad di nessuno; senza copy una ricetta che lo legge non ha
 * niente da leggere; senza Claude il copy non si scrive da solo.
 *
 * Un avviso lascia creare: senza motore l'ad nasce lo stesso (è testo), ma
 * la prova e le clip non partono — e va detto QUI, non alla prima scena
 * che fallisce.
 */
export function cosaManca(r: Ricetta, stato: StatoBrand, copy: string): { blocchi: Manca[]; avvisi: Manca[] } {
  const blocchi: Manca[] = [];
  const avvisi: Manca[] = [];
  const haCopy = copy.trim().length > 0;

  if (r.esecuzione.tipo === "personalizza") return { blocchi, avvisi };

  if (r.serve.avatar === "si" && stato.avatarConFoto === 0) {
    blocchi.push({ id: "avatar", inPagina: true, href: "/studio/avatar",
      testo: "Serve un volto con almeno una foto di riferimento: senza, cambierebbe faccia a ogni clip. Lo crei qui in un minuto." });
  }
  if (r.serve.avatar === "due" && stato.avatarConFoto < 2) {
    blocchi.push({ id: "avatar_due", inPagina: false, href: "/studio/avatar",
      testo: `Servono due volti con le foto (ne hai ${stato.avatarConFoto}): chi conduce e chi risponde.` });
  }
  if (r.serve.copy === "obbligatorio" && !haCopy) {
    blocchi.push({ id: "copy", inPagina: true, href: null,
      testo: "Questa ricetta legge il tuo copione: incollalo com'è, con le indicazioni fra parentesi se le hai." });
  }
  // Il copy lo scrive l'AI solo se Claude c'è. Con il copy incollato non
  // serve: l'import di forma legge timestamp e blocchi anche senza modello.
  if (r.serve.copy === "facoltativo" && !haCopy && !stato.claude) {
    blocchi.push({ id: "claude", inPagina: false, href: "/integrazioni",
      testo: "Senza Claude collegato il copy non si scrive da solo: incollalo qui sotto, oppure collega Claude in Integrazioni." });
  }
  if (r.esecuzione.tipo === "auto" && !stato.claude) {
    blocchi.push({ id: "claude", inPagina: false, href: "/integrazioni",
      testo: "Questa ricetta legge il copione con Claude: collegalo in Integrazioni." });
  }

  if (!stato.kie) {
    avvisi.push({ id: "kie", inPagina: false, href: "/integrazioni",
      testo: "Il motore non è collegato: l'ad nasce lo stesso (copione e regia), ma la prova e le clip non partono finché non colleghi KIE." });
  } else if (!stato.budgetOk) {
    avvisi.push({ id: "budget", inPagina: false, href: "/studio/motori",
      testo: "Il tetto AI della settimana è a zero o finito: la prova non viene prenotata. Si alza in Motori e budget." });
  }
  return { blocchi, avvisi };
}

/** Il conto prima di partire: la prova costa un'immagine, l'ad intera clip × (immagine + clip). */
export function costoRicetta(r: Ricetta, costoImg: number, costoClip: number, clip?: number): { clip: number; prova: number; totale: number } {
  const n = Math.max(1, Math.round(clip ?? r.clip));
  return { clip: n, prova: costoImg, totale: Number((n * (costoImg + costoClip)).toFixed(2)) };
}

/** I campi da chiedere al passo «materiale», e solo quelli. */
export function passiRicetta(r: Ricetta): ("avatar" | "copy" | "nome")[] {
  if (r.esecuzione.tipo === "personalizza") return [];
  // Il guidato chiede il suo materiale nella sua pagina: qui non si ripete.
  if (r.esecuzione.tipo === "guidato") return [];
  const out: ("avatar" | "copy" | "nome")[] = [];
  if (r.serve.avatar !== "no") out.push("avatar");
  if (r.serve.copy !== "no") out.push("copy");
  out.push("nome");
  return out;
}

/**
 * Il nome proposto: la ricetta e la data. Deterministico per data, così due
 * ads fatte lo stesso giorno con la stessa ricetta si distinguono dal
 * numero che l'utente aggiunge, non da un caso.
 */
export function nomeProposto(r: Ricetta, oggi: Date): string {
  const g = String(oggi.getDate()).padStart(2, "0");
  const m = String(oggi.getMonth() + 1).padStart(2, "0");
  return `${r.nome} · ${g}/${m}`;
}

/** La struttura che la ricetta applica, in parole, per il riepilogo. */
export function strutturaRicetta(r: Ricetta): string {
  if (r.esecuzione.tipo !== "progetto") return "";
  const f = flowById(r.esecuzione.flow);
  return f ? `${f.nome} — ${battuteFlow(f.id)} battute, ~${durataFlow(f.id)}s` : "7 beat standard — gancio, problema, agitazione, dimostrazione, prova, offerta, invito";
}
