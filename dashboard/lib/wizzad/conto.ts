// Il conto, in euro, come lo legge chi lavora: quanto è costata ogni scena,
// quanto l'ad intera, quanto è andato negli scarti. Ogni generazione è una
// riga di studio_jobs con motore, stima e costo vero.

export type RigaJob = {
  id: number;
  scene_id: number | null;
  kind: string;
  model: string | null;
  status: string;
  cost_estimate: number | string | null;
  cost_actual: number | string | null;
  created_at: string;
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** 1.02 → «1,02 €». Sotto i 10 centesimi si tengono quattro cifre. */
export function euro(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const cifre = Math.abs(n) < 0.1 && n !== 0 ? 4 : 2;
  return `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: cifre })} €`;
}

/**
 * Quanto pesa un job: il costo vero se c'è, altrimenti la stima finché il
 * lavoro è aperto. Un job fallito o annullato senza costo vero non pesa.
 */
export function costoJob(j: RigaJob): number {
  const vero = num(j.cost_actual);
  if (vero != null) return vero;
  if (j.status === "error" || j.status === "cancelled") return 0;
  return num(j.cost_estimate) ?? 0;
}

export type Conto = {
  totale: number;
  scarti: number;
  perScena: Map<number, number>;
  generazioni: number;
};

/**
 * Il conto dell'ad. Per ogni scena e tipo di lavoro conta l'ultimo job fatto
 * come «nell'ad»; gli altri fatti prima sono scarti (rifacimenti).
 */
export function contoAd(jobs: RigaJob[]): Conto {
  const perScena = new Map<number, number>();
  const ultimo = new Map<string, number>();
  for (const j of jobs) {
    if (j.status !== "done") continue;
    const k = `${j.scene_id ?? "ad"}|${j.kind}`;
    const prima = ultimo.get(k);
    if (prima == null || j.id > prima) ultimo.set(k, j.id);
  }
  const tenuti = new Set(ultimo.values());
  let totale = 0, scarti = 0;
  for (const j of jobs) {
    const c = costoJob(j);
    totale += c;
    if (j.status === "done" && !tenuti.has(j.id)) scarti += c;
    if (j.scene_id != null) perScena.set(j.scene_id, (perScena.get(j.scene_id) ?? 0) + c);
  }
  return { totale: tondo(totale), scarti: tondo(scarti), perScena, generazioni: jobs.length };
}

export const tondo = (n: number) => Math.round(n * 10000) / 10000;

/**
 * La stima del catalogo vale 10 secondi di clip: per una scena si scala
 * sui suoi secondi. Arrotondata al centesimo per eccesso: un preventivo che
 * sta sotto al vero è un preventivo che mente.
 */
export function stimaSuiSecondi(stimaDieciSecondi: number, secondi: number): number {
  const s = Math.max(1, secondi);
  return Math.ceil((stimaDieciSecondi * s) / 10 * 100) / 100;
}
