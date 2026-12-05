// Il copy prima delle scene (regola 3): una battuta per scena, ognuna con i
// suoi secondi. Il ritmo è quello dell'artefatto, 2,2 parole al secondo.

export const PAROLE_AL_SECONDO = 2.2;

export type Battuta = { blocco: string; testo: string; secondi: number };

export const parole = (t: string) => t.split(/\s+/).filter((x) => /[0-9A-Za-zÀ-ÿ]/.test(x)).length;

/** I secondi che servono a dirla: mai meno di 2. */
export const secondiDi = (t: string) => Math.max(2, Math.ceil(parole(t) / PAROLE_AL_SECONDO));

/** 34 → «0:34». */
export function minuti(s: number): string {
  const n = Math.max(0, Math.round(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

/** Il nome del blocco dalla posizione: il primo aggancia, l'ultimo invita. */
export function nomeBlocco(i: number, n: number): string {
  if (i === 0) return "Gancio";
  if (i === n - 1 && n > 1) return "L'invito";
  return `Parte ${i + 1}`;
}

/**
 * Divide un testo incollato in battute: prima per righe, se ce ne sono
 * almeno due; altrimenti per frasi, raggruppate in al massimo `max` blocchi.
 */
export function dividi(testo: string, max = 6): Battuta[] {
  const pulito = String(testo ?? "").replace(/\r\n?/g, "\n").trim();
  if (!pulito) return [];
  const righe = pulito.split("\n").map((r) => r.trim()).filter((r) => parole(r) > 0);
  let pezzi: string[];
  if (righe.length >= 2) {
    pezzi = righe;
  } else {
    const frasi = (pulito.match(/[^.!?…\n]+[.!?…]*[»"”]?/g) ?? []).map((x) => x.trim()).filter((x) => parole(x) > 0);
    const misura = Math.max(1, Math.ceil(frasi.length / max));
    pezzi = Array.from({ length: Math.ceil(frasi.length / misura) }, (_, i) => frasi.slice(i * misura, (i + 1) * misura).join(" "));
  }
  return pezzi.map((t, i, a) => ({ blocco: nomeBlocco(i, a.length), testo: t, secondi: secondiDi(t) }));
}

export const totale = (b: Battuta[]) => b.reduce((a, x) => a + x.secondi, 0);

/** «6 battute · 0:34». */
export function riepilogo(b: Battuta[]): string {
  return `${b.length} ${b.length === 1 ? "battuta" : "battute"} · ${minuti(totale(b))}`;
}

/**
 * Le promesse di guadagno non possono uscire (regole Meta): si segnalano, la
 * frase la riscrive chi lavora. Non si corregge di nascosto.
 */
const PROMESSE = [
  /\b(fatturi|fatturerai|guadagni|guadagnerai|guadagnare)\b[^.!?]*\d/i,
  /\d[\d.,]*\s*(€|euro\b|k\b)[^.!?]*\b(al|a)\s+(mese|settimana|giorno)\b/i,
  /\b(soldi|reddito)\s+(facili|garantit[oi])\b/i,
];
export const promessaDiGuadagno = (t: string) => PROMESSE.some((r) => r.test(t));

/** Cosa non va nel copione rispetto ai secondi del formato. null se va bene. */
export function avvisoDurata(b: Battuta[], min: number, max: number): string | null {
  const t = totale(b);
  if (!b.length) return "Il copione è vuoto.";
  if (t < min) return `Dura ${minuti(t)}: per questo formato serve almeno ${minuti(min)}.`;
  if (t > max) return `Dura ${minuti(t)}: per questo formato si sta sotto ${minuti(max)}. Accorcia una battuta.`;
  return null;
}
