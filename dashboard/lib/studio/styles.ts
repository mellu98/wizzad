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
  /** suffisso di stile applicato a ogni generazione di frame */
  immagine: string;
  /** suffisso applicato alla generazione della clip */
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
    immagine: "Stile UGC autentico: girato con uno smartphone, luce naturale domestica, leggera grana, inquadratura a mezzo busto leggermente imperfetta, ambiente italiano vissuto. Nessuna estetica da studio, nessun trucco da set.",
    video: "Movimento naturale da video fatto in casa, camera quasi ferma con micro-oscillazioni da selfie, espressioni spontanee.",
    serveAvatar: true,
  },
  {
    id: "unboxing",
    nome: "Unboxing",
    icon: "📦",
    tagline: "Apre il pacco, prova il prodotto, verdetto.",
    quando: "Il flusso del tutorial MaxFusion: arrivo del pacco → prova → risultato 24 ore dopo.",
    immagine: "Scena di unboxing in salotto: pacco di cartone, mani in primo piano, prodotto ben visibile e fedele, luce da finestra, stile fotografico realistico da smartphone.",
    video: "Gesti delle mani realistici sul pacco e sul prodotto, camera fissa appoggiata, ritmo calmo.",
    serveAvatar: true,
  },
  {
    id: "podcast",
    nome: "Podcast clip",
    icon: "🎙",
    tagline: "Spezzone d'intervista con microfono.",
    quando: "Autorevolezza: il consiglio dell'esperto che sembra rubato a un episodio vero.",
    immagine: "Frame da studio podcast: microfono dinamico in primo piano, cuffie, luce calda soffusa, sfondo scuro con pannelli fonoassorbenti e insegna neon soft, inquadratura frontale a mezzo busto.",
    video: "Ripresa statica da podcast con taglio occasionale, il soggetto parla al microfono gesticolando poco.",
    serveAvatar: true,
  },
  {
    id: "skeleton",
    nome: "Scheletro / X-ray",
    icon: "🦴",
    tagline: "Il corpo traslucido che mostra cosa succede dentro.",
    quando: "Perfetto per il russamento: si VEDE la via aerea che vibra e poi si apre col bite.",
    immagine: "Corpo umano traslucido stile radiografia 3D: scheletro visibile, organi e vie aeree che si illuminano di arancione/azzurro incandescente, ambiente reale (camera da letto), resa cinematografica fotorealistica.",
    video: "Animazione medica 3D: l'area interessata pulsa e si illumina mentre la voce spiega, camera lenta che avvicina.",
    serveAvatar: false,
  },
  {
    id: "cartoon3d",
    nome: "3D educativo (Zack D)",
    icon: "🧑‍🎨",
    tagline: "Personaggi 3D da corto animato che spiegano.",
    quando: "Spiegazioni virali: il problema raccontato come una storia animata da 30 secondi.",
    immagine: "Stile corto animato 3D tipo Pixar: personaggi con proporzioni leggermente caricaturali, occhi espressivi, illuminazione cinematografica calda, oppure sfondo griglia blu luminosa per i passaggi spiegazione.",
    video: "Animazione 3D fluida da corto animato, espressioni marcate, camera che segue la scena.",
    serveAvatar: true,
  },
  {
    id: "claymation",
    nome: "Claymation",
    icon: "🏺",
    tagline: "Plastilina in stop-motion.",
    quando: "Si ferma il pollice: estetica artigianale che nel feed non assomiglia a niente.",
    immagine: "Stop-motion in plastilina: personaggi e oggetti modellati a mano con impronte visibili, set in miniatura, luce da studio calda, profondità di campo corta.",
    video: "Movimento a scatti da stop-motion, 12 fps percepiti, piccole imperfezioni di posizione fra i fotogrammi.",
    serveAvatar: false,
  },
  {
    id: "animation2d",
    nome: "2D animato",
    icon: "✏️",
    tagline: "Cartoon illustrato con nomi e frecce.",
    quando: "Storie con protagonista nominato (\"Paolo russa da 10 anni…\") e frecce rosse.",
    immagine: "Illustrazione cartoon 2D pulita: linee morbide, colori pastello, personaggio espressivo al centro, possibile freccia rossa disegnata che indica il soggetto.",
    video: "Animazione 2D limitata: il personaggio si muove per pose chiave, sfondo quasi fermo.",
    serveAvatar: false,
  },
  {
    id: "talking_object",
    nome: "Oggetto parlante",
    icon: "🗣",
    tagline: "Il prodotto ha una bocca e ti parla.",
    quando: "Rottura del pattern: il bite stesso che si presenta e risponde alle obiezioni.",
    immagine: "Il prodotto antropomorfizzato con una bocca espressiva realistica, in scena reale (comodino, bagno), luce naturale, resa fotorealistica dell'oggetto fedele al prodotto vero.",
    video: "L'oggetto parla con lip-sync sulla bocca, piccoli movimenti di 'corpo', camera fissa.",
    serveAvatar: false,
  },
  {
    id: "vsl",
    nome: "VSL b-roll",
    icon: "🎬",
    tagline: "Sequenze metaforiche + product shot, voce narrante.",
    quando: "Il video di vendita lungo: metafore visive (coltello nel riso), dettagli macro, niente volto fisso.",
    immagine: "Still life pubblicitario ad alto contrasto: oggetto metaforico su fondo colorato pieno, oppure dettaglio macro fotorealistico del problema/prodotto, luce dura da studio.",
    video: "B-roll pubblicitario: movimenti lenti di camera sul soggetto, stacchi netti, nessun parlato in scena (voce narrante fuori campo).",
    serveAvatar: false,
  },
  {
    id: "singing",
    nome: "Jingle cantato",
    icon: "🎵",
    tagline: "Il messaggio diventa una canzone.",
    quando: "Ricordabilità pura: il jingle che resta in testa. L'audio musicale va prodotto a parte.",
    immagine: "Scena da videoclip musicale: il personaggio canta verso camera, luci colorate morbide, ambiente domestico trasfigurato da concerto.",
    video: "Il personaggio canta a tempo, camera che si muove sul ritmo, energia da videoclip.",
    serveAvatar: true,
  },
];

export const STILE_DEFAULT = "ugc";

export function stileById(id: string | null | undefined): StileAd {
  return STILI_AD.find((s) => s.id === id) ?? STILI_AD[0];
}
