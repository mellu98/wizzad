// Gli stili degli INSERTI: il mondo visivo dei b-roll, separato da quello di
// chi parla.
//
// È la cosa che manca quando si guarda un'ad divulgativa che funziona: il
// presentatore sta in un mondo (clay, UGC, cartoon) e gli inserti in un
// altro — l'anatomia in 3D, la macro del prodotto, la schermata. Il contrasto
// non è un difetto: è ciò che fa capire che l'inserto è una PROVA e non una
// scena della storia. Con un unico stile per tutto, l'inserto sembra un'altra
// battuta e chi guarda smette di distinguere il racconto dalla dimostrazione.
//
// Perché sta qui e non in styles.ts: quello è il catalogo dei formati di
// un'AD intera (come si presenta nel feed). Questo è il catalogo di come si
// mostra una COSA — e le due scelte sono indipendenti, tanto che la
// combinazione più forte le prende diverse.
//
// Dati puri: nessuna query, nessun I/O.

export type StileBroll = {
  id: string;
  nome: string;
  /** a cosa serve: si sceglie per quello che deve dimostrare */
  quando: string;
  /** il blocco che APRE il prompt dell'inserto, verbatim e in inglese */
  prompt: string;
  /** cosa non deve mai comparire in questo stile */
  mai: string;
};

export const STILI_BROLL: StileBroll[] = [
  {
    id: "anatomia_3d",
    nome: "🫁 Anatomia 3D",
    quando: "Quando il problema è dentro il corpo e non si può filmare: vie aeree, articolazioni, intestino, follicoli.",
    prompt: [
      "Clean medical 3D animation insert: a stylised, semi-transparent anatomical render on a plain dark background.",
      "The camera is INSIDE or very close to the anatomy and moves slowly; the structures are simplified and colour-coded, not photorealistic gore.",
      "Soft rim light, shallow depth of field, one single mechanism clearly visible in the centre of frame.",
    ].join(" "),
    mai: "No diagram, no arrows, no labels, no textbook cross-section pinned flat: the camera must be inside the body, moving.",
  },
  {
    id: "cartoon_3d",
    nome: "🧸 3D animato",
    quando: "Per spiegare un meccanismo con leggerezza: personaggi tondi, materiali morbidi, colori pieni.",
    prompt: [
      "Stylised 3D animated insert: rounded shapes, soft matte materials, warm cinematic lighting, shallow depth of field.",
      "One object or one simple action fills the frame, animated with slow deliberate motion.",
      "Family-friendly, high production value, no realistic skin texture.",
    ].join(" "),
    mai: "No photoreal humans, no text on screen, no logos.",
  },
  {
    id: "macro_reale",
    nome: "🔬 Macro reale",
    quando: "Quando la prova è il prodotto stesso: tessuto, superficie, liquido, meccanismo.",
    prompt: [
      "Photorealistic macro insert: extreme close-up of the object, natural light, visible material texture, very shallow depth of field.",
      "Slow push-in or slow drift; a single detail in focus, everything else soft.",
      "Clean neutral background, no hands unless the action requires them.",
    ].join(" "),
    mai: "No people talking, no text, no watermark.",
  },
  {
    id: "schermo",
    nome: "🖥 Schermo e dati",
    quando: "Per numeri, dashboard, chat, recensioni: quello che sta dentro un telefono o un monitor.",
    prompt: [
      "Screen-capture style insert: a clean interface shown on a device, slight perspective, subtle screen glow, no reflections on the glass.",
      "The relevant element is centred and readable at small size; motion is a slow scroll or a single tap.",
    ].join(" "),
    mai: "No invented brand logos, no fake identifiable personal data.",
  },
  {
    id: "laboratorio",
    nome: "🧪 Laboratorio",
    quando: "Per la credibilità del metodo: strumenti, prove, misure, ingredienti che si combinano.",
    prompt: [
      "Clinical laboratory insert: clean bench, controlled cold light, glass and steel instruments, one precise action in frame.",
      "Slow steady camera on a tripod, high shutter clarity, sterile neutral palette.",
    ].join(" "),
    mai: "No faces, no branded packaging, no text overlays.",
  },
  {
    id: "quotidiano",
    nome: "🏠 Vita vera",
    quando: "Per il prima/dopo e i momenti riconoscibili: la sveglia, il letto, lo specchio, l'auto.",
    prompt: [
      "Documentary-style insert of an everyday moment: handheld but stable, available light, real home or street setting.",
      "One recognisable action, framed medium-close, no eye contact with the camera.",
    ].join(" "),
    mai: "No one speaking to camera, no captions.",
  },
];

export const STILE_BROLL_DEFAULT = "";

export function stileBrollById(id: string | null | undefined): StileBroll | null {
  if (!id) return null;
  return STILI_BROLL.find((s) => s.id === id) ?? null;
}

/**
 * Il blocco che apre il prompt di un inserto.
 *
 * Stessa regola ferma delle scene: lo stile APRE il prompt. In coda il
 * modello lo tratta come una nota a margine e produce la sua estetica di
 * default — e un inserto nell'estetica sbagliata è una clip pagata che in
 * montaggio non si può usare.
 */
export function aperturaBroll(id: string | null | undefined): string {
  const s = stileBrollById(id);
  if (!s) return "";
  return `${s.prompt} ${s.mai}`;
}
