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
  /**
   * true se lo stile vive di testo DENTRO la scena (lavagnetta, cartello):
   * la regola «niente testo nel girato» si rovescia — il testo dettato
   * parola per parola nella regia va scritto in scena, tutto il resto no.
   */
  testoInScena?: boolean;
  /**
   * true se il personaggio è il PRODOTTO (oggetto parlante): l'identità la
   * fanno le foto del prodotto dalla Bibbia, non i volti degli avatar —
   * che per questo stile non vanno mai allegati.
   */
  prodottoComeVolto?: boolean;
  /**
   * Il formato è un DIALOGO fra due persone: chi conduce e chi risponde.
   *
   * Non è un dettaglio di regia — cambia come si scrive. Un'intervista non è
   * un monologo spezzato in due: la domanda esiste per aprire la risposta, e
   * chi la fa non vende. Dichiararlo qui fa sì che il copy nasca a botta e
   * risposta e che ogni scena alleghi il volto giusto invece che sempre lo
   * stesso.
   */
  dueVoci?: { conduce: string; risponde: string };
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

/**
 * Le transizioni della famiglia clay: la plastilina è l'unico materiale in cui
 * la metamorfosi continua sembra nativa. Regola della coppia di frame: UN
 * oggetto àncora presente in entrambi (di solito il prodotto), stessa scala,
 * stesse reference allegate a tutti e due — e il ponte è UNA azione fisica.
 */
export const TRANSIZIONI_CLAY = [
  { nome: "La scena si scioglie", prompt: "the scene melts into a swirled plasticine pool while the product stays standing; the next scene rises from the pool" },
  { nome: "Impastata e riformata", prompt: "the clay scene kneads and reshapes itself into the next scene" },
  { nome: "Palla di plastilina", prompt: "the scene rolls up into a single clay ball and unfolds as the next scene" },
  { nome: "Il prodotto si assembla", prompt: "clay coils and pellets roll in and assemble the product piece by piece (build-up reveal)" },
  { nome: "Sbavatura che pulisce", prompt: "a clay smear wipes across the frame, revealing the next scene behind it" },
  { nome: "Mano che riscolpisce", prompt: "a real hand enters the miniature set and re-sculpts one object into another (hand-of-god)" },
  { nome: "Spinta in macro", prompt: "slow push-in from mid shot to a macro on the product, fingerprints filling the frame" },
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
    camera: "Arm's-length selfie camera held slightly above eye level, waist-up framing — a genuine handheld selfie angle, never a tripod-height studio shot.",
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
    camera: "Phone propped up and static: a fixed top-down framing on the table, or a fixed frontal framing on the torso. Hands enter the frame; the camera never moves.",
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
    dueVoci: { conduce: "intervistatore", risponde: "ospite" },
    motori: { video: "google/veo3-fast" },
    fisicita: "A real room with acoustic treatment and practical lights — the microphone is a real dynamic mic with its own weight and shadow, the background falls into darkness. Cinematic but not glossy.",
    camera: "Fixed frontal camera, waist-up, a podcast microphone in the foreground slightly out of focus. One single framing per scene.",
    moto: [
      { mossa: "Parla al microfono", come: "the subject talks into the microphone, minimal gesturing, camera locked off", resa: "buona" },
      { mossa: "Si sporge in avanti sulla frase forte", come: "the subject leans toward the microphone on the key line", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il microfono si deforma o sparisce", rimedio: "Tienilo in primo piano e fuori fuoco: descriverlo in dettaglio lo fa inventare." },
      { sintomo: "Sembra uno studio TV", rimedio: "«the background falls into darkness», niente luci colorate a parte una insegna al neon soffusa." },
    ],
  },
  // ── Famiglia skeleton ────────────────────────────────────────────────────
  // Dalla skill Starpop: lo scheletro è un HERO CHARACTER — lo stesso in ogni
  // beat, il character sheet è bloccato e non si tocca fra le scene. Formato
  // voce-prima: la narrazione si genera intera, le clip nascono MUTE e si
  // stendono sopra. Il flow naturale è «Che succede se…» con la scala
  // (Giorno 1 → 30 → 365), in catalogo come flow `skeleton_scala`.
  {
    id: "skeleton",
    nome: "X-Ray con organi",
    icon: "🦴",
    famiglia: "skeleton",
    tagline: "Corpo traslucido: scheletro + organi che brillano.",
    quando: "Salute, corpo, integratori, «cosa succede dentro di te». Perfetto per il russamento: si VEDE la via aerea.",
    immagine: "A translucent glowing anatomical human body revealing the full white skeleton PLUS visible internal organs (heart, lungs, intestines) glowing red and orange through a blue-tinted translucent skin outline, with large expressive cartoon eyes. Same character in every beat. Clean sci-fi medical 3D render, cool blue translucent body with warm organ glow, soft rim light.",
    video: "Clean sci-fi medical 3D animation: the affected area pulses and glows while the voiceover explains, slow push-in camera. Silent clip: the narration is laid over in the edit.",
    serveAvatar: false,
    fisicita: "The body is translucent and volumetric - light passes through it, the organs glow from within. Not a flat medical diagram, not an overlay on a photo. Large expressive cartoon eyes: emotive, lovable, never scary.",
    camera: "One framing per beat, tight on the body area the current line is describing. Real environment with an x-ray glow, or a clean blue backdrop.",
    moto: [
      { mossa: "La zona pulsa mentre la voce spiega", come: "the glowing area pulses in rhythm while everything else holds", resa: "buona" },
      { mossa: "Spinta lenta sulla zona", come: "slow push-in toward the glowing area", resa: "buona" },
    ],
    errori: [
      { sintomo: "Esce un diagramma medico piatto", rimedio: "«translucent and volumetric, light passes through» — e gli occhi cartoon grandi: senza, diventa spaventoso invece che adorabile." },
      { sintomo: "Il personaggio cambia fra i beat", rimedio: "Character sheet VERBATIM in ogni prompt + la reference hero riallegata. Mai derivare un beat dall'output del precedente: la deriva si accumula." },
      { sintomo: "Due idee nello stesso beat", rimedio: "Una riga di voce = un beat = un gradino della scala. Due idee ammazzano il ritmo." },
    ],
  },
  {
    id: "skeleton_cinema",
    nome: "Scheletro cinematografico",
    icon: "💀",
    famiglia: "skeleton",
    tagline: "Ossa avorio, occhioni cartoon, mondi fotorealistici.",
    quando: "Il default della famiglia: scenari d'epoca o trasformazioni («e se lo usassi per 30 giorni?»). Il look provato dagli Shorts virali.",
    immagine: "A full anatomical skeleton with natural adult human proportions, tall and lanky, smooth ivory-cream bones with realistic bone detail (NOT toy-smooth, NOT chibi, NOT scary), and large expressive cartoon eyes with white sclera and dark pupils set in the eye sockets, giving an emotive, lovable face. No clothing. Same character in every beat. Cinematic 3D animated render, photoreal environment, warm color grade, soft volumetric light with drifting steam and atmosphere, shallow depth of field.",
    video: "Cinematic 3D animation, the skeleton acts out the beat with expressive body language, one camera move per beat. Silent clip: the narration is laid over in the edit.",
    serveAvatar: false,
    fisicita: "Ivory-cream bones with realistic detail — never toy-smooth, never chibi, never scary. The cartoon eyes with white sclera and dark pupils are what make it lovable: they ride in every prompt.",
    camera: "Vary the shot along the arc: wide establishing shot → medium shot → two-shot with a human reacting → close-up on the product → final triumph. Reacting bystanders amplify the arc.",
    moto: [
      { mossa: "Vive la scena del gradino", come: "the skeleton performs the beat's action, one clear gesture, reacting extras behind", resa: "buona" },
      { mossa: "Comparse che reagiscono", come: "bystanders turn their heads and react to the skeleton", resa: "buona" },
      { mossa: "Trionfo finale", come: "the skeleton sits crowned, admirers around, slow push-in", resa: "buona" },
    ],
    errori: [
      { sintomo: "Diventa carino/chibi senza chiederlo", rimedio: "«NOT toy-smooth, NOT chibi» sta nel blocco per questo. Il mascotte tenero è un'altra corsia, si sceglie apposta." },
      { sintomo: "Fa paura", rimedio: "Gli occhioni cartoon con sclera bianca sono la riga portante: senza, è un memento mori." },
    ],
  },
  {
    id: "skeleton_vestito",
    nome: "Scheletro vestito",
    icon: "🎩",
    famiglia: "skeleton",
    tagline: "Lo stesso scheletro, guardaroba a tema completo.",
    quando: "Prodotti indossabili, moda, lifestyle, identità: il vestito È il messaggio.",
    immagine: "The same friendly skeleton (ivory bones, large expressive cartoon eyes with white sclera and dark pupils) wearing a complete themed wardrobe; skull, hands and any exposed bones still visible. Same character in every beat. Cinematic 3D animated render, photoreal environment, warm color grade, soft volumetric light, shallow depth of field.",
    video: "Cinematic 3D animation, the dressed skeleton acts out the beat, one camera move per beat. Silent clip: the narration is laid over in the edit.",
    serveAvatar: false,
    fisicita: "Il guardaroba si dichiara per esteso nel blocco (es. «tailored suit / cowboy attire / varsity jacket and cap») e NON cambia fra i beat: è parte del character sheet.",
    camera: "Vary the shot along the arc as in a cinematic sequence, with bystanders reacting.",
    moto: [
      { mossa: "Vive la scena vestito a tema", come: "the dressed skeleton performs the beat's action", resa: "buona" },
    ],
    errori: [
      { sintomo: "Il vestito cambia fra i beat", rimedio: "Il guardaroba sta nel character sheet, per esteso, identico in ogni prompt." },
    ],
  },
  {
    id: "skeleton_mascotte",
    nome: "Mascotte tenera",
    icon: "🍬",
    famiglia: "skeleton",
    tagline: "Chibi, testona tonda, finitura da giocattolo.",
    quando: "SOLO brand volutamente giocosi e leggeri. Mai come ripiego: si sceglie apposta.",
    immagine: "A cute chibi cartoon skeleton with an oversized round skull, big adorable eyes, a small rounded body, and smooth toy-like bones; bright, friendly, non-scary. Same character in every beat. Playful Pixar-style 3D animated render, simple clean pastel background, soft even studio lighting, glossy finish.",
    video: "Playful 3D animation, bouncy simple movement, one gesture per beat. Silent clip: the narration is laid over in the edit.",
    serveAvatar: false,
    fisicita: "Toy-like e lucido È il punto qui — l'unica corsia della famiglia dove «smooth» e «glossy» sono giusti.",
    camera: "Simple pastel backdrop, flat even studio light: the mascot fills the frame and is the only focus.",
    moto: [
      { mossa: "Saltella e gesticola", come: "the chibi skeleton bounces and gestures playfully", resa: "buona" },
    ],
    errori: [
      { sintomo: "È stata scelta come default", rimedio: "Questa corsia è per brand giocosi DI PROPOSITO. Per tutto il resto: Scheletro cinematografico." },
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
    camera: "Full framing on the character, camera at the character's eye level. On explanation beats, a blue grid background with the object centered.",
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
    camera: "Flat 2D composition, stated explicitly: character centered, background held almost still.",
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
    // Il meccanismo in CGI: la ripresa che nessun creator può girare.
    //
    // Il vantaggio di questo stile non è la bellezza, è l'ACCESSO: la camera
    // entra dove una telecamera non entra — nell'intestino, nell'articolazione,
    // nel follicolo. È l'unico modo di far vedere un problema invisibile, e
    // trasforma la spiegazione del meccanismo — la parte noiosa che ogni ad in
    // UGC attraversa di corsa — nella parte più guardabile.
    //
    // La regola di conformità vale qui più che altrove: la metafora visiva
    // porta il dramma, così il copy non deve esagerare. Un palloncino che si
    // sgonfia dice quello che una promessa sul peso non può dire.
    id: "cgi_meccanismo",
    nome: "Meccanismo in CGI",
    icon: "🔬",
    famiglia: "spiegazione",
    tagline: "La camera entra nel corpo: il problema invisibile si vede.",
    quando: "Quando il problema è dentro e non si può filmare: intestino, articolazione, follicolo, cuoio capelluto, sottopelle. È la ripresa che nessun creator può girare, e regge da sola tutta la spiegazione del meccanismo.",
    immagine:
      "Hyperreal medical CGI cutaway: photoreal anatomical cross-section rendered like a broadcast science documentary, wet subsurface-scattered tissue with real translucency, volumetric light shafts through the interior, shallow macro depth of field, dark background falling off around a single lit structure.",
    video:
      "Slow continuous endoscopic camera travel through the interior, the tissue reacting as the camera passes. One clear structure in focus at a time. No cuts inside the shot, no strobing, no text overlays.",
    serveAvatar: false,
    fisicita:
      "Photoreal 3D medical render with wet translucent tissue, subsurface scattering and real volumetric lighting — not a flat medical diagram, not a plastic anatomy model, not a cartoon.",
    camera:
      "The camera is INSIDE the body, endoscopic: it travels forward slowly along the structure at close range. State the structure it travels through. Never a full-body view from outside — that is a diagram, and a diagram does not hold anyone.",
    moto: [
      { mossa: "Viaggio endoscopico in avanti", come: "slow forward endoscopic travel along the interior, tissue passing close to the lens", resa: "buona" },
      { mossa: "Il danno che avanza", come: "the damage spreads visibly across the tissue as the camera holds on it", resa: "buona" },
      { mossa: "Il rimedio che si diffonde", come: "a warm glow spreads through the tissue from one point outward, the inflamed red receding as it passes", resa: "buona" },
      { mossa: "Sezione che si apre", come: "the outer layer opens away like a cutaway, revealing the interior beneath", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce un diagramma piatto invece di una ripresa", rimedio: "Dichiara che la camera è DENTRO e in movimento: «inside the [structure], endoscopic, travelling forward». Senza, il modello consegna un'illustrazione da libro di scuola." },
      { sintomo: "Sembra un modellino di plastica", rimedio: "«wet, translucent, subsurface scattering, volumetric light» in ogni prompt, e togli qualunque parola tipo «diagram», «model» o «illustration»." },
      { sintomo: "Troppa roba nell'inquadratura e non si capisce niente", rimedio: "Una struttura illuminata per clip, il resto in caduta di luce. La profondità macro è ciò che dice a chi guarda dove guardare." },
      { sintomo: "Il visivo promette più di quanto il copy possa dire", rimedio: "È il verso giusto: la metafora porta il dramma, il copy resta sobrio. Il contrario — copy che esagera su un visivo tiepido — è quello che fa cadere l'ad." },
    ],
  },
  {
    // La lavagnetta: l'unico stile che VIVE di testo in scena. La regola
    // «niente testo nel girato» qui si rovescia (testoInScena), ma resta
    // ferma su una cosa: si scrive SOLO ciò che la regia detta fra
    // virgolette — il modello non inventa mai parole sue.
    id: "lavagna",
    nome: "Lavagnetta",
    icon: "🖍",
    famiglia: "spiegazione",
    tagline: "Una mano scrive i numeri mentre la voce spiega.",
    quando: "Spiegazioni con numeri e confronti («perdi 20 clienti al giorno»): la mano che scrive tiene l'occhio, il testo in scena è la prova. La voce è fuoricampo: audio «muta» sulle clip, la narrante fa il resto. Il testo da scrivere si detta nella regia, fra virgolette.",
    immagine:
      "Whiteboard explainer shot: a real hand holding a marker writes on a clean white board, camera straight on the board, bright even office light, shallow depth on the hand. " +
      "The board shows ONLY the words and simple diagrams (arrows, circles, underlines) explicitly quoted in the direction, in clear handwritten marker lettering, spelled exactly character by character.",
    video:
      "The hand writes and underlines on the whiteboard in real time, in sync with the narration rhythm. Camera locked on the board, no camera movement. " +
      "Only the quoted words appear, written progressively, letter by letter, in the same handwriting throughout.",
    serveAvatar: false,
    testoInScena: true,
    fisicita:
      "Real marker on a real whiteboard, photographed: slight marker sheen, faint smudges, natural hand shadow. The handwriting stays the SAME hand and style in every scene. No printed fonts, no digital overlays.",
    camera: "Camera straight on the whiteboard, locked; the board fills the frame, the hand enters from the side. Never show faces.",
    moto: [
      { mossa: "Scrittura in tempo reale", come: "the hand writes the quoted words progressively, letter by letter", resa: "buona" },
      { mossa: "Sottolineatura o cerchio sul beat", come: "the hand underlines or circles the key word as the narration hits it", resa: "buona" },
      { mossa: "Cancellare e riscrivere", come: "the hand wipes one word and writes the correction", resa: "media" },
    ],
    errori: [
      { sintomo: "Il testo esce storpiato o inventato", rimedio: "Si scrive SOLO ciò che la regia detta fra virgolette («the board reads: \"…\"»), lettera per lettera. Frasi corte: 3–5 parole per scena, i paragrafi non li regge nessun modello." },
      { sintomo: "La calligrafia cambia fra le scene", rimedio: "«the same handwriting throughout» in ogni prompt, e ogni scena parte dal frame precedente della lavagna quando la scrittura si accumula." },
      { sintomo: "Compare un volto o una persona intera", rimedio: "«camera locked on the board, never show faces»: la mano basta, il volto ruba l'attenzione al numero." },
      { sintomo: "La clip parla con una bocca che non c'è", rimedio: "Audio «muta»: la voce è fuoricampo (narrante del progetto), la mano scrive a ritmo. Niente lip-sync in questo formato." },
    ],
  },
  {
    id: "talking_object",
    nome: "Oggetto parlante",
    icon: "🗣",
    tagline: "Il prodotto ha una bocca e ti parla.",
    quando: "Rottura del pattern: il prodotto stesso che si presenta. Struttura di script provata: «Io sono X. Faccio Y. Quindi a te succede Z» — in catalogo come flow `io_sono_x`. L'audio giusto è il dialogo NATIVO del modello video: InfiniTalk e il lip-sync Kling animano volti umani, non oggetti.",
    immagine: "The product anthropomorphized with a realistic expressive mouth, in a real scene (nightstand, bathroom), natural light, photorealistic rendering faithful to the real product.",
    video: "The object speaks with lip-synced mouth, small 'body' movements, fixed camera.",
    serveAvatar: false,
    prodottoComeVolto: true,
    motori: { video: "google/veo3-fast" },
    fisicita: "The product stays exactly the real product — same shape, same colour, same proportions. Only a mouth is added, cut into its surface, made of the same material. No eyes, no arms, no face: a mouth and nothing else.",
    camera: "Static camera, close on the object, level with its mouth. The camera never moves.",
    moto: [
      { mossa: "Parla in lip-sync", come: "the mouth moves in accurate lip-sync with the line, the rest of the object still", resa: "buona" },
      { mossa: "Piccolo dondolio del corpo", come: "the object tilts and rocks slightly as it speaks, staying in place", resa: "media" },
      { mossa: "Salto o camminata", come: "the object hops across the surface", resa: "scarsa" },
    ],
    errori: [
      { sintomo: "Spuntano occhi, braccia, una faccia intera", rimedio: "«a mouth and nothing else, no eyes, no arms» va ripetuto in ogni prompt: il modello per difetto antropomorfizza tutto." },
      { sintomo: "Il prodotto non è più il tuo", rimedio: "Allega sempre la foto reale come riferimento e scrivi «faithful to the reference product»." },
      { sintomo: "La bocca è appiccicata sopra", rimedio: "«the mouth is cut into its surface, made of the same material»." },
      { sintomo: "Il beat è statico: personaggio fermo che parla", rimedio: "Regola dei tre livelli (Starpop): in ogni beat almeno DUE fra camera che si muove, personaggio che agisce, ambiente che reagisce. Un personaggio fermo in un ambiente fermo è aria morta." },
      { sintomo: "Il personaggio deriva fra i beat", rimedio: "Prima si genera la TAVOLA del personaggio (da solo, posa neutra, fondo neutro), poi ogni beat parte da quella tavola riallegata e ridescritta. Mai generare i beat da zero: la deriva si accumula." },
      { sintomo: "La scena non c'entra con la battuta", rimedio: "Il visivo è la PROVA della riga: «sigillo i buchi» → le mani premute sulla parete e le crepe che si chiudono. Test: il messaggio si capisce a volume zero." },
    ],
  },
  // ── Famiglia artigianale ─────────────────────────────────────────────────
  // Stessa logica della carta: il materiale è il personaggio. La cadenza a
  // scatti va dichiarata sempre, perché il default dei modelli video è fluido
  // e la fluidità uccide lo stop-motion.
  // ── Famiglia clay ────────────────────────────────────────────────────────
  // Quattro corsie dalla skill Starpop, blocchi VERBATIM. La regola madre:
  // mai scrivere «smooth/polished/glossy» — sono le parole che fanno scivolare
  // la plastilina nel render CGI. Vetro, liquidi e metallo si dichiarano come
  // «professional clay imitation of …», o escono realistici.
  {
    id: "claymation",
    nome: "Claymation goffa",
    icon: "🏺",
    famiglia: "clay",
    tagline: "Occhioni finti, geometrie storte, impronte ovunque.",
    quando: "Brand giocosi, beat comici, hook ad alta energia. Si ferma il pollice.",
    immagine: "Goofy claymation scene - everything sculpted from plasticine with visible fingerprints and thumb smudges, wonky handmade geometry where nothing is perfectly straight, saturated teal and terracotta palette, the scene filling the entire frame with the camera inside the clay world.",
    video: "Handmade stop-motion claymation throughout — matte plasticine, visible fingerprints and tool marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.",
    serveAvatar: false,
    motori: { image: "nano-banana-2" },
    fisicita: "Everything in frame is real modeling clay, photographed - visible fingerprints and tool marks, real cast shadows, soft studio lighting, the clay scene filling the entire frame.",
    camera: "The camera sits INSIDE the miniature set, close to the subject, with the angle explicitly stated. Macro lens and shallow depth of field welcome — they read as a stop-motion set. Never show the edges of the set, the table it stands on, or empty dead space around the world.",
    moto: [
      { mossa: "Un gesto per clip", come: "one motion action per clip: the character raises one arm / turns to camera, 12fps judder", resa: "buona" },
      { mossa: "Macro sulle impronte", come: "macro texture close-up, fingerprints and tool marks filling the frame", resa: "buona" },
      { mossa: "Mano vera che entra nel set", come: "a real hand enters the miniature set mid-shot (hand-of-god)", resa: "media" },
      { mossa: "Occhioni in primissimo piano", come: "googly-eye extreme close-up", resa: "buona" },
    ],
    errori: [
      { sintomo: "Scivola nel render CGI liscio", rimedio: "MAI scrivere «smooth/polished/glossy». Blocco di fisicità verbatim, e rigenera su Nano Banana 2 prima di riscrivere il prompt: di solito è varianza, non prompt." },
      { sintomo: "Il personaggio cambia design fra le generazioni", rimedio: "Il linguaggio di design viaggia in OGNI prompt: «oversized head, huge round googly cartoon eyes - white sclera, small dark pupils, thick sculpted lids - bold sculpted eyebrows, round blush-pink clay cheeks, hand-sculpted clay hair, neatly shaped with a few playful strands out of place»." },
      { sintomo: "I capelli impazziscono", rimedio: "«neatly shaped with a few playful strands out of place» — mai «sticking out in every direction»." },
      { sintomo: "Vetro o liquidi escono realistici", rimedio: "«sculpted as a professional clay imitation of [an amber glass dropper bottle / pouring water]»." },
    ],
  },
  {
    id: "clay_pulita",
    nome: "Clay pulita",
    icon: "🫧",
    famiglia: "clay",
    tagline: "Forme tonde opache, occhi a puntino, composizioni ordinate.",
    quando: "Brand minimali, spiegazioni calme, beat dove il prodotto deve essere più dettagliato del mondo.",
    immagine: "Polished claymation scene - everything sculpted from smooth matte modeling clay, clean rounded forms with soft even surfaces and subtle tool marks, gently exaggerated cartoon proportions, refined handcrafted stop-motion feel, the scene filling the entire frame with the camera inside the clay world.",
    video: "Handmade stop-motion claymation throughout — matte modeling clay, subtle tool marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.",
    serveAvatar: false,
    motori: { image: "nano-banana-2" },
    fisicita: "Everything in frame is real matte modeling clay, photographed - subtle tool marks, real cast shadows, soft studio lighting, the clay scene filling the entire frame.",
    camera: "The camera sits INSIDE the clay set, close enough that the subject fills the frame — never show the set edges, the table, or empty dead space around the world. Tidy, ordered compositions; the product may be the most detailed object in frame.",
    moto: [
      { mossa: "Un gesto per clip", come: "one simple motion, 12fps stepped cadence", resa: "buona" },
      { mossa: "Trasformazione morbida", come: "the clay shape reshapes gently into the next form", resa: "buona" },
    ],
    errori: [
      { sintomo: "Scivola nel CGI", rimedio: "Niente «smooth/polished» nel senso lucido: il liscio qui è OPACO («smooth matte»). Fisicità verbatim." },
    ],
  },
  {
    id: "clay_puppet",
    nome: "Puppet di stop-motion",
    icon: "🧵",
    famiglia: "clay",
    tagline: "Clay + materiali veri: capelli di filo, stoffa, occhiali di fil di ferro.",
    quando: "Ads narrative, toni cinematografici o più scuri, sensazione premium da film.",
    immagine: "Stop-motion clay puppet scene - clay characters detailed with tiny craft materials: thread-wrapped hair, fabric details, wire accents, on a fully sculpted clay set, cinematic stop-motion film lighting with gentle shadows, the scene filling the entire frame with the camera inside the puppet world.",
    video: "Handmade stop-motion claymation throughout — matte plasticine with tiny craft materials, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.",
    serveAvatar: false,
    motori: { image: "nano-banana-2" },
    fisicita: "Everything in frame is real modeling clay and real craft materials, photographed - visible thread, fabric weave and wire, real cast shadows, cinematic film lighting, the scene filling the entire frame.",
    camera: "Film lighting: deep teal shadows, warm amber practical lights. Cinematic palette, never bright or glossy.",
    moto: [
      { mossa: "Gesto del puppet", come: "the puppet performs one deliberate gesture, stepped cadence", resa: "buona" },
      { mossa: "Camera che scivola sul set", come: "slow cinematic dolly across the sculpted set", resa: "buona" },
    ],
    errori: [
      { sintomo: "I materiali veri spariscono", rimedio: "Nomina filo, stoffa e fil di ferro anche nelle righe d'azione del prompt video, non solo nel blocco." },
    ],
  },
  {
    id: "clay_premium",
    nome: "Plasticine da studio",
    icon: "💎",
    famiglia: "clay",
    tagline: "Artigianato raffinato, macro, iridi colorate. La corsia sofisticata.",
    quando: "Brand premium, beat hero del prodotto. Il default elegante della famiglia.",
    immagine: "Premium studio claymation scene - everything sculpted from matte plasticine with refined intentional craftsmanship: subtle tool marks, controlled texture, soft rounded geometry, slight subsurface warmth, macro lens feel with shallow depth of field, soft diffused studio lighting with a gentle rim glow, the scene filling the entire frame with the camera inside the miniature clay world.",
    video: "Handmade stop-motion claymation throughout — professionally sculpted matte plasticine, refined sculpting marks, slightly stuttery 12fps stop-motion cadence, no motion blur. Non CGI. Non cartoon. Animation must start at the first frame.",
    serveAvatar: false,
    motori: { image: "nano-banana-2" },
    fisicita: "Everything in frame is professionally sculpted matte plasticine, photographed - refined sculpting marks, real cast shadows, soft diffused studio lighting, the clay scene filling the entire frame.",
    camera: "Macro with shallow depth of field is the native look (tabletop tilt-shift). Rich harmonious palette: sage, cream, terracotta.",
    moto: [
      { mossa: "Tilt-shift sul prodotto", come: "tilt-shift tabletop look, shallow depth of field on the product", resa: "buona" },
      { mossa: "Push-in da medio a macro", come: "slow push-in from mid shot to a macro on the product", resa: "buona" },
    ],
    errori: [
      { sintomo: "I volti collassano a occhi-puntino", rimedio: "«bright friendly eyes with white sclera and colored clay irises» — la riga delle iridi è portante, senza si perde la corsia." },
      { sintomo: "Compaiono impronte disordinate", rimedio: "Questa corsia vuole «refined sculpting marks», mai fingerprints: è artigianato intenzionale, non pasticciato." },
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
    camera: "Camera inside the scene, level with the wool character. Side light or backlight: rim-lit fibers on the edges must read as real wool, not 3D plush.",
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
    camera: "High diagonal angle, looking down as onto a scale model. Keep the elevated angle — at human eye level the miniature effect disappears.",
    moto: [
      { mossa: "Elementi che scorrono in time-lapse", come: "the miniature vehicles and figures move in slight time-lapse, the focus band holding still", resa: "buona" },
      { mossa: "Camera che scivola sul plastico", come: "slow steady camera glide across the model", resa: "buona" },
    ],
    errori: [
      { sintomo: "Sembra una foto vera sfocata, non una miniatura", rimedio: "Dichiara l'angolo dall'alto e i materiali del modellino: senza quelli il tilt-shift è solo sfocatura." },
    ],
  },
  // ── Animazione disegnata: i due stili della rotazione che mancavano ──────
  //
  // Il vantaggio di questa famiglia non è che sembri vera: è che sembri
  // DIVERSA. Un'ad che si vede benissimo non essere stata girata da una
  // persona oggi è un vantaggio, non un difetto — nel feed è contrasto, ed è
  // il contrasto che ferma il pollice. Per questo si RUOTA: nel momento in cui
  // il feed impara il tuo stile, il vantaggio è finito.
  {
    id: "anime",
    nome: "Anime",
    icon: "🌀",
    famiglia: "animazione",
    tagline: "Energia alta, tagli secchi, pubblico giovane.",
    quando: "Pubblico under 30 e beat ad alta intensità: la reazione esagerata, il momento di svolta, la sfida. Regge male le spiegazioni lente — per quelle serve un altro stile.",
    immagine:
      "Anime cel-animation frame: hand-inked line work with flat cel shading and hard-edged shadows, saturated palette, dramatic sky or speed-line background, expressive oversized eyes with a single bright highlight, subject filling the frame from a low dramatic angle.",
    video:
      "Anime motion: limited frame-rate animation with held key poses and sudden snaps between them, speed lines and impact frames on the accents, the background sliding while the subject holds. Hard cuts, never dissolves.",
    serveAvatar: false,
    fisicita:
      "Traditional 2D anime cel animation with visible ink lines and flat cel shading — not 3D, not a digital painting with soft airbrushed gradients, not a Western cartoon.",
    camera:
      "Low dramatic angle on the subject, or a hard profile. State the angle: this style dies in a neutral front-on medium shot, which is exactly what the model defaults to.",
    moto: [
      { mossa: "Snap fra due pose", come: "the subject holds a key pose, then snaps hard into the next one with a single impact frame between", resa: "buona" },
      { mossa: "Linee di velocità", come: "radial speed lines burst behind the subject on the accent", resa: "buona" },
      { mossa: "Fondo che scorre, soggetto fermo", come: "the background pans fast while the subject holds still in frame", resa: "buona" },
      { mossa: "Zoom secco sull'occhio", come: "hard cut into an extreme close-up of one eye, the highlight flaring", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce un disegno digitale morbido, non anime", rimedio: "«hand-inked line work, flat cel shading, hard-edged shadows» verbatim, e nessuna parola tipo «painterly», «soft» o «gradient»." },
      { sintomo: "Il personaggio cambia faccia fra le clip", rimedio: "Questo stile non vive su foto: l'identità è un blocco di testo. Due o tre dettagli fisici scritti una volta, ricopiati parola per parola in ogni prompt — mai riscritti con altre parole." },
      { sintomo: "Il movimento è fluido e sembra un 3D", rimedio: "«limited frame-rate, held key poses, sudden snaps»: l'animazione a scatti è il linguaggio, non un limite del modello." },
    ],
  },
  {
    id: "cartoon_retro",
    nome: "Cartone anni '50",
    icon: "📺",
    famiglia: "animazione",
    tagline: "Nostalgia stampata: il pubblico sopra i 45 si ferma.",
    quando: "Pubblico maturo: la nostalgia è il gancio prima ancora del messaggio. Ottimo su prodotti che vogliono sembrare «di una volta» — e sui beat in cui il cattivo deve risultare simpatico invece di spaventoso.",
    immagine:
      "1950s rubber-hose cartoon frame: thick uneven ink outlines, limited flat palette of cream, mustard, brick red and teal, halftone dot texture and visible film grain over the whole image, characters with round pie-cut eyes and bendy limbs, simple painted background.",
    video:
      "Vintage cartoon motion: bouncy rubber-hose limbs, squash and stretch on every accent, the whole frame breathing slightly as if printed on film. Frame jitter and dust specks welcome. Hard cuts.",
    serveAvatar: false,
    fisicita:
      "Hand-drawn vintage animation photographed off film — thick ink lines, halftone print texture, grain and slight frame jitter. Not a modern flat vector cartoon, not 3D, not clean digital line art.",
    camera:
      "Flat theatrical staging: the camera sits square on the scene like a stage, subject centred, painted background behind. Depth comes from the drawing, never from a lens — a shallow depth of field breaks the whole illusion.",
    moto: [
      { mossa: "Squash and stretch sull'accento", come: "the character squashes and stretches on the accent, limbs bending like rubber hose", resa: "buona" },
      { mossa: "Ciclo di camminata laterale", come: "side-on bouncy walk cycle across the flat painted background", resa: "buona" },
      { mossa: "Pellicola che salta", come: "slight frame jitter and dust specks, as if projected from old film", resa: "media" },
    ],
    errori: [
      { sintomo: "Esce un cartone moderno pulito", rimedio: "La texture è tutto: «halftone dot texture, film grain, thick uneven ink outlines». Senza quelle tre, il modello consegna vettoriale piatto." },
      { sintomo: "La palette è troppo accesa", rimedio: "Nomina i colori uno per uno («cream, mustard, brick red, teal»): «retro palette» non basta, il modello la interpreta come saturata." },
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
    camera: "No camera: this is graphic design. One single idea per frame.",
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
    camera: "Macro lens a few centimeters from the subject, one single slow camera move per clip, no cuts.",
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
    camera: "One slow camera move per clip. No talking faces on screen: all speech lives in the voiceover.",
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
    quando: "Micro-videoclip: la canzone È la spina — detta ritmo, mood e arco, e i visivi ci salgono sopra. Mix provato: 1-2 beat in lip-sync sul palco + il resto B-roll muto tagliato sulla musica. La traccia va prodotta a parte (es. Suno, modalità custom con il testo esatto) e si genera INTERA, una volta.",
    immagine: "Music-video scene: the character sings to camera, soft colored lights, a home environment transfigured into a concert.",
    video: "The character sings on beat, camera moving with the rhythm, music-video energy.",
    serveAvatar: true,
    fisicita: "A real home transfigured by coloured practical lights — real light spill on the walls, real shadows, phone-camera grain. A music video shot at home, not a stage set.",
    camera: "Frontal, waist-up, the camera moves with the rhythm; cuts land on the beat, never mid-sentence.",
    moto: [
      { mossa: "Canta a tempo", come: "the character sings on beat with accurate lip-sync, camera drifting with the rhythm", resa: "media" },
    ],
    errori: [
      { sintomo: "Il lip-sync non tiene il canto", rimedio: "Il canto è più difficile del parlato: tieni le clip corte (5-8s) e ripeti la frase due volte nel prompt, istruzione e script." },
      { sintomo: "La musica non combacia col video", rimedio: "Produci PRIMA la traccia, poi genera le clip sulla sua durata. Al contrario si rigenera tutto." },
      { sintomo: "Sembra un jingle, non una canzone", rimedio: "Versi veri, ritornello vero, rime vere — mai «compra compra». Il testo canta l'ANGOLO (il risultato del cliente), non il nome del brand. Hook nei primi 5 secondi. Righe corte e cantabili: 4-8 sillabe." },
      { sintomo: "Genere sbagliato per il pubblico", rimedio: "Mappa Starpop: mamme→pop/acustico leggero · GenZ donna→pop/hyperpop/R&B · GenZ uomo→hip-hop/trap/EDM · fitness→hip-hop/EDM · beauty→pop/R&B · luxury→ambient/jazz moderno · pet→folk/indie pop · wellness→ambient/acustico soft." },
      { sintomo: "La descrizione stile confonde il modello musicale", rimedio: "Sotto le 25 parole: genere, voce, tempo/BPM, mood, produzione. MAI nomi di artisti: i modelli li rifiutano — descrivi il suono." },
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
    camera: "State the camera angle from INSIDE the scene: at puppet eye level, from below, or from above.",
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
    camera: "Camera inside the scene, with the angle explicitly stated in every prompt.",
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
    camera: "Camera inside the world. The background is scenery (sky, street, room), never a flat board with pieces glued on top.",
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
    camera: "Camera inside the scene, with the angle stated.",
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
