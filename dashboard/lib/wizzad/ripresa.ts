// La ricetta approvata di «Persona che parla» (tappa 1, prova 2 del 5/12):
// una ripresa unica con Gemini Omni 1.2 Flash a 720p. La prima parte dura
// 15 secondi; l'allungamento ne attacca altri 10 in coda, senza stacchi.
// Rifare l'allungamento non tocca la prima parte; rifare la prima parte
// obbliga a rifare anche l'allungamento, che parte da lei.

import { secondiDi, type Battuta } from "./copione";

export const MODELLO_OMNI = "google/gemini-omni-flash-1-2";
export const MODELLO_ALLUNGA = "google/gemini-omni-flash-1-2-extend";

export type Ripresa = { base: number; allunga: number; creditiAlSecondo: number };

/** Prezzo di un credito Kie nel listino dell'app al 5/12/2026: il preventivo vero lo rilegge dal listino. */
export const EURO_PER_CREDITO = 0.0045455;

export const RIPRESA_PERSONA: Ripresa = { base: 15, allunga: 10, creditiAlSecondo: 9 };

export type Parte = "base" | "allunga";

/** Crediti Kie di una parte. */
export const creditiParte = (r: Ripresa, p: Parte) => (p === "base" ? r.base : r.allunga) * r.creditiAlSecondo;

/** Euro di una parte, arrotondati al centesimo per eccesso. */
export const euroParte = (r: Ripresa, p: Parte, euroPerCredito = EURO_PER_CREDITO) =>
  Math.ceil(creditiParte(r, p) * euroPerCredito * 100) / 100;

/** Il costo di un'ad intera, ripresa più allungamento, senza arrotondare le parti. */
export const euroAd = (r: Ripresa, euroPerCredito = EURO_PER_CREDITO) =>
  Math.round((r.base + r.allunga) * r.creditiAlSecondo * euroPerCredito * 100) / 100;

/**
 * Divide le battute nelle due parti: nella prima entrano finché stanno nei
 * suoi secondi, il resto va nell'allungamento. Se il resto non ci sta, lo dice.
 */
export function dividiRipresa(b: Battuta[], r: Ripresa): { ok: true; parti: string[] } | { ok: false; errore: string } {
  const prima: string[] = [], dopo: string[] = [];
  let s = 0;
  for (const x of b) {
    if (!dopo.length && s + x.secondi <= r.base) { prima.push(x.testo.trim()); s += x.secondi; }
    else dopo.push(x.testo.trim());
  }
  if (!prima.length) return { ok: false, errore: `La prima battuta da sola supera i ${r.base} secondi della ripresa: accorciala.` };
  const resto = dopo.join(" ");
  if (resto && secondiDi(resto) > r.allunga) {
    return { ok: false, errore: `Dopo i primi ${r.base} secondi restano circa ${secondiDi(resto)} secondi: l'allungamento ne regge ${r.allunga}. Accorcia il copy.` };
  }
  return { ok: true, parti: resto ? [prima.join(" "), resto] : [prima.join(" ")] };
}

/** Il testo dell'allungamento, come lo scrive il motore: la stessa ripresa che va avanti. */
export function promptAllunga(regia: string, battuta: string): string {
  const parole = battuta.trim();
  return [
    "The scene continues with no pause at all: the same person starts speaking again immediately, within the first half second, looking straight into the lens.",
    regia.trim(),
    `Their mouth movements must perfectly sync to them saying the exact words, in ITALIAN: "${parole}".`,
    `Dialogue / audio script: "${parole}".`,
    "VOICE: exactly the same voice as before: same timbre, accent, tone, pace and loudness. A native Italian speaker, natural conversational delivery, brisk and confident, no dramatic pauses between words.",
    "Same face, same hair, same clothing, same place, same framing and same light as before.",
    "One continuous shot: no cuts, no zoom, no push-in, no on-screen text or subtitles, no logos, no music.",
  ].filter(Boolean).join("\n\n");
}

/** Le voci preimpostate di Omni (Sulafat è quella dell'ad approvata). */
export const VOCI_OMNI = ["Sulafat", "Achernar", "Aoede", "Kore", "Leda", "Despina", "Charon", "Orus", "Puck", "Fenrir", "Iapetus", "Schedar"];

/**
 * La stima da PRENOTARE per i due motori della ripresa unica: la stessa cifra
 * del preventivo (secondi della parte × crediti al secondo × prezzo del
 * credito). Prima il tetto prenotava la stima del catalogo (0,46 € per la
 * ripresa, 1,05 € per l'allungamento) e il preventivo ne mostrava altre due
 * (0,62 e 0,41): il tetto si riempiva di una cifra e chi cliccava ne vedeva
 * un'altra. Null per ogni altro motore: lì vale il catalogo.
 */
export function stimaRipresa(modelId: string, euroPerCredito = EURO_PER_CREDITO): number | null {
  if (modelId === MODELLO_OMNI) return euroParte(RIPRESA_PERSONA, "base", euroPerCredito);
  if (modelId === MODELLO_ALLUNGA) return euroParte(RIPRESA_PERSONA, "allunga", euroPerCredito);
  return null;
}
