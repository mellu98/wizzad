// La composizione avanzata della scena → la regia in inglese.
//
// Il compositore è DETERMINISTICO di proposito: dalla stessa struttura esce
// sempre lo stesso prompt, verificabile riga per riga. L'interpretazione
// creativa sta nella struttura che il CEO compone (chi sta dove, cosa fa ogni
// lato, dove sta il divisorio), non in un modello che riscrive a caso.
//
// Le posizioni arrivano come percentuali (0-100) dal drag nell'anteprima e
// diventano zone che i modelli immagine capiscono: "upper left", "bottom
// center of the RIGHT half".

import { emozioneById } from "./emozioni";

export type ElementoLayout = {
  /** "prodotto" | "ref:<url>" | "testo:<label>" */
  id: string;
  x: number; // 0-100, dal bordo sinistro del quadro intero
  y: number; // 0-100, dall'alto
};

export type LatoLayout = {
  avatar_id: number | null;
  descrizione: string;
  /** id dal catalogo emozioni: ogni lato ha il SUO stato d'animo */
  mood?: string | null;
};

export type LayoutScena = {
  /**
   * split      = due metà affiancate, mondi separati (Marco | Luca)
   * profondita = stesso spazio, due piani: davanti chi vive il problema,
   *              sullo sfondo la situazione desiderata (o il contrasto)
   */
  tipo: "split" | "profondita";
  /** posizione del divisorio verticale, % da sinistra (solo split) */
  divisorio: number;
  /** split: metà sinistra · profondita: PRIMO PIANO */
  sinistra: LatoLayout;
  /** split: metà destra · profondita: SFONDO */
  destra: LatoLayout;
  /** profondita: dove stanno i due nel quadro (drag), % del quadro intero */
  posizioni?: { davanti?: { x: number; y: number }; dietro?: { x: number; y: number } };
  elementi: ElementoLayout[];
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(Number(v) || 0, min), max);

/** La zona leggibile di un punto: dove sta, in parole che i modelli seguono. */
function zona(x: number, y: number, divisorio: number): string {
  const vert = y < 33 ? "upper" : y < 66 ? "middle" : "lower";
  const lato = x < divisorio ? "LEFT" : "RIGHT";
  // La posizione orizzontale DENTRO la metà: più precisa del quadro intero.
  const dentro = x < divisorio ? x / Math.max(divisorio, 1) : (x - divisorio) / Math.max(100 - divisorio, 1);
  const oriz = dentro < 0.33 ? "inner" : dentro < 0.66 ? "center" : "outer";
  return `${vert} ${oriz} part of the ${lato} half`;
}

/** Lo stato d'animo del lato, coi sintomi: vuoto = niente iniezione. */
function statoDelLato(l: LatoLayout): string {
  const e = emozioneById(l.mood);
  return e ? ` Their emotional state: ${e.prompt} — it must read clearly on the face and body.` : "";
}

function descriviElemento(id: string): string {
  if (id === "prodotto") return "the ONYX product (from its reference photo, exactly as it is)";
  if (id.startsWith("ref:")) return "the attached graphic element (logo/asset, exactly as shown, never redrawn)";
  if (id.startsWith("testo:")) return `the text element "${id.slice(6)}"`;
  return id;
}

/** La zona sul quadro INTERO (per la profondità, che non ha divisorio). */
function zonaPiena(x: number, y: number): string {
  const vert = y < 33 ? "upper" : y < 66 ? "middle" : "lower";
  const oriz = x < 33 ? "left" : x < 66 ? "center" : "right";
  return `${vert} ${oriz} of the frame`;
}

/**
 * La regia composta. `nomi` mappa avatar_id → nome, per dire CHI è ogni lato
 * (le foto etichettate fanno il resto in generazione).
 */
export function componiRegia(layout: LayoutScena, nomi: Record<number, string>): string {
  if (layout.tipo === "profondita") return componiProfondita(layout, nomi);
  return componiSplit(layout, nomi);
}

/**
 * Profondità: stesso spazio, due piani. Davanti il soggetto (nitido, vicino
 * alla camera), dietro la situazione desiderata o il contrasto — separati
 * dalla profondità di campo, non da una linea.
 */
function componiProfondita(layout: LayoutScena, nomi: Record<number, string>): string {
  const chi = (l: LatoLayout, fallback: string) =>
    l.avatar_id ? `${nomi[l.avatar_id] ?? fallback} (use the reference photos labeled for this plane: same face, same age, same build)` : fallback;
  const pd = layout.posizioni?.davanti ?? { x: 35, y: 62 };
  const ps = layout.posizioni?.dietro ?? { x: 70, y: 32 };

  const righe: string[] = [
    "Depth composition: ONE continuous space, TWO planes that tell two states at once.",
    `FOREGROUND (sharp, close to the camera, positioned in the ${zonaPiena(clamp(pd.x, 0, 100), clamp(pd.y, 0, 100))}) — ${chi(layout.sinistra, "the subject")}. ${layout.sinistra.descrizione.trim() || "…"}${statoDelLato(layout.sinistra)}`,
    `BACKGROUND (further away in the same room/space, gently softened by depth of field, positioned in the ${zonaPiena(clamp(ps.x, 0, 100), clamp(ps.y, 0, 100))}) — ${chi(layout.destra, "the background figure")}. ${layout.destra.descrizione.trim() || "…"}${statoDelLato(layout.destra)}`,
    "The background is the situation the foreground subject wishes for (or its contrast): visible, readable, but clearly behind. Both planes share the same lighting logic and perspective — one world, two moments.",
  ];
  for (const e of layout.elementi ?? []) {
    righe.push(`Place ${descriviElemento(e.id)} in the ${zonaPiena(clamp(e.x, 0, 100), clamp(e.y, 0, 100))}.`);
  }
  righe.push("No text or captions unless specified above.");
  return righe.join("\n");
}

function componiSplit(layout: LayoutScena, nomi: Record<number, string>): string {
  const d = clamp(layout.divisorio, 15, 85);
  const sx = layout.sinistra;
  const dx = layout.destra;

  const chi = (l: LatoLayout) =>
    l.avatar_id ? `${nomi[l.avatar_id] ?? "the character"} (use the reference photos labeled for this side: same face, same age, same build)` : "no specific character";

  const righe: string[] = [
    `Split-screen composition: the frame is divided by a clean vertical split line at ${Math.round(d)}% from the left edge. The two halves are two different worlds shown at the same time, in visual contrast with each other.`,
    `LEFT half (${Math.round(d)}% of the frame width) — ${chi(sx)}. ${sx.descrizione.trim() || "…"}${statoDelLato(sx)}`,
    `RIGHT half (${Math.round(100 - d)}% of the frame width) — ${chi(dx)}. ${dx.descrizione.trim() || "…"}${statoDelLato(dx)}`,
  ];

  for (const e of layout.elementi ?? []) {
    righe.push(`Place ${descriviElemento(e.id)} in the ${zona(clamp(e.x, 0, 100), clamp(e.y, 0, 100), d)}.`);
  }

  righe.push("Both halves are rendered in the same visual style and lighting quality; the split line is straight and clean. No text or captions unless specified above.");
  return righe.join("\n");
}
