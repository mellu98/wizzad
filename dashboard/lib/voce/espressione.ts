// Come si dice una battuta: l'emozione della scena tradotta per il motore
// vocale.
//
// Il difetto numero uno delle voci generate è che leggono: stessa curva su
// «mi svegliavo ogni notte» e su «e da quel giorno dormo». La scena SA che
// emozione porta — `studio_scenes.mood`, lo stesso catalogo che entra nel
// prompt video — ma la voce non lo riceveva: si generava con i parametri del
// brand, uguali per tutte le battute. La faccia recitava e la voce no.
//
// Due motori, due modi di dirglielo:
//
//   - **Eleven v3** capisce i TAG AUDIO scritti nel testo («[tired]», «[excited]»)
//     e vuole la stabilità su tre valori soli — 0 creativa, 0.5 naturale, 1
//     robusta. È il motore espressivo: `stability` bassa più il tag giusto
//     produce una lettura che cambia con la battuta;
//   - **multilingual v2** non capisce i tag (li LEGGE ad alta voce) e lavora
//     con parametri continui: qui l'emozione muove `stability` e `style`.
//
// La differenza sta qui e non nei chiamanti: chi sintetizza passa il mood e
// riceve testo e impostazioni già giusti per il modello configurato.
//
// Funzioni pure: le prove stanno in `scripts/prova-espressione.ts`.

import { preset, type Prosodia } from "./preset";

/** Il modello vocale predefinito quando la configurazione non ne indica uno. */
export const MODELLO_TTS_DEFAULT = "eleven_v3";

export const eV3 = (modello: string | null | undefined) => /v3/i.test(String(modello ?? ""));

/**
 * Il tag v3 per ogni emozione del catalogo (`lib/studio/emozioni.ts`).
 * Sono i tag documentati o riconosciuti dal modello; un'emozione senza tag
 * resta neutra invece di ricevere un'invenzione.
 */
const TAG_V3: Record<string, string> = {
  esausto: "[tired]",
  stanco: "[tired]",
  frustrato: "[frustrated]",
  stressato: "[nervous]",
  preoccupato: "[worried]",
  triste: "[sad]",
  scettico: "[skeptical]",
  sofferente: "[pained]",
  riposato: "[calm]",
  sollevato: "[sighs] [relieved]",
  felice: "[cheerfully]",
  fiducioso: "[confident]",
  energico: "[excited]",
  sereno: "[calm]",
  orgoglioso: "[proud]",
  entusiasta: "[excited]",
};

/** Quanto l'emozione sposta i parametri continui (v2): stabilità giù = più variazione. */
const SPINTA_V2: Record<string, { stability: number; style: number; speed: number }> = {
  esausto: { stability: +0.10, style: +0.10, speed: -0.06 },
  stanco: { stability: +0.05, style: +0.05, speed: -0.04 },
  frustrato: { stability: -0.15, style: +0.25, speed: +0.03 },
  stressato: { stability: -0.15, style: +0.20, speed: +0.05 },
  preoccupato: { stability: -0.05, style: +0.15, speed: -0.02 },
  triste: { stability: +0.05, style: +0.15, speed: -0.06 },
  scettico: { stability: 0, style: +0.15, speed: -0.02 },
  sofferente: { stability: -0.05, style: +0.20, speed: -0.05 },
  riposato: { stability: +0.05, style: 0, speed: -0.02 },
  sollevato: { stability: -0.05, style: +0.15, speed: -0.03 },
  felice: { stability: -0.15, style: +0.25, speed: +0.03 },
  fiducioso: { stability: +0.05, style: +0.10, speed: 0 },
  energico: { stability: -0.20, style: +0.30, speed: +0.06 },
  sereno: { stability: +0.10, style: 0, speed: -0.03 },
  orgoglioso: { stability: 0, style: +0.15, speed: -0.01 },
  entusiasta: { stability: -0.20, style: +0.30, speed: +0.05 },
};

const fra = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** La stabilità v3 ammette solo 0, 0.5, 1: si arrotonda al valore più vicino. */
export function stabilitaV3(v: number): 0 | 0.5 | 1 {
  if (v < 0.25) return 0;
  if (v < 0.75) return 0.5;
  return 1;
}

export type Resa = {
  /** il testo da mandare: con il tag davanti su v3, com'è su v2 */
  testo: string;
  /** voice_settings pronti per il modello */
  settings: Record<string, number | boolean>;
  /** il tag applicato, per il registro; null se neutro o modello senza tag */
  tag: string | null;
};

/**
 * Testo e impostazioni per QUESTA battuta.
 *
 * `base` è la prosodia di partenza (il preset del brand o del progetto);
 * `emozione` è l'id del catalogo, `"piatto"` o vuoto per la lettura neutra.
 */
export function resa(i: {
  testo: string;
  modello: string | null | undefined;
  emozione?: string | null;
  base?: Partial<Prosodia> | null;
}): Resa {
  const b = { ...preset(null), ...(i.base ?? {}) };
  const em = String(i.emozione ?? "").trim();
  const neutra = !em || em === "piatto";
  const testo = i.testo.trim();

  if (eV3(i.modello)) {
    const tag = neutra ? null : (TAG_V3[em] ?? null);
    // Su v3 la stabilità comanda l'espressività: con un'emozione dichiarata
    // si scende di un gradino, così il tag ha spazio per agire.
    const stab = stabilitaV3(neutra ? b.stability : b.stability - 0.25);
    return {
      testo: tag ? `${tag} ${testo}` : testo,
      settings: { stability: stab, similarity_boost: fra(b.similarity_boost, 0, 1), use_speaker_boost: true },
      tag,
    };
  }

  const s = neutra ? null : SPINTA_V2[em] ?? null;
  return {
    testo,
    settings: {
      stability: fra(b.stability + (s?.stability ?? 0), 0.15, 0.9),
      similarity_boost: fra(b.similarity_boost, 0, 1),
      style: fra(b.style + (s?.style ?? 0), 0, 0.9),
      speed: fra(b.speed + (s?.speed ?? 0), 0.7, 1.2),
      use_speaker_boost: true,
    },
    tag: null,
  };
}
