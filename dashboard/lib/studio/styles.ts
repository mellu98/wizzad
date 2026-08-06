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
  /**
   * Il motore che rende meglio QUESTO stile (model_id del catalogo).
   * Entra nella catena di scelta dopo la preferenza esplicita e quella del
   * progetto: uno stile dichiara il suo motore solo dove c'è evidenza reale,
   * non per completezza.
   */
  motori?: { image?: string; video?: string };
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
    motori: { video: "google/veo3-fast" },
    fisicita: "Shot on a phone by the person themselves — slightly off-centre framing, natural window light with visible falloff, real lived-in clutter in the background, sensor grain in the shadows. No colour grading, no rim light, no styled set.",
    camera: "Braccio teso, appena sopra l'altezza degli occhi, mezzo busto. È l'angolo del selfie a dire «vero»: da altezza treppiede diventa uno spot.",
    moto: [
      { mossa: "Parla guardando in camera", come: "the person talks straight to the lens, subtle handheld micro-shake, spontaneous expression", resa: "buona" },
      { mossa: "Mostra il prodotto in mano", come: "the person raises the product into frame and holds it toward the lens", resa: "buona" },
      { mossa: "Si sposta in un'altra stanza", come: "the person walks while holding the phone", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce uno spot: luce perfetta, fondo pulito", rimedio: "Rimetti il blocco di fisicità: «no colour grading, no rim light, no styled set» e chiedi disordine reale sul fondo." },
      { sintomo: "Il volto cambia fra una scena e l'altra", rimedio: "Questo formato vive sull'avatar: senza foto di riferimento bloccate ogni clip è un'altra persona. Lo Studio rifiuta la generazione se il motore non accetta riferimenti." },
      { sintomo: "Le mani stringono un prodotto che non è il tuo", rimedio: "Dichiara le mani nella scena (`prodotto` o `libere`). Se non lo fai, il modello ci mette qualcosa." },
    ],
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
    fisicita: "Real cardboard and real product, photographed on a phone propped against something — window light from one side, real table surface with its own marks, hands with real skin texture.",
    camera: "Telefono appoggiato, inquadratura fissa dall'alto sul tavolo o frontale sul busto. Le mani entrano nel quadro, la camera no.",
    moto: [
      { mossa: "Mani che aprono il pacco", come: "hands open the cardboard package, the flaps lifting, camera locked off", resa: "buona" },
      { mossa: "Prodotto sollevato verso l'obiettivo", come: "hands lift the product toward the lens and turn it slowly", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il prodotto dentro la scatola non è il tuo", rimedio: "Allega la foto reale come riferimento in ogni scena dell'unboxing, non solo nella prima." },
      { sintomo: "Le mani hanno sei dita", rimedio: "Tieni le mani a una sola azione per clip e riduci la durata: più cose fanno, più si sfaldano." },
    ],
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
    motori: { video: "google/veo3-fast" },
    fisicita: "A real room with acoustic treatment and practical lights — the microphone is a real dynamic mic with its own weight and shadow, the background falls into darkness. Cinematic but not glossy.",
    camera: "Fissa, frontale, mezzo busto, microfono in primo piano leggermente fuori fuoco. Una sola inquadratura per scena.",
    moto: [
      { mossa: "Parla al microfono", come: "the subject talks into the microphone, minimal gesturing, camera locked off", resa: "buona" },
      { mossa: "Si sporge in avanti sulla frase forte", come: "the subject leans toward the microphone on the key line", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il microfono si deforma o sparisce", rimedio: "Tienilo in primo piano e fuori fuoco: descriverlo in dettaglio lo fa inventare." },
      { sintomo: "Sembra uno studio TV", rimedio: "«the background falls into darkness», niente luci colorate a parte una insegna al neon soffusa." },
    ],
  },
  {
    id: "skeleton",
    nome: "Scheletro / X-ray",
    icon: "🦴",
    famiglia: "spiegazione",
    tagline: "Il corpo traslucido che mostra cosa succede dentro.",
    quando: "Perfetto per il russamento: si VEDE la via aerea che vibra e poi si apre col bite.",
    immagine: "Translucent human body in 3D X-ray style: visible skeleton, organs and airways glowing incandescent orange/blue, real environment (bedroom), photorealistic cinematic rendering.",
    video: "3D medical animation: the affected area pulses and glows while the voiceover explains, slow push-in camera.",
    serveAvatar: false,
    fisicita: "The body is translucent and volumetric — light passes through it, the internal structures glow from within, the surrounding room stays photoreal and unlit by the glow. Not a flat medical diagram, not an overlay on a photo.",
    camera: "Una sola inquadratura per scena, sempre sulla zona che stai spiegando: mezzo busto sul collo e la gola. Il push-in va dichiarato, altrimenti il modello stacca e perdi l'anatomia.",
    moto: [
      { mossa: "La via aerea vibra e si restringe", come: "the glowing airway vibrates and collapses inward, the glow flickering with each vibration", resa: "buona" },
      { mossa: "Spinta lenta sulla zona", come: "slow push-in toward the glowing area, everything else holding still", resa: "buona" },
      { mossa: "La via si apre col dispositivo", come: "the airway opens and the glow steadies into a smooth continuous channel", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce un'illustrazione medica piatta", rimedio: "Rimetti il blocco di fisicità: «translucent and volumetric, light passes through». Il modello per difetto disegna un diagramma." },
      { sintomo: "L'anatomia è sbagliata o inventata", rimedio: "Non descrivere l'anatomia in dettaglio: dì SOLO la zona e cosa fa. Più dettagli anatomici chiedi, più il modello inventa strutture che non esistono." },
      { sintomo: "Il bagliore illumina tutta la stanza", rimedio: "Aggiungi «the surrounding room stays unlit by the glow»." },
    ],
  },
  {
    id: "cartoon3d",
    nome: "3D educativo (Zack D)",
    icon: "🧑‍🎨",
    famiglia: "spiegazione",
    tagline: "Personaggi 3D da corto animato che spiegano.",
    quando: "Spiegazioni virali: il problema raccontato come una storia animata da 30 secondi.",
    immagine: "Pixar-like 3D animated short style: characters with slightly caricatured proportions, expressive eyes, warm cinematic lighting, or a glowing blue grid background for explanation beats.",
    video: "Fluid 3D animation like an animated short, exaggerated expressions, camera following the action.",
    serveAvatar: true,
    fisicita: "Rendered 3D animation with subsurface-scattered skin, soft shadows and depth of field — a frame from an animated feature, not a game engine screenshot and not a plastic toy render.",
    camera: "Inquadratura piena sul personaggio, all'altezza dei suoi occhi. Sui beat di spiegazione si passa al fondo a griglia blu con l'oggetto al centro.",
    moto: [
      { mossa: "Espressione che cambia sulla battuta", come: "the character's expression shifts with the line, eyebrows and mouth leading", resa: "buona" },
      { mossa: "Camera che segue l'azione", come: "the camera follows the character's movement, keeping them centered", resa: "buona" },
      { mossa: "Oggetto che ruota sul fondo a griglia", come: "the object rotates slowly on the blue grid background", resa: "buona" },
    ],
    errori: [
      { sintomo: "Sembra un rendering di plastica", rimedio: "Aggiungi «subsurface-scattered skin, soft shadows, depth of field» e togli ogni parola tipo «3D render» o «CGI»." },
      { sintomo: "Il personaggio cambia faccia fra le scene", rimedio: "Questo formato vive su un avatar: allega le sue foto di riferimento e ripeti la descrizione in ogni prompt." },
    ],
  },
  {
    id: "animation2d",
    nome: "2D animato",
    icon: "✏️",
    famiglia: "spiegazione",
    tagline: "Cartoon illustrato con nomi e frecce.",
    quando: "Storie con protagonista nominato (\"Paolo russa da 10 anni…\") e frecce rosse.",
    immagine: "Clean 2D cartoon illustration: soft lines, pastel colors, expressive character in the center, optional hand-drawn red arrow pointing at the subject.",
    video: "Limited 2D animation: the character moves through key poses, background almost still.",
    serveAvatar: false,
    fisicita: "Flat 2D illustration with visible line work and paper-flat colour fills — no 3D shading, no gradients on the character, no photographic elements.",
    camera: "Il 2D non ha camera: dichiara la composizione. Personaggio al centro, fondo tenuto quasi fermo.",
    moto: [
      { mossa: "Pose chiave, fondo fermo", come: "limited animation: the character moves through key poses, the background holds almost still", resa: "buona" },
      { mossa: "Freccia disegnata che compare", come: "a hand-drawn red arrow draws itself in, pointing at the subject", resa: "media" },
    ],
    errori: [
      { sintomo: "Il fondo si anima e la scena diventa confusa", rimedio: "«the background holds almost still» va in ogni prompt: l'animazione limitata è il punto, non un limite." },
      { sintomo: "Le scritte a schermo escono storpiate", rimedio: "Non chiedere testo dentro l'immagine. I nomi e le scritte si mettono in montaggio, dove sono leggibili e si correggono gratis." },
    ],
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
    motori: { video: "google/veo3-fast" },
    fisicita: "The product stays exactly the real product — same shape, same colour, same proportions. Only a mouth is added, cut into its surface, made of the same material. No eyes, no arms, no face: a mouth and nothing else.",
    camera: "Camera fissa, ravvicinata sull'oggetto, all'altezza della sua «bocca». Se la camera si muove, il lip-sync si stacca.",
    moto: [
      { mossa: "Parla in lip-sync", come: "the mouth moves in accurate lip-sync with the line, the rest of the object still", resa: "buona" },
      { mossa: "Piccolo dondolio del corpo", come: "the object tilts and rocks slightly as it speaks, staying in place", resa: "media" },
      { mossa: "Salto o camminata", come: "the object hops across the surface", resa: "scarsa" },
    ],
    errori: [
      { sintomo: "Spuntano occhi, braccia, una faccia intera", rimedio: "«a mouth and nothing else, no eyes, no arms» va ripetuto in ogni prompt: il modello per difetto antropomorfizza tutto." },
      { sintomo: "Il prodotto non è più il tuo", rimedio: "Allega sempre la foto reale come riferimento e scrivi «faithful to the reference product»." },
      { sintomo: "La bocca è appiccicata sopra", rimedio: "«the mouth is cut into its surface, made of the same material»." },
    ],
  },
  // ── Famiglia artigianale ─────────────────────────────────────────────────
  // Stessa logica della carta: il materiale è il personaggio. La cadenza a
  // scatti va dichiarata sempre, perché il default dei modelli video è fluido
  // e la fluidità uccide lo stop-motion.
  {
    id: "claymation",
    nome: "Claymation",
    icon: "🏺",
    famiglia: "artigianale",
    tagline: "Plastilina in stop-motion.",
    quando: "Si ferma il pollice: estetica artigianale che nel feed non assomiglia a niente.",
    immagine: "Claymation stop-motion: hand-modeled clay characters and objects with visible fingerprints, miniature set, warm studio light, shallow depth of field.",
    video: "Jerky stop-motion movement, perceived 12 fps, small position imperfections between frames.",
    serveAvatar: false,
    fisicita: "Everything in frame is real modelling clay, photographed — visible thumbprints and tool marks in the surface, slightly uneven shapes, real cast shadows on a miniature set.",
    camera: "Camera dentro il set in miniatura, all'altezza del personaggio di plastilina. Mai un'inquadratura che mostri il tavolo attorno al set.",
    moto: [
      { mossa: "Camminata a scatti", come: "jerky stop-motion walk, 12 fps judder, the shape wobbling slightly between frames", resa: "buona" },
      { mossa: "Forma che si trasforma", come: "the clay shape squashes and reforms into the next shape, frame by frame", resa: "buona" },
      { mossa: "Parlato in lip-sync", come: "the clay mouth moves in stepped lip-sync", resa: "media" },
    ],
    errori: [
      { sintomo: "Il movimento è fluido e sembra 3D", rimedio: "«12 fps judder, no motion blur, small position imperfections between frames» in ogni prompt video." },
      { sintomo: "La plastilina diventa liscia e perfetta", rimedio: "«visible thumbprints and tool marks, slightly uneven shapes»: è l'imperfezione a dire che è vera." },
    ],
  },
  {
    id: "feltro",
    nome: "Feltro e lana",
    icon: "🧶",
    famiglia: "artigianale",
    tagline: "Personaggi infeltriti a mano, lana cotta, punto visibile.",
    quando: "Tono dolce e rassicurante: sonno, notte, famiglia, cura. Dove la plastilina è comica, la lana è tenera.",
    immagine: "Needle-felted wool world — characters and objects felted from carded wool with visible fibre texture and stitch lines, slightly fuzzy silhouettes catching the light, knitted and woven fabric surfaces, a soft miniature set, warm lamp light, shallow depth of field, the scene filling the entire frame with the camera inside the felted world.",
    video: "Stop-motion cadence, 12 fps judder, no motion blur. Soft squashy movement: the wool compresses where it touches and springs back.",
    serveAvatar: false,
    fisicita: "Everything in frame is real felted wool and fabric, photographed — visible individual fibres, fuzzy backlit edges, stitch and seam lines, real cast shadows, the felted scene filling the entire frame.",
    camera: "Camera dentro la scena, all'altezza del personaggio di lana. La luce va di taglio o da dietro: sono i peli illuminati sul bordo a dire «lana» invece di «peluche 3D».",
    moto: [
      { mossa: "Personaggio che si muove morbido", come: "the felted character moves in stepped stop-motion, the wool compressing where it touches the surface", resa: "buona" },
      { mossa: "Coperta o tessuto che si stende", come: "the knitted fabric unfolds and settles, fibres catching the light", resa: "buona" },
      { mossa: "Espressione facciale", come: "the felted face changes expression", resa: "scarsa" },
    ],
    errori: [
      { sintomo: "Esce un peluche 3D lucido", rimedio: "«real felted wool, visible individual fibres, fuzzy backlit edges» e togli ogni «plush», «toy», «render»." },
      { sintomo: "I volti di lana escono deformati", rimedio: "Questo stile non regge le espressioni: tieni i volti semplici e affida l'emozione alla posa e alla voce." },
    ],
  },
  {
    id: "miniatura",
    nome: "Miniatura tilt-shift",
    icon: "🏘",
    famiglia: "artigianale",
    tagline: "Il mondo vero, ma in scala di plastico.",
    quando: "Metafore su larga scala: la notte di un quartiere intero, il viaggio del prodotto, il «prima e dopo» di una città che dorme.",
    immagine: "Miniature model world shot with a tilt-shift lens — a real environment built as a hand-made scale model, extremely shallow band of focus with the top and bottom of the frame falling off into blur, saturated colours, hard directional light like a photographed diorama, the model filling the entire frame.",
    video: "Slight time-lapse cadence on the moving elements, the camera itself moving slowly and steadily. The shallow focus band stays fixed while things move through it.",
    serveAvatar: false,
    fisicita: "A real physical scale model, photographed — visible model-making materials, painted surfaces, tiny hand-placed details, the shallow tilt-shift focus band selling the miniature scale.",
    camera: "Alto e in diagonale, come si guarda un plastico. È l'angolo, non l'effetto, a far leggere la miniatura: da altezza uomo il trucco svanisce.",
    moto: [
      { mossa: "Elementi che scorrono in time-lapse", come: "the miniature vehicles and figures move in slight time-lapse, the focus band holding still", resa: "buona" },
      { mossa: "Camera che scivola sul plastico", come: "slow steady camera glide across the model", resa: "buona" },
    ],
    errori: [
      { sintomo: "Sembra una foto vera sfocata, non una miniatura", rimedio: "Dichiara l'angolo dall'alto e i materiali del modellino: senza quelli il tilt-shift è solo sfocatura." },
    ],
  },
  // ── Testo e sensoriale ───────────────────────────────────────────────────
  {
    id: "tipografia",
    nome: "Tipografia cinetica",
    icon: "🔠",
    tagline: "Nessun volto, nessun attore: parlano le parole.",
    quando: "Il formato più economico e il più veloce da iterare: si testa l'angolo prima di pagare le clip. Ottimo su statistiche, obiezioni, confronti.",
    immagine: "Bold kinetic typography frame: a few large words filling the frame on a flat saturated background or a single macro product detail, heavy sans-serif type, strong colour contrast, one idea per frame.",
    video: "The words snap in on the beat of the voiceover — no easing, hard cuts between statements. Background almost still.",
    serveAvatar: false,
    fisicita: "Flat graphic design, not a photograph of a screen — solid colour fields, crisp type edges, no texture, no lighting.",
    camera: "Nessuna camera: è grafica. Una sola idea per fotogramma.",
    moto: [
      { mossa: "Parole che entrano a scatto sul beat", come: "the words snap in on the beat, no easing", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il testo esce con lettere storpiate", rimedio: "È il difetto strutturale del formato: **non generare il testo col modello**. Genera il fondo e metti le parole in montaggio, dove sono leggibili e si correggono gratis. Il pacchetto Remotion le anima già sui tempi della voce." },
    ],
  },
  {
    id: "asmr",
    nome: "ASMR macro",
    icon: "🫧",
    tagline: "Dettaglio ravvicinatissimo, niente parlato, tutto suono.",
    quando: "Hook puro: i primi tre secondi di un'ad che deve fermare il pollice. Non regge da sola un'ad intera — apre e passa la palla.",
    immagine: "Extreme macro product shot: the surface filling the entire frame, razor-thin depth of field, soft directional light raking across the texture, tiny particles and moisture catching the light, photoreal.",
    video: "Extremely slow macro move across the surface, one continuous shot, no cuts. No speech: the sound is the material itself.",
    serveAvatar: false,
    fisicita: "Photoreal macro photography — real surface texture, real specular highlights, razor-thin focus. Not a 3D product render.",
    camera: "Macro, distanza di pochi centimetri, un movimento solo per clip. Ogni taglio rompe l'effetto.",
    moto: [
      { mossa: "Scorrimento lentissimo sulla superficie", come: "extremely slow macro glide across the surface, one continuous shot", resa: "buona" },
      { mossa: "Mani che toccano il prodotto", come: "hands enter frame and slowly handle the product", resa: "media" },
    ],
    errori: [
      { sintomo: "Sembra un render pubblicitario", rimedio: "«photoreal macro photography, real specular highlights» e togli ogni «product render» o «studio 3D»." },
      { sintomo: "Il video ha musica generica e perde l'effetto", rimedio: "L'ASMR vive sull'audio del materiale. La clip nasce muta: il suono si mette in montaggio." },
    ],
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
    fisicita: "Photographed objects under hard studio light — real specular highlights, real shadows with defined edges, tangible surfaces. Not a 3D product render, not a composite.",
    camera: "Un movimento solo per clip, lento. Nessun volto che parla: il parlato sta tutto nella voce fuori campo.",
    moto: [
      { mossa: "Spinta lenta sull'oggetto", come: "slow push-in on the object, everything else still", resa: "buona" },
      { mossa: "Carrello laterale", come: "slow lateral dolly across the subject", resa: "buona" },
      { mossa: "Il gesto metaforico", come: "the action happens once, slowly, centred in frame", resa: "media" },
    ],
    errori: [
      { sintomo: "Compare qualcuno che parla e rompe la voce fuori campo", rimedio: "«no on-screen speech, nobody speaks to camera» in ogni prompt video di questo stile." },
      { sintomo: "La metafora non si legge", rimedio: "Una metafora per clip, al centro, su fondo tinta unita. Due idee nello stesso fotogramma non si leggono a scorrimento." },
    ],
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
    fisicita: "A real home transfigured by coloured practical lights — real light spill on the walls, real shadows, phone-camera grain. A music video shot at home, not a stage set.",
    camera: "Frontale, mezzo busto, la camera si muove col ritmo. Il taglio va sul beat, non a metà frase.",
    moto: [
      { mossa: "Canta a tempo", come: "the character sings on beat with accurate lip-sync, camera drifting with the rhythm", resa: "media" },
    ],
    errori: [
      { sintomo: "Il lip-sync non tiene il canto", rimedio: "Il canto è più difficile del parlato: tieni le clip corte (5-8s) e ripeti la frase due volte nel prompt, istruzione e script." },
      { sintomo: "La musica non combacia col video", rimedio: "Produci PRIMA la traccia, poi genera le clip sulla sua durata. Al contrario si rigenera tutto." },
    ],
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
    motori: { image: "nano-banana-2" },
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
    motori: { image: "nano-banana-2" },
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
    motori: { image: "nano-banana-2" },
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
    motori: { image: "nano-banana-2" },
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
    motori: { image: "nano-banana-2" },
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
