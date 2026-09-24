// Che cosa il modello sa del brand quando scrive: **una definizione sola**.
//
// ── Il difetto da cui nasce questo file ───────────────────────────────────
//
// Il contesto di marca era montato in cinque punti diversi, con cinque filtri
// diversi sui percorsi della Bibbia:
//
//   `flow` (scrivi il copy)   /^0[0125]-/          → 00, 01, 02, 05
//   `flow` (consiglia flow)   00|01|02|04          → 00, 01, 02, 04
//   `statiche` (contestoMarca) /^0[0125]-/         → 00, 01, 02, 05
//   `tools/run`               elenco di 4 gruppi   → 00, 01, 02, 05
//   `pubblicazione`           elenco esplicito     → 7 percorsi
//
// **Nessuna delle cinque includeva `06-base-dati/dati-canonici`** — la sezione
// che esiste apposta per tenere i numeri veri del brand. E ogni prompt del
// sistema contiene la riga «non inventare numeri, studi o testimonianze: se
// non stanno nel contesto, non esistono».
//
// Le due cose insieme fanno una cosa sola: il posto dove i numeri veri sono
// scritti non arrivava mai, quindi «non inventare numeri» significava «non
// dire numeri». La sezione si compila da `/bibbia/06-base-dati`, si vede
// piena in pagina, e non ha mai toccato una generazione.
//
// Un filtro per prefisso è esattamente la regola che produce questo: una
// sezione aggiunta domani in un gruppo nuovo non viene scartata con un errore,
// viene **dimenticata in silenzio**. Qui l'elenco è dichiarato voce per voce,
// col motivo per cui quella sezione serve, e una prova verifica che ogni voce
// esista davvero nel catalogo della Bibbia.
//
// ── La seconda cosa che questo file fa ────────────────────────────────────
//
// Dichiara al modello **cosa non sa**. Una sezione vuota, fino a qui, era
// silenzio: il modello non poteva distinguere «di questo brand non abbiamo le
// obiezioni» da «questo brand non ha obiezioni», e nel dubbio le inventava.
// `montaContesto()` restituisce anche l'elenco dei buchi, e il prompt lo dice.
//
// Tutto puro: nessuna query. Le righe arrivano da chi legge il database.
// Prove in `scripts/prova-contesto.ts`.

import { bancoCompatto } from "./idee";

export type Peso = 1 | 2 | 3;

export type Voce = {
  path: string;
  /** perché questa sezione serve a scrivere: è anche l'etichetta in pagina */
  perche: string;
  /**
   * 1 = senza, il copy è scritto al buio;
   * 2 = alza molto il risultato;
   * 3 = contorno, entra se c'è spazio.
   */
  peso: Peso;
};

/**
 * Le sezioni della Bibbia che entrano nel contesto di scrittura, in ordine di
 * quanto costa non averle.
 *
 * L'ordine dentro ogni peso è quello di lettura: chi è, cosa gli fa male, con
 * che parole lo dice, cosa vende il prodotto, quali numeri sono veri, cosa non
 * si può dire.
 */
export const CONTESTO: Voce[] = [
  // ── Peso 1: senza queste si scrive al buio ──────────────────────────────
  { path: "00-brand-core/brand-core", peso: 1, perche: "chi è il brand e cosa promette" },
  { path: "02-avatar/avatar", peso: 1, perche: "chi compra" },
  { path: "02-avatar/pain-points", peso: 1, perche: "cosa fa male, in concreto" },
  { path: "02-avatar/linguaggio", peso: 1, perche: "le parole del cliente: sono il materiale del copy, e non si inventano" },
  { path: "01-product/benefici", peso: 1, perche: "cosa fa il prodotto" },
  { path: "06-base-dati/dati-canonici", peso: 1, perche: "i numeri veri: senza, «non inventare numeri» diventa «non dire numeri»" },
  { path: "05-art-direction/cosa-non-fare", peso: 1, perche: "i divieti del brand" },
  { path: "05-art-direction/compliance", peso: 1, perche: "cosa non si può affermare senza farsi bloccare" },
  { path: "04-strategia/angle", peso: 1, perche: "gli angoli da cui si scrive, cosa non dire e perché: un'ad senza angolo è un elenco di benefici" },

  // ── Peso 2: alzano molto il risultato ───────────────────────────────────
  { path: "02-avatar/gap-emotivo", peso: 2, perche: "la distanza fra dove è e dove vuole essere" },
  { path: "02-avatar/obiezioni", peso: 2, perche: "cosa pensa mentre legge" },
  { path: "02-avatar/gia-provato", peso: 2, perche: "cosa ha già fallito: è la sezione «soluzioni fallite» di ogni flow" },
  { path: "01-product/risultati", peso: 2, perche: "le prove reali" },
  { path: "01-product/metodo", peso: 2, perche: "il meccanismo: «funziona meglio» non è un argomento" },
  { path: "01-product/caratteristiche", peso: 2, perche: "cosa c'è dentro davvero" },
  { path: "01-product/autorita", peso: 2, perche: "perché credergli" },

  { path: "00-brand-core/storia", peso: 2, perche: "da dove viene: è la sezione che regge il racconto in prima persona" },

  // ── Peso 3: contorno ────────────────────────────────────────────────────
  { path: "02-avatar/credenze", peso: 3, perche: "cosa dà per scontato" },
  { path: "02-avatar/trigger", peso: 3, perche: "cosa lo fa comprare adesso" },
  { path: "02-avatar/giornata", peso: 3, perche: "dove sta quando il problema si presenta" },
  { path: "02-avatar/dove", peso: 3, perche: "dove passa il tempo" },
  { path: "01-product/programma", peso: 3, perche: "cosa include" },
  { path: "01-product/fonte-prodotto", peso: 3, perche: "da dove arriva" },
  { path: "01-product/licenze", peso: 3, perche: "licenze e aggiornamenti" },
  { path: "03-competitor/analisi-competitor", peso: 3, perche: "cosa dicono già gli altri, per non ripeterlo" },
  { path: "03-competitor/mercato-trend", peso: 3, perche: "dove sta andando il mercato" },
  { path: "04-strategia/landing", peso: 3, perche: "dove atterra chi clicca" },
  { path: "04-strategia/funnel", peso: 3, perche: "il percorso dopo l'ad" },
  { path: "04-strategia/ads", peso: 3, perche: "cosa è già stato provato in ads" },
  { path: "04-strategia/lead-magnet", peso: 3, perche: "cosa si regala prima di vendere" },
  { path: "05-art-direction/regole", peso: 3, perche: "le regole visive" },
  { path: "05-art-direction/presenza", peso: 3, perche: "come si presenta il brand" },
  { path: "06-base-dati/decisioni", peso: 3, perche: "le decisioni già prese" },
  { path: "06-base-dati/lezioni", peso: 3, perche: "cosa è già stato imparato sbagliando" },
];

export const vocePerPath = (path: string): Voce | null =>
  CONTESTO.find((v) => v.path === path) ?? null;

/** I percorsi da chiedere al database. Nient'altro serve al modello. */
export const PERCORSI = CONTESTO.map((v) => v.path);

/** Quelli senza cui si scrive al buio. */
export const INDISPENSABILI = CONTESTO.filter((v) => v.peso === 1).map((v) => v.path);

export type Riga = { path: string; content: string | null };

export type Opzioni = {
  /** quanti caratteri al massimo, in tutto */
  budget?: number;
  /** quanti per singola sezione: una sezione lunga non deve mangiare le altre */
  perSezione?: number;
  /** fino a che peso includere. 1 = solo l'essenziale, 3 = tutto */
  finoA?: Peso;
};

export type Contesto = {
  /** il blocco da mettere nel prompt */
  testo: string;
  /** le sezioni entrate davvero */
  usate: string[];
  /** le sezioni dichiarate ma vuote nel database */
  vuote: string[];
  /** le sezioni tagliate per budget, in ordine di peso */
  tagliate: string[];
  caratteri: number;
  /**
   * Gli indispensabili da soli hanno sforato il budget.
   *
   * Non vengono tagliati comunque: si dichiara lo sforo. Tagliare in silenzio
   * le parole del cliente per stare in un numero e' lo stesso difetto che
   * questo file esiste per chiudere, con una scusa nuova.
   */
  sforato: boolean;
};

/**
 * Monta il contesto dalle righe della Bibbia.
 *
 * Il taglio per budget avviene **in ordine di peso**, non nell'ordine in cui
 * il database ha restituito le righe: se lo spazio finisce, a cadere è il
 * contorno. È la stessa regola di `comprimi()` sui prompt video — quando si
 * deve sacrificare, si sacrifica in un ordine dichiarato invece che in coda.
 */
export function montaContesto(righe: Riga[], o: Opzioni = {}): Contesto {
  const budget = o.budget ?? 7000;
  const perSezione = o.perSezione ?? 800;
  const finoA = o.finoA ?? 3;

  const contenuto = new Map<string, string>();
  for (const r of righe) {
    const c = (r.content ?? "").trim();
    if (c !== "") contenuto.set(r.path, c);
  }

  const volute = CONTESTO.filter((v) => v.peso <= finoA);
  const usate: string[] = [];
  const vuote: string[] = [];
  const tagliate: string[] = [];
  const pezzi: string[] = [];
  let speso = 0;

  let sforato = false;
  for (const v of volute) {
    const c = contenuto.get(v.path);
    if (c == null) { vuote.push(v.path); continue; }
    // Il banco angoli si compatta invece di tagliarsi: i primi 800 caratteri
    // grezzi erano un angolo solo e nessuna regola.
    const corpo = v.path === "04-strategia/angle"
      ? (bancoCompatto(c, Math.max(perSezione, 1500)) ?? c.slice(0, perSezione))
      : c.slice(0, perSezione);
    const pezzo = `## ${v.path} — ${v.perche}\n${corpo}`;
    if (speso + pezzo.length > budget) {
      // Un indispensabile entra comunque: se non ci sta, il numero sbagliato
      // e' il budget, non la sezione. Lo sforo si dichiara.
      if (v.peso > 1) { tagliate.push(v.path); continue; }
      sforato = true;
    }
    pezzi.push(pezzo);
    usate.push(v.path);
    speso += pezzo.length + 2;
  }

  return { testo: pezzi.join("\n\n"), usate, vuote, tagliate, caratteri: speso, sforato };
}

/**
 * La riga che dichiara al modello **cosa non sa**.
 *
 * Senza, una sezione vuota è silenzio, e il modello non distingue «di questo
 * brand non abbiamo le obiezioni» da «questo brand non ha obiezioni». Nel
 * dubbio le inventa, ed è il modo in cui un'ad esce con una testimonianza che
 * non esiste.
 *
 * Si dichiarano solo i buchi che pesano: elencare venti sezioni di contorno
 * mancanti riempirebbe il prompt di rumore e insegnerebbe a ignorare l'avviso.
 */
export function dichiaraBuchi(c: Contesto, finoA: Peso = 2): string {
  const gravi = c.vuote.filter((p) => (vocePerPath(p)?.peso ?? 3) <= finoA);
  if (gravi.length === 0) return "";
  const elenco = gravi
    .map((p) => `${p} (${vocePerPath(p)?.perche ?? ""})`)
    .join("; ");
  return (
    "DI QUESTO BRAND NON SAI: " + elenco + ". "
    + "Non colmare questi buchi inventando: scrivi in modo che il copy regga senza, "
    + "e non citare numeri, studi, premi o testimonianze che non compaiono nel contesto."
  );
}

/** Quanto del contesto essenziale è compilato, da 0 a 1. */
export function copertura(righe: Riga[]): { piene: number; totali: number; quota: number; mancanti: string[] } {
  const piene = new Set(righe.filter((r) => (r.content ?? "").trim() !== "").map((r) => r.path));
  const mancanti = INDISPENSABILI.filter((p) => !piene.has(p));
  const totali = INDISPENSABILI.length;
  return { piene: totali - mancanti.length, totali, quota: totali === 0 ? 1 : (totali - mancanti.length) / totali, mancanti };
}
