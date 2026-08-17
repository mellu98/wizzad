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
import { NON_DERIVARE } from "@/lib/studio/formati";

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

  max = Math.round(max * lingua(id).densita);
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
  const testi = opts.testi.filter((t) => (t.testo ?? "").trim());
  const blocco = testi.length
    ? [
        `TEXT RENDERED IN THE IMAGE — language: ${opts.lingua}. Spell every character exactly as written, accents included:`,
        ...testi.map((t) => `- ${t.ruolo}: "${t.testo.trim()}"`),
        "Do not add, translate, shorten or rephrase any of it. Do not invent extra text, logos, badges, ratings or watermarks.",
        "Typography: clean bold sans-serif, high contrast against what sits behind it, safe margins, readable at thumbnail size on a phone.",
      ].join("\n")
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

// ── 2. Le mani, e il resto della regia ────────────────────────────────────

export type Mani = "prodotto" | "libere" | "non_specificato";

export const MANI_OPZIONI: { id: Mani; label: string; nota: string }[] = [
  { id: "non_specificato", label: "— mani non specificate", nota: "Il modello decide: spesso ci mette un oggetto che non esiste." },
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
const SELFIE =
  "The person holds the phone themselves with one hand, creating a realistic, slightly shaky vertical iPhone video look, filming themselves in a selfie UGC style shot.";

/** Il frammento delle mani, per chi monta il prompt fuori da promptVideo
 *  (es. «anima» dalla libreria): stessa fonte, niente copie divergenti. */
export function testoMani(m: Mani | null | undefined): string {
  return MANI_TESTO[(m ?? "non_specificato") as Mani] ?? "";
}

const MANI_TESTO: Record<Mani, string> = {
  prodotto:
    "Their other hand is holding the product shown in the provided image, naturally and authentically showing it off as they talk passionately to the camera.",
  libere:
    "Their other hand is completely free, making natural, authentic hand gestures as they talk passionately to the camera. No products, bottles or objects in their hands.",
  non_specificato: "",
};

// I tre livelli di movimento. Un soggetto fermo in un'inquadratura ferma è
// tempo morto, per quanto buono sia lo script: è il movimento che porta la
// battuta.
const TRE_LIVELLI =
  "Motion: at least two of these three at once — the camera moves (push-in, orbit, tilt or handheld drift), the subject acts (enters, leans, gestures, performs the action of the line), the environment reacts (light shifts, particles, objects respond). A static subject in a static frame is dead air.";

const CHIUSURA_UGC =
  "Style: 4k resolution, shot on smartphone, natural lighting, cinematic realism, raw social media content.";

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
}): string {
  // Lo stile apre anche qui: è la riga che decide come si muove tutto.
  const parti: string[] = [];
  if (opts.stileVideo) parti.push(opts.stileVideo);
  parti.push(opts.regia.trim());

  // Le etichette vengono subito dopo la regia: il modello deve sapere cosa ha
  // in mano prima di sapere cosa farne.
  if (opts.riferimenti) parti.push(opts.riferimenti);
  if (opts.personaggio) parti.push(opts.personaggio);

  if (opts.selfie) parti.push(SELFIE);

  const mani = opts.mani ?? "non_specificato";
  if (MANI_TESTO[mani]) parti.push(MANI_TESTO[mani]);

  const speech = (opts.speech ?? "").trim();
  if (speech) {
    parti.push(
      `Their mouth movements must perfectly sync to them saying the exact words, in ${nomeLinguaPrompt(opts.lingua)}: "${speech}".\n` +
      `Dialogue / audio script: "${speech}".\n` +
      `No burned-in subtitles or captions.`
    );
  }

  if (opts.movimento !== false) parti.push(TRE_LIVELLI);
  if (opts.selfie) parti.push(CHIUSURA_UGC);
  // In coda, sempre: le tre derive che si scoprono solo in montaggio. Costa
  // una riga e salva la clip in cui il personaggio cambia faccia a metà.
  parti.push(NON_DERIVARE);

  return parti.filter(Boolean).join("\n\n");
}
