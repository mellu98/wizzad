import { LATI, RIPRESA_PODCAST } from "./podcast-prompt";

// Gli studi podcast standard, e le inquadrature di un luogo.
//
// ── Perché un catalogo ────────────────────────────────────────────────────
//
// Un brand nuovo non ha un luogo: ne descrive uno a parole, genera prove,
// sceglie. Sono tre passi e una spesa prima di aver capito cosa vuole. Dieci
// studi già descritti bene — materiali, luce, arredo, palette, e cosa NON
// c'è — sono una base da cui partire e da adattare: si duplica, si cambia
// una riga, si rigenera. La descrizione è già nella forma che il prompt
// vuole, così una prova dal catalogo esce come una prova scritta da chi sa
// scrivere prompt.
//
// ── Perché le inquadrature stanno sul luogo ───────────────────────────────
//
// La stanza è una; le camere sono punti precisi in quella stanza. Nel podcast
// la camera dell'ospite e quella del conduttore sono due immagini pagate ogni
// volta dentro l'ad, e con l'ad muoiono. Se vivono sul luogo, la prossima ad
// girata lì riparte da quelle: stessa stanza, stesso taglio, zero euro. E la
// regola dei 180 gradi è già scritta in `LATI`: qui si riusa, non si ricopia.

export type AngoloId = "ospite" | "conduce" | "totale" | "dettaglio";

export type Angolo = {
  id: AngoloId;
  nome: string;
  /** cosa serve in un'ad: e' il motivo per cui esiste */
  serve: string;
  /** la posizione della camera, nella lingua del prompt; VUOTA di persone */
  camera: string;
};

export const ANGOLI: Angolo[] = [
  {
    id: "ospite", nome: "Camera di chi risponde",
    serve: "Da qui parte ogni clip dell'ospite. Il posto dove siede è sul terzo di destra e guarda a sinistra.",
    camera: `Camera positioned for the GUEST: ${LATI.ospite.frase.replace("the subject occupies", "the EMPTY guest seat occupies")}. ${LATI.ospite.stanza} Medium shot at seated eye level, the desk microphone on its stand in the foreground, the seat behind it is empty.`,
  },
  {
    id: "conduce", nome: "Camera di chi conduce",
    serve: "Il controcampo: stessa stanza vista dall'altro lato, specchiata. Senza, i due guardano dalla stessa parte.",
    camera: `Camera positioned for the HOST: ${LATI.conduce.frase.replace("the subject occupies", "the EMPTY host seat occupies")}. ${LATI.conduce.stanza} Medium shot at seated eye level, the desk microphone on its stand in the foreground, the seat behind it is empty.`,
  },
  {
    id: "totale", nome: "Totale",
    serve: "I due posti insieme, di lato: serve per l'apertura e per gli stacchi larghi.",
    camera: "Wide two-shot from the side, both seats visible and empty, the table between them, the whole set readable in one frame.",
  },
  {
    id: "dettaglio", nome: "Dettaglio",
    serve: "Il microfono, il tavolo, gli oggetti: la clip d'appoggio quando nessuno parla.",
    camera: "Close-up on the desk: the podcast microphone on its stand, a mug, headphones — shallow depth of field, no people.",
  },
];

export const angoloById = (id: string): Angolo | null => ANGOLI.find((a) => a.id === id) ?? null;

export type StudioPreset = {
  id: string;
  nome: string;
  /** una riga per scegliere: che aria ha */
  mood: string;
  /** per chi funziona */
  quando: string;
  /** la descrizione già nella lingua del prompt, senza persone */
  descrizione: string;
};

// La stessa ripresa di ogni inquadratura podcast: microfono da tavolo in
// primo piano, sedia dietro. Scritta in `RIPRESA_PODCAST`, non qui.
const BASE = `${RIPRESA_PODCAST.set} A second identical desk microphone at the other seat, a pair of headphones; nobody in frame.`;

export const STUDI_PODCAST: StudioPreset[] = [
  {
    id: "libreria_calda", nome: "Libreria calda",
    mood: "Legno, libri, lampade accese: il classico che non stanca.",
    quando: "Salute, benessere, consulenza: tutto ciò che vuole fiducia.",
    descrizione: `Warm home-library podcast studio: floor-to-ceiling wooden bookshelves, a burnt-orange fabric sofa, a rust wool rug, two practical lamps with warm bulbs, a monstera in the corner, soft window light from camera left. Palette: walnut, terracotta, cream. ${BASE}`,
  },
  {
    id: "loft_industriale", nome: "Loft industriale",
    mood: "Mattoni, cemento, luce dura: energia.",
    quando: "Business, fitness, infobusiness maschile.",
    descrizione: `Industrial loft studio: exposed red brick wall, polished concrete floor, black steel window frames with daylight, two leather armchairs, a raw wood table, an Edison bulb pendant. Palette: charcoal, brick, cognac leather. ${BASE}`,
  },
  {
    id: "minimal_bianco", nome: "Minimal bianco",
    mood: "Pareti chiare, niente rumore: si vede solo chi parla.",
    quando: "Skincare, design, prodotti premium.",
    descrizione: `Minimal white studio: matte white walls, pale oak floor, two low cream armchairs, a single round marble side table, one large soft light source from camera left, a thin vertical plant. Palette: white, oak, sand. ${BASE}`,
  },
  {
    id: "notturno_neon", nome: "Notturno al neon",
    mood: "Buio, una linea di luce colorata: sembra un vero show.",
    quando: "Pubblico giovane, gaming, crypto, musica.",
    descrizione: `Night podcast set: dark charcoal walls, a single horizontal magenta-to-blue LED strip behind the seats, black leather chairs, a black glass table with a small neon sign turned off, low-key lighting with a rim light. Palette: black, magenta, electric blue. ${BASE}`,
  },
  {
    id: "clinico_pulito", nome: "Clinico pulito",
    mood: "Bianco e azzurro, ordinato: la stanza di chi sa.",
    quando: "Dispositivi medici, dentale, integratori.",
    descrizione: `Clean clinical consultation room used as a studio: pale blue-grey wall, white cabinets, a framed anatomical print, a white desk with two ergonomic chairs, cool daylight from a large window, a small plant. Palette: white, ice blue, light grey. ${BASE}`,
  },
  {
    id: "cucina_di_casa", nome: "Cucina di casa",
    mood: "Un tavolo, la luce del mattino: la chiacchiera vera.",
    quando: "Food, famiglia, prodotti quotidiani.",
    descrizione: `Home kitchen at breakfast time: a wooden dining table with two chairs, white tiles, a coffee machine and fruit bowl in the background, morning sunlight through a side window, linen curtains. Palette: cream, wood, sage green. ${BASE}`,
  },
  {
    id: "studio_radio", nome: "Studio radio",
    mood: "Pannelli fonoassorbenti, cuffie, la sigla che parte.",
    quando: "Chi vuole sembrare un programma vero.",
    descrizione: `Professional radio booth: dark acoustic foam panels on the walls, a curved desk with two broadcast microphones on desk stands, an ON AIR sign (unlit), a mixing console in the background, cool neutral studio lighting. Palette: graphite, red accent, silver. ${BASE}`,
  },
  {
    id: "giardino_inverno", nome: "Giardino d'inverno",
    mood: "Vetro, piante, luce diffusa: aria fresca.",
    quando: "Wellness, natura, prodotti green.",
    descrizione: `Glass conservatory studio: large windows with diffused daylight, many green plants, two rattan armchairs with white cushions, a light wooden table, terracotta pots. Palette: green, rattan, white. ${BASE}`,
  },
  {
    id: "salotto_elegante", nome: "Salotto elegante",
    mood: "Velluto, ottone, una lampada d'arte: il lusso discreto.",
    quando: "Gioielli, moda, alto di gamma.",
    descrizione: `Elegant living room: deep green velvet sofa, brass floor lamp, dark wood paneling, a marble coffee table, a large abstract painting, warm directional light. Palette: emerald, brass, walnut. ${BASE}`,
  },
  {
    id: "garage_creator", nome: "Garage del creator",
    mood: "Poster, LED, disordine controllato: sincero.",
    quando: "UGC, tech, community giovani.",
    descrizione: `Creator garage studio: grey painted wall with a few framed posters, a wooden desk with two gaming chairs, a shelf with figures and a small LED panel glowing soft purple, a ring light off to the side. Palette: grey, purple, natural wood. ${BASE}`,
  },
];

export const presetById = (id: string): StudioPreset | null => STUDI_PODCAST.find((s) => s.id === id) ?? null;

/**
 * Il prompt di un'inquadratura del luogo: la stessa stanza del riferimento,
 * VUOTA, vista da quella camera. Il riferimento tiene i materiali e la luce;
 * la camera decide il lato — e il lato non cambia rigenerando.
 */
export function promptAngolazione(opts: { nome: string; descrizione: string | null; angolo: Angolo; indicazioni?: string | null; formato: string }): string {
  const d = (opts.descrizione ?? "").trim();
  const extra = (opts.indicazioni ?? "").trim();
  return [
    `The same recurring location «${opts.nome}» as in the reference photo — identical walls, furniture, materials and light — seen from a different camera.`,
    d ? `Location: ${d.slice(0, 500)}` : "",
    opts.angolo.camera,
    "NO people, no characters, no hands, no faces anywhere: the seats are empty, this is the plate the person will be placed into.",
    extra ? `Adjustments on this take: ${extra.slice(0, 300)}.` : "",
    "No text, no logos, no watermarks.",
    opts.formato === "9:16" ? "Vertical 9:16 framing." : opts.formato === "1:1" ? "Square framing." : "Horizontal framing.",
  ].filter(Boolean).join(" ");
}
