// La trascrizione, nei formati in cui la si usa fuori da Jarvis.
//
// File PURO — nessuna query, nessun I/O — prove in
// `scripts/prova-trascrizione-export.ts`. Si importa anche dal browser: i
// file si costruiscono nella pagina, senza un secondo giro dal server.
//
// Perché si costruiscono qui e non si chiedono a ElevenLabs: l'API ha un
// campo `additional_formats`, ma lo schema delle sue opzioni non è
// documentato in modo verificabile, e un campo inventato fa rifiutare la
// richiesta intera — cioè si perde la trascrizione per avere il sottotitolo.
// I tempi parola per parola ci sono già: SRT e VTT sono una formattazione.
//
// Le righe non si tagliano a numero di caratteri: si riusa `righeDaParole`
// del Clipping, che spezza **al respiro** e non lascia parole orfane. Due
// modi di tagliare le stesse parole sarebbero due sottotitoli diversi dello
// stesso video.

import { righeDaParole, type ParolaTempo } from "@/lib/clipping/sottotitoli";

export type ParolaTrascritta = {
  testo: string;
  da: number;
  a: number;
  /** `speaker_0`, `speaker_1`… quando la trascrizione separa chi parla */
  parlante?: string | null;
  /** un suono che non è parola: «(risata)», «(musica)» */
  evento?: boolean;
};

export type RigaExport = { da: number; a: number; testo: string; parlante: string | null };

/**
 * Il nome leggibile di un parlante. `speaker_0` non dice niente a chi legge
 * il copione; «Parlante 1» sì, e i nomi veri si danno dalla pagina.
 */
export function nomeParlante(id: string | null | undefined, nomi: Record<string, string> = {}): string | null {
  if (!id) return null;
  const scelto = (nomi[id] ?? "").trim();
  if (scelto) return scelto;
  const n = /(\d+)\s*$/.exec(id);
  return n ? `Parlante ${Number(n[1]) + 1}` : id;
}

/** I parlanti distinti, nell'ordine in cui prendono la parola. */
export function parlanti(parole: ParolaTrascritta[]): string[] {
  const visti: string[] = [];
  for (const p of parole) if (p.parlante && !visti.includes(p.parlante)) visti.push(p.parlante);
  return visti;
}

/**
 * Le parole in turni: un turno finisce quando cambia chi parla. È la cosa
 * che un taglio al respiro non sa fare da solo — due persone che si
 * rispondono senza pausa finirebbero sulla stessa riga.
 */
export function turni(parole: ParolaTrascritta[]): { parlante: string | null; parole: ParolaTrascritta[] }[] {
  const out: { parlante: string | null; parole: ParolaTrascritta[] }[] = [];
  for (const p of parole) {
    if (!p.testo.trim()) continue;
    const chi = p.parlante ?? null;
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.parlante === chi) ultimo.parole.push(p);
    else out.push({ parlante: chi, parole: [p] });
  }
  return out;
}

/**
 * Le righe del sottotitolo. `perRiga` è quante parole al massimo: 4 per il
 * feed verticale (si guarda, non si legge), 8 per un sottotitolo classico.
 * Gli eventi sonori restano fuori dai sottotitoli se `eventi` è falso:
 * «(musica)» su una clip muta del feed è rumore.
 */
export function righe(
  parole: ParolaTrascritta[],
  opts: { perRiga?: number; eventi?: boolean } = {},
): RigaExport[] {
  const out: RigaExport[] = [];
  const filtrate = parole.filter((p) => opts.eventi !== false || !p.evento);
  for (const t of turni(filtrate)) {
    const base: ParolaTempo[] = t.parole.map((p) => ({ testo: p.testo, da: p.da, a: p.a }));
    for (const r of righeDaParole(base, { perRiga: opts.perRiga ?? 8 })) {
      out.push({ da: r.da, a: r.a, testo: r.testo, parlante: t.parlante });
    }
  }
  return out;
}

function tempo(s: number, separatore: "," | "."): string {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const sec = Math.floor((ms % 60_000) / 1000);
  const resto = ms % 1000;
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(h)}:${p(m)}:${p(sec)}${separatore}${p(resto, 3)}`;
}

/** `00:01:02,500` — il formato SRT usa la virgola. */
export const tempoSrt = (s: number) => tempo(s, ",");
/** `00:01:02.500` — il formato VTT usa il punto. */
export const tempoVtt = (s: number) => tempo(s, ".");

/** Una riga non può finire prima di cominciare: un player la scarta, o peggio la tiene a schermo. */
function durataValida(r: RigaExport): RigaExport {
  return r.a > r.da ? r : { ...r, a: r.da + 0.3 };
}

export function srt(rr: RigaExport[], opts: { nomi?: Record<string, string>; conParlanti?: boolean } = {}): string {
  return rr.map(durataValida).map((r, i) => {
    const chi = opts.conParlanti ? nomeParlante(r.parlante, opts.nomi) : null;
    return `${i + 1}\n${tempoSrt(r.da)} --> ${tempoSrt(r.a)}\n${chi ? `${chi}: ` : ""}${r.testo}\n`;
  }).join("\n");
}

export function vtt(rr: RigaExport[], opts: { nomi?: Record<string, string>; conParlanti?: boolean } = {}): string {
  const corpo = rr.map(durataValida).map((r) => {
    const chi = opts.conParlanti ? nomeParlante(r.parlante, opts.nomi) : null;
    // `<v Nome>` è il modo di VTT di dire chi parla: i player lo mostrano
    // senza che il nome diventi parte del testo.
    return `${tempoVtt(r.da)} --> ${tempoVtt(r.a)}\n${chi ? `<v ${chi}>` : ""}${r.testo}\n`;
  }).join("\n");
  return `WEBVTT\n\n${corpo}`;
}

/** `[01:02]`: il minuto e il secondo, per rileggere un copione a colpo d'occhio. */
export function minutoSecondo(s: number): string {
  const t = Math.max(0, Math.floor(s));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * Il testo come copione: un paragrafo per turno, col nome di chi parla
 * quando i parlanti sono più d'uno. È la forma che «Riadatta» e l'import di
 * un copione leggono già («Marco: battuta»), quindi passarci è un gesto solo.
 */
export function testo(
  parole: ParolaTrascritta[],
  opts: { nomi?: Record<string, string>; tempi?: boolean; eventi?: boolean } = {},
): string {
  const filtrate = parole.filter((p) => opts.eventi !== false || !p.evento);
  const tt = turni(filtrate);
  const piuDiUno = new Set(tt.map((t) => t.parlante).filter(Boolean)).size > 1;
  return tt.map((t) => {
    const frase = t.parole.map((p) => p.testo).join(" ").replace(/\s+([,.;:!?…])/g, "$1");
    const chi = piuDiUno ? nomeParlante(t.parlante, opts.nomi) : null;
    const quando = opts.tempi ? `[${minutoSecondo(t.parole[0].da)}] ` : "";
    return `${quando}${chi ? `${chi}: ` : ""}${frase}`;
  }).join("\n\n");
}
