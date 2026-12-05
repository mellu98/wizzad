// Le 30 voci preimpostate di Gemini Omni, da ascoltare senza rifare video: Kie
// vende anche la sola voce (Gemini TTS) con gli stessi nomi dei preset di Omni.

import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { durata } from "./media";

export const MODELLO_CAMPIONI = "google/gemini-3-8-flash-tts";
export const FRASE_CAMPIONE = "Non capisco perché chi vende online non ci sia ancora arrivato.";
/** Il tetto approvato per questa prova (05/12/2026): oltre, serve un nuovo sì. */
export const TETTO_CAMPIONI_EUR = 0.3;
/** Sotto questa durata Kie ha consegnato un file quasi vuoto (visto il 05/12: 0,05 s): pagato, ma da rifare. La frase ne chiede tre o quattro. */
export const SECONDI_MIN_CAMPIONE = 1.5;
/** Senza ancora un campione pagato, la stima di uno per eccesso, in crediti. */
export const STIMA_PRIMA_CREDITI = 2;
const STILE = "Native Italian speaker, about forty years old, warm, direct and confident, brisk conversational pace, neutral standard Italian accent, talking to a phone camera.";

export type Genere = "femminile" | "maschile";
export type VoceCampione = { n: number; nome: string; genere: Genere };

// Il genere come lo dichiara Google per le stesse voci (Chirp 3 HD). Sulafat, la voce dell'ad, è la n. 1.
const FEMMINILI = ["Sulafat", "Achernar", "Aoede", "Autonoe", "Callirrhoe", "Despina", "Erinome", "Gacrux", "Kore", "Laomedeia", "Leda", "Pulcherrima", "Vindemiatrix", "Zephyr"];
const MASCHILI = ["Achird", "Algenib", "Algieba", "Alnilam", "Charon", "Enceladus", "Fenrir", "Iapetus", "Orus", "Puck", "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar", "Umbriel", "Zubenelgenubi"];

export const VOCI_CAMPIONE: VoceCampione[] = [
  ...FEMMINILI.map((nome) => ({ nome, genere: "femminile" as Genere })),
  ...MASCHILI.map((nome) => ({ nome, genere: "maschile" as Genere })),
].map((v, i) => ({ n: i + 1, ...v }));

/** L'ordine di generazione: la voce dell'ad, poi una maschile (prova che il nome conta), poi le altre. */
export function ordineCampioni(): VoceCampione[] {
  const primo = VOCI_CAMPIONE[0];
  const maschio = VOCI_CAMPIONE.find((v) => v.genere === "maschile")!;
  return [primo, maschio, ...VOCI_CAMPIONE.filter((v) => v !== primo && v !== maschio)];
}

export function inputCampione(nome: string) {
  return {
    speakers: [{ speaker_id: "Speaker 1", voice_name: nome }],
    dialogue_turns: [{ speaker_id: "Speaker 1", text: FRASE_CAMPIONE, style: STILE }],
    temperature: 1,
    filler_words: false,
  };
}

export const fileCampione = (v: VoceCampione) => `voci-campione/${String(v.n).padStart(2, "0")}-${v.nome.toLowerCase()}.wav`;

const FONT = "/System/Library/Fonts/Supplemental/Arial.ttf";
const esegui = promisify(execFile);
const ffmpeg = (args: string[]) => esegui("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { maxBuffer: 1 << 24 });
const apici = (s: string) => `'${s.replace(/\\/g, "\\\\").replace(/'/g, "'\\''")}'`;

/** I campioni in fila in un video solo: numero e nome grandi, su carta chiara. */
export async function videoCampioni(out: string, voci: { v: VoceCampione; wav: string }[]): Promise<void> {
  const tmp = `${out}.pezzi`;
  await mkdir(tmp, { recursive: true });
  try {
    const lista: string[] = [];
    for (const { v, wav } of voci) {
      const righe: [string, number, string, number][] = [
        [String(v.n), 220, "0x1c1a17", 300],
        [v.nome, 72, "0x1c1a17", 600],
        [`voce ${v.genere}`, 36, "0x6b645a", 710],
        ["La stessa frase, detta da ogni voce", 30, "0x6b645a", 1080],
      ];
      const filtri: string[] = [];
      for (const [i, [testo, dim, colore, y]] of righe.entries()) {
        const t = path.join(tmp, `${v.n}-${i}.txt`);
        await writeFile(t, testo);
        filtri.push(`drawtext=fontfile=${apici(FONT)}:textfile=${apici(t)}:fontsize=${dim}:fontcolor=${colore}:x=(w-text_w)/2:y=${y}`);
      }
      const secondi = (await durata(wav)) + 0.4;
      const pezzo = path.join(tmp, `${String(v.n).padStart(2, "0")}.mp4`);
      await ffmpeg([
        "-f", "lavfi", "-i", "color=c=0xf4efe6:s=720x1280:r=25", "-i", wav,
        "-filter_complex", `[0:v]${filtri.join(",")}[v];[1:a]loudnorm=I=-16:TP=-1.5,aresample=48000,apad=pad_dur=0.4[a]`,
        "-map", "[v]", "-map", "[a]", "-t", secondi.toFixed(2),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", pezzo,
      ]);
      lista.push(`file '${pezzo}'`);
    }
    const elenco = path.join(tmp, "elenco.txt");
    await writeFile(elenco, lista.join("\n"));
    await mkdir(path.dirname(out), { recursive: true });
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", elenco, "-c", "copy", out]);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
