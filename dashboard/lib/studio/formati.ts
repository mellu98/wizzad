import { promptVestiario } from "@/lib/studio/vestiari";
// I formati come PROTOCOLLI di produzione, non come filtri estetici.
//
// Jarvis aveva due livelli: lo stile (come appare) e il flow (in che ordine
// arrivano le informazioni). Ne mancava un terzo, ed è quello che separa un
// generatore di clip da una fabbrica di ads: il PROTOCOLLO — come si produce
// quel formato, in che ordine, con quali vincoli.
//
// «Talking object» e «skeleton» non sono stili. Sono due catene di produzione
// diverse: una vive su un personaggio che parla in camera con dialogo nativo,
// l'altra su una voce narrante unica con clip mute sotto. Sbagliare protocollo
// non dà un video brutto: dà un video che non si può montare.
//
// I tre fondamentali valgono per tutti i formati, e sono la ragione per cui
// esiste questo file:
//
//   1. OGNI GENERAZIONE È A SÉ. Il modello non ricorda niente fra una
//      generazione e l'altra. Tutto ciò che deve restare uguale va
//      RI-DESCRITTO e RI-ALLEGATO ogni volta. «Lo stesso personaggio di prima»
//      per il modello non significa nulla.
//
//   2. I RIFERIMENTI VANNO ETICHETTATI. Se alleghi tre immagini senza dire
//      quale è cosa, il modello le fonde. «image 1 = il personaggio,
//      image 2 = l'ambiente» è la differenza fra una scena e un pasticcio.
//
//   3. LE BATTUTE SI SCRIVONO NEL PROMPT, fra virgolette, con l'emozione
//      dichiarata. Non «dice qualcosa sul prodotto»: le parole esatte.
//
// Solo dati: questo file attraversa il confine client/server.

export type Regola = {
  id: string;
  titolo: string;
  regola: string;
  /** il perché: senza, la regola diventa un'opinione e la si salta */
  perche: string;
};

export type Formato = {
  id: string;
  nome: string;
  icon: string;
  /** il tratto duro: cosa rende questo formato questo formato */
  definizione: string;
  quando: string;
  /** l'audio decide tutta la catena di montaggio */
  audio: "nativo" | "voce_unica";
  /** serve un personaggio bloccato che ricorre in ogni beat? */
  personaggio: boolean;
  /** la catena di produzione, in ordine */
  pipeline: string[];
  regole: Regola[];
  /** la struttura di script propria del formato */
  script: { struttura: string; varianti: { nome: string; quando: string }[] };
  /** frase da mettere in testa a ogni generazione (in inglese: la leggono i modelli) */
  stilePrompt: string;
};

// ── I fondamentali, validi ovunque ────────────────────────────────────────

export const FONDAMENTALI: Regola[] = [
  {
    id: "autonoma",
    titolo: "Ogni generazione è a sé",
    regola: "Tutto ciò che deve restare uguale fra una scena e l'altra va ri-descritto e ri-allegato in ogni singola generazione.",
    perche: "Il modello non ha memoria fra due chiamate. «Lo stesso personaggio di prima» non significa niente: la coerenza non è ricordata, è ricostruita ogni volta.",
  },
  {
    id: "etichette",
    titolo: "I riferimenti vanno etichettati",
    regola: "Quando alleghi più di un'immagine, dichiara nel prompt cosa è ciascuna: «image 1 = il personaggio, image 2 = il frame di partenza».",
    perche: "Senza etichette il modello fonde i riferimenti e ottieni un ibrido: il volto giusto nell'ambiente sbagliato, o il prodotto con la faccia della persona.",
  },
  {
    id: "battute",
    titolo: "Le battute si scrivono, non si descrivono",
    regola: "La frase esatta fra virgolette, con l'emozione della voce dichiarata. Mai «parla del prodotto».",
    perche: "Il lip-sync si aggancia alle parole scritte. Una descrizione produce un labiale che non corrisponde a niente.",
  },
  {
    id: "impostazioni",
    titolo: "Formato e durata sono impostazioni, non prompt",
    regola: "Rapporto d'aspetto, risoluzione e durata vanno nei campi della richiesta, mai nel testo del prompt.",
    perche: "Scritti nel prompt il modello prova a disegnarli — compaiono bordi neri, scritte «9:16», cornici.",
  },
  {
    id: "metafora",
    titolo: "La metafora è la controfigura della promessa",
    regola: "Il dramma lo porta il visivo, non le parole: un palloncino che si sgonfia, un parabrezza appannato che si pulisce, una parete che cede. Il copy resta sobrio e verificabile, e su tutto ciò che si ingerisce va il disclaimer.",
    perche: "Un visivo estremo con un copy sobrio è un'ad forte che resta in aria. Un copy che promette su un visivo tiepido è un'ad debole che viene anche bloccata — ed è la tentazione naturale di questo formato, perché scrivere una promessa costa niente e girare la metafora costa una clip.",
  },
  {
    id: "testo",
    titolo: "Il girato resta pulito da testo",
    regola: "Nessun sottotitolo, nessuna scritta dentro le immagini e le clip generate. Il testo è un livello del montaggio.",
    perche: "Il testo generato è storto, spesso con errori di ortografia, e non si può correggere senza rigenerare tutta la clip.",
  },
];

// ── I protocolli ──────────────────────────────────────────────────────────

export const FORMATI: Formato[] = [
  {
    id: "personaggio_parlante",
    nome: "Personaggio parlante",
    icon: "🗣",
    definizione: "È animato (non fotorealistico) e qualcuno parla in camera. Solo questi due vincoli sono duri: chi sia il personaggio, quanti siano e in che stile siano resi sono variabili creative.",
    quando: "Quando il messaggio va spiegato da qualcuno, e un attore vero costerebbe o non sarebbe credibile. Per ONYX: il bite che si presenta da solo, o la mandibola che racconta cosa le succede di notte.",
    audio: "nativo",
    personaggio: true,
    pipeline: [
      "Disegna il personaggio: una tavola pulita, personaggio solo, posa neutra, fondo semplice. È la fonte di verità di tutto il video.",
      "Scrivi lo script e scegli l'hook visivo: il primo fotogramma, prima che si dica una parola, deve fermare lo scroll a volume zero.",
      "Un frame di partenza per beat: si allega la tavola del personaggio e lo si rimette nell'ambiente e nell'azione di quel beat.",
      "Raggruppa i beat consecutivi in poche generazioni video, etichettando quale immagine apre quale beat.",
      "Monta.",
    ],
    regole: [
      {
        id: "faccia",
        titolo: "Ogni personaggio deve avere una faccia che emoziona",
        regola: "Persona, animale o creatura ce l'hanno già. Un oggetto, un prodotto, un ingrediente o un organo va antropomorfizzato: occhi, bocca, un modo di gesticolare, e va deciso DOVE sta la faccia (occhi sull'etichetta, bocca sotto).",
        perche: "Il vincolo duro del formato è che qualcuno parli. Un soggetto che non può guardare in camera e cambiare espressione non è ancora un personaggio.",
      },
      {
        id: "tavola",
        titolo: "Una tavola sola, ri-allegata ogni volta",
        regola: "Genera la tavola del personaggio una volta; ogni beat parte da lì, ri-allegandola e ri-descrivendo il personaggio. Mai derivare un beat dal beat precedente.",
        perche: "Derivando a catena il personaggio deriva: a metà video ha un altro naso e non te ne accorgi finché non monti.",
      },
      {
        id: "movimento",
        titolo: "Ogni beat si muove su almeno due livelli",
        regola: "Dei tre — camera che si muove, personaggio che agisce, ambiente che reagisce — ne servono almeno due contemporaneamente. Tre è meglio.",
        perche: "Un personaggio fermo che parla è tempo morto, per quanto buono sia lo script. È il movimento che porta la battuta.",
      },
      {
        id: "prova",
        titolo: "Il visivo è la prova della battuta",
        regola: "L'ambiente e l'azione di ogni beat sono la traduzione letterale della frase detta in quel momento. Leggi la battuta e chiediti: se lo potessi vedere, cosa vedrei?",
        perche: "Il test è guardare senza audio e capire lo stesso. Un effetto decorativo che non c'entra con la frase è tempo sprecato e budget speso.",
      },
      {
        id: "marca",
        titolo: "Il personaggio porta la marca, l'ambiente può viaggiare",
        regola: "Palette, luce e umore del personaggio sono segnale di marca e si bloccano nella tavola. L'ambiente invece cambia liberamente a ogni beat.",
        perche: "L'errore più comune è dare a ogni marca lo stesso fondo scuro con luce blu: è buttare via il segnale di marca per un default.",
      },
    ],
    script: {
      struttura: "«Io sono X. Faccio Y. Quindi a te succede Z.» Ogni personaggio si presenta, dice il suo meccanismo, dice la conseguenza fisica. È modulare, visivo (ogni «io sono X» è una rivelazione) e credibile (meccanismo + conseguenza).",
      varianti: [
        { nome: "Presentazione pura", quando: "Marca premium, brand awareness, più ingredienti che si presentano a turno. Nessun problema agitato." },
        { nome: "Problema poi soluzione", quando: "Pubblico freddo. Si apre agitando un problema vero, poi arrivano i personaggi-soluzione." },
        { nome: "Cattivo poi eroe", quando: "Massimo intrattenimento. Il problema è un personaggio che parla per primo in negativo, poi l'eroe ribalta." },
      ],
    },
    stilePrompt: "Animated character spot. The character talks directly to camera.",
  },

  {
    id: "progressione",
    nome: "Progressione (scheletro)",
    icon: "🦴",
    definizione: "Una voce narrante unica racconta una progressione che sale — «cosa succede se ___? Giorno 1… Giorno 30… Giorno 365» — e sotto scorrono clip mute con un personaggio ricorrente bloccato.",
    quando: "Quando il beneficio si accumula nel tempo, o quando il costo di non fare niente peggiora. Per ONYX: cosa succede al tuo sonno dopo una notte, dopo un mese, dopo un anno.",
    audio: "voce_unica",
    personaggio: true,
    pipeline: [
      "Scrivi lo script: domanda che apre un buco di curiosità, 5–7 beat che salgono, pagamento finale.",
      "Tavola visiva: scegli il personaggio ricorrente e il mondo, e mappa ogni riga della voce su un beat.",
      "Blocca il personaggio con una tavola, poi un frame di partenza per beat.",
      "Genera la voce narrante come UNA presa unica, poi trascrivila parola per parola: è l'orologio di tutto il video.",
      "Genera le clip MUTE, cronometrate sulla voce, e montale sopra.",
    ],
    regole: [
      {
        id: "voce_prima",
        titolo: "La voce si genera per prima, in una presa sola",
        regola: "Tutto lo script in un unico file audio, poi trascritto con i tempi parola per parola. Le clip si generano dopo, mute, e si tagliano su quei tempi.",
        perche: "Generando la voce a pezzi il ritmo deriva e le clip non combaciano più. Con una presa sola i tempi sono un fatto, non una stima — ed è anche l'unico modo di avere sottotitoli precisi al fotogramma.",
      },
      {
        id: "una_riga",
        titolo: "Una riga di voce = un beat = un gradino",
        regola: "Mai due idee nello stesso beat.",
        perche: "Due idee in un beat rompono il ritmo della scala, ed è la scala che tiene incollati.",
      },
      {
        id: "scala",
        titolo: "La spina dorsale è una scala che sale",
        regola: "Tempo (giorno 1 → 30 → 365), quantità (1 → 5 → 42) o livello (fase 1 → 5). Scegli quale e tienila.",
        perche: "Senza una scala esplicita il video è una lista, e una lista non crea attesa.",
      },
      {
        id: "diagnosi",
        titolo: "Diagnostica il prodotto prima di scegliere l'arco",
        regola: "Si accumula con l'uso → trasformazione. Sostituisce uno stato che peggiora → costo del non fare. Rompe un vecchio metodo → limite. Vivido in un mondo inatteso → scenario.",
        perche: "«Trasformazione» è un'opzione, non il default. Metterla sempre spreca i prodotti il cui punto forte è il disastro evitato.",
      },
      {
        id: "mute",
        titolo: "Le clip si generano mute",
        regola: "Nessun dialogo dentro le clip: la voce è un livello separato del montaggio.",
        perche: "Una clip con audio nativo sotto una voce narrante dà due voci sovrapposte, e non si toglie senza rigenerare.",
      },
    ],
    script: {
      struttura: "Domanda che apre un buco («cosa succederebbe se…?»), poi 5–7 beat che salgono di intensità, uno per gradino, poi il pagamento: trionfo (trasformato, incoronato) o catastrofe (sistema che cede).",
      varianti: [
        { nome: "Trasformazione / tempo", quando: "«Usalo per 30 giorni». Il beneficio si accumula." },
        { nome: "Costo del non fare / tempo", quando: "«E se non lo sistemi mai». Lo stato attuale peggiora da solo." },
        { nome: "Limite / quantità", quando: "«Fin dove regge il vecchio metodo prima di rompersi»." },
        { nome: "Scenario / origine", quando: "«E se l'avessi avuto in [mondo]». Rende vivido per contrasto." },
      ],
    },
    stilePrompt: "Cinematic 3D animated render. Silent footage: no dialogue, no captions.",
  },
];

export const formatoById = (id: string | null | undefined): Formato | null =>
  FORMATI.find((f) => f.id === id) ?? null;

// ── Le due funzioni che applicano i fondamentali ──────────────────────────

/**
 * Etichetta i riferimenti allegati, che è il fondamentale n.2.
 * Senza queste righe il modello fonde le immagini fra loro.
 */
export function etichettaRiferimenti(rif: { url: string; cosa: string }[]): string {
  if (rif.length === 0) return "";
  if (rif.length === 1) return `The attached image is ${rif[0].cosa}.`;
  return rif.map((r, i) => `image ${i + 1} = ${r.cosa}`).join("; ") + ".";
}

/**
 * Da dove viene l'identità di un personaggio in QUESTA generazione.
 *
 * Non è un dettaglio: la frase di chiusura cambia, e dire «come nelle immagini
 * di riferimento» quando non ci sono immagini allegate insegna al modello a
 * inventarsele.
 *
 *   foto  → sono allegate le foto del personaggio (avatar): l'identità è lì;
 *   frame → è allegato solo il frame di partenza (una clip image-to-video):
 *           la continuità si chiede su quel fotogramma, non su foto assenti;
 *   testo → non c'è nessuna immagine. È il caso dell'animazione: un cattivo di
 *           plastilina non ha foto, la sua identità È il blocco di testo. Va
 *           ricopiato parola per parola in ogni prompt, mai riformulato — due
 *           parafrasi dello stesso personaggio sono due personaggi.
 */
export type FonteIdentita = "foto" | "frame" | "testo";

/**
 * La descrizione del personaggio da ripetere in ogni generazione, che è il
 * fondamentale n.1. Allegare le foto non basta: vanno anche descritte, perché
 * il modello non sa quale parte dell'immagine deve tenere. E quando le foto non
 * ci sono affatto, la descrizione non è un aiuto: è tutta l'identità.
 */
/**
 * La scheda VOCE: l'identità sonora del personaggio, gemella della scheda
 * del volto e con le stesse regole ferme.
 *
 * Ogni generazione è a sé: il modello non ricorda la voce della clip prima
 * più di quanto ricordi la faccia. Una voce che deve restare LA STESSA va
 * ri-descritta parola per parola in ogni prompt — due o tre tratti (timbro,
 * età, cadenza), mai di più: una scheda lunga viene compressa dal modello,
 * e ogni generazione ne comprime una parte diversa — che è esattamente come
 * si ottiene un personaggio che cambia voce. E due parafrasi della stessa
 * voce sono due voci.
 */
export function schedaVoce(nome: string, voce: string | null | undefined): string {
  const v = (voce ?? "").trim();
  if (!v) return "";
  return `VOICE IDENTITY of ${nome} — reproduce EXACTLY this voice, identical in every clip: ${v}. Do not reinterpret it: same timbre, same age, same cadence every time this character speaks.`;
}

/** La regola delle voci quando i personaggi sono più d'uno: distinte fra
    loro, e ciascuna fedele al proprio corpo. Entra in ogni clip parlata. */
export const VOCI_DISTINTE =
  "If more than one character speaks, each has a clearly DISTINCT voice that matches their body, age and personality — never the same voice on two characters, and never a narrator voice replacing a character's own.";

export function descriviPersonaggio(
  nome: string,
  descrizione: string | null,
  fonte: FonteIdentita = "foto",
  /** come è vestito (studio_avatars.vestiario): i vestiti non stanno nelle foto del volto */
  vestiario?: string | null,
): string {
  const d = (descrizione ?? "").trim();
  const v = promptVestiario(vestiario);
  const con = (base: string) => (v ? `${base} ${v}` : base);
  if (fonte === "testo") {
    return con(d
      ? `The character is ${nome}: ${d}. This description IS the character's identity — reproduce every detail of it exactly as written. Do not reinterpret it, do not add features, do not simplify it.`
      : `The character is ${nome}. No physical description was given, so keep the character as plain and neutral as possible instead of inventing features.`);
  }
  if (fonte === "frame") {
    return con(d
      ? `The character is ${nome}: ${d}. Keep the exact same character as in the starting frame — same face, same build, same hair, same clothing.`
      : `Keep the exact same character as in the starting frame: same face, same build, same hair, same clothing.`);
  }
  return con(d
    ? `The character is ${nome}: ${d}. Keep the exact same face, age, build and hair as in the reference images.`
    : `Keep the exact same person as in the reference images: same face, same age, same build, same hair.`);
}

/**
 * La scheda di un personaggio animato, da scrivere UNA volta e ricopiare.
 *
 * Due o tre dettagli fisici, non dieci: una scheda lunga viene compressa dal
 * modello e ogni generazione ne comprime una parte diversa — che è
 * esattamente come si ottiene un personaggio che cambia faccia. Tre dettagli
 * scelti bene tengono meglio di dieci elencati.
 *
 * Il nome del personaggio entra nella scheda di proposito: dà al modello un
 * appiglio unico, e a chi scrive un modo di parlarne senza ridescriverlo.
 */
export function schedaPersonaggio(nome: string, tratti: string[]): string {
  const t = tratti.map((x) => x.trim()).filter(Boolean).slice(0, 3);
  if (t.length === 0) return "";
  return `${nome}: ${t.join(", ")} — same design in every shot.`;
}

/**
 * L'assicurazione contro la deriva, in coda a ogni prompt video.
 *
 * Tre parole per tre derive diverse, e vanno chieste tutte e tre: il
 * personaggio che cambia design, la faccia che si deforma dentro la clip, il
 * set e i vestiti che cambiano fra un'inquadratura e l'altra. Sono i tre modi
 * in cui un'animazione si scopre generata — e si scoprono in montaggio, cioè
 * dopo aver pagato tutte le clip.
 */
export const NON_DERIVARE =
  "No character drift, no morphing faces, consistent set and clothing throughout the shot.";

/** I tre livelli di movimento: almeno due, sempre. */
export const TRE_LIVELLI =
  "Motion: at least two of these three at once — the camera moves (push-in, orbit, tilt or handheld drift), the subject acts (enters, leans, gestures, performs the action of the line), the environment reacts (light shifts, particles, objects respond). A static subject in a static frame is dead air.";
