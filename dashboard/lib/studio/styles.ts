// I formati di ad che funzionano nel feed, presi dal catalogo di esempi reali
// (AI UGC, Claymation, Podcast, Zack D, Skeleton, 2D, VSL, Talking object).
//
// Un preset non è un filtro estetico: è il pacchetto di regole che entra in
// OGNI generazione del progetto — come si costruisce il frame e come si muove
// la clip — così le sette scene escono dallo stesso mondo visivo.
//
// Solo dati: questo file attraversa il confine client/server.

export type StileAd = {
  id: string;
  nome: string;
  icon: string;
  tagline: string;
  /** quando conviene usarlo, mostrato nella scelta */
  quando: string;
  /**
   * Il blocco di stile, VERBATIM, che apre ogni prompt di immagine.
   * Va in TESTA, non in coda: è la parte del prompt che pesa di più, e messa
   * in fondo il modello la tratta come una nota a margine.
   */
  immagine: string;
  /** il blocco che apre ogni prompt video: come si muove questo stile */
  video: string;
  /** true se il formato vive su un personaggio ricorrente */
  serveAvatar: boolean;
  /** famiglia: gli stili della stessa famiglia condividono le regole */
  famiglia?: string;
  /**
   * L'assicurazione contro la deriva: la frase che va ripetuta in ogni prompt
   * perché il modello non scivoli nel default (il vettoriale piatto, il 3D
   * generico). Senza, il primo risultato è giusto e il quinto no.
   */
  fisicita?: string;
  /** dove sta la camera: alcuni stili muoiono se la si lascia decidere al modello */
  camera?: string;
  /** i movimenti che questo stile regge, con quanto sono affidabili */
  moto?: { mossa: string; come: string; resa: "buona" | "media" | "scarsa" }[];
  /** cosa va storto, e come si rimedia: la tabella che fa risparmiare le clip */
  errori?: { sintomo: string; rimedio: string }[];
};

/**
 * Le transizioni della famiglia paper: il materiale stesso porta il cambio di
 * scena, invece di un taglio secco. È il vantaggio di questa famiglia sulle
 * altre, e va usato dove la storia cambia ambiente.
 */
export const TRANSIZIONI_PAPER = [
  { nome: "Pagina che gira", prompt: "the entire paper scene lifts at one edge and turns like a storybook page, revealing the next scene beneath" },
  { nome: "Spinta nel ritaglio", prompt: "slow push-in into the cutout opening; the opening fills the frame and the next scene lies inside it" },
  { nome: "Strato che si stacca", prompt: "the top paper layer peels back from one corner and lifts away, revealing the next scene beneath it" },
  { nome: "Pezzi che si ricompongono", prompt: "the paper pieces of the scene slide apart and exit the frame; the pieces of the next scene slide in and settle into place" },
  { nome: "Pop-up che si apre", prompt: "the scene folds flat and closes; the next scene rises and unfolds like a pop-up book spread" },
  { nome: "Strappo", prompt: "a torn paper edge sweeps across the frame, tearing the scene away to reveal the next scene behind it" },
];

export const STILI_AD: StileAd[] = [
  {
    id: "ugc",
    nome: "UGC reale",
    icon: "🤳",
    tagline: "Una persona vera che parla al telefono.",
    quando: "Il formato base della prova sociale: testimonianza, routine serale, prima/dopo.",
    immagine: "Authentic UGC style: shot on a smartphone, natural home lighting, slight grain, slightly imperfect half-body framing, lived-in Italian home interior. No studio aesthetics, no set styling.",
    video: "Natural homemade-video motion, nearly static camera with subtle selfie-style micro shake, spontaneous expressions.",
    serveAvatar: true,
  },
  {
    id: "unboxing",
    nome: "Unboxing",
    icon: "📦",
    tagline: "Apre il pacco, prova il prodotto, verdetto.",
    quando: "Il flusso del tutorial MaxFusion: arrivo del pacco → prova → risultato 24 ore dopo.",
    immagine: "Living-room unboxing scene: cardboard package, hands in the foreground, product clearly visible and faithful to the real one, window light, realistic smartphone photography style.",
    video: "Realistic hand gestures on the package and product, fixed propped-up camera, calm pacing.",
    serveAvatar: true,
  },
  {
    id: "podcast",
    nome: "Podcast clip",
    icon: "🎙",
    tagline: "Spezzone d'intervista con microfono.",
    quando: "Autorevolezza: il consiglio dell'esperto che sembra rubato a un episodio vero.",
    immagine: "Podcast studio frame: dynamic microphone in the foreground, headphones, warm soft lighting, dark background with acoustic panels and a soft neon sign, frontal half-body framing.",
    video: "Static podcast shot with occasional cuts, the subject talks into the microphone with minimal gesturing.",
    serveAvatar: true,
  },
  {
    id: "skeleton",
    nome: "Scheletro / X-ray",
    icon: "🦴",
    tagline: "Il corpo traslucido che mostra cosa succede dentro.",
    quando: "Perfetto per il russamento: si VEDE la via aerea che vibra e poi si apre col bite.",
    immagine: "Translucent human body in 3D X-ray style: visible skeleton, organs and airways glowing incandescent orange/blue, real environment (bedroom), photorealistic cinematic rendering.",
    video: "3D medical animation: the affected area pulses and glows while the voiceover explains, slow push-in camera.",
    serveAvatar: false,
  },
  {
    id: "cartoon3d",
    nome: "3D educativo (Zack D)",
    icon: "🧑‍🎨",
    tagline: "Personaggi 3D da corto animato che spiegano.",
    quando: "Spiegazioni virali: il problema raccontato come una storia animata da 30 secondi.",
    immagine: "Pixar-like 3D animated short style: characters with slightly caricatured proportions, expressive eyes, warm cinematic lighting, or a glowing blue grid background for explanation beats.",
    video: "Fluid 3D animation like an animated short, exaggerated expressions, camera following the action.",
    serveAvatar: true,
  },
  {
    id: "claymation",
    nome: "Claymation",
    icon: "🏺",
    tagline: "Plastilina in stop-motion.",
    quando: "Si ferma il pollice: estetica artigianale che nel feed non assomiglia a niente.",
    immagine: "Claymation stop-motion: hand-modeled clay characters and objects with visible fingerprints, miniature set, warm studio light, shallow depth of field.",
    video: "Jerky stop-motion movement, perceived 12 fps, small position imperfections between frames.",
    serveAvatar: false,
  },
  {
    id: "animation2d",
    nome: "2D animato",
    icon: "✏️",
    tagline: "Cartoon illustrato con nomi e frecce.",
    quando: "Storie con protagonista nominato (\"Paolo russa da 10 anni…\") e frecce rosse.",
    immagine: "Clean 2D cartoon illustration: soft lines, pastel colors, expressive character in the center, optional hand-drawn red arrow pointing at the subject.",
    video: "Limited 2D animation: the character moves through key poses, background almost still.",
    serveAvatar: false,
  },
  {
    id: "talking_object",
    nome: "Oggetto parlante",
    icon: "🗣",
    tagline: "Il prodotto ha una bocca e ti parla.",
    quando: "Rottura del pattern: il bite stesso che si presenta e risponde alle obiezioni.",
    immagine: "The product anthropomorphized with a realistic expressive mouth, in a real scene (nightstand, bathroom), natural light, photorealistic rendering faithful to the real product.",
    video: "The object speaks with lip-synced mouth, small 'body' movements, fixed camera.",
    serveAvatar: false,
  },
  {
    id: "vsl",
    nome: "VSL b-roll",
    icon: "🎬",
    tagline: "Sequenze metaforiche + product shot, voce narrante.",
    quando: "Il video di vendita lungo: metafore visive (coltello nel riso), dettagli macro, niente volto fisso.",
    immagine: "High-contrast advertising still life: metaphorical object on a solid colored background, or a photorealistic macro detail of the problem/product, hard studio light.",
    video: "Advertising b-roll: slow camera moves on the subject, hard cuts, no on-screen speech (voiceover only).",
    serveAvatar: false,
  },
  {
    id: "singing",
    nome: "Jingle cantato",
    icon: "🎵",
    tagline: "Il messaggio diventa una canzone.",
    quando: "Ricordabilità pura: il jingle che resta in testa. L'audio musicale va prodotto a parte.",
    immagine: "Music-video scene: the character sings to camera, soft colored lights, a home environment transfigured into a concert.",
    video: "The character sings on beat, camera moving with the rhythm, music-video energy.",
    serveAvatar: true,
  },
  // ── Famiglia paper ───────────────────────────────────────────────────────
  // Cinque esecuzioni della stessa materia. Il blocco di stile va VERBATIM in
  // testa a ogni prompt: la coerenza fra le scene viene dalla ripetizione del
  // blocco, non da "stesso stile di prima" — che per il modello non significa
  // niente.
  {
    id: "paper_layered",
    nome: "Carta a strati",
    icon: "📄",
    famiglia: "paper",
    tagline: "Cartoncino impilato con spessore visibile.",
    quando: "La resa più sofisticata della famiglia: product shot, regalo, premium, spinte in profondità fra i piani.",
    immagine: "Layered papercraft world — everything built from stacked cardstock with visible paper thickness, deep layered depth between foreground, midground and background paper planes, layered cast shadows, paper quilling details, the camera inside the scene and the paper world extending past every edge of the frame.",
    video: "Subtle stepped motion, planar movement only: elements slide and pivot as flat planes, slow parallax push through the layered paper planes. No motion blur.",
    serveAvatar: false,
    fisicita: "Everything in frame is real physical paper, photographed — visible paper grain and fibers, cut edges showing paper thickness, real cast shadows, soft studio lighting, the paper scene filling the entire frame.",
    camera: "State where the camera sits INSIDE the world: eye level with the paper character, worm's-eye up at the cardstock shapes, or overhead onto the paper street.",
    moto: [
      { mossa: "Spinta in parallasse fra i piani", come: "slow push-in through the layered paper planes, parallax between foreground and background", resa: "buona" },
      { mossa: "Elemento che scorre o ruota", come: "the paper element slides across the frame, pivots at one corner", resa: "buona" },
      { mossa: "Elemento che entra con la sua ombra", come: "a paper element pops into frame with its shadow", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce un vettoriale piatto e digitale", rimedio: "Rimetti il blocco di fisicità parola per parola e aggiungi «everything in frame is real photographed paper»." },
      { sintomo: "Si vede l'oggetto artigianale da fuori: una scatola, un tavolo, una tavoletta", rimedio: "Togli «diorama», «shadow box», «tabletop», «model». Aggiungi «the paper scene fills the entire frame, the camera is inside the scene» e dichiara un angolo interno." },
      { sintomo: "Volti o etichette sfocati", rimedio: "Scrivi «papercraft», mai «paper cut», e allega il riferimento del prodotto o del personaggio." },
    ],
  },
  {
    id: "paper_cutout",
    nome: "Ritaglio piatto",
    icon: "✂️",
    famiglia: "paper",
    tagline: "Cartoncino piatto, pupazzi snodati.",
    quando: "Comicità, sketch, tono ironico, fascino low-fi.",
    immagine: "Flat construction-paper cutout scene — simple layered flat card shapes, snipped edges, visible paper grain, jointed paper puppet characters, soft drop shadows between the layers, bold flat colors, the scene filling the entire frame with the camera inside the paper world.",
    video: "Stop-motion cadence, 12 fps judder, slight frame-to-frame jitter, no motion blur. Jointed paper puppets pivot at the joints; one simple gesture per shot.",
    serveAvatar: false,
    fisicita: "Everything in frame is real physical paper, photographed — visible paper grain and fibers, cut edges showing paper thickness, real cast shadows, soft studio lighting, the paper scene filling the entire frame.",
    camera: "Dichiara l'angolo dall'interno della scena: all'altezza del pupazzo, dal basso, dall'alto.",
    moto: [
      { mossa: "Braccio snodato che si alza", come: "jointed paper puppet raises one arm, pivoting at the shoulder", resa: "media" },
      { mossa: "Elemento che scorre", come: "the paper element slides across the frame", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il movimento diventa fluido e la carta muore", rimedio: "Dichiara la cadenza: «12 fps judder, no motion blur», e tieni ogni movimento planare." },
      { sintomo: "«Stop motion» da solo scivola nella plastilina", rimedio: "Accoppialo sempre a «paper»: «handmade paper stop-motion»." },
    ],
  },
  {
    id: "paper_stopmotion",
    nome: "Carta fatta a mano",
    icon: "🧻",
    famiglia: "paper",
    tagline: "Bordi strappati, colla a vista, imperfezione voluta.",
    quando: "Calore artigianale e autenticità: la resa più efficace sui prodotti nel corto formato.",
    immagine: "Handmade paper stop-motion scene — torn paper edges, visible glue seams, construction-paper grain, hand-placed imperfection, soft practical lighting with visible falloff, the scene filling the entire frame.",
    video: "Stop-motion cadence, 12 fps judder, slight frame-to-frame jitter, no motion blur. Planar motion only.",
    serveAvatar: false,
    fisicita: "Everything in frame is real physical paper, photographed — visible paper grain and fibers, torn edges showing paper thickness, real cast shadows, soft practical lighting, the paper scene filling the entire frame.",
    camera: "Camera dentro la scena, angolo dichiarato in ogni prompt.",
    moto: [
      { mossa: "Pezzi che entrano ed escono", come: "the paper pieces slide in and settle into place with their shadows", resa: "buona" },
    ],
    errori: [
      { sintomo: "Deriva nel digitale", rimedio: "Blocco di fisicità verbatim in testa al prompt." },
    ],
  },
  {
    id: "paper_collage",
    nome: "Collage editoriale",
    icon: "🗞",
    famiglia: "paper",
    tagline: "Ritagli fotografici, giornale, nastro adesivo.",
    quando: "Argomentazioni, spiegazioni, storie con un protagonista umano. Il prodotto resta una foto ritagliata dentro il collage.",
    immagine: "Mixed-media paper collage world — the entire scene built from cutouts composed into one deep coherent scene: black-and-white photographic cutout faces on hand-drawn paper bodies, clothing collaged from colorful patterned paper, structures built from cardboard and newspaper fragments, vintage magazine clippings, washi tape strips and vintage stamps tucked through the scene, hand-drawn ink details over the paper, rich saturated collage colors against newsprint neutrals, the camera inside the scene.",
    video: "Stop-motion cadence, 12 fps judder, no motion blur. Cutouts slide and pivot as flat planes.",
    serveAvatar: false,
    fisicita: "Everything in frame is real physical paper, photographed — visible paper grain, scissor-cut edges showing thickness, real cast shadows, the collage scene filling the entire frame.",
    camera: "Camera dentro il mondo. Lo sfondo è scenario (cielo, strada, stanza), mai una tavola con sopra i pezzi incollati.",
    moto: [
      { mossa: "Ritaglio che scorre sul fondo", come: "the cutout slides across the collaged background", resa: "buona" },
    ],
    errori: [
      { sintomo: "Sembra una tavola con pezzi incollati sopra, non una scena", rimedio: "Componi ogni elemento in un mondo unico e profondo: lo sfondo dev'essere scenario, non un pannello dietro." },
      { sintomo: "L'etichetta del prodotto è sbagliata", rimedio: "Allega la foto del prodotto e descrivila come ritaglio fotografico: nel collage il prodotto resta fotografico." },
    ],
  },
  {
    id: "paper_origami",
    nome: "Origami",
    icon: "🕊",
    famiglia: "paper",
    tagline: "Tutto piegato, pieghe nette, pastelli.",
    quando: "Toni calmi e premium, eleganza, trasformazione: l'apertura a pop-up è di casa qui.",
    immagine: "Origami world scene — everything folded from paper with clean geometric creases: delicate origami figures, crisp angular folds on every object, pleated paper details, soft pastel-colored papers, soft diffused lighting casting gentle shadows that reveal the dimensional paper folds, the handcrafted feel of a stop-motion paper world, the scene filling the entire frame with the camera inside the paper world.",
    video: "Subtle stepped motion, no motion blur. Folds open and close; forms unfold into the next shape.",
    serveAvatar: false,
    fisicita: "Everything in frame is real physical folded paper, photographed — crisp crease lines, folded edges showing paper thickness, real cast shadows, soft diffused lighting, the scene filling the entire frame.",
    camera: "Camera dentro la scena, angolo dichiarato.",
    moto: [
      { mossa: "Forma che si apre piegandosi", come: "the folded form unfolds and rises like a pop-up spread", resa: "buona" },
    ],
    errori: [
      { sintomo: "Colori troppo saturi: l'origami perde le pieghe", rimedio: "Questa è l'unica corsia a pastello: superfici quiete, sono le ombre delle pieghe a reggere il fotogramma." },
    ],
  },
];

/** Gli stili di una famiglia: si presentano come menu numerato. */
export const famiglia = (nome: string) => STILI_AD.filter((s) => s.famiglia === nome);

export const STILE_DEFAULT = "ugc";

export function stileById(id: string | null | undefined): StileAd {
  return STILI_AD.find((s) => s.id === id) ?? STILI_AD[0];
}
