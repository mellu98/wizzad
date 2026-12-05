// Come si scrive un prompt che il modello esegue davvero.
//
// Due regole vengono da come si comportano i modelli video (riferimento
// Higgsfield / Seedance 2.0), e nessuna delle due si intuisce guardando il
// risultato — si scoprono sprecando clip:
//
//   1. ogni durata regge un numero preciso di parole. Sforarlo non allunga la
//      clip: il modello accelera il parlato o taglia la frase a metà.
//
//   2. le mani vanno dichiarate. Se non dici cosa fa la mano libera, il
//      modello ci mette qualcosa — spesso un oggetto che non esiste, o il
//      prodotto sbagliato.
//
// Solo dati e funzioni pure: questo file attraversa il confine client/server.

import { lingua, LINGUA_DEFAULT } from "@/lib/lingue";
import { NON_DERIVARE, VOCI_DISTINTE } from "@/lib/studio/formati";
import { normalizzaPerImmagine, istruzioneAccenti } from "@/lib/studio/testo-immagine";

// ── 1. Il budget di parole ────────────────────────────────────────────────
// Tabella dal riferimento. Non è lineare: le clip lunghe reggono un parlato
// più denso, perché l'attacco e la chiusura costano uguale a ogni durata.
const TABELLA: { sec: number; max: number }[] = [
  { sec: 5, max: 13 },
  { sec: 8, max: 22 },
  { sec: 9, max: 23 },
  { sec: 10, max: 35 },
  { sec: 11, max: 40 },
  { sec: 12, max: 48 },
  { sec: 13, max: 55 },
  { sec: 14, max: 60 },
  { sec: 15, max: 70 },
];

/** Il minimo consigliato: sotto, la clip resta con del vuoto in coda. */
const QUOTA_MIN = 0.78;

/** La correzione di ritmo sul parlato: +10% di parole per secondo rispetto
    alla tabella base. Misurata, non teorica: a 2,6 parole/s le clip uscivano
    lente e cantilenate. Una manopola sola, dichiarata — non tre numeri
    ritoccati in tre posti. */
const RITMO = 1.1;

// La tabella viene da un riferimento in INGLESE, e nessun'altra lingua ha lo
// stesso ritmo: in italiano le parole sono piu' lunghe, in tedesco molto di
// piu', in spagnolo meno. Senza questa correzione il sistema direbbe "hai
// spazio per altre 12 parole" e la clip uscirebbe accelerata — in tedesco
// tagliata a meta'. Il fattore per lingua sta in `lib/lingue.ts`.

export type BudgetParole = { min: number; max: number; esatto: boolean };

/**
 * Quante parole regge una clip di `secondi`. Fra due valori noti si
 * interpola; fuori tabella si estende col ritmo del punto più vicino,
 * dichiarando che è una stima.
 */
export function parolePerDurata(secondi: number, id: string = LINGUA_DEFAULT): BudgetParole {
  const s = Math.max(1, Math.round(secondi));
  const esatto = TABELLA.some((t) => t.sec === s);

  let max: number;
  const primo = TABELLA[0], ultimo = TABELLA[TABELLA.length - 1];

  if (s <= primo.sec) {
    max = Math.round((primo.max / primo.sec) * s);
  } else if (s >= ultimo.sec) {
    max = Math.round((ultimo.max / ultimo.sec) * s);
  } else {
    const i = TABELLA.findIndex((t) => t.sec > s);
    const a = TABELLA[i - 1], b = TABELLA[i];
    const q = (s - a.sec) / (b.sec - a.sec);
    max = Math.round(a.max + q * (b.max - a.max));
  }

  // Il RITMO corregge la tabella verso il parlato VERO: misurata sull'uscita,
  // la cadenza base (2,6 parole/s) produceva clip lente e cantilenate — il
  // modello riempie i secondi che gli dai. Più parole nello stesso secondo =
  // durate più strette scelte da `durataPerSpeech` = consegna più veloce e
  // naturale (e clip più corte, che costano meno). Il prompt spinge nello
  // stesso verso con la direzione di ritmo nel blocco VOICE.
  max = Math.round(max * lingua(id).densita * RITMO);
  return { min: Math.max(1, Math.round(max * QUOTA_MIN)), max, esatto };
}

/** Le parole vere di una battuta: la punteggiatura non si pronuncia. */
export function contaParole(testo: string): number {
  const pulito = (testo ?? "").replace(/[^\p{L}\p{N}'’-]+/gu, " ").trim();
  return pulito ? pulito.split(/\s+/).length : 0;
}

export type EsitoParole = {
  parole: number; min: number; max: number;
  stato: "ok" | "corto" | "lungo" | "vuoto";
  messaggio: string;
};

/** Il giudizio da mostrare sotto il campo dello speech. */
export function verificaSpeech(testo: string, secondi: number, id: string = LINGUA_DEFAULT): EsitoParole {
  const parole = contaParole(testo);
  const { min, max } = parolePerDurata(secondi, id);
  if (parole === 0) return { parole, min, max, stato: "vuoto", messaggio: `${secondi}s reggono ${min}–${max} parole` };
  if (parole > max) {
    const tagliare = parole - max;
    return {
      parole, min, max, stato: "lungo",
      messaggio: `${parole} parole per ${secondi}s: ${tagliare} di troppo. Il modello accelererà o taglierà — togline ${tagliare} o allunga la scena.`,
    };
  }
  if (parole < min) {
    return {
      parole, min, max, stato: "corto",
      messaggio: `${parole} parole per ${secondi}s: ci sta del vuoto in coda. Ne reggerebbe fino a ${max}.`,
    };
  }
  return { parole, min, max, stato: "ok", messaggio: `${parole} parole su ${max}: giusto per ${secondi}s.` };
}

/** La durata minima che regge questo speech, per il bottone "adatta". */
export function durataPerSpeech(testo: string, id: string = LINGUA_DEFAULT): number {
  const parole = contaParole(testo);
  for (let s = 2; s <= 30; s++) if (parolePerDurata(s, id).max >= parole) return s;
  return 30;
}

// ── 1-bis. Il prompt immagine ─────────────────────────────────────────────

/**
 * Il blocco di stile va in TESTA, verbatim, non in coda.
 *
 * È la riga che pesa di più: messa in fondo il modello la tratta come una nota
 * a margine e produce la sua estetica di default. Poi la scena, poi cosa sono
 * le immagini allegate, poi l'assicurazione contro la deriva.
 */
export function promptImmagine(opts: {
  /** il blocco bloccato dello stile, parola per parola */
  stile: string;
  /** cosa succede in questa scena */
  scena: string;
  /** dove sta la camera: alcuni stili muoiono se lo decide il modello */
  camera?: string | null;
  /** cosa sono le immagini allegate */
  riferimenti?: string | null;
  /** chi è il personaggio, ridetto ogni volta */
  personaggio?: string | null;
  /** la frase anti-deriva dello stile */
  fisicita?: string | null;
  /** true per gli stili che VIVONO di testo in scena (lavagnetta): si
   *  scrive solo ciò che la regia detta fra virgolette, il resto resta
   *  vietato come sempre */
  testoDiegetico?: boolean;
}): string {
  return [
    opts.stile.trim(),
    opts.scena.trim(),
    opts.camera,
    opts.riferimenti,
    opts.personaggio,
    opts.fisicita,
    opts.testoDiegetico
      ? "The ONLY text in the image is what the direction explicitly quotes as written IN the scene (on the board or sign), spelled exactly character by character. No captions, subtitles, watermarks or any other text anywhere."
      : "No text, captions or watermarks anywhere in the image.",
  ].filter((x) => x && String(x).trim()).join("\n\n");
}

/**
 * Il prompt di un'ad STATICA.
 *
 * Qui la regola del girato si rovescia. Per una clip il frame resta pulito —
 * le scritte sono un livello del montaggio, e un testo bruciato dentro
 * l'immagine non si corregge più. Un'ad statica invece È il suo testo: se non
 * glielo chiedi, il modello consegna una bella foto che non vende niente.
 *
 * Perciò il testo si detta parola per parola, fra virgolette, con il ruolo di
 * ogni blocco e la sua posizione. Le stesse regole delle battute: scritto,
 * esatto, non parafrasabile.
 */
export function promptStatica(opts: {
  stile: string;
  /** cosa si vede: la scena, in inglese */
  scena: string;
  /** i blocchi di testo, nell'ordine in cui si leggono */
  testi: { ruolo: string; testo: string }[];
  /** in che lingua è scritto quel testo: il modello deve rendere gli accenti giusti */
  lingua: string;
  formato?: string | null;
  camera?: string | null;
  riferimenti?: string | null;
  personaggio?: string | null;
  fisicita?: string | null;
}): string {
  // Il testo passa da `testo-immagine.ts` prima di entrare nel prompt: la
  // punteggiatura tipografica (apostrofo curvo, caporali, puntini di
  // sospensione) si normalizza — è lo stesso testo, senza i glifi che i motori
  // rendono storti — mentre gli accenti restano e vengono ELENCATI uno per
  // uno. Dire «scrivi gli accenti» non basta: il modello li tratta come
  // decorazione, e «perché» esce «perche».
  const testi = opts.testi
    .map((t) => ({ ruolo: t.ruolo, testo: normalizzaPerImmagine(t.testo ?? "") }))
    .filter((t) => t.testo);
  const accenti = istruzioneAccenti(testi.map((t) => t.testo));
  const blocco = testi.length
    ? [
        `TEXT RENDERED IN THE IMAGE — language: ${opts.lingua}. Spell every character exactly as written, accents included:`,
        ...testi.map((t) => `- ${t.ruolo}: "${t.testo}"`),
        accenti,
        "Do not add, translate, shorten or rephrase any of it. Do not invent extra text, logos, badges, ratings or watermarks.",
        "Typography: clean bold sans-serif, high contrast against what sits behind it, safe margins, readable at thumbnail size on a phone.",
      ].filter(Boolean).join("\n")
    : "No text anywhere in the image.";

  return [
    opts.stile.trim(),
    opts.scena.trim(),
    opts.camera,
    opts.riferimenti,
    opts.personaggio,
    opts.fisicita,
    blocco,
  ].filter((x) => x && String(x).trim()).join("\n\n");
}

// ── 1-ter. Il prompt deve stare nel limite del provider ───────────────────
//
// KIE rifiuta i prompt video oltre 2500 caratteri, e il rifiuto arriva prima
// che il job esista: niente riga in `studio_jobs`, niente errore in pagina, la
// scena resta in bozza. Da fuori sembra che il sistema si sia bloccato.
//
// Troncare il prompt in coda sarebbe la cosa peggiore: in coda ci sono la
// battuta (a cui si aggancia il lip-sync) e l'anti-deriva. Quindi non si
// tronca: si SACRIFICA, e in un ordine dichiarato.

/** Quanto un blocco è sacrificabile, dal più al meno. */
export type Peso = "extra" | "utile" | "sacro";

export type Blocco = {
  nome: string;
  testo: string;
  peso: Peso;
  /** una versione corta dello stesso blocco, provata prima di buttarlo via */
  corto?: string;
  /** true solo per il blocco che, in ultima istanza, si può accorciare a metà frase */
  troncabile?: boolean;
};

export type Compresso = {
  testo: string; tolti: string[]; troncato: boolean;
  /** vero quando nemmeno dopo i sacrifici il testo sta nel limite: il
   *  provider rifiuterà, e va detto prima invece di scoprirlo dall'errore */
  sfora: boolean;
};

/**
 * Monta i blocchi stando dentro `max` caratteri.
 *
 * L'ordine dei sacrifici, e ognuno ha una ragione:
 *
 * 1. i blocchi `extra` passano alla loro versione corta (il vocabolario di
 *    movimento e l'anti-deriva dicono la stessa cosa in venti parole);
 * 2. i blocchi `extra` vengono tolti, dall'ultimo verso il primo;
 * 3. gli `utile` passano alla versione corta;
 * 4. solo alla fine si accorcia il blocco `troncabile` — la regia — al confine
 *    di una frase.
 *
 * Ciò che è `sacro` non si tocca mai: la battuta è le parole esatte a cui si
 * aggancia il lip-sync, e il blocco di stile è ciò che tiene l'ad nello stesso
 * mondo visivo. Un prompt senza quelli non è un prompt più corto: è un'altra
 * clip.
 */
export function comprimi(blocchi: Blocco[], max?: number | null): Compresso {
  const vivi = blocchi.filter((b) => (b.testo ?? "").trim());
  const monta = (bs: Blocco[]) => bs.map((b) => b.testo.trim()).join("\n\n");
  if (!max || max <= 0 || monta(vivi).length <= max) {
    return { testo: monta(vivi), tolti: [], troncato: false, sfora: false };
  }

  let attuali = vivi.map((b) => ({ ...b }));
  const tolti: string[] = [];

  // 1 e 3: le versioni corte, prima gli extra e poi gli utili.
  for (const peso of ["extra", "utile"] as Peso[]) {
    for (const b of attuali) {
      if (monta(attuali).length <= max) break;
      if (b.peso === peso && b.corto && b.corto.length < b.testo.length) b.testo = b.corto;
    }
  }

  // 2: si buttano gli extra, dall'ultimo verso il primo — la coda pesa meno
  // dell'apertura in quello che il modello esegue.
  for (let i = attuali.length - 1; i >= 0 && monta(attuali).length > max; i--) {
    if (attuali[i].peso === "extra") {
      tolti.push(attuali[i].nome);
      attuali.splice(i, 1);
    }
  }

  // 4: ultima risorsa, si accorcia la regia al confine di una frase.
  let troncato = false;
  if (monta(attuali).length > max) {
    // Prima di buttare la regia si buttano gli utili, dall'ultimo verso il
    // primo: la regia è la scena, etichette, selfie e mani sono contorno.
    // Succede solo coi limiti stretti (OmniHuman: 300 caratteri), dove gli
    // utili da soli riempivano il posto e la regia spariva intera.
    const spazioRegia = () => max - monta(attuali.filter((b) => !b.troncabile)).length - 2;
    if (attuali.some((b) => b.troncabile)) {
      for (let k = attuali.length - 1; k >= 0 && spazioRegia() <= 80; k--) {
        if (attuali[k].peso === "utile") {
          tolti.push(attuali[k].nome);
          attuali.splice(k, 1);
        }
      }
    }
    const i = attuali.findIndex((b) => b.troncabile);
    if (i >= 0) {
      const senza = monta(attuali.filter((_, k) => k !== i)).length;
      // Lo spazio che resta, meno i due newline che lo separano dal resto.
      const spazio = max - senza - 2;
      // Sotto gli 80 caratteri un troncone di regia non dice più niente: si
      // butta. A meno che non sia rimasto solo lui — un prompt VUOTO non è una
      // compressione, è una cancellazione, e in quel caso si taglia comunque.
      const solo = attuali.length === 1;
      if (spazio > 80 || solo) {
        attuali[i].testo = tagliaAllaFrase(attuali[i].testo, Math.max(spazio, 1));
      } else {
        // I blocchi che non si toccano — battuta e stile — riempiono già da
        // soli il limite. Prima qui non succedeva niente: la regia restava
        // intera, `troncato` restava falso, e il prompt partiva lungo il
        // doppio verso un provider che lo rifiuta. Tenerla non serviva a
        // nessuno; toglierla lascia almeno le parole a cui si aggancia il
        // lip-sync e il mondo visivo dell'ad.
        attuali.splice(i, 1);
      }
      troncato = true;
    }
  }

  // Anche così può non starci: quando succede si dichiara, invece di
  // restituire un prompt lungo il doppio come se fosse a posto.
  return { testo: monta(attuali), tolti, troncato, sfora: monta(attuali).length > max };
}

/** Taglia al punto o alla virgola più vicini, mai a metà di una parola. */
function tagliaAllaFrase(testo: string, max: number): string {
  if (testo.length <= max) return testo;
  const pezzo = testo.slice(0, max);
  const fine = Math.max(pezzo.lastIndexOf(". "), pezzo.lastIndexOf(".\n"), pezzo.lastIndexOf("; "));
  if (fine > max * 0.5) return pezzo.slice(0, fine + 1);
  const spazio = pezzo.lastIndexOf(" ");
  return (spazio > 0 ? pezzo.slice(0, spazio) : pezzo).trimEnd() + ".";
}

// ── 2. Le mani, e il resto della regia ────────────────────────────────────

export type Mani = "prodotto" | "libere" | "non_specificato";

export const MANI_OPZIONI: { id: Mani; label: string; nota: string }[] = [
  // Prima diceva «— mani non specificate», e in 162 clip su 163 è rimasta
  // questa: un'opzione neutra in cima a un menu è la scelta che nessuno fa. Ora
  // dichiara la conseguenza, e la clip non parte finché resta selezionata.
  { id: "non_specificato", label: "automatico · mani libere", nota: "Non dichiarato: si assume che non tenga niente in mano, e il prompt lo dice al modello. Se il prodotto va mostrato, scegli «prodotto in mano»." },
  { id: "prodotto", label: "🧴 prodotto in mano", nota: "Tiene il prodotto della foto e lo mostra mentre parla." },
  { id: "libere", label: "🖐 mani libere", nota: "Gesticola naturalmente, e nessun oggetto compare in mano." },
];

// Il nome della lingua del parlato, in inglese e maiuscolo: è così che i
// modelli video lo leggono meglio. «in ITALIAN» detto a una battuta in
// portoghese fa uscire una pronuncia storpiata — la lingua va detta giusta.
const NOME_LINGUA_PROMPT: Record<string, string> = {
  it: "ITALIAN", en: "ENGLISH", pt: "EUROPEAN PORTUGUESE", "pt-BR": "BRAZILIAN PORTUGUESE",
  fr: "FRENCH", es: "SPANISH", de: "GERMAN", nl: "DUTCH",
};
export const nomeLinguaPrompt = (id: string | null | undefined) =>
  NOME_LINGUA_PROMPT[id ?? LINGUA_DEFAULT] ?? NOME_LINGUA_PROMPT[LINGUA_DEFAULT];

// Le frasi vengono dal riferimento, in inglese: è la lingua che i modelli
// seguono meglio, e cambiarla peggiora l'esecuzione.
/**
 * Un inserto senza nessun volto scelto: in campo non c'è nessuno. Va DETTO,
 * perché lo stile del progetto porta con sé l'inquadratura di una persona
 * («selfie a braccio teso, fino alla vita», «girato da chi è in camera») e,
 * misurato il 29/09 su un inserto UGC col bite fra due dita, il modello ci
 * ha messo una faccia intera accanto al prodotto — la faccia che l'inserto
 * esiste per togliere.
 */
export const NESSUNO_IN_CAMPO =
  "Nobody in frame: no person, no face, no body — at most a pair of hands, and only if the action needs them. The object is the subject.";

const SELFIE =
  "The person holds the phone themselves with one hand, creating a realistic, slightly shaky vertical iPhone video look, filming themselves in a selfie UGC style shot.";

/** Il frammento delle mani, per chi monta il prompt fuori da promptVideo
 *  (es. «anima» dalla libreria): stessa fonte, niente copie divergenti. */
export function testoMani(m: Mani | null | undefined, muta = false): string {
  const t = (muta ? MANI_MUTA : MANI_TESTO)[(m ?? "non_specificato") as Mani];
  return t ?? "";
}

const MANI_TESTO: Record<Mani, string> = {
  prodotto:
    "Their other hand is holding the product shown in the provided image, naturally and authentically showing it off as they talk passionately to the camera.",
  libere:
    "Their other hand is completely free, making natural, authentic hand gestures as they talk passionately to the camera. No products, bottles or objects in their hands.",
  // Non dichiarato NON vuol dire silenzio: vuol dire mani libere, detto al
  // modello. Lasciare il campo vuoto era la scelta peggiore delle tre — il
  // modello ci metteva comunque qualcosa, spesso un prodotto non nostro, e
  // per evitarlo la clip veniva saltata del tutto. Meglio il default sicuro:
  // la clip parte, e chi vuole il prodotto in mano lo dichiara.
  non_specificato:
    "Their hands are free, making natural gestures as they talk. No products, bottles or objects in their hands.",
};

// Le stesse tre righe per una clip MUTA, cioè senza «as they talk ... to the
// camera».
//
// Quella coda è un'istruzione a recitare: in un'ad a voce fuori campo la
// stessa richiesta portava due ordini opposti nello stesso prompt — «nobody
// speaks, the mouth stays closed» due righe sopra, «as they talk passionately
// to the camera» due righe sotto. Il modello ne esegue uno dei due, e si
// scopre quale guardando la clip: bocche che si muovono e mani che salutano
// l'obiettivo in un'ad dove nessuno doveva parlare.
const MANI_MUTA: Record<Mani, string> = {
  prodotto:
    "Their other hand is holding the product shown in the provided image, showing it off naturally to the camera.",
  libere:
    "Their other hand is completely free, making natural, authentic gestures. No products, bottles or objects in their hands.",
  non_specificato:
    "Their hands are free, making natural gestures. No products, bottles or objects in their hands.",
};

// I tre livelli di movimento. Un soggetto fermo in un'inquadratura ferma è
// tempo morto, per quanto buono sia lo script: è il movimento che porta la
// battuta.
const TRE_LIVELLI =
  "Motion: at least two of these three at once — the camera moves (push-in, orbit, tilt or handheld drift), the subject acts (enters, leans, gestures, performs the action of the line), the environment reacts (light shifts, particles, objects respond). A static subject in a static frame is dead air.";

// Lo stesso blocco per una clip muta. «Performs the action of THE LINE» è, per
// un modello video con un volto in campo, un invito a dire la battuta: il
// soggetto continua ad agire, ma la sua azione non è più parlare.
const TRE_LIVELLI_MUTO =
  "Motion: at least two of these three at once — the camera moves (push-in, orbit, tilt or handheld drift), the subject acts without speaking (enters, leans, turns, reacts, gestures with the hands), the environment reacts (light shifts, particles, objects respond). A static subject in a static frame is dead air.";

const CHIUSURA_UGC =
  "Style: 4k resolution, shot on smartphone, natural lighting, cinematic realism, raw social media content.";

// Le versioni corte dei blocchi generici: dicono la stessa cosa in un quarto
// dei caratteri, e servono quando il prompt deve rientrare nel limite del
// provider. Si perde precisione, non contenuto.
const TRE_LIVELLI_CORTO =
  "Motion: camera moves, subject acts, environment reacts — at least two at once.";
const NON_DERIVARE_CORTO = "No character drift, no morphing faces.";

// La bocca chiusa, detta per ultima e mai compressa.
//
// Su un'ad a voce fuori campo (progetto 66) la riga «nobody speaks» stava in
// mezzo al prompt, e su ogni primo piano la bocca si muoveva lo stesso: un
// labiale sotto una narrazione non si monta, e lo scopri dopo aver pagato la
// clip. Qui si dice cosa NON deve muoversi, non cosa non deve sentirsi.
// E si dice al POSITIVO, cioè cosa la bocca FA.
//
// «The mouth does not move», provato su una clip vera, non basta: davanti a un
// primo piano verticale il modello ha un solo schema — una persona che parla —
// e una negazione non gliene offre un altro. Serve dare alla faccia un'altra
// cosa da fare: labbra premute, e l'espressione affidata a occhi, sopracciglia
// e testa. Le negazioni restano dopo, come rete, non come unica istruzione.
const BOCCA_CHIUSA =
  "CRITICAL — the lips stay pressed together in one closed line for the entire shot, sealed, as if holding something in the mouth. All the expression happens in the eyes, the eyebrows, the blinks and the tilt of the head — never in the mouth. The mouth never opens, never mouths words, never lip-syncs, the jaw never moves. This is silent b-roll under a separate voice-over.";

/**
 * Il prompt della clip, montato nell'ordine che i modelli eseguono meglio:
 * cosa si vede → come è ripreso → cosa fanno le mani → cosa dice, parola per
 * parola → stile.
 *
 * La battuta resta in ITALIANO dentro istruzioni inglesi: è la lingua che il
 * pubblico sente, e va ripetuta due volte (istruzione + script) perché è così
 * che il lip-sync si aggancia alle parole esatte.
 */
export function promptVideo(opts: {
  regia: string;
  speech?: string | null;
  mani?: Mani | null;
  stileVideo?: string | null;
  /** true per i formati girati col telefono: UGC, unboxing, jingle */
  selfie?: boolean;
  /** chi è il personaggio: va RIDETTO, non solo allegato (vedi formati.ts) */
  personaggio?: string | null;
  /** cosa sono le immagini allegate: senza, il modello le fonde */
  riferimenti?: string | null;
  /** i tre livelli di movimento: senza, il soggetto resta immobile a parlare */
  movimento?: boolean;
  /** id lingua del parlato (lib/lingue.ts). Senza, italiano: dire al modello
   *  la lingua SBAGLIATA gli fa storpiare la pronuncia della battuta. */
  lingua?: string | null;
  /** il limite del provider (`ai_models.prompt_max`): oltre, rifiuta tutto */
  max?: number | null;
}): string {
  return promptVideoDettaglio(opts).testo;
}

/**
 * Come sopra, ma dice anche cosa è stato sacrificato per stare nel limite.
 *
 * Serve a chi deve dirlo a chi guarda: una clip generata con la regia accorciata
 * è una clip diversa da quella che hai scritto, e tacerlo significa far cercare
 * per mezz'ora un errore che non c'è.
 */
export function promptVideoDettaglio(opts: {
  regia: string; speech?: string | null; mani?: Mani | null; stileVideo?: string | null;
  selfie?: boolean; personaggio?: string | null; riferimenti?: string | null;
  movimento?: boolean; lingua?: string | null; max?: number | null;
  /** la scheda VOCE del personaggio (schedaVoce): ricopiata verbatim, come quella del volto */
  voce?: string | null;
  /**
   * La clip è muta per scelta (voce fuori campo), non solo priva di battuta.
   * Senza dirlo, un modello video davanti a un primo piano anima comunque una
   * bocca che parla — e una bocca che si muove sotto una voce narrante è il
   * modo più rapido di buttare la clip.
   */
  muta?: boolean;
  /**
   * La bocca la muove l'audio. La presa parlata (InfiniTalk, Kling Avatar,
   * OmniHuman) riceve la voce vera e anima le labbra su quella: la battuta non
   * entra nel prompt, ma la clip PARLA. Senza dirlo, «nessuna battuta» valeva
   * «muta di fatto», e il prompt chiedeva labbra sigillate e «never lip-syncs»
   * proprio al motore che esiste per fare il labiale.
   */
  parlaDallAudio?: boolean;
}): Compresso {
  const speech = (opts.speech ?? "").trim();
  const mani = opts.mani ?? "non_specificato";
  // Chi è in campo: il personaggio dichiarato, o il selfie (che è una persona
  // che si riprende da sola). Senza nessuno dei due, in campo non c'è nessuno
  // a cui appartengano delle mani.
  const personaInCampo = !!opts.personaggio?.trim() || opts.selfie === true;
  // Muta dichiarata, o muta di fatto (nessuna battuta da dire), tranne quando
  // la bocca la muove l'audio: è il contrario di una clip muta.
  const muta = !opts.parlaDallAudio && (opts.muta === true || !speech);

  // L'ordine è quello che i modelli eseguono meglio: cosa si vede → come è
  // ripreso → cosa fanno le mani → cosa dice parola per parola → stile.
  //
  // La battuta resta in ITALIANO dentro istruzioni inglesi: è la lingua che il
  // pubblico sente, e va ripetuta due volte (istruzione + script) perché è così
  // che il lip-sync si aggancia alle parole esatte.
  const blocchi: Blocco[] = [
    // Lo stile apre: è la riga che decide come si muove tutto, e in coda il
    // modello la tratta come una nota a margine.
    { nome: "stile", testo: opts.stileVideo ?? "", peso: "sacro" },
    { nome: "regia", testo: opts.regia.trim(), peso: "sacro", troncabile: true },
    // Le etichette vengono subito dopo la regia: il modello deve sapere cosa ha
    // in mano prima di sapere cosa farne.
    { nome: "riferimenti", testo: opts.riferimenti ?? "", peso: "utile" },
    { nome: "personaggio", testo: opts.personaggio ?? "", peso: "utile" },
    { nome: "selfie", testo: opts.selfie ? SELFIE : "", peso: "utile" },
    // Le mani si dichiarano solo dove c'è QUALCUNO in campo.
    //
    // «Their other hand…» descrive la mano di una persona: su una macro di
    // prodotto («no people, no hands») o su un'anatomia scorticata non
    // precisa niente, inventa. Su un'ad intera si è visto cosa produce —
    // una mano gigante dentro una macro, e in una clip una donna vera che
    // entra in campo col prodotto in mano. Il segnale è il personaggio
    // dichiarato: senza, la riga non entra.
    { nome: "mani", testo: personaInCampo ? testoMani(mani, muta) : "", peso: "utile" },
    {
      nome: "battuta", peso: "sacro",
      testo: speech
        ? `Their mouth movements must perfectly sync to them saying the exact words, in ${nomeLinguaPrompt(opts.lingua)}: "${speech}".\n` +
          `Dialogue / audio script: "${speech}".\n` +
          // La qualità della voce va DETTA: senza direzione, il modello
          // consegna un parlato piatto da TTS con l'accento sbagliato — e in
          // italiano si sente subito. Madrelingua, prosodia giusta, una voce
          // sola per tutta la clip.
          `VOICE: a NATIVE ${nomeLinguaPrompt(opts.lingua)} speaker with natural conversational delivery — correct prosody, stress and rhythm, matching the character's age and gender. Delivery is BRISK and energetic: the quick, confident pace of real conversation — never slow, never sing-song, no dramatic pauses between words. No foreign accent, no flat robotic text-to-speech cadence. One consistent voice for the whole clip.\n` +
          // L'identità sonora, quando c'è: ricopiata verbatim come la scheda
          // del volto — è l'unico modo di avvicinare la STESSA voce fra clip
          // diverse. E con più personaggi, ognuno ha la sua.
          (opts.voce?.trim() ? `${opts.voce.trim()}\n` : "") +
          `${VOCI_DISTINTE}\n` +
          `No burned-in subtitles or captions.`
        : "",
    },
    { nome: "movimento", testo: opts.movimento !== false ? (muta ? TRE_LIVELLI_MUTO : TRE_LIVELLI) : "", peso: "extra", corto: TRE_LIVELLI_CORTO },
    { nome: "chiusura", testo: opts.selfie ? CHIUSURA_UGC : "", peso: "extra" },
    // In coda, sempre: le tre derive che si scoprono solo in montaggio.
    //
    // E in coda, dove il modello legge per ultimo, la bocca chiusa: dirlo una
    // volta sola in mezzo al prompt non basta — su un primo piano il modello
    // anima comunque un parlato. Questo blocco NON si comprime: è la regola
    // che rende la clip montabile sotto una voce fuori campo.
    { nome: "anti-deriva", testo: NON_DERIVARE, peso: "extra", corto: NON_DERIVARE_CORTO },
    { nome: "bocca-chiusa", testo: muta ? BOCCA_CHIUSA : "", peso: "sacro" },
  ];

  return comprimi(blocchi, opts.max);
}
