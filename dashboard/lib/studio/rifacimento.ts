// Rifare l'ad di un altro in un'altra lingua, con le PROPRIE clip.
//
// È la differenza fra due video che sembrano la stessa cosa. Il doppiaggio
// (`doppiaggio.ts`) prende il video del concorrente così com'è, spegne la sua
// voce e copre i suoi sottotitoli con una fascia: resta il suo formato, il suo
// titolo inciso in inglese, le sue parole a schermo, la sua confezione. Il
// rifacimento usa quel video come **scheda di montaggio** — l'ordine delle
// inquadrature, quanto dura ognuna, dove stanno titolo, parole e sottotitoli,
// di che colore — e lo ricostruisce con il girato pulito del brand, la voce
// italiana e le scritte riscritte nello stesso stile.
//
// Misurato su un prima/dopo vero (Koprez inglese → Kompress italiano, 34,4 s
// → 32,4 s, 27/10/2026): 15 inquadrature nello stesso ordine, girato pulito
// in 9:16 al posto del 4:5 con le scritte incise, titolo nella stessa
// pillola azzurra in alto, parole a tempo al centro, didascalie a frase in un
// riquadro scuro, la voce italiana in una presa sola con le pause strette, la
// musica sotto. Il marchio del concorrente sparisce dal testo e dalla voce.
//
// Tutto puro: qui non si chiama niente. Prove in `scripts/prova-rifacimento.ts`.

import type { Parola } from "@/lib/studio/doppiaggio";

const r2 = (n: number) => Math.round(n * 100) / 100;

// ─────────────────────────────────────────────────────────────
// 1. Le inquadrature, dalle differenze fra fotogrammi
// ─────────────────────────────────────────────────────────────

export type Finestra = { da: number; a: number };

/**
 * La soglia di un taglio, in differenza media di grigio (0–255) fra due
 * fotogrammi consecutivi presi a 4 al secondo su una miniatura da 48 px.
 *
 * Tarata sull'ad vera: i 15 tagli stanno fra 44 e 162, il movimento dentro
 * un'inquadratura (una donna che cammina, una che corre) arriva a 39. Il
 * margine è stretto di proposito dal lato del movimento: un taglio perso fa
 * un'inquadratura lunga che si vede nel piano, un taglio inventato ne fa due
 * corte con la stessa clip — e la libreria non ripete una clip.
 */
export const SOGLIA_TAGLIO = 40;
/** Sotto questa durata non è un'inquadratura: è una transizione. */
export const INQUADRATURA_MIN = 0.5;

/**
 * Le inquadrature di un video dalle differenze fra fotogrammi consecutivi:
 * `diffs[i]` è la differenza fra il fotogramma `i` e `i+1`, presi a `fps`.
 *
 * Una transizione (dissolvenza, lampo di luce) supera la soglia per due o tre
 * fotogrammi di fila: è **un** taglio, al primo. La soglia sale da sola sui
 * video molto mossi (2,5 volte la mediana), o ogni passo diventerebbe un
 * taglio.
 */
export function tagliDaDifferenze(
  diffs: number[], fps: number, durata: number,
  opts: { soglia?: number; minimo?: number } = {},
): Finestra[] {
  if (!(durata > 0) || !(fps > 0)) return [];
  const minimo = opts.minimo ?? INQUADRATURA_MIN;
  const ordinati = [...diffs].filter(Number.isFinite).sort((a, b) => a - b);
  const mediana = ordinati.length ? ordinati[Math.floor(ordinati.length / 2)] : 0;
  const soglia = Math.max(opts.soglia ?? SOGLIA_TAGLIO, mediana * 2.5);

  const tagli: number[] = [];
  let dentro = false;
  for (let i = 0; i < diffs.length; i += 1) {
    const sopra = diffs[i] >= soglia;
    if (sopra && !dentro) {
      const t = (i + 1) / fps;
      const prima = tagli.length ? tagli[tagli.length - 1] : 0;
      if (t - prima >= minimo && durata - t >= minimo) tagli.push(t);
    }
    dentro = sopra;
  }
  const bordi = [0, ...tagli, durata];
  return bordi.slice(0, -1).map((da, i) => ({ da: r2(da), a: r2(bordi[i + 1]) }));
}

/**
 * Le inquadrature dai tagli affinati al fotogramma. L'affinamento sposta ogni
 * taglio dentro il suo quarto di secondo, quindi due tagli vicini possono
 * incrociarsi o avvicinarsi sotto il minimo: si rimettono in ordine e quello
 * troppo vicino al precedente si lascia cadere, invece di fare
 * un'inquadratura di un fotogramma.
 */
export function finestreDaTagli(tagli: number[], durata: number, minimo = INQUADRATURA_MIN): Finestra[] {
  const buoni = [...tagli].filter((t) => Number.isFinite(t) && t > 0 && t < durata).sort((a, b) => a - b);
  const tenuti: number[] = [];
  for (const t of buoni) {
    const prima = tenuti.length ? tenuti[tenuti.length - 1] : 0;
    if (t - prima >= minimo && durata - t >= minimo) tenuti.push(t);
  }
  const bordi = [0, ...tenuti, durata];
  return bordi.slice(0, -1).map((da, i) => ({ da: r2(da), a: r2(bordi[i + 1]) }));
}

/** Il fotogramma da far guardare: dentro l'inquadratura, lontano dai tagli. */
export function istanteDaGuardare(f: Finestra): number {
  return r2(f.da + (f.a - f.da) * 0.55);
}

// ─────────────────────────────────────────────────────────────
// 2. Dal tempo inglese al tempo italiano
// ─────────────────────────────────────────────────────────────

/**
 * Dove cade ogni blocco italiano nella presa unica: le parole della sintesi
 * si assegnano ai blocchi in ordine, contandole.
 *
 * I tag della voce (`[sighs]`) non si pronunciano e si saltano. Un blocco che
 * resta senza parole (la sintesi ne ha restituite meno) prende la fine del
 * precedente: niente tempi inventati, una finestra vuota che si vede.
 */
export function paroleDeiBlocchi(testi: string[], parole: Parola[]): Parola[][] {
  const buone = parole.filter((p) => p.testo.trim() && !/^\[.*\]$/.test(p.testo.trim()));
  let k = 0;
  return testi.map((t) => {
    const n = t.trim() ? t.trim().split(/\s+/).length : 0;
    const mie = buone.slice(k, k + n);
    k += n;
    return mie;
  });
}

export function blocchiSullaPresa(testi: string[], parole: Parola[]): Finestra[] {
  const out: Finestra[] = [];
  let ultima = 0;
  for (const mie of paroleDeiBlocchi(testi, parole)) {
    if (mie.length === 0) { out.push({ da: r2(ultima), a: r2(ultima) }); continue; }
    out.push({ da: r2(mie[0].da), a: r2(mie[mie.length - 1].a) });
    ultima = mie[mie.length - 1].a;
  }
  return out;
}

export type Ancora = [number, number];

/**
 * I punti fermi fra le due linee del tempo: l'inizio, l'inizio e la fine di
 * ogni blocco di parlato, la fine. Fra due punti fermi il tempo scorre
 * lineare.
 *
 * Un punto che tornerebbe indietro (un blocco italiano più lungo che invade
 * il successivo) si scarta: una linea del tempo che va all'indietro farebbe
 * un'inquadratura di durata negativa.
 */
export function ancore(en: Finestra[], it: Finestra[], durEn: number, durIt: number): Ancora[] {
  const grezze: Ancora[] = [[0, 0]];
  const n = Math.min(en.length, it.length);
  for (let i = 0; i < n; i += 1) {
    grezze.push([en[i].da, it[i].da], [en[i].a, it[i].a]);
  }
  grezze.push([durEn, durIt]);
  const out: Ancora[] = [];
  for (const p of grezze) {
    const prec = out[out.length - 1];
    if (!prec || (p[0] > prec[0] && p[1] > prec[1])) out.push(p);
  }
  return out;
}

/** Quanto dura la versione italiana: l'ultima parola più la coda che
 *  l'originale lasciava dopo la sua (lo schermo finale, il logo). */
export function durataItaliana(en: Finestra[], it: Finestra[], durEn: number): number {
  if (en.length === 0 || it.length === 0) return r2(durEn);
  const coda = Math.max(0, durEn - en[en.length - 1].a);
  return r2(it[it.length - 1].a + coda);
}

export function rimappa(t: number, anc: Ancora[]): number {
  if (anc.length === 0) return t;
  if (t <= anc[0][0]) return anc[0][1];
  for (let i = 1; i < anc.length; i += 1) {
    const [x0, y0] = anc[i - 1];
    const [x1, y1] = anc[i];
    if (t <= x1) return r2(y0 + ((t - x0) / (x1 - x0)) * (y1 - y0));
  }
  const [xn, yn] = anc[anc.length - 1];
  return r2(yn + (t - xn));
}

// ─────────────────────────────────────────────────────────────
// 3. Le didascalie: a frase, come le scrive un montatore
// ─────────────────────────────────────────────────────────────

export type Riga = { testo: string; da: number; a: number };

/** Due righe a schermo, al corpo delle didascalie. */
export const CARATTERI_DIDASCALIA = 44;

/**
 * Le didascalie di un blocco dalle parole della presa (tempi assoluti).
 *
 * Non le tre parole del karaoke: una frase, al massimo due righe, spezzata
 * sulla punteggiatura — è come le ha scritte chi ha montato il «dopo». Una
 * didascalia resta fino alla successiva se il buco è sotto 0,6 s (sotto non è
 * una pausa, è un lampeggio), altrimenti un soffio dopo l'ultima parola.
 */
export function didascalie(parole: Parola[], opts: { caratteri?: number } = {}): Riga[] {
  const max = opts.caratteri ?? CARATTERI_DIDASCALIA;
  const buone = parole.filter((p) => p.testo.trim() && !/^\[.*\]$/.test(p.testo.trim()));
  const gruppi: Parola[][] = [];
  let g: Parola[] = [];
  for (const p of buone) {
    const lung = [...g, p].map((x) => x.testo.trim()).join(" ").length;
    if (g.length && lung > max) { gruppi.push(g); g = []; }
    g.push(p);
    const lungOra = g.map((x) => x.testo.trim()).join(" ").length;
    if (/[.!?;:]$/.test(p.testo.trim()) || (/,$/.test(p.testo.trim()) && lungOra >= 18)) { gruppi.push(g); g = []; }
  }
  if (g.length) gruppi.push(g);

  const righe = gruppi.map((x) => ({
    testo: x.map((p) => p.testo.trim()).join(" ").replace(/[,;:]$/, ""),
    da: r2(x[0].da),
    a: r2(x[x.length - 1].a + 0.2),
  }));
  for (let i = 0; i < righe.length - 1; i += 1) {
    const buco = righe[i + 1].da - righe[i].a;
    if (buco < 0.6) righe[i].a = righe[i + 1].da;
  }
  return righe;
}

// ─────────────────────────────────────────────────────────────
// 4. Cosa c'è scritto su ogni inquadratura
// ─────────────────────────────────────────────────────────────

/**
 * - `titolo` — il gancio in alto, di solito in una pillola colorata;
 * - `parola` — le parole a tempo al centro («IN JUST 1 SECOND», «AFTER 8 HOURS»);
 * - `sottotitolo` — quello che dice la voce: si riscrive dalla voce nuova;
 * - `grafica` — un indicatore, un grafico: non si traduce, si dichiara.
 */
export type TipoTesto = "titolo" | "parola" | "sottotitolo" | "grafica";
export const TIPI_TESTO: TipoTesto[] = ["titolo", "parola", "sottotitolo", "grafica"];

export type TestoSchermo = {
  tipo: TipoTesto;
  testo: string;
  /** centro verticale, in frazione dell'altezza */
  y: number;
  coloreFondo: string | null;
  coloreTesto: string | null;
};

export type LetturaInquadratura = {
  /** cosa si vede, in italiano: è il testo con cui si cerca in libreria */
  descrizione: string;
  testi: TestoSchermo[];
  /** si vede il marchio o la confezione del concorrente */
  marchio: boolean;
};

const HEX = /^#[0-9a-f]{6}$/i;
const colore = (v: unknown) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : null);
const frazione = (v: unknown): number | null => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const f = n > 1 && n <= 100 ? n / 100 : n;
  return f >= 0 && f <= 1 ? f : null;
};

/**
 * La lettura del modello, una per inquadratura e nell'ordine giusto.
 *
 * Il modello risponde per numero d'inquadratura; uno che manca resta vuoto
 * (niente descrizione = niente ricerca in libreria, e si vede), uno inventato
 * oltre l'ultima si butta. Un testo senza tipo valido o senza posizione non
 * entra: una scritta messa a caso è peggio di una che manca.
 */
export function normalizzaLetture(raw: unknown, n: number): LetturaInquadratura[] {
  const arr = Array.isArray((raw as { inquadrature?: unknown })?.inquadrature)
    ? (raw as { inquadrature: Record<string, unknown>[] }).inquadrature : [];
  const out: LetturaInquadratura[] = Array.from({ length: n }, () => ({ descrizione: "", testi: [], marchio: false }));
  for (const r of arr) {
    const i = Math.round(Number(r?.n)) - 1;
    if (!(i >= 0 && i < n)) continue;
    const testi: TestoSchermo[] = [];
    for (const t of Array.isArray(r.testi) ? r.testi as Record<string, unknown>[] : []) {
      const tipo = String(t?.tipo ?? "") as TipoTesto;
      const testo = String(t?.testo ?? "").trim().slice(0, 160);
      const y = frazione(t?.y);
      if (!TIPI_TESTO.includes(tipo) || !testo || y == null) continue;
      testi.push({ tipo, testo, y, coloreFondo: colore(t?.colore_fondo), coloreTesto: colore(t?.colore_testo) });
    }
    out[i] = { descrizione: String(r.descrizione ?? "").trim().slice(0, 240), testi, marchio: r.marchio === true };
  }
  return out;
}

/** I testi da tradurre a parte: titolo e parole a tempo, una volta sola
 *  ciascuno. I sottotitoli no — si riscrivono dalla voce nuova — e le
 *  grafiche nemmeno: un grafico non si traduce, si rifà o si lascia. */
export function testiDaTradurre(letture: LetturaInquadratura[]): string[] {
  const visti = new Set<string>();
  const out: string[] = [];
  for (const l of letture) {
    for (const t of l.testi) {
      if (t.tipo !== "titolo" && t.tipo !== "parola") continue;
      const k = t.testo.toLowerCase();
      if (visti.has(k)) continue;
      visti.add(k);
      out.push(t.testo);
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// 5. Il montaggio
// ─────────────────────────────────────────────────────────────

export type Sorgente =
  | { tipo: "libreria"; mediaId: number; url: string; durata: number }
  | { tipo: "originale" };

export type InquadraturaRifatta = {
  en: Finestra;
  lettura: LetturaInquadratura;
  sorgente: Sorgente;
};

export type Pezzo = {
  /** indice dell'inquadratura */
  i: number;
  sorgente: Sorgente;
  /** il taglio dentro il file: originale o clip della libreria */
  taglioDa: number;
  taglioA: number;
  /** dove sta nella linea del tempo italiana */
  da: number;
  a: number;
};

export type Scritta = {
  tipo: "titolo" | "parola" | "didascalia";
  testo: string;
  da: number;
  a: number;
  y: number;
  sfondo: "nessuno" | "riquadro" | "banda";
  sfondoColore: string;
  sfondoOpacita: number;
  colore: string;
  size: number;
  padY: number;
};

export type Rifacimento = { pezzi: Pezzo[]; scritte: Scritta[]; durata: number; avvisi: string[] };

/** Gli stili di partenza, misurati sul «dopo»: titolo in alto e pieno,
 *  parole a tempo grandi senza fondo, didascalie piccole in un riquadro
 *  scuro trasparente. Si leggono dall'originale quando c'è, e si correggono
 *  nell'editor. */
export const STILE = {
  titolo: { y: 0.12, fondo: "#33d6f2", testo: "#000000", size: 0.85 },
  parola: { y: 0.5, testo: "#ffffff", size: 1.25 },
  didascalia: { y: 0.77, fondo: "#000000", testo: "#ffffff", opacita: 0.6, size: 0.6 },
};

/**
 * Il montaggio del rifacimento, sulla linea del tempo italiana.
 *
 * - **ogni inquadratura dura quanto la sua finestra rimappata**: la voce
 *   italiana comanda, le immagini la seguono (è così che il «dopo» passa da
 *   34,4 a 32,4 secondi senza tagliare una parola);
 * - **una clip della libreria più corta della finestra non si allunga**: si
 *   torna all'inquadratura originale e lo si dice. Una clip che finisce prima
 *   lascerebbe un buco, e un buco sposta tutta la voce dopo di lui;
 * - **sull'originale le scritte coprono**: le didascalie diventano una fascia
 *   opaca sulla regione di quelle incise, il titolo una pillola piena. Le
 *   parole a tempo incise non si coprono bene, e lo si dichiara;
 * - le grafiche dell'originale (un indicatore, un grafico) su una clip pulita
 *   non ci sono più: si dichiara, perché il «dopo» le aveva rimesse.
 */
export function costruisciRifacimento(opts: {
  inquadrature: InquadraturaRifatta[];
  ancore: Ancora[];
  durata: number;
  durataOriginale: number;
  didascalie: Riga[];
  /** testo originale → testo tradotto, per titolo e parole a tempo */
  traduzioni: Record<string, string>;
  /** dove coprire le didascalie incise quando si usa l'originale */
  fascia?: { y: number; padY: number } | null;
}): Rifacimento {
  const avvisi: string[] = [];
  const pezzi: Pezzo[] = [];

  opts.inquadrature.forEach((q, i) => {
    const da = i === 0 ? 0 : rimappa(q.en.da, opts.ancore);
    const a = i === opts.inquadrature.length - 1 ? opts.durata : rimappa(q.en.a, opts.ancore);
    const len = r2(Math.max(0.2, a - da));
    let sorgente = q.sorgente;
    if (sorgente.tipo === "libreria" && sorgente.durata + 0.05 < len) {
      avvisi.push(`Inquadratura ${i + 1}: la clip della libreria dura ${sorgente.durata.toFixed(1)}s, ne servono ${len.toFixed(1)}: rimessa l'originale.`);
      sorgente = { tipo: "originale" };
    }
    if (sorgente.tipo === "libreria") {
      pezzi.push({ i, sorgente, taglioDa: 0, taglioA: len, da: r2(da), a: r2(da + len) });
      return;
    }
    const lungo = q.en.a - q.en.da;
    if (len > lungo + 0.15) {
      avvisi.push(`Inquadratura ${i + 1}: l'originale dura ${lungo.toFixed(1)}s, la voce italiana ne chiede ${len.toFixed(1)}: entrano ${(len - lungo).toFixed(1)}s dell'inquadratura dopo.`);
    }
    const taglioDa = r2(Math.max(0, Math.min(q.en.da, opts.durataOriginale - len)));
    pezzi.push({ i, sorgente, taglioDa, taglioA: r2(taglioDa + len), da: r2(da), a: r2(da + len) });
  });

  const suOriginale = (t: number) => {
    const p = pezzi.find((x) => t >= x.da && t < x.a) ?? pezzi[pezzi.length - 1];
    return p?.sorgente.tipo === "originale";
  };

  // Lo stile delle didascalie: quello letto sull'originale, se c'era.
  const sottoOrig = opts.inquadrature.flatMap((q) => q.lettura.testi).find((t) => t.tipo === "sottotitolo");
  const yDid = sottoOrig?.y ?? STILE.didascalia.y;

  const scritte: Scritta[] = [];
  // Titolo e parole a tempo: una scritta per testo, estesa sulle inquadrature
  // consecutive che lo portano (il titolo dell'originale dura più tagli).
  opts.inquadrature.forEach((q, i) => {
    for (const t of q.lettura.testi) {
      if (t.tipo !== "titolo" && t.tipo !== "parola") continue;
      const prec = i > 0 ? opts.inquadrature[i - 1].lettura.testi.some((x) => x.tipo === t.tipo && x.testo.toLowerCase() === t.testo.toLowerCase()) : false;
      if (prec) continue;
      let j = i;
      while (j + 1 < opts.inquadrature.length && opts.inquadrature[j + 1].lettura.testi.some((x) => x.tipo === t.tipo && x.testo.toLowerCase() === t.testo.toLowerCase())) j += 1;
      const p0 = pezzi[i];
      const p1 = pezzi[j];
      const testo = (opts.traduzioni[t.testo] ?? opts.traduzioni[t.testo.toLowerCase()] ?? "").trim();
      if (!testo) { avvisi.push(`«${t.testo}» non è stato tradotto: la scritta non c'è.`); continue; }
      const orig = suOriginale(p0.da);
      if (t.tipo === "titolo") {
        scritte.push({
          tipo: "titolo", testo, da: p0.da, a: p1.a, y: t.y,
          sfondo: "riquadro", sfondoColore: t.coloreFondo ?? STILE.titolo.fondo, sfondoOpacita: 1,
          colore: t.coloreTesto ?? STILE.titolo.testo, size: STILE.titolo.size, padY: orig ? 6 : 2,
        });
      } else {
        if (orig) avvisi.push(`Inquadratura ${i + 1}: «${t.testo}» è inciso nell'originale e la parola italiana gli va sopra.`);
        scritte.push({
          tipo: "parola", testo, da: p0.da, a: p1.a, y: t.y,
          sfondo: "nessuno", sfondoColore: "#000000", sfondoOpacita: 0,
          colore: t.coloreTesto ?? STILE.parola.testo, size: STILE.parola.size, padY: 0,
        });
      }
    }
    if (q.sorgente.tipo === "libreria" && q.lettura.testi.some((t) => t.tipo === "grafica")) {
      const g = q.lettura.testi.find((t) => t.tipo === "grafica")!;
      avvisi.push(`Inquadratura ${i + 1}: la grafica «${g.testo}» dell'originale non è nella tua clip.`);
    }
    if (pezzi[i]?.sorgente.tipo === "originale" && q.lettura.marchio) {
      avvisi.push(`Inquadratura ${i + 1}: sull'originale si vede il marchio del concorrente.`);
    }
  });

  for (const d of opts.didascalie) {
    const orig = suOriginale((d.da + d.a) / 2);
    scritte.push({
      tipo: "didascalia", testo: d.testo, da: d.da, a: Math.min(d.a, opts.durata),
      y: orig && opts.fascia ? opts.fascia.y / 100 : yDid,
      sfondo: orig && opts.fascia ? "banda" : "riquadro",
      sfondoColore: STILE.didascalia.fondo,
      sfondoOpacita: orig && opts.fascia ? 1 : STILE.didascalia.opacita,
      colore: STILE.didascalia.testo, size: STILE.didascalia.size,
      padY: orig && opts.fascia ? opts.fascia.padY : 2,
    });
  }

  return { pezzi, scritte, durata: opts.durata, avvisi };
}
