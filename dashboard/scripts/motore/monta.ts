// Il montaggio dell'ad (passo 8): dalle clip scelte al video finito.
//
// Entra una clip per battuta, con la voce dentro. Escono l'ad con e senza
// sottotitoli, le clip separate e il resoconto del montaggio. Tutto in locale e
// senza spendere: ffmpeg taglia e unisce, whisper-cli dice dove cade ogni
// parola. Il testo dei sottotitoli è sempre quello del copione.
//
// I tagli dentro la clip seguono le regole già nello Studio (`lib/studio/silenzi.ts`):
// si toglie solo l'eccesso delle pause lunghe. In testa e in coda, dove una
// clip si attacca alla successiva, resta il respiro del montaggio. Un taglio a
// battuta con lo zoom alternato. Se l'ad esce dai 30-40 secondi si stringe a
// gradini, e il gradino usato resta scritto.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { ZOOM_STACCO, sottotitoliDaParole, type ParolaTempo } from "../../lib/studio/montaggio";
import { RESPIRO, SOGLIA, togliIBuchi } from "../../lib/studio/silenzi";
import { durata as durataFile, testoDaLeggere } from "./media";

const esegui = promisify(execFile);

export const AD_MIN = 30;
export const AD_MAX = 40;
/** afftdn restituisce l'audio in ritardo di circa 25 ms: si recupera nel taglio. */
const RITARDO_RUMORE = 0.025;
const VOCE_DB = -19;
const VOLUME_FINALE = "I=-14:TP=-1.5:LRA=11";

export type Livello = { nome: string; testa: number; coda: number; interno: number; tempo: number };

/** Dal più comodo al più stretto: vale il primo che porta l'ad fra 30 e 40 s. */
export const LIVELLI: Livello[] = [
  { nome: "con respiro", testa: 0.1, coda: 0.25, interno: RESPIRO, tempo: 1 },
  { nome: "stretto", testa: 0.08, coda: 0.18, interno: 0.15, tempo: 1 },
  { nome: "stretto, parlato più veloce del 4%", testa: 0.08, coda: 0.18, interno: 0.15, tempo: 25 / 24 },
  { nome: "stretto, parlato più veloce dell'8%", testa: 0.08, coda: 0.18, interno: 0.15, tempo: 1.08 },
];

export type Intervallo = [number, number];
export type BattutaMontaggio = { n: number; testo: string; file: string };
export type Parlato = {
  intervalli: Intervallo[];
  parole: ParolaTempo[];
  metodo: "whisper" | "volume";
  voce_db: number;
  fondo_db: number;
  note: string[];
};
/** Un pezzo del montaggio: `da`/`a` nella clip, `inizio` nell'ad prima di accelerare. */
export type SegmentoMontato = { battuta: number; da: number; a: number; f0: number; f1: number; inizio: number; zoom: number };
export type Riga = { testo: string; da: number; a: number };

const arrotonda = (x: number, c = 100) => Math.round(x * c) / c;
const tra = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

// ── Parole ────────────────────────────────────────────────────────────────

export const normalizza = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

export const paroleDelCopione = (testo: string) => testoDaLeggere(testo).split(/\s+/).filter(Boolean);

/** Per ogni carattere di `a`, il carattere di `b` che gli corrisponde nell'allineamento migliore (o −1). */
export function abbina(a: string, b: string): number[] {
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const r = new Array<number>(m + 1).fill(0);
    r[0] = i;
    return r;
  });
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }
  const out = new Array<number>(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] === b[j - 1]) out[i - 1] = j - 1;
      i--;
      j--;
    } else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return out;
}

/** Le parole sentite come una striscia di caratteri, ognuno col suo momento. */
function striscia(parole: ParolaTempo[]) {
  let testo = "";
  const da: number[] = [];
  const a: number[] = [];
  for (const p of parole) {
    const n = normalizza(p.testo);
    for (let i = 0; i < n.length; i++) {
      testo += n[i];
      da.push(p.da + ((p.a - p.da) * i) / n.length);
      a.push(p.da + ((p.a - p.da) * (i + 1)) / n.length);
    }
  }
  return { testo, da, a };
}

function strisciaDi(gruppi: string[]) {
  let testo = "";
  const di: number[] = [];
  gruppi.forEach((g, k) => {
    const n = normalizza(g);
    testo += n;
    for (let i = 0; i < n.length; i++) di.push(k);
  });
  return { testo, di };
}

const peso = (w: string) => normalizza(w).length + 1;

/** I tempi delle parole del copione presi da quelle sentite; null se non si somigliano abbastanza. */
export function allineaParole(copione: string[], sentite: ParolaTempo[]): ParolaTempo[] | null {
  const s = striscia(sentite);
  const c = strisciaDi(copione);
  if (!c.testo || !s.testo) return null;
  const m = abbina(c.testo, s.testo);
  if (m.filter((j) => j >= 0).length / Math.max(c.testo.length, s.testo.length) < 0.8) return null;
  const tempi: ({ da: number; a: number } | null)[] = copione.map(() => null);
  m.forEach((j, i) => {
    if (j < 0) return;
    const k = c.di[i];
    const t = tempi[k];
    tempi[k] = t ? { da: Math.min(t.da, s.da[j]), a: Math.max(t.a, s.a[j]) } : { da: s.da[j], a: s.a[j] };
  });
  // Le parole non riconosciute prendono lo spazio fra le vicine, in proporzione alle lettere.
  for (let i = 0; i < copione.length; i++) {
    if (tempi[i]) continue;
    let k = i;
    while (k < copione.length && !tempi[k]) k++;
    const lo = i > 0 ? tempi[i - 1]!.a : s.da[0];
    const hi = Math.max(lo, k < copione.length ? tempi[k]!.da : s.a[s.a.length - 1]);
    const totale = copione.slice(i, k).reduce((t, w) => t + peso(w), 0);
    let q = lo;
    for (let x = i; x < k; x++) {
      const d = ((hi - lo) * peso(copione[x])) / totale;
      tempi[x] = { da: q, a: q + d };
      q += d;
    }
  }
  const out: ParolaTempo[] = [];
  copione.forEach((testo, i) => {
    const da = i ? Math.max(tempi[i]!.da, out[i - 1].da + 0.01) : tempi[i]!.da;
    out.push({ testo, da, a: Math.max(tempi[i]!.a, da + 0.05) });
  });
  return out;
}

/** Senza tempi sentiti: le parole si dividono fra gli intervalli di parlato, in proporzione alle lettere. */
export function paroleProporzionali(copione: string[], intervalli: Intervallo[]): ParolaTempo[] {
  const iv: Intervallo[] = intervalli.length > copione.length
    ? [[intervalli[0][0], intervalli[intervalli.length - 1][1]]]
    : intervalli;
  const totale = copione.reduce((t, w) => t + peso(w), 0);
  const parlato = iv.reduce((t, [a, b]) => t + (b - a), 0);
  const tagli = [0];
  let fatto = 0;
  for (let k = 0; k < iv.length - 1; k++) {
    fatto += iv[k][1] - iv[k][0];
    const bersaglio = (fatto / parlato) * totale;
    const ultimo = tagli[tagli.length - 1];
    let scelto = ultimo + 1;
    let voto = Infinity;
    let cumulo = 0;
    for (let i = 0; i < copione.length - 1; i++) {
      cumulo += peso(copione[i]);
      if (i + 1 <= ultimo || copione.length - (i + 1) < iv.length - 1 - k) continue;
      // Una pausa lunga cade più spesso dopo la punteggiatura.
      const v = Math.abs(cumulo - bersaglio) - (/[.,;:?!…]$/.test(copione[i]) ? totale * 0.2 : 0);
      if (v < voto) {
        voto = v;
        scelto = i + 1;
      }
    }
    tagli.push(scelto);
  }
  tagli.push(copione.length);
  const out: ParolaTempo[] = [];
  iv.forEach(([a, b], k) => {
    const gruppo = copione.slice(tagli[k], tagli[k + 1]);
    const p = gruppo.reduce((t, w) => t + peso(w), 0) || 1;
    let q = a;
    for (const testo of gruppo) {
      const d = ((b - a) * peso(testo)) / p;
      out.push({ testo, da: q, a: q + d });
      q += d;
    }
  });
  return out;
}

/** I bordi veri della voce sono quelli degli intervalli: la prima e l'ultima parola di ognuno li prendono. */
export function agganciaAiBordi(parole: ParolaTempo[], intervalli: Intervallo[]): ParolaTempo[] {
  const out = parole.map((p) => ({ ...p }));
  const distanza = (p: ParolaTempo, [a, b]: Intervallo) => {
    const c = (p.da + p.a) / 2;
    return c < a ? a - c : c > b ? c - b : 0;
  };
  const dove = out.map((p) => intervalli.reduce((m, iv, k) => (distanza(p, iv) < distanza(p, intervalli[m]) ? k : m), 0));
  intervalli.forEach(([a, b], k) => {
    const mie = out.filter((_, i) => dove[i] === k);
    if (!mie.length) return;
    for (const p of mie) {
      p.da = tra(p.da, a, b - 0.05);
      p.a = tra(p.a, p.da + 0.05, b);
    }
    mie[0].da = a;
    mie[mie.length - 1].a = b;
  });
  return out;
}

// ── Tagli ─────────────────────────────────────────────────────────────────

export function pezziDellaBattuta(parole: ParolaTempo[], durataClip: number, l: Livello): { da: number; a: number }[] {
  const inizio = Math.max(0, parole[0].da - l.testa);
  const fine = Math.min(durataClip, parole[parole.length - 1].a + l.coda);
  const dentro = togliIBuchi(
    parole.map((p) => ({ testo: p.testo, da: p.da - inizio, a: p.a - inizio })),
    { durata: fine - inizio, respiro: l.interno },
  );
  const pezzi = dentro.pezzi.length ? dentro.pezzi : [{ da: 0, a: fine - inizio }];
  return pezzi.map((p) => ({ da: inizio + p.da, a: Math.min(durataClip, inizio + p.a) }));
}

export function segmentiDelMontaggio(
  battute: { n: number; parole: ParolaTempo[]; fotogrammi: number }[], fps: number, l: Livello,
): SegmentoMontato[] {
  const out: SegmentoMontato[] = [];
  let inizio = 0;
  for (const b of battute) {
    for (const p of pezziDellaBattuta(b.parole, b.fotogrammi / fps, l)) {
      const f0 = Math.max(0, Math.floor(p.da * fps + 1e-6));
      const f1 = Math.min(b.fotogrammi, Math.ceil(p.a * fps - 1e-6));
      if (f1 - f0 < 2) continue;
      out.push({ battuta: b.n, da: f0 / fps, a: f1 / fps, f0, f1, inizio, zoom: out.length % 2 ? ZOOM_STACCO : 1 });
      inizio += (f1 - f0) / fps;
    }
  }
  return out;
}

export const durataMontaggio = (s: SegmentoMontato[], tempo: number) => s.reduce((t, x) => t + (x.a - x.da), 0) / tempo;

/** Il primo gradino che porta l'ad nella misura; se nessuno ci riesce, il più vicino. */
export function scegliLivello(durate: number[]): number {
  const dentro = durate.findIndex((d) => d >= AD_MIN && d <= AD_MAX);
  if (dentro >= 0) return dentro;
  const distanza = (d: number) => (d < AD_MIN ? AD_MIN - d : d - AD_MAX);
  return durate.reduce((m, d, i) => (distanza(d) < distanza(durate[m]) ? i : m), 0);
}

/** La finestra dello zoom: centrata, un po' alta perché il volto sta sopra il centro. */
export function ritaglio(w: number, h: number, zoom: number) {
  const pari = (x: number) => Math.round(x / 2) * 2;
  const cw = pari(w / zoom);
  const ch = pari(h / zoom);
  return { cw, ch, x: pari((w - cw) / 2), y: pari((h - ch) * 0.35) };
}

// ── Sottotitoli ───────────────────────────────────────────────────────────

/** Frase per frase (alla punteggiatura), in gruppi bilanciati di al massimo tre parole. */
export function gruppiSottotitoli(parole: ParolaTempo[]): ParolaTempo[][] {
  const frasi: ParolaTempo[][] = [[]];
  for (const p of parole) {
    frasi[frasi.length - 1].push(p);
    if (/[.,;:?!…]$/.test(p.testo)) frasi.push([]);
  }
  return frasi.filter((f) => f.length).flatMap((f) => {
    const k = Math.ceil(f.length / 3);
    const out: ParolaTempo[][] = [];
    let i = 0;
    for (let g = 0; g < k; g++) {
      const n = Math.floor(f.length / k) + (g < f.length % k ? 1 : 0);
      out.push(f.slice(i, i + n));
      i += n;
    }
    return out;
  });
}

export function righeDelMontaggio(segmenti: SegmentoMontato[], parole: Map<number, ParolaTempo[]>, tempo: number): Riga[] {
  const righe: Riga[] = [];
  for (const [n, sue] of parole) {
    const miei = segmenti.filter((s) => s.battuta === n);
    if (!miei.length) continue;
    const distanza = (c: number, s: SegmentoMontato) => (c < s.da ? s.da - c : c >= s.a ? c - s.a : 0);
    const segmentoDi = (p: ParolaTempo) => {
      const c = (p.da + p.a) / 2;
      return miei.reduce((m, s) => (distanza(c, s) < distanza(c, m) ? s : m), miei[0]);
    };
    for (const gruppo of gruppiSottotitoli(sue)) {
      const corse: { seg: SegmentoMontato; parole: ParolaTempo[] }[] = [];
      for (const p of gruppo) {
        const seg = segmentoDi(p);
        const da = tra(p.da, seg.da, seg.a - 0.05);
        const q = { testo: p.testo, da, a: tra(p.a, da + 0.01, seg.a) };
        const ultima = corse[corse.length - 1];
        if (ultima?.seg === seg) ultima.parole.push(q);
        else corse.push({ seg, parole: [q] });
      }
      for (const c of corse) {
        for (const r of sottotitoliDaParole(c.parole, c.seg.da, c.seg.a)) {
          righe.push({ testo: r.testo, da: (c.seg.inizio + r.da) / tempo, a: (c.seg.inizio + r.a) / tempo });
        }
      }
    }
  }
  righe.sort((x, y) => x.da - y.da);
  righe.forEach((r, i) => {
    const dopo = righe[i + 1];
    if (dopo) r.a = dopo.da - r.a <= 0.3 ? dopo.da : Math.min(r.a, dopo.da);
    r.testo = r.testo.replace(/[,;:.]+$/, "");
  });
  return righe;
}

export function tempoAss(s: number): string {
  const c = Math.max(0, Math.round(s * 100));
  const due = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(c / 360000)}:${due(Math.floor((c % 360000) / 6000))}:${due(Math.floor((c % 6000) / 100))}.${due(c % 100)}`;
}

export function fileAss(righe: Riga[], larghezza: number, altezza: number): string {
  const k = altezza / 1920;
  const corpo = Math.round(72 * k);
  const bordo = Math.max(2, Math.round(5 * k));
  const lati = Math.round((80 * larghezza) / 1080);
  const basso = Math.round(600 * k);
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${larghezza}`, `PlayResY: ${altezza}`,
    "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Parole,Arial,${corpo},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,${bordo},0,2,${lati},${lati},${basso},1`, "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...righe.map((r) => `Dialogue: 0,${tempoAss(r.da)},${tempoAss(r.a)},Parole,,0,0,0,,${r.testo.replace(/[{}\\]/g, "").replace(/\s+/g, " ")}`),
    "",
  ].join("\n");
}

// ── Il parlato di una clip ────────────────────────────────────────────────

const RATE = 16000;
const FINESTRA = 0.02;

export async function ffmpeg(args: string[], opzioni: { cwd?: string; livello?: "error" | "info" } = {}): Promise<string> {
  try {
    const { stderr } = await esegui("ffmpeg", ["-hide_banner", "-nostats", "-loglevel", opzioni.livello ?? "error", "-y", ...args], {
      cwd: opzioni.cwd, maxBuffer: 1 << 26,
    });
    return String(stderr);
  } catch (e) {
    const err = e as { stderr?: string; message: string };
    throw new Error(`ffmpeg: ${String(err.stderr || err.message).split("\n").slice(-12).join("\n")}`);
  }
}

export async function campioni(file: string): Promise<Float32Array> {
  const { stdout } = (await esegui(
    "ffmpeg",
    ["-v", "error", "-i", file, "-vn", "-af", "highpass=f=80", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "pipe:1"],
    { encoding: "buffer", maxBuffer: 1 << 27 },
  )) as unknown as { stdout: Buffer };
  const out = new Float32Array(Math.floor(stdout.length / 4));
  for (let i = 0; i < out.length; i++) out[i] = stdout.readFloatLE(i * 4);
  return out;
}

const inDb = (quadrati: number, n: number) => (n ? Math.max(-90, 10 * Math.log10(quadrati / n + 1e-12)) : -90);

export function volumeFinestre(x: Float32Array, rate = RATE): number[] {
  const passo = Math.round(rate * FINESTRA);
  const out: number[] = [];
  for (let i = 0; i + passo <= x.length; i += passo) {
    let q = 0;
    for (let j = i; j < i + passo; j++) q += x[j] * x[j];
    out.push(inDb(q, passo));
  }
  return out;
}

export function unisci(intervalli: Intervallo[], sotto: number): Intervallo[] {
  const out: Intervallo[] = [];
  for (const [a, b] of [...intervalli].sort((x, y) => x[0] - y[0])) {
    const ultimo = out[out.length - 1];
    if (ultimo && a - ultimo[1] < sotto) ultimo[1] = Math.max(ultimo[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function intervalliDalVolume(db: number[]): { intervalli: Intervallo[]; fondo: number; voce: number } {
  const { pezzi, fondo, voce } = pezziDalVolume(db);
  return { intervalli: unisci(pezzi, SOGLIA), fondo, voce };
}

/** I tratti di voce senza unire le pause brevi: servono dove si stringono le pause di una ripresa unica. */
export const intervalliFini = (db: number[]): Intervallo[] => pezziDalVolume(db).pezzi;

function pezziDalVolume(db: number[]): { pezzi: Intervallo[]; fondo: number; voce: number } {
  const ordinati = [...db].sort((a, b) => a - b);
  const percentile = (p: number) => ordinati[Math.floor(p * (ordinati.length - 1))] ?? -90;
  const fondo = percentile(0.1);
  const voce = percentile(0.95);
  const soglia = Math.min(fondo + Math.max(8, (voce - fondo) * 0.35), voce - 12);
  const accesi: Intervallo[] = [];
  db.forEach((v, i) => {
    if (v > soglia) accesi.push([i * FINESTRA, (i + 1) * FINESTRA]);
  });
  const pezzi = unisci(accesi, 0.15).filter(([a, b]) => b - a >= 0.12);
  return { pezzi, fondo, voce };
}

/** Volume (RMS in dBFS) dentro o fuori dagli intervalli; null se non c'è abbastanza audio. */
export function volumeIn(x: Float32Array, intervalli: Intervallo[], dentro: boolean, rate = RATE): number | null {
  let q = 0;
  let n = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / rate;
    if (intervalli.some(([a, b]) => t >= a && t <= b) !== dentro) continue;
    q += x[i] * x[i];
    n++;
  }
  return n >= rate * 0.2 ? inDb(q, n) : null;
}

const MODELLI = path.join(os.homedir(), ".cache", "whisper-cpp");
const MODELLO = path.join(MODELLI, "ggml-large-v3-turbo-q5_0.bin");
const VAD = path.join(MODELLI, "ggml-silero-v5.1.2.bin");
const whisperCli = () => ["/opt/homebrew/bin/whisper-cli", "/usr/local/bin/whisper-cli"].find((f) => existsSync(f)) ?? null;
export const whisperDisponibile = () => !!whisperCli() && existsSync(MODELLO) && existsSync(VAD);

/** Le parole coi tempi e i tratti di voce, tutto sul Mac. */
export async function ascolta(file: string, lavoro: string, nome: string): Promise<{ parole: ParolaTempo[]; voce: Intervallo[] }> {
  const wav = path.join(lavoro, `${nome}.wav`);
  const prefisso = path.join(lavoro, nome);
  await ffmpeg(["-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-c:a", "pcm_s16le", wav]);
  const { stderr } = await esegui(
    whisperCli()!,
    ["-m", MODELLO, "-l", "it", "-f", wav, "-ml", "1", "-sow", "-oj", "-of", prefisso, "--vad", "-vm", VAD, "-vp", "0"],
    { maxBuffer: 1 << 25 },
  );
  const json = JSON.parse(await readFile(`${prefisso}.json`, "utf8")) as {
    transcription?: { offsets: { from: number; to: number }; text: string }[];
  };
  const parole = (json.transcription ?? [])
    .map((t) => ({ testo: t.text.trim(), da: t.offsets.from / 1000, a: t.offsets.to / 1000 }))
    .filter((p) => p.testo);
  const voce = [...String(stderr).matchAll(/VAD segment \d+: start = ([\d.]+), end = ([\d.]+)/g)]
    .map((m): Intervallo => [Number(m[1]), Number(m[2])]);
  return { parole, voce };
}

/** Una parola coi segni dell'allineamento fine: dove finisce l'ultima lettera e dove finisce il pezzo, punteggiatura compresa (-1 se manca). */
export type ParolaSegno = ParolaTempo & { segno: number; fine: number };

/** Dal JSON completo di whisper (-ojf con -dtw, una parola per riga) alle parole coi segni. */
export function segniDalJson(json: unknown): ParolaSegno[] {
  const righe = (json as {
    transcription?: { offsets: { from: number; to: number }; text: string; tokens?: { text: string; t_dtw?: number }[] }[];
  }).transcription ?? [];
  const secondi = (t?: { t_dtw?: number }) => (t?.t_dtw != null && t.t_dtw >= 0 ? t.t_dtw / 100 : -1);
  return righe
    .map((r) => {
      const pezzi = (r.tokens ?? []).filter((t) => !t.text.startsWith("[_"));
      const lettere = pezzi.filter((t) => normalizza(t.text));
      return {
        testo: r.text.trim(), da: r.offsets.from / 1000, a: r.offsets.to / 1000,
        segno: secondi(lettere[lettere.length - 1]), fine: secondi(pezzi[pezzi.length - 1]),
      };
    })
    .filter((p) => p.testo);
}

/**
 * L'ascolto con l'allineamento fine, senza VAD: con il VAD i segni cadrebbero
 * sull'audio compattato. I tempi buoni si ricavano poi dai tratti di voce misurati.
 */
export async function ascoltaSegni(file: string, lavoro: string, nome: string): Promise<ParolaSegno[]> {
  const wav = path.join(lavoro, `${nome}.wav`);
  const prefisso = path.join(lavoro, nome);
  await ffmpeg(["-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-c:a", "pcm_s16le", wav]);
  await esegui(
    whisperCli()!,
    ["-m", MODELLO, "-l", "it", "-f", wav, "-ml", "1", "-sow", "-ojf", "-of", prefisso, "-dtw", "large.v3.turbo", "-nfa"],
    { maxBuffer: 1 << 25 },
  );
  return segniDalJson(JSON.parse(await readFile(`${prefisso}.json`, "utf8")));
}

export async function rilevaParlato(
  file: string, testo: string, durataClip: number, lavoro: string, nome: string,
): Promise<Parlato> {
  const x = await campioni(file);
  const volume = intervalliDalVolume(volumeFinestre(x));
  const note: string[] = [];
  let metodo: Parlato["metodo"] = "volume";
  let intervalli = volume.intervalli;
  let sentite: ParolaTempo[] = [];
  if (whisperDisponibile()) {
    const t = await ascolta(file, lavoro, nome);
    const voce = unisci(t.voce.length ? t.voce : t.parole.map((p): Intervallo => [p.da, p.a]), SOGLIA);
    if (voce.length && t.parole.length) {
      metodo = "whisper";
      sentite = t.parole;
      intervalli = voce.map(([a, b]): Intervallo => [Math.max(0, a), Math.min(durataClip, b)]);
    } else note.push("Whisper non ha sentito parole: tagli sul volume");
  } else note.push("whisper-cli o i suoi modelli non ci sono: tagli sul volume");
  if (!intervalli.length) throw new Error(`nessun parlato riconosciuto in ${path.basename(file)}`);
  // Un tratto di voce che arriva fino all'ultimo fotogramma di solito è il
  // riconoscitore che si allunga: se il volume dice che la voce è finita
  // prima, vale il volume.
  const ultimo = intervalli[intervalli.length - 1];
  const fineVolume = volume.intervalli[volume.intervalli.length - 1]?.[1];
  if (metodo === "whisper" && ultimo[1] >= durataClip - 0.1 && volume.voce - volume.fondo >= 15 && fineVolume < ultimo[1] - 0.25) {
    note.push(`fine del parlato presa dal volume (${arrotonda(fineVolume)} s invece di ${arrotonda(ultimo[1])} s)`);
    ultimo[1] = Math.max(ultimo[0] + 0.1, fineVolume + 0.1);
  }
  const copione = paroleDelCopione(testo);
  if (!copione.length) throw new Error(`la battuta di ${path.basename(file)} non ha testo`);
  let parole = metodo === "whisper" ? allineaParole(copione, sentite) : null;
  if (!parole) {
    if (metodo === "whisper") note.push("parole sentite diverse dal copione: tempi stimati dentro il parlato");
    parole = paroleProporzionali(copione, intervalli);
  }
  parole = agganciaAiBordi(parole, intervalli);
  return {
    intervalli,
    parole,
    metodo,
    voce_db: volumeIn(x, intervalli, true) ?? volume.voce,
    fondo_db: volumeIn(x, intervalli, false) ?? volume.fondo,
    note,
  };
}

// ── Il montaggio ──────────────────────────────────────────────────────────

type Video = { larghezza: number; altezza: number; fps: number; fpsTesto: string; fotogrammi: number; durata: number; audio: boolean };

export async function infoVideo(file: string): Promise<Video> {
  const { stdout } = await esegui("ffprobe", [
    "-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate,nb_frames,duration:format=duration", "-of", "json", file,
  ]);
  const j = JSON.parse(String(stdout)) as {
    streams: { codec_type: string; width?: number; height?: number; r_frame_rate?: string; nb_frames?: string; duration?: string }[];
    format: { duration?: string };
  };
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v?.width || !v.height) throw new Error(`nessun video in ${path.basename(file)}`);
  const fpsTesto = v.r_frame_rate ?? "25/1";
  const [num, den] = fpsTesto.split("/").map(Number);
  const fps = den ? num / den : num;
  const secondi = Number(v.duration ?? j.format.duration);
  const fotogrammi = Number(v.nb_frames) || Math.floor(secondi * fps + 1e-6);
  return {
    larghezza: v.width, altezza: v.height, fps, fpsTesto, fotogrammi, durata: fotogrammi / fps,
    audio: j.streams.some((s) => s.codec_type === "audio"),
  };
}

type Suono = { guadagno: number; rumore: number | null };

function filtroAudio(k: number, s: SegmentoMontato, v: Suono): string {
  const lungo = s.a - s.da;
  const ritardo = v.rumore == null ? 0 : RITARDO_RUMORE;
  return `[${k}:a]aresample=48000,highpass=f=70`
    + (v.rumore == null ? "" : `,afftdn=nr=11:nf=${v.rumore}`)
    + `,atrim=start=${(s.da + ritardo).toFixed(5)}:end=${(s.a + ritardo).toFixed(5)},asetpts=PTS-STARTPTS`
    + `,volume=${v.guadagno.toFixed(1)}dB,apad,atrim=end=${lungo.toFixed(5)}`
    + `,afade=t=in:st=0:d=0.015,afade=t=out:st=${Math.max(0, lungo - 0.015).toFixed(5)}:d=0.015`
    + `,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[a${k}]`;
}

function filtroVideo(k: number, s: SegmentoMontato, w: number, h: number, fps: string): string {
  const z = s.zoom > 1 ? ritaglio(w, h, s.zoom) : null;
  return `[${k}:v]setpts=PTS-STARTPTS,fps=${fps},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`
    + `,trim=start_frame=${s.f0}:end_frame=${s.f1},setpts=PTS-STARTPTS`
    + (z ? `,crop=${z.cw}:${z.ch}:${z.x}:${z.y},scale=${w}:${h}:flags=lanczos` : "")
    + `,setsar=1,format=yuv420p[v${k}]`;
}

/** Quante lettere del copione si risentono, battuta per battuta. */
export function coperturaCopione(battute: string[][], sentite: ParolaTempo[]): { totale: number; per_battuta: number[] } {
  const c = strisciaDi(battute.map((ws) => ws.join(" ")));
  const m = abbina(c.testo, striscia(sentite).testo);
  const presi = battute.map(() => 0);
  const tutti = battute.map(() => 0);
  m.forEach((j, i) => {
    tutti[c.di[i]]++;
    if (j >= 0) presi[c.di[i]]++;
  });
  const somma = (v: number[]) => v.reduce((t, x) => t + x, 0);
  return { totale: somma(tutti) ? somma(presi) / somma(tutti) : 0, per_battuta: presi.map((p, k) => (tutti[k] ? p / tutti[k] : 0)) };
}

export type EsitoMonta = {
  file: string;
  file_senza: string;
  provino: string;
  resoconto: string;
  durata: number;
  livello: Livello;
  durate_gradini: { livello: string; secondi: number }[];
  segmenti: SegmentoMontato[];
  righe: Riga[];
  clip: { battuta: number; metodo: string; voce_db: number; fondo_db: number; guadagno_db: number; rumore_nf: number | null }[];
  controlli: { durata_ok: boolean; parole_ok: boolean | null; copertura: number | null; per_battuta: number[] | null };
  avvisi: string[];
};

export async function montaAd(o: { battute: BattutaMontaggio[]; uscita: string; nome: string }): Promise<EsitoMonta> {
  const separate = path.join(o.uscita, "clip-separate");
  await mkdir(separate, { recursive: true });
  const lavoro = await mkdtemp(path.join(o.uscita, "lavoro-"));
  try {
    const info: Video[] = [];
    for (const b of o.battute) info.push(await infoVideo(b.file));
    const { larghezza: w, altezza: h, fps, fpsTesto } = info[0];
    const avvisi: string[] = [];
    const parlati: Parlato[] = [];
    for (const [i, b] of o.battute.entries()) {
      if (!info[i].audio) throw new Error(`la clip della battuta ${b.n} non ha audio`);
      const p = await rilevaParlato(b.file, b.testo, info[i].durata, lavoro, `battuta-${b.n}`);
      parlati.push(p);
      avvisi.push(...p.note.map((n) => `battuta ${b.n}: ${n}`));
    }
    const ingressi = o.battute.map((b, i) => ({
      n: b.n,
      parole: parlati[i].parole,
      fotogrammi: Math.abs(info[i].fps - fps) < 1e-6 ? info[i].fotogrammi : Math.floor(info[i].durata * fps + 1e-6),
    }));
    const gradini = LIVELLI.map((l) => {
      const segmenti = segmentiDelMontaggio(ingressi, fps, l);
      return { l, segmenti, secondi: durataMontaggio(segmenti, l.tempo) };
    });
    const { l: livello, segmenti } = gradini[scegliLivello(gradini.map((g) => g.secondi))];

    const suoni = new Map(o.battute.map((b, i): [number, Suono] => [b.n, {
      guadagno: arrotonda(tra(VOCE_DB - parlati[i].voce_db, -12, 12), 10),
      rumore: parlati[i].fondo_db > -45 ? Math.round(tra(parlati[i].fondo_db, -80, -20)) : null,
    }]));
    const fileDi = new Map(o.battute.map((b) => [b.n, b.file]));
    const entrate = segmenti.flatMap((s) => ["-i", fileDi.get(s.battuta)!]);
    const audio = segmenti.map((s, k) => filtroAudio(k, s, suoni.get(s.battuta)!));
    const accelera = livello.tempo === 1 ? "anull" : `atempo=${livello.tempo.toFixed(6)}`;

    // Il volume si porta a quello dei social in due passaggi: prima si misura.
    const misura = await ffmpeg([
      ...entrate, "-filter_complex",
      [...audio, `${segmenti.map((_, k) => `[a${k}]`).join("")}concat=n=${segmenti.length}:v=0:a=1,${accelera},loudnorm=${VOLUME_FINALE}:print_format=json[m]`].join(";"),
      "-map", "[m]", "-f", "null", "-",
    ], { livello: "info" });
    const m = JSON.parse(misura.slice(misura.lastIndexOf("{"), misura.lastIndexOf("}") + 1)) as Record<string, string>;
    const secondoPassaggio = `loudnorm=${VOLUME_FINALE}:measured_I=${m.input_i}:measured_TP=${m.input_tp}`
      + `:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;

    const righe = righeDelMontaggio(segmenti, new Map(o.battute.map((b, i) => [b.n, parlati[i].parole])), livello.tempo);
    await writeFile(path.join(o.uscita, "sottotitoli.ass"), fileAss(righe, w, h));

    const file = path.join(o.uscita, `${o.nome}.mp4`);
    const fileSenza = path.join(o.uscita, `${o.nome}-senza-sottotitoli.mp4`);
    const fpsUscita = livello.tempo === 1 ? fpsTesto : String(arrotonda(fps * livello.tempo, 1000));
    const grafo = [
      ...segmenti.map((s, k) => filtroVideo(k, s, w, h, fpsTesto)),
      ...audio,
      `${segmenti.map((_, k) => `[v${k}][a${k}]`).join("")}concat=n=${segmenti.length}:v=1:a=1[vc][ac]`,
      `[vc]${livello.tempo === 1 ? "null" : `setpts=N/(${fpsUscita})/TB`},split=2[pulito][davestire]`,
      "[davestire]ass=sottotitoli.ass:fontsdir=/System/Library/Fonts/Supplemental[scritto]",
      `[ac]${accelera},${secondoPassaggio},aresample=48000,asplit=2[suono1][suono2]`,
    ].join(";");
    const codifica = ["-r", fpsUscita, "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"];
    await ffmpeg([
      ...entrate, "-filter_complex", grafo,
      "-map", "[scritto]", "-map", "[suono1]", ...codifica, file,
      "-map", "[pulito]", "-map", "[suono2]", ...codifica, fileSenza,
    ], { cwd: o.uscita });

    for (const b of o.battute) await copyFile(b.file, path.join(separate, `battuta-${String(b.n).padStart(2, "0")}.mp4`));

    // Un fotogramma a metà di ogni pezzo, per guardare zoom e sottotitoli.
    let prima = 0;
    const meta = segmenti.map((s) => {
      const x = prima + Math.floor((s.f1 - s.f0) / 2);
      prima += s.f1 - s.f0;
      return x;
    });
    const provino = path.join(o.uscita, "provino-montaggio.jpg");
    await ffmpeg(["-i", file, "-vf", `select='${meta.map((n) => `eq(n,${n})`).join("+")}',scale=360:-2,tile=5x${Math.ceil(meta.length / 5)}`, "-frames:v", "1", "-q:v", "3", provino]);

    const secondi = await durataFile(file);
    const controlli: EsitoMonta["controlli"] = {
      durata_ok: secondi >= AD_MIN - 0.05 && secondi <= AD_MAX + 0.05,
      parole_ok: null, copertura: null, per_battuta: null,
    };
    if (whisperDisponibile()) {
      const sentite = await ascolta(file, lavoro, "ad");
      const c = coperturaCopione(o.battute.map((b) => paroleDelCopione(b.testo)), sentite.parole);
      controlli.copertura = arrotonda(c.totale, 1000);
      controlli.per_battuta = c.per_battuta.map((x) => arrotonda(x, 1000));
      controlli.parole_ok = c.totale >= 0.9 && c.per_battuta.every((x) => x >= 0.8);
    } else avvisi.push("il copione non è stato risentito nell'ad: whisper non disponibile");

    const esito: EsitoMonta = {
      file, file_senza: fileSenza, provino, resoconto: path.join(o.uscita, "montaggio.json"),
      durata: secondi, livello,
      durate_gradini: gradini.map((g) => ({ livello: g.l.nome, secondi: arrotonda(g.secondi) })),
      segmenti, righe,
      clip: o.battute.map((b, i) => ({
        battuta: b.n, metodo: parlati[i].metodo, voce_db: arrotonda(parlati[i].voce_db, 10), fondo_db: arrotonda(parlati[i].fondo_db, 10),
        guadagno_db: suoni.get(b.n)!.guadagno, rumore_nf: suoni.get(b.n)!.rumore,
      })),
      controlli, avvisi,
    };
    await writeFile(esito.resoconto, JSON.stringify({
      creato: new Date().toISOString(), volume: m, ...esito,
      parole: o.battute.map((b, i) => ({ battuta: b.n, intervalli: parlati[i].intervalli, parole: parlati[i].parole })),
    }, null, 2));
    return esito;
  } finally {
    await rm(lavoro, { recursive: true, force: true });
  }
}
