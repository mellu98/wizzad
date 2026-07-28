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
  /** suffisso per i MODELLI (in inglese: lo seguono meglio) — frame */
  immagine: string;
  /** suffisso per i MODELLI (in inglese) — clip */
  video: string;
  /** true se il formato vive su un personaggio ricorrente */
  serveAvatar: boolean;
};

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
];

export const STILE_DEFAULT = "ugc";

export function stileById(id: string | null | undefined): StileAd {
  return STILI_AD.find((s) => s.id === id) ?? STILI_AD[0];
}
