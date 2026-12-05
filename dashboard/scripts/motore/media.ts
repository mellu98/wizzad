// Media finti per la prova a costo zero del motore (tappa 1).
//
// Il motore vero — rotte, job, budget, travaso, montaggio — gira tutto; quello
// che manca sono i fornitori, e qui si fanno in casa i file che restituirebbero:
// immagini con ffmpeg, voci con la voce di sistema del Mac, clip con il
// fotogramma fermo e la voce sotto. Ogni immagine porta scritto FINTO: niente di
// quello che esce da qui va in onda, serve solo a provare la catena.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rm, writeFile } from "node:fs/promises";

const esegui = promisify(execFile);
const FONT = "/System/Library/Fonts/Supplemental/Arial.ttf";
const FORMATO = "576:1024";

async function ffmpeg(args: string[]): Promise<void> {
  await esegui("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { maxBuffer: 1 << 24 });
}

/** La durata vera di un file audio o video, in secondi (ffprobe). */
export async function durata(file: string): Promise<number> {
  const { stdout } = await esegui("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const n = Number(String(stdout).trim());
  if (!Number.isFinite(n) || n <= 0) throw new Error(`durata illeggibile: ${file}`);
  return n;
}

/** Un valore dentro un filtro di ffmpeg: fra apici, con gli apici protetti. */
function valoreFiltro(v: string): string {
  return `'${v.replace(/\\/g, "\\\\").replace(/'/g, "'\\''")}'`;
}

/** Il testo dell'etichetta, a capo ogni ~30 caratteri, al massimo otto righe. */
function aCapo(testo: string, larghezza = 30, righe = 8): string {
  const parole = testo.replace(/\s+/g, " ").trim().split(" ");
  const out: string[] = [];
  let riga = "";
  for (const p of parole) {
    if ((riga + " " + p).trim().length > larghezza && riga) { out.push(riga); riga = p; } else riga = (riga + " " + p).trim();
    if (out.length >= righe) break;
  }
  if (riga && out.length < righe) out.push(riga);
  return out.join("\n");
}

/**
 * Un'immagine 9:16 con scritto FINTO e da cosa nasce. Se c'è un'immagine di
 * partenza (il ritratto dell'avatar, il frame della scena) si parte da lei,
 * così la catena dei riferimenti si vede anche nel finto.
 */
export async function immagineFinta(out: string, etichetta: string, base?: string | null): Promise<void> {
  const txt = `${out}.etichetta.txt`;
  await writeFile(txt, `IMMAGINE FINTA\n${aCapo(etichetta)}`);
  const scritta = `drawtext=fontfile=${valoreFiltro(FONT)}:textfile=${valoreFiltro(txt)}:fontsize=26:line_spacing=8:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=16:x=(w-text_w)/2:y=h-text_h-90`;
  try {
    if (base) {
      await ffmpeg(["-i", base, "-vf", `scale=${FORMATO}:force_original_aspect_ratio=increase,crop=${FORMATO},${scritta}`, "-frames:v", "1", out]);
    } else {
      await ffmpeg(["-f", "lavfi", "-i", "color=c=0xcfc8b8:s=576x1024", "-vf", scritta, "-frames:v", "1", out]);
    }
  } finally {
    await rm(txt, { force: true });
  }
}

/** Toglie i tag di emozione di ElevenLabs v3 ([sorride], [pausa]): non si leggono. */
export function testoDaLeggere(testo: string): string {
  return testo.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Una voce in MP3 dal testo, con la voce italiana del Mac («Alice»). Se la
 * sintesi non parte, un silenzio lungo quanto il testo letto a 2,5 parole al
 * secondo: la catena deve poter girare lo stesso, e lo si dichiara.
 */
export async function voceFinta(out: string, testo: string): Promise<{ secondi: number; sintetica: boolean }> {
  const pulito = testoDaLeggere(testo) || "...";
  const txt = `${out}.testo.txt`;
  const aiff = `${out}.aiff`;
  try {
    await writeFile(txt, pulito);
    await esegui("say", ["-v", "Alice", "-f", txt, "-o", aiff]);
    await ffmpeg(["-i", aiff, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "128k", out]);
    return { secondi: await durata(out), sintetica: true };
  } catch {
    const parole = pulito.split(/\s+/).filter(Boolean).length;
    const sec = Math.max(1, parole / 2.5);
    await ffmpeg(["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", sec.toFixed(2), "-c:a", "libmp3lame", "-b:a", "128k", out]);
    return { secondi: await durata(out), sintetica: false };
  } finally {
    await rm(txt, { force: true });
    await rm(aiff, { force: true });
  }
}

/** La stessa voce finta in WAV a 16 bit e 24 kHz, come i file di Gemini TTS. */
export async function voceFintaWav(out: string, testo: string): Promise<{ secondi: number; sintetica: boolean }> {
  const mp3 = `${out}.mp3`;
  try {
    const v = await voceFinta(mp3, testo);
    await ffmpeg(["-i", mp3, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", out]);
    return { secondi: await durata(out), sintetica: v.sintetica };
  } finally {
    await rm(mp3, { force: true });
  }
}

/** La voce «cambiata» della prova a costo zero: stesse parole e stessi tempi, timbro più grave. */
export async function voceCambiataFinta(ingresso: string, out: string): Promise<void> {
  await ffmpeg([
    "-i", ingresso, "-vn", "-af", "aresample=44100,asetrate=40572,aresample=44100,atempo=1.0869565",
    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "128k", out,
  ]);
}

/** La clip «parlante» finta: il fotogramma fermo, e sotto la voce intera. */
export async function videoParlanteFinto(out: string, frame: string, audio: string): Promise<void> {
  await ffmpeg([
    "-loop", "1", "-i", frame, "-i", audio,
    "-vf", `scale=${FORMATO}:force_original_aspect_ratio=increase,crop=${FORMATO},format=yuv420p`,
    "-c:v", "libx264", "-tune", "stillimage", "-r", "25", "-c:a", "aac", "-b:a", "128k", "-shortest", out,
  ]);
}

/** Una clip muta finta: il fotogramma fermo per i secondi chiesti. */
export async function videoMutoFinto(out: string, frame: string | null, secondi: number): Promise<void> {
  const sorgente = frame ? ["-loop", "1", "-i", frame] : ["-f", "lavfi", "-i", "color=c=0xcfc8b8:s=576x1024"];
  await ffmpeg([
    ...sorgente, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
    "-vf", `scale=${FORMATO}:force_original_aspect_ratio=increase,crop=${FORMATO},format=yuv420p`,
    "-t", String(Math.max(1, secondi)), "-c:v", "libx264", "-tune", "stillimage", "-r", "25", "-c:a", "aac", out,
  ]);
}

/**
 * La clip finta con l'audio nativo (Gemini Omni): il frame fermo per i secondi
 * chiesti e la voce dentro. Dura esattamente quanto chiesto, come la vera: la
 * voce corta si allunga col silenzio, quella lunga si taglia.
 */
export async function videoNativoFinto(out: string, frame: string | null, audio: string, secondi: number): Promise<void> {
  const sorgente = frame ? ["-loop", "1", "-i", frame] : ["-f", "lavfi", "-i", "color=c=0xcfc8b8:s=576x1024"];
  await ffmpeg([
    ...sorgente, "-i", audio,
    "-vf", `scale=${FORMATO}:force_original_aspect_ratio=increase,crop=${FORMATO},format=yuv420p`,
    "-af", "apad", "-t", String(Math.max(1, secondi)),
    "-c:v", "libx264", "-tune", "stillimage", "-r", "25", "-c:a", "aac", "-b:a", "128k", out,
  ]);
}

/**
 * L'estensione finta (Omni Extend): la clip di partenza intatta, poi i secondi
 * chiesti con l'ultimo fotogramma fermo e la voce della battuta nuova.
 */
export async function videoAllungatoFinto(out: string, sorgente: string, audio: string | null, secondi: number): Promise<void> {
  const prima = await durata(sorgente);
  const coda = audio ? ["-i", audio] : ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono"];
  const pezzo = (da: string, quanto: number, a: string) =>
    `[${da}]aresample=44100,aformat=channel_layouts=mono,apad,atrim=0:${quanto}[${a}]`;
  await ffmpeg([
    "-i", sorgente, ...coda,
    "-filter_complex",
    `[0:v]tpad=stop_mode=clone:stop_duration=${secondi},fps=25,format=yuv420p[v];` +
      `${pezzo("0:a", prima, "a0")};${pezzo("1:a", secondi, "a1")};[a0][a1]concat=n=2:v=0:a=1[a]`,
    "-map", "[v]", "-map", "[a]", "-t", String(prima + secondi),
    "-c:v", "libx264", "-tune", "stillimage", "-r", "25", "-c:a", "aac", "-b:a", "128k", out,
  ]);
}

/** Il ridoppio finto: la stessa clip con l'audio nuovo. */
export async function lipsyncFinto(out: string, video: string, audio: string): Promise<void> {
  await ffmpeg(["-i", video, "-i", audio, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-shortest", out]);
}

/**
 * I tempi carattere per carattere che ElevenLabs restituisce con
 * `with-timestamps`, qui in proporzione: giusti nella forma, non al fotogramma.
 */
export function allineamentoFinto(testo: string, secondi: number): {
  characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[];
} {
  const caratteri = Array.from(testo);
  const passo = caratteri.length ? secondi / caratteri.length : 0;
  return {
    characters: caratteri,
    character_start_times_seconds: caratteri.map((_, i) => Number((i * passo).toFixed(3))),
    character_end_times_seconds: caratteri.map((_, i) => Number(((i + 1) * passo).toFixed(3))),
  };
}
