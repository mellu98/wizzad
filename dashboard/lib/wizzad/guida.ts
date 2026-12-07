// «Ad video» passo per passo (regola 6): quattro scelte, una alla volta.
// Da dove parti → Il formato → Il copy → Chi e dove. Lo stato è puro: la
// pagina lo disegna, le prove lo controllano.

import { avvisoDurata, dividi, riepilogo, secondiDi, type Battuta } from "./copione";
import { formato as formatoDi } from "./formati";
import { controllaGenere, etichettaGenere, genereDelCopione, notaGenere } from "./genere";
import { dividiRipresa } from "./ripresa";

export type Partenza = "video" | "copione" | "formato";

export const PARTENZE: { id: Partenza; nome: string; testo: string; consigliato?: boolean }[] = [
  { id: "video", nome: "Un video che funziona", testo: "Carichi il file: lo studio e lo rifaccio per noi.", consigliato: true },
  { id: "copione", nome: "Un copione che ho", testo: "Incolli il testo: lo divido in battute." },
  { id: "formato", nome: "Un formato pronto", testo: "Scegli com'è fatta e scrivi il copy." },
];

export const PASSI = ["Da dove parti", "Il formato", "Il copy", "Chi e dove"] as const;

export type StatoGuida = {
  passo: 0 | 1 | 2 | 3;
  partenza: Partenza;
  /** Il video di partenza caricato: il nome e l'indirizzo nell'archivio. */
  video: { nome: string; path: string } | null;
  /** La trascrizione del video di partenza, se c'è: struttura e ritmo. */
  trascrizione: string;
  testo: string;
  formato: string;
  variante: number;
  battute: Battuta[];
  angolo: string;
  scelte: Record<string, string>;
  nome: string;
};

export const iniziale = (): StatoGuida => ({
  passo: 0, partenza: "video", video: null, trascrizione: "", testo: "",
  formato: "persona-che-parla", variante: 0, battute: [], angolo: "", scelte: {}, nome: "",
});

export type Mossa =
  | { t: "partenza"; partenza: Partenza }
  | { t: "video"; video: StatoGuida["video"]; trascrizione?: string }
  | { t: "testo"; testo: string }
  | { t: "formato"; formato: string }
  | { t: "variante"; variante: number }
  | { t: "battuta"; i: number; testo: string }
  | { t: "angolo"; angolo: string }
  | { t: "scelta"; id: string; valore: string }
  | { t: "nome"; nome: string }
  | { t: "vai"; passo: number }
  | { t: "avanti" }
  | { t: "indietro" };

/** Le battute di partenza: dal copione incollato, dalla trascrizione, o vuote da scrivere. */
function battuteDi(st: StatoGuida): Battuta[] {
  if (st.partenza === "copione") return dividi(st.testo);
  if (st.partenza === "video" && st.trascrizione.trim()) return dividi(st.trascrizione);
  return [{ blocco: "Gancio", testo: "", secondi: 2 }, { blocco: "Parte 2", testo: "", secondi: 2 }, { blocco: "L'invito", testo: "", secondi: 2 }];
}

/** Il copy intero, una battuta per riga: è lì che si legge chi parla. */
const copyDi = (st: StatoGuida) => st.battute.map((b) => b.testo).join("\n");

/**
 * Entrando al passo 4, «Chi parla» parte da quello che dice il copy: solo se il
 * formato lo chiede e solo se è ancora vuoto. Una scelta fatta non si tocca.
 */
function conChiParla(st: StatoGuida): StatoGuida["scelte"] {
  const c = formatoDi(st.formato).controlli.find((x) => x.id === "genere");
  if (!c || st.scelte[c.id]) return st.scelte;
  const { genere } = genereDelCopione(copyDi(st));
  const valore = genere ? etichettaGenere(genere) : null;
  return valore && c.opzioni.includes(valore) ? { ...st.scelte, [c.id]: valore } : st.scelte;
}

/** Sotto «Chi parla»: perché è proposto così, e l'avviso se copy e scelta non tornano. */
export function chiParla(st: StatoGuida): { nota: string; avviso: string | null } {
  const testo = copyDi(st);
  return { nota: notaGenere(testo), avviso: controllaGenere(testo, st.scelte.genere) };
}

/** Perché non si può andare avanti da qui. null se si può. */
export function blocco(st: StatoGuida): string | null {
  const f = formatoDi(st.formato);
  if (st.passo === 0) {
    if (st.partenza === "video" && !st.video) return "Carica il video di partenza.";
    if (st.partenza === "copione" && !dividi(st.testo).length) return "Incolla il copione.";
    return null;
  }
  if (st.passo === 1) return f.attivo ? null : `«${f.nome}» arriva dopo: per ora il motore fa «Persona che parla».`;
  if (st.passo === 2) {
    if (st.battute.some((b) => !b.testo.trim())) return "C'è una battuta vuota: scrivila o toglila.";
    if (f.ripresa) {
      const d = dividiRipresa(st.battute, f.ripresa);
      if (!d.ok) return d.errore;
    }
    return avvisoDurata(st.battute, f.secondi.min, f.secondi.max);
  }
  if (st.passo === 3) {
    const manca = f.controlli.find((c) => !st.scelte[c.id]);
    if (manca) return `Scegli «${manca.etichetta}».`;
    if (!st.nome.trim()) return "Dai un nome all'ad.";
    return null;
  }
  return null;
}

export function muovi(st: StatoGuida, m: Mossa): StatoGuida {
  switch (m.t) {
    case "partenza": return { ...st, partenza: m.partenza, battute: [] };
    case "video": return { ...st, video: m.video, trascrizione: m.trascrizione ?? st.trascrizione, battute: [] };
    case "testo": return { ...st, testo: m.testo.slice(0, 4000), battute: [] };
    case "formato": return { ...st, formato: formatoDi(m.formato).id, variante: 0, scelte: {} };
    case "variante": return { ...st, variante: Math.max(0, m.variante) };
    case "battuta": return {
      ...st,
      battute: st.battute.map((b, i) => (i === m.i ? { ...b, testo: m.testo, secondi: secondiDi(m.testo) } : b)),
    };
    case "angolo": return { ...st, angolo: m.angolo.slice(0, 200) };
    case "scelta": return { ...st, scelte: { ...st.scelte, [m.id]: m.valore } };
    case "nome": return { ...st, nome: m.nome.slice(0, 120) };
    case "vai": {
      // Si torna indietro sempre; avanti solo fin dove i passi prima sono a posto.
      const p = Math.max(0, Math.min(3, m.passo)) as StatoGuida["passo"];
      let s = st;
      while (s.passo < p && !blocco(s)) s = muovi(s, { t: "avanti" });
      return p <= st.passo ? { ...st, passo: p } : s;
    }
    case "avanti": {
      if (blocco(st) || st.passo === 3) return st;
      const passo = (st.passo + 1) as StatoGuida["passo"];
      // Il copy nasce entrando al passo 3, una volta sola: dopo è di chi lo cambia.
      const battute = passo === 2 && !st.battute.length ? battuteDi(st) : st.battute;
      const scelte = passo === 3 ? conChiParla({ ...st, battute }) : st.scelte;
      return { ...st, passo, battute, scelte };
    }
    case "indietro": return { ...st, passo: Math.max(0, st.passo - 1) as StatoGuida["passo"] };
  }
}

/** La riga sotto ogni passo, nella colonna a sinistra. */
export function riassunti(st: StatoGuida, nomi: Record<string, string> = {}): string[] {
  const f = formatoDi(st.formato);
  const parte = st.partenza === "video" ? (st.video?.nome ?? "Un video che funziona") : PARTENZE.find((p) => p.id === st.partenza)!.nome;
  // Un volto si salva come «avatar:<id>»: a chi legge si mostra il nome.
  const scelte = f.controlli.map((c) => st.scelte[c.id]).filter(Boolean).map((v) => nomi[v] ?? v);
  return [
    parte,
    `${f.nome} · ${(f.varianti[st.variante] ?? "").toLowerCase()}`,
    st.battute.length ? riepilogo(st.battute) : "Da fare",
    scelte.length ? scelte.slice(0, 2).join(" · ") : "Da fare",
  ];
}

/** Il corpo da mandare al server per creare l'ad. */
export function richiesta(st: StatoGuida) {
  const f = formatoDi(st.formato);
  return {
    nome: st.nome.trim(),
    formato: f.id,
    variante: f.varianti[st.variante] ?? null,
    partenza: st.partenza,
    video_path: st.video?.path ?? null,
    angolo: st.angolo.trim() || null,
    battute: st.battute.map((b) => ({ blocco: b.blocco, testo: b.testo.trim(), secondi: b.secondi })),
    scelte: st.scelte,
  };
}
