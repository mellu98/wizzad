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

type Voce = {
  tipologia: string | null; source: string | null; titolo: string | null; copione: string | null; luogo: string | null;
  soggetto?: string | null; tag?: string[] | null; parlato?: boolean | null;
};

/** Chi parla: tutte le clip, solo quelle che parlano, solo quelle mute. «Non so» non è né l'una né l'altra. */
export type Parla = "tutte" | "si" | "no";

/** Il vestito non ha una colonna: sta nei tag come «vestito:camicia blu». Un tag in più, nessuna migrazione. */
const PREFISSO_VESTITO = "vestito:";

export const vestitoDi = (tag: string[] | null | undefined): string =>
  (tag ?? []).find((t) => t.startsWith(PREFISSO_VESTITO))?.slice(PREFISSO_VESTITO.length).trim() ?? "";

/** Rimette il vestito fra i tag senza toccare gli altri; vuoto lo toglie. */
export function conVestito(tag: string[] | null | undefined, vestito: string): string[] {
  const altri = (tag ?? []).filter((t) => !t.startsWith(PREFISSO_VESTITO));
  const v = vestito.trim().toLowerCase();
  return v ? [...altri, PREFISSO_VESTITO + v] : altri;
}

/** I tag da mostrare: senza quello del vestito, che ha il suo campo. */
export const tagVisibili = (tag: string[] | null | undefined) => (tag ?? []).filter((t) => !t.startsWith(PREFISSO_VESTITO));

/** Filtra per cartella, origine, chi parla e testo cercato (titolo, cosa dice, luogo, chi appare, vestito, tag). */
export function filtra<T extends Voce>(v: T[], o: { cartella: string; origine: Origine; q: string; parla?: Parla }): T[] {
  const q = o.q.trim().toLowerCase();
  const parla = o.parla ?? "tutte";
  return v.filter((x) =>
    (o.cartella === "tutte" || cartellaDi(x.tipologia) === o.cartella) &&
    (o.origine === "tutte" || origineDi(x.source) === o.origine) &&
    (parla === "tutte" || (parla === "si" ? x.parlato === true : x.parlato === false)) &&
    (!q || [x.titolo, x.copione, x.luogo, x.soggetto, ...(x.tag ?? [])].some((s) => (s ?? "").toLowerCase().includes(q))));
}

/** Quante clip non hanno ancora la scheda: le tre cose che servono a ritrovarle. */
export const senzaScheda = (x: Voce & { kind?: string }) =>
  x.kind !== "image" && x.kind !== "audio" && (!x.titolo || !x.soggetto || x.parlato == null || !x.tipologia);

/** Si può mettere in un'ad? Solo un video nostro (girato o generato), mai un riferimento di studio. */
export function controllaUso(a: { kind: string; source: string | null; diritti?: string | null }): string | null {
  if (a.kind !== "video") return "Si riusano le clip video: foto e audio hanno un altro posto.";
  if (a.source === "reference" || a.diritti === "solo_studio") return "È materiale di studio: non va mai in onda.";
  return null;
}

export type Ricetta = { nome: string; salvata_il: string };

/** Il «modello» salvato su un'ad: formato, variante e scelte si riprendono da lì. */
export function ricettaDi(w: { modello?: { nome?: unknown; salvata_il?: unknown } | null } | null | undefined): Ricetta | null {
  const m = w?.modello;
  if (!m || typeof m.nome !== "string" || !m.nome.trim()) return null;
  return { nome: m.nome.trim(), salvata_il: typeof m.salvata_il === "string" ? m.salvata_il : "" };
}

/** Dal nome scritto: ripulito e corto; vuoto ricade sul nome dell'ad. */
export const nomeRicetta = (scritto: unknown, nomeAd: string) => (typeof scritto === "string" && scritto.trim() ? scritto : nomeAd).trim().slice(0, 80);

/** 12.4 → «0:12». */
export const durata = (s: number | null | undefined) =>
  s == null ? "" : `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
