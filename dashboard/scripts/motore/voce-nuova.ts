// La voce nuova sulla ripresa intera (formato «Persona che parla»).
//
// La presa di Gemini Omni resta com'è. Il suo audio si fa ridire da un'altra
// voce (ElevenLabs, voce su voce: stesse parole, stessi tempi) e si rimette
// sotto le stesse immagini, senza ricodificarle. Qui c'è la parte che gira sul
// Mac: estrarre l'audio, rimettere la voce nuova a tempo con la presa,
// pareggiarne il volume e unirla al video. La chiamata a ElevenLabs la fa il
// motore, e il montaggio legge pause e parole sulla presa originale: tagli,
// sottotitoli e grafiche restano quelli.

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { campioni, ffmpeg } from "./monta";

/** La frequenza dei campioni di `campioni()`. */
const RATE = 16000;
/** L'andamento del volume: un punto ogni 5 ms, misurato su 20 ms. */
const PASSO = 0.005;
const FINESTRA = 0.02;
/** Oltre mezzo secondo non è un ritardo: è un altro audio. */
const RITARDO_MAX = 0.5;
/** Sotto questa somiglianza fra gli andamenti la voce nuova non segue la presa. */
const SOMIGLIANZA_MIN = 0.4;
const SOMIGLIANZA_BUONA = 0.7;
/** Oltre, in quel tratto il labiale si vede fuori tempo. */
const SCORRIMENTO_MAX = 0.08;
const SCARTO_DURATA_MAX = 0.5;
const GUADAGNO_MAX_DB = 12;

export function inviluppo(x: Float32Array, rate = RATE): number[] {
  const passo = Math.round(rate * PASSO);
  const finestra = Math.round(rate * FINESTRA);
  const out: number[] = [];
  for (let i = 0; i + finestra <= x.length; i += passo) {
    let q = 0;
    for (let j = i; j < i + finestra; j++) q += x[j] * x[j];
    out.push(Math.sqrt(q / finestra));
  }
  return out;
}

/** La correlazione fra a[i] e b[i + k], per i in [da, fine). */
function correlazione(a: number[], b: number[], k: number, da: number, fine: number): number {
  const primo = Math.max(da, -k, 0);
  const ultimo = Math.min(fine, a.length, b.length - k);
  const n = ultimo - primo;
  if (n < 20) return -1;
  let ma = 0;
  let mb = 0;
  for (let i = primo; i < ultimo; i++) {
    ma += a[i];
    mb += b[i + k];
  }
  ma /= n;
  mb /= n;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = primo; i < ultimo; i++) {
    const x = a[i] - ma;
    const y = b[i + k] - mb;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : -1;
}

/**
 * Di quanti passi l'andamento `b` è in ritardo su `a` (negativo: in anticipo),
 * cercato fra `centro − raggio` e `centro + raggio`.
 */
export function ritardoFra(
  a: number[], b: number[], o: { centro?: number; raggio?: number; da?: number; fine?: number } = {},
): { passi: number; somiglianza: number } {
  const centro = o.centro ?? 0;
  const raggio = o.raggio ?? Math.round(RITARDO_MAX / PASSO);
  let meglio = { passi: centro, somiglianza: -1 };
  for (let k = centro - raggio; k <= centro + raggio; k++) {
    const s = correlazione(a, b, k, o.da ?? 0, o.fine ?? a.length);
    if (s > meglio.somiglianza) meglio = { passi: k, somiglianza: s };
  }
  return meglio;
}

function percentile(x: number[], p: number): number {
  const o = [...x].sort((m, n) => m - n);
  return o.length ? o[Math.floor(p * (o.length - 1))] : 0;
}

/**
 * Di quanto si allontana dal ritardo generale, in secondi, il tratto peggiore
 * (pezzi di 5 s con del parlato dentro): se la voce nuova accelera o rallenta a
 * metà, uno spostamento solo non basta.
 */
export function scorrimento(a: number[], b: number[], ritardo: number): number {
  const pezzo = Math.round(5 / PASSO);
  const soglia = percentile(a, 0.9) * 0.3;
  let peggio = 0;
  for (let da = 0; da < a.length; da += pezzo) {
    const fine = Math.min(a.length, da + pezzo);
    if (a.slice(da, fine).filter((v) => v > soglia).length < pezzo * 0.15) continue;
    const r = ritardoFra(a, b, { centro: ritardo, raggio: Math.round(0.3 / PASSO), da, fine });
    if (r.somiglianza >= 0.5) peggio = Math.max(peggio, Math.abs(r.passi - ritardo) * PASSO);
  }
  return peggio;
}

/** L'audio della presa in MP3 mono: è quello che si manda a ElevenLabs. */
export async function estraiVoce(video: string, mp3: string): Promise<void> {
  await mkdir(path.dirname(mp3), { recursive: true });
  await ffmpeg(["-i", video, "-vn", "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", mp3]);
}

async function picco(file: string): Promise<number> {
  const testo = await ffmpeg(["-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"], { livello: "info" });
  const m = /max_volume:\s*(-?[\d.]+) dB/.exec(testo);
  return m ? Number(m[1]) : 0;
}

export type VoceMessa = {
  video: string; ritardo: number; somiglianza: number; scorrimento: number; guadagno_db: number; avvisi: string[];
};

/**
 * Mette `voce` (la presa ridetta) sotto le immagini di `video`: stessa durata,
 * a tempo e con lo stesso volume. Le immagini si copiano senza ricodificarle.
 */
export async function mettiLaVoce(o: { video: string; voce: string; cartella: string; nome: string }): Promise<VoceMessa> {
  await mkdir(o.cartella, { recursive: true });
  const [presa, nuova] = await Promise.all([campioni(o.video), campioni(o.voce)]);
  const durata = presa.length / RATE;
  if (Math.abs(nuova.length / RATE - durata) > SCARTO_DURATA_MAX) {
    throw new Error(`La voce nuova dura ${(nuova.length / RATE).toFixed(2)} s e la presa ${durata.toFixed(2)} s: non è la stessa recitazione.`);
  }
  const a = inviluppo(presa);
  const b = inviluppo(nuova);
  const r = ritardoFra(a, b);
  const percento = Math.round(r.somiglianza * 100);
  if (r.somiglianza < SOMIGLIANZA_MIN) throw new Error(`La voce nuova non segue i tempi della presa (somiglianza ${percento}%): non la monto.`);
  const ritardo = r.passi * PASSO;
  const avvisi: string[] = [];
  if (r.somiglianza < SOMIGLIANZA_BUONA) avvisi.push(`I tempi della voce nuova somigliano alla presa solo al ${percento}%: il labiale va guardato.`);
  const sposta = scorrimento(a, b, r.passi);
  if (sposta > SCORRIMENTO_MAX) avvisi.push(`In un tratto la voce nuova si sposta di ${Math.round(sposta * 1000)} ms rispetto al resto: lì il labiale va guardato.`);

  // Il parlato allo stesso volume della presa, senza andare in distorsione.
  const voluto = 20 * Math.log10((percentile(a, 0.9) + 1e-6) / (percentile(b, 0.9) + 1e-6));
  const guadagno = Math.min(-1 - (await picco(o.voce)), Math.max(-GUADAGNO_MAX_DB, Math.min(GUADAGNO_MAX_DB, voluto)));
  const lunghezza = Math.round(durata * 48000);
  const filtri = [
    "aresample=48000",
    ...(r.passi > 0 ? [`atrim=start=${ritardo.toFixed(3)}`, "asetpts=PTS-STARTPTS"] : []),
    ...(r.passi < 0 ? [`adelay=delays=${Math.round(-ritardo * 1000)}:all=1`] : []),
    `volume=${guadagno.toFixed(2)}dB`,
    `apad=whole_len=${lunghezza}`,
    `atrim=end_sample=${lunghezza}`,
  ];
  const wav = path.join(o.cartella, `${o.nome}-a-tempo.wav`);
  await ffmpeg(["-i", o.voce, "-vn", "-af", filtri.join(","), "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", wav]);
  const video = path.join(o.cartella, `ripresa-${o.nome}.mov`);
  await ffmpeg(["-i", o.video, "-i", wav, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "copy", video]);

  const resto = ritardoFra(a, inviluppo(await campioni(video))).passi * PASSO;
  if (Math.abs(resto) > 0.02) throw new Error(`Dopo l'allineamento la voce è ancora fuori di ${Math.round(resto * 1000)} ms: non la monto.`);
  return { video, ritardo, somiglianza: r.somiglianza, scorrimento: sposta, guadagno_db: guadagno, avvisi };
}
