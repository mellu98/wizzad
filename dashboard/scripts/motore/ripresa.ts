/**
 * La ripresa unica di «Persona che parla»: una presa di 20-30 s che resta intera.
 *
 * Si stringono soltanto le pause lunghe e il silenzio in fondo. Ogni taglio sta
 * fra due fotogrammi che si somigliano, collegati da fotogrammi ricostruiti dal
 * movimento (montaggio-ripresa/stringi.py); dove la somiglianza non basta, la
 * pausa resta. Poi grafiche, sottotitoli e musica (montaggio-ripresa/montaggio.py).
 * Tutto sul Mac: non si spende niente.
 *
 * Qui stanno le decisioni (le funzioni pure si provano in prova-ripresa.ts); i
 * pixel stanno nei due script Python.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { ParolaTempo } from "../../lib/studio/montaggio";
import { SOGLIA } from "../../lib/studio/silenzi";
import {
  agganciaAiBordi, allineaParole, ascolta, ascoltaSegni, campioni, coperturaCopione, infoVideo, intervalliFini,
  normalizza, paroleDelCopione, paroleProporzionali, unisci, volumeFinestre, whisperDisponibile,
  type Intervallo, type ParolaSegno,
} from "./monta";

const esegui = promisify(execFile);

export const RIPRESA_AD_MIN = 15;
export const RIPRESA_AD_MAX = 30;
/** Una pausa più corta di così è ritmo: resta. */
const PAUSA_LUNGA = 0.75;
/** Quanto dura, all'incirca, una pausa dopo il taglio (secondi). */
const PAUSA_RESTA: [number, number] = [0.45, 0.75];
/** Sotto questo risparmio il taglio non vale il rischio. */
const GUADAGNO_MIN = 0.2;
const PONTE = 3;
const PONTE_FINALE = 5;
/** Differenza media di grigio (miniature 90×160) oltre la quale due fotogrammi non si collegano. */
export const SOMIGLIANZA_MAX = 7;
/** Quanto resta dopo l'ultima parola. */
const CODA = 1.0;

// ── Il blocco «montaggio» del brief ──────────────────────────────

export type BriefGrafica = { modello: string; da: string; fino_a: string | null; params: Record<string, unknown> };
export type BriefMontaggio = {
  marca: { monogramma: string; nome: string; riga: string | null; da: string } | null;
  invito: { sopra: string | null; testo: string; da: string } | null;
  parole_rosse: string[];
  parole_verdi: string[];
  grafiche: BriefGrafica[];
};

/** Le grafiche del kit e i parametri senza cui la cattura si rompe. */
const GRAFICHE: Record<string, string[]> = {
  title: ["serif_at"], counter: ["count_from_at", "count_to_at"], search: ["type_from_at", "type_to_at"],
  ticket: ["stops_at", "stamp_at"], statement: [], lockup: [], strike: [], steps: ["items", "item_ats"], cta: [],
  fs_product: ["online_at", "tag_at", "copies_at", "drop_at", "copy_prices"], fs_store: ["stamp_at"],
};

const eOggetto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Controlla la forma del blocco; le ancore sul copione si controllano con sceneDelMontaggio. */
export function leggiMontaggio(v: unknown): BriefMontaggio | null {
  if (v == null) return null;
  const no = (m: string): never => {
    throw new Error(`brief.json: montaggio${m}`);
  };
  const testo = (x: unknown, dove: string): string => (typeof x === "string" && x.trim() ? x.trim() : no(`.${dove} deve essere un testo`));
  const forse = (x: unknown, dove: string): string | null => (x == null || x === "" ? null : testo(x, dove));
  const elenco = (x: unknown, dove: string): unknown[] => (x == null ? [] : Array.isArray(x) ? x : no(`.${dove} deve essere un elenco`));
  const blocco = (x: unknown, dove: string): Record<string, unknown> | null => (x == null ? null : eOggetto(x) ? x : no(`.${dove} deve essere un oggetto`));
  if (!eOggetto(v)) return no(" deve essere un oggetto");
  const marca = blocco(v.marca, "marca");
  const invito = blocco(v.invito, "invito");
  return {
    marca: marca && {
      monogramma: testo(marca.monogramma, "marca.monogramma"), nome: testo(marca.nome, "marca.nome"),
      riga: forse(marca.riga, "marca.riga"), da: testo(marca.da, "marca.da"),
    },
    invito: invito && { sopra: forse(invito.sopra, "invito.sopra"), testo: testo(invito.testo, "invito.testo"), da: testo(invito.da, "invito.da") },
    parole_rosse: elenco(v.parole_rosse, "parole_rosse").map((x, i) => testo(x, `parole_rosse[${i}]`)),
    parole_verdi: elenco(v.parole_verdi, "parole_verdi").map((x, i) => testo(x, `parole_verdi[${i}]`)),
    grafiche: elenco(v.grafiche, "grafiche").map((x, i) => {
      const dove = `grafiche[${i}]`;
      const g = blocco(x, dove) ?? no(`.${dove} è vuota`);
      const modello = testo(g.modello, `${dove}.modello`);
      const richiesti = GRAFICHE[modello] ?? no(`.${dove}: il modello «${modello}» non esiste (${Object.keys(GRAFICHE).join(", ")})`);
      const params = blocco(g.params, `${dove}.params`) ?? {};
      const mancano = richiesti.filter((k) => params[k] === undefined);
      if (mancano.length) no(`.${dove}.params: mancano ${mancano.join(", ")}`);
      return { modello, da: testo(g.da, `${dove}.da`), fino_a: forse(g.fino_a, `${dove}.fino_a`), params };
    }),
  };
}

/** L'indice della prima parola della frase nel copione, cercando dalla parola `da`; -1 se non c'è. */
export function posizioneDellaFrase(parole: string[], frase: string, da = 0): number {
  const cercate = paroleDelCopione(frase).map(normalizza).filter(Boolean);
  if (!cercate.length) return -1;
  const piene = parole.map((p, i) => ({ i, t: normalizza(p) })).filter((p) => p.t);
  for (let k = 0; k + cercate.length <= piene.length; k++) {
    if (piene[k].i >= da && cercate.every((t, j) => piene[k + j].t === t)) return piene[k].i;
  }
  return -1;
}

export type Scena = { template: string; from: string; to: string; mode?: "over"; params: Record<string, unknown> };

const ANCORA_FRASE = /^@(.*?)([+-]\d+(?:\.\d+)?)?$/;
const eUnTempo = (chiave: string) => chiave.endsWith("_at") || chiave.endsWith("_ats") || ["at", "from", "to"].includes(chiave);
// «start» al posto di un anticipo sulla prima parola: il kit non taglia i tempi negativi
const ancora = (i: number, s: number) =>
  i === 0 && s < 0 ? "start" : `w${i}${s ? (s > 0 ? "+" : "-") + Math.round(Math.abs(s) * 1000) / 1000 : ""}`;

/**
 * Le scene del montaggio sulle parole del copione: le frasi diventano ancore
 * «w<n>» e, nei parametri di tempo, «@frase±secondi» si cerca dall'inizio della
 * sua grafica. Una frase che non c'è è un errore.
 */
export function sceneDelMontaggio(m: BriefMontaggio, parole: string[]): Scena[] {
  const trova = (frase: string, da: number, dove: string) => {
    const i = posizioneDellaFrase(parole, frase, da);
    if (i < 0) throw new Error(`montaggio: «${frase}» (${dove}) non è nel copione, o è prima del punto giusto`);
    return i;
  };
  const risolvi = (v: unknown, chiave: string, i: number, dove: string): unknown => {
    if (Array.isArray(v)) return v.map((x) => risolvi(x, chiave, i, dove));
    if (eOggetto(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, risolvi(x, k, i, dove)]));
    const r = typeof v === "string" && eUnTempo(chiave) ? ANCORA_FRASE.exec(v) : null;
    return r ? ancora(trova(r[1], i, dove), Number(r[2] ?? 0)) : v;
  };
  const scene: Scena[] = m.grafiche.map((g, n) => {
    const dove = `grafiche[${n}]`;
    const i = trova(g.da, 0, dove);
    const j = g.fino_a ? trova(g.fino_a, i + 1, dove) : null;
    return {
      template: g.modello, from: ancora(i, -0.05), to: j == null ? "end" : ancora(j, -0.03),
      params: risolvi(g.params, "", i, dove) as Record<string, unknown>,
    };
  });
  const im = m.marca ? trova(m.marca.da, 0, "marca") : null;
  const ii = m.invito ? trova(m.invito.da, 0, "invito") : null;
  if (im != null && ii != null && im >= ii) throw new Error("montaggio: la marca deve comparire prima dell'invito");
  if (m.marca && im != null) {
    scene.push({
      template: "lockup_over", mode: "over", from: ancora(im, -0.2), to: ii == null ? "end" : ancora(ii, -0.2),
      params: { monogram: m.marca.monogramma, name: m.marca.nome, by: m.marca.riga ?? "" },
    });
  }
  if (m.invito && ii != null) {
    scene.push({ template: "cta_over", mode: "over", from: ancora(ii, -0.1), to: "end", params: { kicker: m.invito.sopra ?? "", label: m.invito.testo } });
  }
  return scene;
}

// ── Le parole ────────────────────────────────────────────────────

/** Il motore a volte ridice la coda del copione («… qui sotto. Qui sotto.»): le parole in più si tolgono prima di allinearle. */
export function senzaCodaRipetuta<T extends ParolaTempo>(sentite: T[], copione: string[]): T[] {
  const c = copione.map(normalizza).filter(Boolean);
  let s = sentite.filter((p) => normalizza(p.testo));
  for (;;) {
    const h = s.map((p) => normalizza(p.testo));
    let tolte = 0;
    for (let k = Math.min(6, Math.floor(h.length / 2)); k > 0 && !tolte; k--) {
      const coda = h.slice(-k).join(" ");
      if (coda === h.slice(-2 * k, -k).join(" ") && coda === c.slice(-k).join(" ") && c.slice(-2 * k, -k).join(" ") !== coda) tolte = k;
    }
    if (!tolte) return s;
    s = s.slice(0, -tolte);
  }
}

/**
 * Dai segni ai tempi. Una parola comincia dove finisce quella prima; la prima di
 * ogni tratto di voce comincia col tratto e l'ultima finisce con lui (il segno
 * della punteggiatura corre dentro il silenzio). Una consonante doppia («so-tto»)
 * lascia un silenzio dentro la parola: se dopo la parola di prima avanza voce e
 * questa dall'altra parte del silenzio non ci starebbe, è cominciata di qua.
 * null se un segno manca o torna indietro: lì non ci si può fidare.
 */
export function tempiDaiSegni(sentite: ParolaSegno[], tratti: Intervallo[]): ParolaTempo[] | null {
  if (!sentite.length || !tratti.length) return null;
  if (sentite.some((w, i) => w.segno < 0 || w.fine < 0 || (i > 0 && w.fine < sentite[i - 1].fine))) return null;
  const dove = sentite.map((w) => tratti.reduce((k, [a], i) => (a <= w.segno + 0.02 ? i : k), 0));
  const parte = sentite.map((w, i) => {
    if (!i || dove[i] === dove[i - 1]) return dove[i];
    const [, b] = tratti[dove[i - 1]];
    const [a] = tratti[dove[i]];
    const spezzata = b - sentite[i - 1].fine > 0.15 && a - b <= 0.3 && w.segno - a < 0.03 * normalizza(w.testo).length;
    return dove[spezzata ? i - 1 : i];
  });
  return sentite.map((w, i) => {
    const [a, b] = tratti[parte[i]];
    const da = i > 0 && dove[i - 1] === parte[i] ? Math.max(a, Math.min(sentite[i - 1].fine, b - 0.05)) : a;
    const ultimo = tratti[dove[i]][1];
    const fino = parte[i + 1] === dove[i] ? Math.min(w.fine, ultimo) : ultimo;
    return { testo: w.testo, da, a: Math.max(da + 0.05, fino) };
  });
}

/**
 * Nell'ascolto di riserva più parole a volte finiscono nello stesso istante:
 * quelle si ridividono lo spazio per lettere, senza uscire dal loro tratto di voce.
 */
export function senzaSchiacciate(parole: ParolaTempo[], tratti: Intervallo[]): ParolaTempo[] {
  const out = parole.map((w) => ({ ...w }));
  const lettere = (w: ParolaTempo) => Math.max(1, normalizza(w.testo).length);
  const tratto = (w: ParolaTempo) => tratti.findIndex(([a, b]) => (w.da + w.a) / 2 >= a - 0.05 && (w.da + w.a) / 2 <= b + 0.05);
  for (let i = 0; i + 1 < out.length; i++) {
    const qui = tratto(out[i]);
    const insieme = (k: number) => k < out.length && tratto(out[k]) === qui;
    if (!insieme(i + 1) || out[i + 1].da - out[i].da >= 0.02 * (lettere(out[i]) + 1)) continue;
    let j = i + 1;
    while (insieme(j + 1) && out[j].a - out[i].da < 0.04 * out.slice(i, j + 1).reduce((s, w) => s + lettere(w), 0)) j++;
    const pesi = out.slice(i, j + 1).map((w) => lettere(w) + 1);
    const totale = pesi.reduce((s, x) => s + x, 0);
    const [da, a] = [out[i].da, out[j].a];
    let q = da;
    pesi.forEach((peso, k) => {
      out[i + k].da = q;
      q += ((a - da) * peso) / totale;
      out[i + k].a = q;
    });
    i = j;
  }
  return out;
}

async function paroleDellaRipresa(video: string, copione: string[], fini: Intervallo[], lavoro: string, avvisi: string[]) {
  if (!whisperDisponibile()) {
    avvisi.push("Whisper non c'è: i tempi delle parole sono stimati.");
    return paroleProporzionali(copione, unisci(fini, SOGLIA));
  }
  const segni = await ascoltaSegni(video, lavoro, "segni").catch(() => null);
  const tempi = segni && tempiDaiSegni(senzaCodaRipetuta(segni, copione), fini);
  const precise = tempi && allineaParole(copione, tempi);
  if (precise) return precise;
  const { parole } = await ascolta(video, lavoro, "ripresa");
  const allineate = allineaParole(copione, senzaCodaRipetuta(parole, copione));
  if (allineate) {
    avvisi.push("L'allineamento fine delle parole non è riuscito: i sottotitoli usano l'ascolto di riserva, meno preciso.");
    const tratti = unisci(fini, 0.35);
    return senzaSchiacciate(agganciaAiBordi(allineate, tratti), tratti);
  }
  avvisi.push("Il copione non si riconosce nell'audio: i tempi delle parole sono stimati.");
  return paroleProporzionali(copione, unisci(fini, SOGLIA));
}

// ── I tagli ──────────────────────────────────────────────────────

export type Piano = {
  /** fotogrammi della ripresa [da, a) che restano, in ordine */
  tratti: [number, number][];
  /** fotogrammi ricostruiti dopo ogni tratto (uno meno dei tratti) */
  ponti: number[];
  /** l'ultimo ponte e l'ultimo tratto suonano solo il rumore di fondo */
  fondo_in_coda: boolean;
  /** quanti fotogrammi ha la presa stretta */
  fotogrammi: number;
  giunte: { dopo: number; riprende: number; scarto: number }[];
  avvisi: string[];
};

/**
 * Dove stringere. `intervalli` sono i tratti di voce senza pause unite, `parole`
 * il copione coi tempi, `cucitura` il primo fotogramma dell'estensione e
 * `scarto(i, j)` quanto differiscono due fotogrammi. Mai un taglio dentro una parola.
 */
export function pianoDeiTagli(o: {
  fps: number; fotogrammi: number; intervalli: Intervallo[]; parole: ParolaTempo[];
  cucitura: number | null; scarto: (i: number, j: number) => number;
}): Piano {
  const { fps, fotogrammi: N, intervalli, parole, cucitura, scarto } = o;
  if (!parole.length) throw new Error("Non ci sono parole da seguire nella ripresa.");
  const su = (t: number) => Math.ceil(t * fps - 1e-6);
  const giu = (t: number) => Math.floor(t * fps + 1e-6);
  const resta = [Math.round(PAUSA_RESTA[0] * fps), Math.round(PAUSA_RESTA[1] * fps)];
  const centesimi = (d: number) => Math.round(d * 100) / 100;
  const tratti: [number, number][] = [];
  const giunte: Piano["giunte"] = [];
  const ponti: number[] = [];
  const avvisi: string[] = [];

  const ultima = parole[parole.length - 1];
  const finali = intervalli.filter(([a, b]) => b > ultima.da - 0.05 && a < ultima.a + 0.1).map(([, b]) => b);
  const fine = finali.length ? Math.max(...finali) : ultima.a;

  // 1. le pause lunghe fra la prima e l'ultima parola
  let inizio = 0;
  for (let k = 0; k + 1 < intervalli.length; k++) {
    const g0 = intervalli[k][1];
    const g1 = intervalli[k + 1][0];
    if (g1 - g0 < PAUSA_LUNGA || g0 < parole[0].da || g1 > fine) continue;
    if (parole.some((p) => (p.da + p.a) / 2 > g0 && (p.da + p.a) / 2 < g1)) continue;
    const G0 = su(g0);
    const G1 = giu(g1);
    let meglio: { i0: number; i1: number; d: number; tot: number } | null = null;
    for (let i0 = Math.max(G0 + 1, inizio + 1); i0 <= G0 + 8; i0++) {
      for (let i1 = Math.max(i0 + 2, G1 - 12); i1 <= Math.min(G1 - 5, N - 2); i1++) {
        const tot = i0 - G0 + 1 + PONTE + (G1 - i1);
        if (tot < resta[0] || tot > resta[1] || (i1 - i0 - 1 - PONTE) / fps < GUADAGNO_MIN) continue;
        // sulla cucitura fra le due clip il taglio la scavalca
        if (cucitura != null && G0 < cucitura && cucitura <= G1 && !(i0 < cucitura && cucitura <= i1)) continue;
        const d = scarto(i0, i1);
        const meta = Math.abs(tot - 0.55 * fps);
        if (!meglio || d < meglio.d || (d === meglio.d && meta < Math.abs(meglio.tot - 0.55 * fps))) meglio = { i0, i1, d, tot };
      }
    }
    if (!meglio || meglio.d > SOMIGLIANZA_MAX) {
      avvisi.push(`La pausa a ${g0.toFixed(1)} s resta intera: non ci sono due fotogrammi abbastanza simili per tagliarla.`);
      continue;
    }
    tratti.push([inizio, meglio.i0 + 1]);
    ponti.push(PONTE);
    giunte.push({ dopo: meglio.i0, riprende: meglio.i1, scarto: centesimi(meglio.d) });
    inizio = meglio.i1;
  }

  // 2. il finale: un secondo di quiete dopo l'ultima parola
  const E = su(fine);
  const C = Math.round(CODA * fps);
  const dopo = intervalli.findIndex(([a]) => a >= fine + 0.05);
  const X = dopo < 0 ? N : giu(intervalli[dopo][0]);
  let fondo = false;
  if (dopo < 0 || X >= E + C) {
    tratti.push([inizio, Math.max(inizio + 2, Math.min(N, E + C))]);
  } else {
    // dopo l'ultima parola la ripresa torna a parlare: si chiude su una posa quieta presa più avanti
    let chiusura: { i0: number; j: number; lungo: number; d: number } | null = null;
    for (let k = dopo; k < intervalli.length; k++) {
      const s0 = intervalli[k][1];
      const s1 = k + 1 < intervalli.length ? intervalli[k + 1][0] : N / fps;
      if (s1 - s0 < 0.3) continue;
      for (let j = su(s0); j <= Math.min(N, giu(s1)) - 6; j++) {
        for (let i0 = Math.max(E + 2, inizio + 1); i0 <= Math.min(X - 1, E + C - PONTE_FINALE - 6); i0++) {
          const lungo = Math.min(Math.max(C - (i0 - E + 1) - PONTE_FINALE, 6), Math.min(N, giu(s1)) - j);
          const d = scarto(i0, j);
          if (!chiusura || d < chiusura.d) chiusura = { i0, j, lungo, d };
        }
      }
    }
    if (chiusura && chiusura.d <= SOMIGLIANZA_MAX) {
      tratti.push([inizio, chiusura.i0 + 1], [chiusura.j, chiusura.j + chiusura.lungo]);
      ponti.push(PONTE_FINALE);
      giunte.push({ dopo: chiusura.i0, riprende: chiusura.j, scarto: centesimi(chiusura.d) });
      fondo = true;
    } else {
      avvisi.push("Dopo l'ultima parola la ripresa torna a parlare e non c'è una posa quieta simile: si chiude subito.");
      tratti.push([inizio, Math.max(inizio + 2, Math.min(N, Math.max(E, X - 1)))]);
    }
  }
  const fotogrammi = tratti.reduce((t, [a, b]) => t + (b - a), 0) + ponti.reduce((t, n) => t + n, 0);
  return { tratti, ponti, fondo_in_coda: fondo, fotogrammi, giunte, avvisi };
}

/** I tempi delle parole nella presa stretta (25 fotogrammi al secondo). */
export function tempiNuovi(parole: ParolaTempo[], tratti: [number, number][], ponti: number[], fps: number): ParolaTempo[] {
  const inizi: number[] = [];
  tratti.reduce((q, [a, b], k) => {
    inizi.push(q);
    return q + (b - a) + (ponti[k] ?? 0);
  }, 0);
  const nuovo = (t: number) => {
    const f = t * fps;
    let k = tratti.findIndex(([a, b]) => f >= a && f <= b);
    if (k < 0) k = tratti.findIndex(([a, b]) => f >= a - 3 && f <= b + 3);
    if (k < 0) throw new Error(`Il piano toglierebbe del parlato a ${t.toFixed(2)} s: non monto.`);
    const [a, b] = tratti[k];
    return (inizi[k] + Math.min(Math.max(f, a), b) - a) / 25;
  };
  const out: ParolaTempo[] = [];
  for (const p of parole) {
    const da = Math.max(nuovo(p.da), out.length ? out[out.length - 1].da + 0.01 : 0);
    out.push({ testo: p.testo, da, a: Math.max(nuovo(p.a), da + 0.04) });
  }
  return out;
}

// ── Il lavoro sui file ───────────────────────────────────────────

const MINI = 90 * 160;

async function miniature(video: string): Promise<Buffer> {
  const { stdout } = (await esegui(
    "ffmpeg",
    ["-v", "error", "-i", video, "-vf", "scale=90:160:flags=area,format=gray", "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1"],
    { encoding: "buffer", maxBuffer: 1 << 27 },
  )) as unknown as { stdout: Buffer };
  return stdout;
}

const scartoFra = (m: Buffer) => (i: number, j: number) => {
  let s = 0;
  for (let k = 0; k < MINI; k++) s += Math.abs(m[i * MINI + k] - m[j * MINI + k]);
  return s / MINI;
};

/** Gli attrezzi del montaggio stanno sul Mac, fuori dal repo: si cercano, non si installano. */
async function attrezzi(): Promise<{ python: string; playwright: string; chrome: string }> {
  const casa = os.homedir();
  const primo = (xs: (string | undefined)[]) => xs.find((x) => !!x && existsSync(x)) ?? null;
  const playwright = primo([
    process.env.MOTORE_PLAYWRIGHT, path.join(casa, ".local/node/lib/node_modules/playwright"),
    "/opt/homebrew/lib/node_modules/playwright", "/usr/local/lib/node_modules/playwright",
  ]);
  const chrome = primo([
    process.env.MOTORE_CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    path.join(casa, "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"), "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ]);
  let python: string | null = null;
  for (const p of [process.env.MOTORE_PYTHON, path.join(casa, ".local/python/bin/python3"), "python3"]) {
    if (!p || (p.includes("/") && !existsSync(p))) continue;
    if (await esegui(p, ["-c", "import numpy, PIL"], { timeout: 60_000 }).then(() => true, () => false)) {
      python = p;
      break;
    }
  }
  if (!python || !playwright || !chrome) {
    const mancano = [!python && "python3 con numpy e Pillow (MOTORE_PYTHON)", !playwright && "playwright (MOTORE_PLAYWRIGHT)", !chrome && "Google Chrome (MOTORE_CHROME)"];
    throw new Error(`Per il montaggio sul Mac mancano: ${mancano.filter(Boolean).join(", ")}.`);
  }
  return { python, playwright, chrome };
}

async function script(cosa: string, python: string, args: string[], minuti: number, env: NodeJS.ProcessEnv): Promise<void> {
  try {
    await esegui(python, args, { env, timeout: minuti * 60_000, maxBuffer: 1 << 26 });
  } catch (e) {
    const x = e as { stderr?: string; stdout?: string; message: string };
    const coda = String(x.stderr || x.stdout || x.message).trim().split("\n").slice(-6).join("\n");
    throw new Error(`${cosa} non è riuscito:\n${coda}`);
  }
}

export type EsitoRipresa = {
  file: string; file_senza: string; qc: string; resoconto: string;
  durata: number; piano: Piano; scene: Scena[];
  durata_ok: boolean; parole_ok: boolean | null; copertura: number | null;
  errori: string[]; avvisi: string[];
};

/**
 * Monta la ripresa intera: `testo` è il copione di tutte le battute, nell'ordine.
 *
 * `analisi` serve quando in `video` è stata cambiata la voce: pause, parole,
 * tagli, inizio e fine si leggono sulla presa originale, così il montaggio resta
 * identico e cambia soltanto quello che si sente. Le immagini delle due devono
 * essere le stesse.
 */
export async function montaRipresa(o: {
  video: string; testo: string; cucitura: number | null; montaggio: BriefMontaggio | null; uscita: string; nome: string; analisi?: string;
}): Promise<EsitoRipresa> {
  const copione = paroleDelCopione(o.testo);
  if (!copione.length) throw new Error("Il copione della ripresa è vuoto.");
  // le ancore si risolvono subito: una frase sbagliata ferma tutto prima dei minuti di montaggio
  const scene = o.montaggio ? sceneDelMontaggio(o.montaggio, copione) : [];
  const strumenti = await attrezzi();
  const kit = path.join(process.cwd(), "scripts", "motore", "montaggio-ripresa");
  const analisi = o.analisi ?? o.video;
  const info = await infoVideo(analisi);
  if (!info.audio || (o.analisi && !(await infoVideo(o.video)).audio)) throw new Error("La ripresa non ha audio.");
  await mkdir(o.uscita, { recursive: true });
  const lavoro = await mkdtemp(path.join(o.uscita, "lavoro-"));
  try {
    const avvisi: string[] = o.montaggio ? [] : ["Il brief non ha il blocco «montaggio»: escono solo sottotitoli e musica."];
    const fini = intervalliFini(volumeFinestre(await campioni(analisi)));
    if (!fini.length) throw new Error("Nella ripresa non si sente nessuna voce.");
    const parole = await paroleDellaRipresa(analisi, copione, fini, lavoro, avvisi);
    const mini = await miniature(analisi);
    const piano = pianoDeiTagli({
      fps: info.fps, fotogrammi: Math.min(info.fotogrammi, Math.floor(mini.length / MINI)),
      intervalli: fini, parole, cucitura: o.cucitura, scarto: scartoFra(mini),
    });
    avvisi.push(...piano.avvisi);
    const nuove = tempiNuovi(parole, piano.tratti, piano.ponti, info.fps);
    const env: NodeJS.ProcessEnv = {
      ...process.env, PATH: `${path.dirname(process.execPath)}:${process.env.PATH ?? ""}`,
      PLAYWRIGHT: strumenti.playwright, CHROME: strumenti.chrome,
      // niente __pycache__ accanto agli script, che stanno nel repository
      PYTHONDONTWRITEBYTECODE: "1",
    };

    console.log(`Stringo ${piano.giunte.length} punti della ripresa: ${info.durata.toFixed(2)} s → ${(piano.fotogrammi / 25).toFixed(2)} s.`);
    const stretta = path.join(lavoro, "stretta.mov");
    const pianoFile = path.join(lavoro, "piano.json");
    await writeFile(pianoFile, JSON.stringify({ larghezza: info.larghezza, altezza: info.altezza, fps: info.fps, ...piano }));
    await script("Il taglio delle pause", strumenti.python, [path.join(kit, "stringi.py"), path.resolve(o.video), stretta, pianoFile], 5, env);
    // con la voce cambiata si stringe allo stesso modo anche la presa originale: il montaggio ci legge inizio e fine
    let misura: string | undefined;
    if (o.analisi) {
      misura = path.join(lavoro, "stretta-originale.mov");
      await script("Il taglio delle pause sulla presa originale", strumenti.python, [path.join(kit, "stringi.py"), path.resolve(o.analisi), misura, pianoFile], 5, env);
    }

    const millesimi = (t: number) => Math.round(t * 1000) / 1000;
    const senzaPunti = (xs: string[]) => xs.map((x) => x.replace(/[.,!?]/g, "").trim());
    const spec = {
      nome: o.nome, velocita: 1.0, pad_out: 10, pausa_da_s: 99, musica_db_sotto_voce: -21,
      // le parole tengono la punteggiatura: è lì che i sottotitoli vanno a capo
      clips: [{ file: stretta, ...(misura ? { misura } : {}), words: nuove.map((p) => [p.testo, millesimi(p.da), millesimi(p.a)]) }],
      scenes: scene,
      captions: { red: senzaPunti(o.montaggio?.parole_rosse ?? []), green: senzaPunti(o.montaggio?.parole_verdi ?? []) },
      qc: { durata_min_s: RIPRESA_AD_MIN, durata_max_s: RIPRESA_AD_MAX },
    };
    const specFile = path.join(lavoro, "spec.json");
    const resa = path.join(lavoro, "montaggio");
    await writeFile(specFile, JSON.stringify(spec, null, 1));
    await mkdir(resa, { recursive: true });
    console.log("Grafiche, sottotitoli e musica: ci vuole qualche minuto.");
    await script("Il montaggio", strumenti.python, [path.join(kit, "montaggio.py"), specFile, "-o", resa], 20, env);

    const file = path.join(o.uscita, `${o.nome}.mp4`);
    const file_senza = path.join(o.uscita, `${o.nome}-senza-sottotitoli.mp4`);
    const qcFile = path.join(o.uscita, `${o.nome}-qc.md`);
    // L'ad di prima non si perde: come le clip rifatte, resta accanto col suo orario.
    if (existsSync(file)) {
      const prima = `${o.nome}-prima-${Date.now()}`;
      for (const coda of [".mp4", "-senza-sottotitoli.mp4", "-qc.md", "-montaggio.json"]) {
        const vecchio = path.join(o.uscita, `${o.nome}${coda}`);
        if (existsSync(vecchio)) await rename(vecchio, path.join(o.uscita, `${prima}${coda}`));
      }
      console.log(`L'ad di prima resta in uscita/${prima}.mp4.`);
    }
    await copyFile(path.join(resa, `${o.nome}-con-sottotitoli.mp4`), file);
    await copyFile(path.join(resa, `${o.nome}-senza-sottotitoli.mp4`), file_senza);
    await copyFile(path.join(resa, "qc.md"), qcFile);
    const righe = JSON.parse(await readFile(path.join(resa, "qc.json"), "utf8")) as { controllo: string; esito: string; dettaglio: string }[];
    const errori = righe.filter((r) => r.esito === "ERRORE").map((r) => `${r.controllo}: ${r.dettaglio}`);
    avvisi.push(...righe.filter((r) => r.esito === "ATTENZIONE").map((r) => `${r.controllo}: ${r.dettaglio}`));

    const uscito = await infoVideo(file);
    const durata_ok = uscito.durata >= RIPRESA_AD_MIN && uscito.durata <= RIPRESA_AD_MAX;
    let copertura: number | null = null;
    let parole_ok: boolean | null = null;
    if (whisperDisponibile()) {
      const { parole: sentite } = await ascolta(file, lavoro, "montata");
      copertura = coperturaCopione([copione], sentite).totale;
      parole_ok = copertura >= 0.9;
      const lettere = (xs: string[]) => xs.map(normalizza).join("").length;
      if (lettere(sentite.map((p) => p.testo)) > lettere(copione) * 1.08) {
        avvisi.push("Nella versione montata si sentono parole in più rispetto al copione: riascoltala.");
      }
    } else avvisi.push("Whisper non c'è: le parole della versione montata non sono ricontrollate.");

    const resoconto = path.join(o.uscita, `${o.nome}-montaggio.json`);
    await writeFile(resoconto, JSON.stringify({
      ripresa: o.video, ...(o.analisi ? { analisi: o.analisi } : {}), cucitura: o.cucitura, piano, scene, parole: nuove, durata: uscito.durata, copertura, errori, avvisi,
    }, null, 2) + "\n");
    return { file, file_senza, qc: qcFile, resoconto, durata: uscito.durata, piano, scene, durata_ok, parole_ok, copertura, errori, avvisi };
  } finally {
    await rm(lavoro, { recursive: true, force: true });
  }
}
