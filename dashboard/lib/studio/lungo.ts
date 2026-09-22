// Il formato lungo: una spina parlata, e cosa la copre.
//
// File PURO — nessuna query, nessun I/O — prove in `scripts/prova-lungo.ts`.
//
// ── Cos'è un long form, nella forma che il sistema può montare ────────────
//
// Non è un'ad con più scene: è **una clip sola** — un avatar che legge un
// copione da quattro minuti — più quello che ci va **sopra**. La differenza
// non è di lunghezza, è di architettura:
//
//  - in un'ad a scene, ogni clip porta la sua battuta e il suo audio: se ne
//    rifai una, le altre non se ne accorgono;
//  - in un long form l'audio è **uno solo e continuo**. Le immagini si
//    tagliano sopra, ma la voce non si interrompe mai — è la cosa che tiene
//    insieme quattro minuti, e spezzarla si sente al primo stacco.
//
// Da qui tutto il resto: i beat non sono clip da generare, sono **finestre**
// sulla stessa spina; i b-roll non sostituiscono un pezzo, lo **coprono**; e
// togliere i silenzi è la stessa funzione di sempre, perché la spina è una
// clip parlata come tutte le altre.

import { parolePerDurata } from "@/lib/studio/prompting";

export type Beat = {
  /** da 1: è l'ordine del copione, non un id */
  n: number;
  testo: string;
  parole: number;
  /** quanto durerà, stimato dalla densità della lingua */
  secondi: number;
  /** secondi dall'inizio della spina */
  da: number;
  a: number;
};

/**
 * Sotto questa durata un paragrafo non è un beat: è una riga.
 *
 * Tenerlo separato produce finestre da un secondo e mezzo, che in montaggio
 * sono stacchi e non pezzi — e su una spina continua uno stacco ogni secondo
 * è esattamente il difetto che il formato lungo evita.
 */
export const BEAT_MIN_S = 4;

/**
 * Sopra questa, un beat si spezza sulle frasi.
 *
 * Non per il montaggio — la spina è una sola — ma perché un beat è l'unità a
 * cui si appende una copertura: uno da novanta secondi significa un minuto e
 * mezzo di faccia fissa senza un posto dove mettere un inserto.
 */
export const BEAT_MAX_S = 30;

/**
 * Quanti secondi di volto si reggono di fila prima che serva qualcos'altro
 * da guardare.
 *
 * Misurato su nessuno: è una soglia dichiarata, e per questo è una manopola.
 * Quello che NON è un'opinione è la conseguenza di non averla — un talking
 * head di quattro minuti senza una sola copertura è il formato che chi
 * guarda abbandona, e lo abbandona senza che nessun numero lo dica prima.
 */
export const FACCIA_MAX_S = 25;

/**
 * I primi secondi sono la faccia, sempre.
 *
 * È la stessa regola già scritta per gli inserti (`broll-regole.ts`): sul
 * hook non si mette un b-roll, perché i primi due secondi decidono tutto e
 * quello che vende lì è una persona che guarda in camera.
 */
export const APERTURA_FACCIA_S = 8;

const arrotonda = (x: number) => Math.round(x * 10) / 10;

/** Quanto dura, letto, un pezzo di testo in quella lingua. */
export function durataTesto(testo: string, lingua = "it"): number {
  const parole = testo.trim().split(/\s+/).filter(Boolean).length;
  if (parole === 0) return 0;
  // `parolePerDurata` dà la finestra di parole che entra in N secondi: la si
  // inverte sul valore massimo, che è il ritmo di un parlato normale — la
  // versione «max» e non «min» perché un'ad si legge, non si declama.
  const perDieci = parolePerDurata(10, lingua).max || 35;
  return arrotonda((parole / perDieci) * 10);
}

const frasi = (t: string): string[] =>
  t.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);

/**
 * Il copione diventa beat.
 *
 * I confini che una persona ha già scritto valgono più di qualunque
 * euristica: si taglia **sulle righe vuote**, perché è lì che chi scrive ha
 * messo i suoi stacchi. Solo quello che resta troppo lungo si spezza sulle
 * frasi, e quello che resta troppo corto si accorpa al successivo.
 */
export function beat(copione: string, opts: { lingua?: string; min?: number; max?: number } = {}): Beat[] {
  const lingua = opts.lingua ?? "it";
  const min = Math.max(1, opts.min ?? BEAT_MIN_S);
  const max = Math.max(min + 1, opts.max ?? BEAT_MAX_S);

  const paragrafi = (copione ?? "")
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  // 1. spezza i paragrafi troppo lunghi sulle frasi, accumulando finché ci sta
  const spezzati: string[] = [];
  for (const p of paragrafi) {
    if (durataTesto(p, lingua) <= max) { spezzati.push(p); continue; }
    let corrente = "";
    for (const f of frasi(p)) {
      const prova = corrente ? `${corrente} ${f}` : f;
      if (corrente && durataTesto(prova, lingua) > max) { spezzati.push(corrente); corrente = f; }
      else corrente = prova;
    }
    if (corrente) spezzati.push(corrente);
  }

  // 2. accorpa i troppo corti col successivo (o col precedente, se è l'ultimo)
  const uniti: string[] = [];
  for (const t of spezzati) {
    const ultimo = uniti[uniti.length - 1];
    if (ultimo !== undefined && durataTesto(ultimo, lingua) < min) uniti[uniti.length - 1] = `${ultimo} ${t}`;
    else uniti.push(t);
  }
  if (uniti.length > 1 && durataTesto(uniti[uniti.length - 1], lingua) < min) {
    const coda = uniti.pop()!;
    uniti[uniti.length - 1] = `${uniti[uniti.length - 1]} ${coda}`;
  }

  let t = 0;
  return uniti.map((testo, i) => {
    const secondi = durataTesto(testo, lingua);
    const b: Beat = {
      n: i + 1, testo,
      parole: testo.split(/\s+/).filter(Boolean).length,
      secondi, da: arrotonda(t), a: arrotonda(t + secondi),
    };
    t += secondi;
    return b;
  });
}

// ─────────────────────────────────────────────────────────────
// Il piano: cosa costa e in quanti pezzi esce
// ─────────────────────────────────────────────────────────────

export type Spezzone = { n: number; beat: number[]; secondi: number; testo: string };

export type PianoLungo = {
  beat: Beat[];
  /** quante spine si mandano in lavorazione: più di una solo se il copione
   *  supera il tetto per render del piano HeyGen */
  spezzoni: Spezzone[];
  secondi: number;
  parole: number;
  costo: number;
  /** cosa non torna, detto prima di pagare */
  avvisi: string[];
};

/**
 * Il piano si guarda a costo zero, quante volte si vuole.
 *
 * Due numeri che qui non si inventano: la **durata** viene dalla densità
 * della lingua (il long form è l'unico formato in cui sbagliarla di un 10%
 * significa sforare il tetto per render), e il **costo** arriva come
 * parametro dal connettore — un prezzo nel codice è un prezzo che smette di
 * essere vero al primo ritocco del fornitore.
 */
export function pianoLungo(
  copione: string,
  opts: { lingua?: string; euroAlMinuto: number; limiteS: number; min?: number; max?: number },
): PianoLungo {
  const b = beat(copione, { lingua: opts.lingua, min: opts.min, max: opts.max });
  const secondi = arrotonda(b.reduce((t, x) => t + x.secondi, 0));
  const parole = b.reduce((t, x) => t + x.parole, 0);
  const limite = Math.max(30, opts.limiteS);

  // Gli spezzoni si tagliano SEMPRE al confine di un beat: un copione
  // spezzato a metà frase produce due file che, montati, dicono una parola
  // due volte o nessuna.
  const spezzoni: Spezzone[] = [];
  let corrente: Spezzone | null = null;
  for (const x of b) {
    if (!corrente || corrente.secondi + x.secondi > limite) {
      corrente = { n: spezzoni.length + 1, beat: [], secondi: 0, testo: "" };
      spezzoni.push(corrente);
    }
    corrente.beat.push(x.n);
    corrente.secondi = arrotonda(corrente.secondi + x.secondi);
    corrente.testo = corrente.testo ? `${corrente.testo}\n\n${x.testo}` : x.testo;
  }

  const avvisi: string[] = [];
  if (b.length === 0) avvisi.push("Il copione è vuoto: non c'è niente da far leggere.");
  for (const x of b) {
    if (x.secondi > limite) {
      avvisi.push(`Il beat ${x.n} da solo supera il tetto per render (${x.secondi}s su ${limite}s): spezzalo con una riga vuota.`);
    }
  }
  if (spezzoni.length > 1) {
    avvisi.push(`Il copione esce in ${spezzoni.length} spine da unire in montaggio: il tetto per render è ${limite}s.`);
  }

  return {
    beat: b, spezzoni, secondi, parole,
    costo: Math.round((secondi / 60) * opts.euroAlMinuto * 100) / 100,
    avvisi,
  };
}

// ─────────────────────────────────────────────────────────────
// Dove si copre
// ─────────────────────────────────────────────────────────────

export type Copertura = {
  beat: number;
  motivo: string;
};

/**
 * Su quali beat serve qualcosa da guardare al posto della faccia.
 *
 * Questa funzione decide le **posizioni**, non i contenuti: cosa mostrare lo
 * dice il modello leggendo il testo del beat, come già fa per gli inserti. La
 * posizione invece è una regola, e tenerla qui significa che non cambia a
 * ogni chiamata.
 *
 * Tre confini, gli stessi degli inserti brevi più uno che nasce dalla durata:
 *
 *  - **l'apertura resta la faccia**: i primi secondi vendono con una persona
 *    che guarda in camera, e un b-roll lì è il modo più rapido di perdere
 *    chi è appena arrivato;
 *  - **la chiusura resta la faccia**: la CTA la dice qualcuno, non un
 *    dettaglio di prodotto;
 *  - **mai due coperture di fila**: due inserti attaccati non sono un
 *    montaggio, sono un video stock;
 *  - e la regola del formato: si copre quando il volto è in campo da più di
 *    `FACCIA_MAX_S` **di fila**, perché è lì che si smette di guardare.
 */
export function doveCoprire(
  beats: Beat[],
  opts: { facciaMax?: number; aperturaFaccia?: number } = {},
): Copertura[] {
  const facciaMax = Math.max(5, opts.facciaMax ?? FACCIA_MAX_S);
  const apertura = Math.max(0, opts.aperturaFaccia ?? APERTURA_FACCIA_S);

  const out: Copertura[] = [];
  let scoperto = 0;       // da quanti secondi si vede solo la faccia
  let precedenteCoperto = false;

  beats.forEach((b, i) => {
    const ultimo = i === beats.length - 1;
    scoperto += b.secondi;

    if (b.a <= apertura) { precedenteCoperto = false; return; }  // l'apertura è la faccia
    if (ultimo) { precedenteCoperto = false; return; }           // la chiusura è la faccia
    if (precedenteCoperto) { precedenteCoperto = false; return; } // mai due di fila
    if (scoperto < facciaMax) { precedenteCoperto = false; return; }

    out.push({ beat: b.n, motivo: `${Math.round(scoperto)}s di volto di fila: qui serve qualcosa da vedere.` });
    scoperto = 0;
    precedenteCoperto = true;
  });

  return out;
}

/**
 * Il beat che contiene un istante della spina.
 *
 * Serve a rimettere insieme i due mondi: la spina si stringe sui silenzi con
 * `silenzi.ts`, che ragiona in secondi veri del file, mentre i beat sono
 * stimati dal testo. Una copertura decisa sul beat 7 va applicata al pezzo
 * di montaggio che in quel momento sta suonando — e quale sia lo dice questo,
 * non un indice.
 */
export function beatAllIstante(beats: Beat[], t: number): Beat | null {
  return beats.find((b) => t >= b.da && t < b.a) ?? beats[beats.length - 1] ?? null;
}
