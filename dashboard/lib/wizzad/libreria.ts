// La Libreria di wizzad.ai: cartelle dalla tipologia, origini dalla fonte.
// Le clip già girate costano zero: per questo la Libreria conta quanto il motore.

import { TIPOLOGIE } from "@/lib/studio/libreria";

export type Origine = "tutte" | "girato" | "ia" | "studio" | "altro";

export const ORIGINI: { id: Origine; etichetta: string }[] = [
  { id: "tutte", etichetta: "Tutto" },
  { id: "girato", etichetta: "Girato" },
  { id: "ia", etichetta: "Fatto con l'IA" },
  { id: "studio", etichetta: "Riferimenti, solo studio" },
  { id: "altro", etichetta: "Altro" },
];

export function origineDi(source: string | null | undefined): Exclude<Origine, "tutte"> {
  if (source === "upload") return "girato";
  if (source === "generated") return "ia";
  if (source === "reference") return "studio";
  return "altro";
}

export type Cartella = { id: string; nome: string };

/** Le cartelle: una per tipologia, più «Da classificare». */
export const CARTELLE: Cartella[] = [
  ...TIPOLOGIE.map((t) => ({ id: t.id, nome: t.label })),
  { id: "da_classificare", nome: "Da classificare" },
];

export const cartellaDi = (tipologia: string | null | undefined) =>
  TIPOLOGIE.some((t) => t.id === tipologia) ? (tipologia as string) : "da_classificare";

type Voce = { tipologia: string | null; source: string | null; titolo: string | null; copione: string | null; luogo: string | null };

/** Filtra per cartella, origine e testo cercato (titolo, copione, luogo). */
export function filtra<T extends Voce>(v: T[], o: { cartella: string; origine: Origine; q: string }): T[] {
  const q = o.q.trim().toLowerCase();
  return v.filter((x) =>
    (o.cartella === "tutte" || cartellaDi(x.tipologia) === o.cartella) &&
    (o.origine === "tutte" || origineDi(x.source) === o.origine) &&
    (!q || [x.titolo, x.copione, x.luogo].some((s) => (s ?? "").toLowerCase().includes(q))));
}

/** 12.4 → «0:12». */
export const durata = (s: number | null | undefined) =>
  s == null ? "" : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
