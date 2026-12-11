// Scene avanzate (pacchetto 4): le azioni su UNA clip, i fotogrammi da
// scegliere, la regia da rifare, «genera quello che manca» e il piano della
// chat sulla scena. Puro: nessuna query, nessun I/O. Chi chiama (le rotte
// /api/wizzad/*) legge il database e passa i numeri; qui si decide.
//
// Regola 4 di Lorenzo, sopra tutto: rifarne una non tocca le altre. Ogni
// funzione che sposta qualcosa dichiara quali scene cambiano e quanto costa
// rifarle, e nessuna di queste funzioni spende: la spesa parte solo dalla
// conferma di chi ha letto il preventivo.

import { contaParole, durataPerSpeech, parolePerDurata } from "../studio/prompting";
import { stessaBattuta } from "../studio/variante";
import type { ScenaUI } from "./scene";
import { statoDi } from "./scene";

export const DURATA_MIN = 3;
export const DURATA_MAX = 15;
/** Una scena si divide solo se ognuna delle due metà resta una battuta. */
export const PAROLE_MIN_META = 3;
export const CANDIDATI_MIN = 2;
export const CANDIDATI_MAX = 4;

const tondo2 = (n: number) => Math.round(n * 100) / 100;
const dentro = (n: number) => Math.min(DURATA_MAX, Math.max(DURATA_MIN, Math.round(n)));

// ── Dividi in due ───────────────────────────────────────────────────────────

export type Meta = { speech: string; durata: number };
export type Divisione = { a: Meta; b: Meta; secondiPrima: number; secondiDopo: number; nota: string };

/**
 * Il taglio cade dove la voce respira: a fine frase se c'è, altrimenti su una
 * virgola, altrimenti fra due parole. Si sceglie il punto che bilancia di più
 * le due metà; mai una metà sotto `PAROLE_MIN_META` parole.
 */
function puntiDiTaglio(testo: string): number[] {
  const tutti: { pos: number; peso: number }[] = [];
  const re = /([.!?…]+["»'’]?|[,;:])\s+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(testo))) tutti.push({ pos: m.index + m[1].length, peso: /[.!?…]/.test(m[1]) ? 0 : 1 });
  const frasi = tutti.filter((p) => p.peso === 0).map((p) => p.pos);
  if (frasi.length) return frasi;
  const virgole = tutti.map((p) => p.pos);
  if (virgole.length) return virgole;
  const spazi: number[] = [];
  const rs = /\s+/g;
  while ((m = rs.exec(testo))) spazi.push(m.index);
  return spazi;
}

export function dividiBattuta(testo: string): [string, string] | null {
  const t = (testo ?? "").trim();
  if (contaParole(t) < PAROLE_MIN_META * 2) return null;
  let miglior: [string, string] | null = null;
  let scarto = Infinity;
  for (const pos of puntiDiTaglio(t)) {
    const a = t.slice(0, pos).trim(), b = t.slice(pos).trim();
    const pa = contaParole(a), pb = contaParole(b);
    if (pa < PAROLE_MIN_META || pb < PAROLE_MIN_META) continue;
    const s = Math.abs(pa - pb);
    if (s < scarto) { scarto = s; miglior = [a, b]; }
  }
  return miglior;
}

/** Il piano della divisione: le due battute coi secondi RICALCOLATI sulle parole. */
export function pianoDivisione(s: Pick<ScenaUI, "speech" | "duration_s">): Divisione | { errore: string } {
  const parti = dividiBattuta(s.speech ?? "");
  if (!parti) return { errore: "La battuta è troppo corta per farne due: servono almeno sei parole." };
  const [a, b] = parti;
  const da = dentro(durataPerSpeech(a)), db = dentro(durataPerSpeech(b));
  const prima = Number(s.duration_s) || 0;
  return {
    a: { speech: a, durata: da }, b: { speech: b, durata: db },
    secondiPrima: prima, secondiDopo: da + db,
    nota: "La prima metà tiene il fotogramma; la clip di questa scena va rifatta, la seconda metà parte da zero. Le altre scene non si toccano.",
  };
}

// ── Più corta, più lunga ────────────────────────────────────────────────────

export type NuovaDurata = { durata: number; invariata: boolean; avviso: string | null };

export function durataCambiata(s: Pick<ScenaUI, "speech" | "duration_s">, verso: "corta" | "lunga"): NuovaDurata {
  const ora = Number(s.duration_s) || 8;
  const prossima = dentro(ora + (verso === "lunga" ? 2 : -2));
  if (prossima === ora) {
    return { durata: ora, invariata: true, avviso: verso === "lunga" ? `Più di ${DURATA_MAX} secondi una clip sola non regge: dividila in due.` : `Meno di ${DURATA_MIN} secondi non è una scena.` };
  }
  const { max } = parolePerDurata(prossima);
  const parole = contaParole(s.speech ?? "");
  const troppe = parole - max;
  return {
    durata: prossima, invariata: false,
    avviso: troppe > 0 ? `La battuta ha ${parole} parole e in ${prossima} s ne stanno ${max}: togline ${troppe} o il parlato corre.` : null,
  };
}

// ── Regia da rifare ─────────────────────────────────────────────────────────

export type Cambio = { speech?: string | null; mood?: string | null; avatar_id?: number | null; ref_urls?: string[] | null };
export type PrimaDopo = {
  prima: { speech: string | null; prompt: string | null; direttive: string | null; mood: string | null; avatar_id: number | null; ref_urls: string[] };
  dopo: Cambio;
};

/**
 * Quando si propone di rifare la regia (D6). Mai in silenzio e mai da sola: la
 * regia è la traduzione visiva della battuta, e una battuta cambiata sotto una
 * regia vecchia è un'ad in cui quello che si vede non c'entra con quello che
 * si sente. Si propone solo se la scena ha già una regia da rifare.
 */
export function regiaDaProporre(x: PrimaDopo): { proponi: boolean; perche: string | null } {
  const ha = !!((x.prima.prompt ?? "").trim() || (x.prima.direttive ?? "").trim());
  if (!ha) return { proponi: false, perche: null };
  const motivi: string[] = [];
  if (x.dopo.speech !== undefined && !stessaBattuta(x.prima.speech ?? "", x.dopo.speech ?? "")) motivi.push("la battuta è cambiata");
  if (x.dopo.mood !== undefined && (x.dopo.mood ?? null) !== (x.prima.mood ?? null)) motivi.push("l'emozione è cambiata");
  if (x.dopo.avatar_id !== undefined && (x.dopo.avatar_id ?? null) !== (x.prima.avatar_id ?? null)) motivi.push("chi parla è cambiato");
  if (x.dopo.ref_urls !== undefined && JSON.stringify(x.dopo.ref_urls ?? []) !== JSON.stringify(x.prima.ref_urls)) motivi.push("il riferimento visivo è cambiato");
  if (!motivi.length) return { proponi: false, perche: null };
  return { proponi: true, perche: `${motivi.join(" e ")}: la regia scritta prima potrebbe non servire più. Vuoi che la riscriva?` };
}

// ── Fotogrammi da scegliere ─────────────────────────────────────────────────

export const quantiCandidati = (n: unknown) => Math.min(CANDIDATI_MAX, Math.max(CANDIDATI_MIN, Math.round(Number(n)) || CANDIDATI_MIN));

export function costoCandidati(euroUno: number | null, n: number): number | null {
  return euroUno == null ? null : tondo2(Math.ceil(euroUno * 100) / 100 * n);
}

export type Candidato = { id: number; url: string; scene_id: number | null; op: string | null };

/** «Tieni questo»: solo un candidato di QUESTA scena diventa il suo fotogramma. */
export function puoiTenere(c: Candidato | null, scenaId: number): string | null {
  if (!c) return "Quel fotogramma non esiste.";
  if (c.scene_id !== scenaId) return "Quel fotogramma è di un'altra scena.";
  if (!/^https?:\/\//.test(c.url)) return "Quel fotogramma non ha un indirizzo valido.";
  return null;
}

/** Cambiare il fotogramma rende vecchia la clip fatta su quello di prima: si dice, non si cancella. */
export function dopoTenere(s: Pick<ScenaUI, "video_url" | "start_image_url">, url: string): { cambia: boolean; clipVecchia: boolean } {
  return { cambia: s.start_image_url !== url, clipVecchia: !!s.video_url && s.start_image_url !== url };
}

// ── Genera quello che manca ─────────────────────────────────────────────────

export type PassoMancante = { scena_id: number; n: number; tipo: "immagine" | "video"; euro: number | null };
export type Mancante = {
  passi: PassoMancante[];
  saltate: { scena_id: number; n: number; perche: string }[];
  totale: number | null;
  senzaPrezzo: number;
};

export type CostiMancante = { immagine: number | null; clip: (s: ScenaUI) => number | null };

/**
 * D8, per chi si fida: cosa manca e quanto costa farlo, scena per scena. Il
 * fotogramma viene prima della clip (tiene il volto). Una scena già in lavoro
 * non si raddoppia. Un'ad a ripresa unica ha due parti fisse, con le loro
 * dipendenze: l'allungamento parte solo da una prima parte già fatta.
 */
export function pianoMancante(scene: ScenaUI[], costi: CostiMancante, opts: { ripresa?: boolean; vecchia?: boolean } = {}): Mancante {
  const passi: PassoMancante[] = [], saltate: Mancante["saltate"] = [];
  if (opts.vecchia) {
    return { passi, saltate: scene.map((s, i) => ({ scena_id: s.id, n: i + 1, perche: "Ad fatta prima di wizzad: qui non si rifà." })), totale: 0, senzaPrezzo: 0 };
  }
  scene.forEach((s, i) => {
    const n = i + 1, st = statoDi(s);
    if (st === "in_corso") return void saltate.push({ scena_id: s.id, n, perche: "Sta già lavorando." });
    if (s.video_url) return;
    if (opts.ripresa) {
      // Nessun fotogramma: la ripresa Omni parte dal personaggio, non da un'immagine.
      if (i === 0) return void passi.push({ scena_id: s.id, n, tipo: "video", euro: costi.clip(s) });
      if (i === 1) {
        if (scene[0]?.video_url) passi.push({ scena_id: s.id, n, tipo: "video", euro: costi.clip(s) });
        else saltate.push({ scena_id: s.id, n, perche: "Prima serve la prima parte della ripresa." });
        return;
      }
      return void saltate.push({ scena_id: s.id, n, perche: "La ripresa unica ha due parti." });
    }
    if (!s.start_image_url) passi.push({ scena_id: s.id, n, tipo: "immagine", euro: costi.immagine });
    if (!(s.prompt ?? "").trim() && !(s.direttive ?? "").trim() && !s.start_image_url) {
      // Il fotogramma lo scrive il motore dalla regia: senza regia non parte.
      passi.pop();
      return void saltate.push({ scena_id: s.id, n, perche: "Non ha ancora una regia: scrivi cosa si vede." });
    }
    passi.push({ scena_id: s.id, n, tipo: "video", euro: costi.clip(s) });
  });
  const senzaPrezzo = passi.filter((p) => p.euro == null).length;
  const totale = senzaPrezzo ? null : tondo2(passi.reduce((a, p) => a + (p.euro ?? 0), 0));
  return { passi, saltate, totale, senzaPrezzo };
}

// ── La chat sulla scena ─────────────────────────────────────────────────────

/** Quello che il modello propone: mai applicato da lui. */
export type Modifica = {
  scena_id: number;
  speech?: string;
  durata?: number;
  idea_regia?: string;
  emozione?: string;
};

export type EffettoScena = {
  scena_id: number; n: number;
  cosa: string[];
  clipDaRifare: boolean;
  frameDaRifare: boolean;
  euroRifare: number | null;
};

export type PianoChat = {
  effetti: EffettoScena[];
  scartate: { scena_id: number | null; perche: string }[];
  /** quante scene cambiano: l'unico numero che la chat deve dire per prima */
  scene: number;
  /** quanto costa rifare ciò che le modifiche rendono vecchio; il testo in sé è gratis */
  euroRifare: number | null;
  costoTesto: 0;
};

/**
 * Valida le modifiche proposte dal modello e le trasforma in un preventivo.
 * Un id che non è di quest'ad si scarta (un id inventato non fallisce:
 * cambierebbe la scena di qualcun altro); una battuta uguale a quella che c'è
 * non è una modifica; la durata resta dentro i limiti. Il testo si cambia a 0 €:
 * quello che costa è rifare le clip che il cambio rende sbagliate, e quello si
 * conferma dopo, scena per scena.
 */
export function pianoChat(
  scene: ScenaUI[],
  modifiche: Modifica[],
  costi: { immagine: number | null; clip: (s: ScenaUI) => number | null },
  emozioniValide: string[],
  opts: { ripresa?: boolean } = {},
): PianoChat {
  const effetti: EffettoScena[] = [], scartate: PianoChat["scartate"] = [];
  const viste = new Set<number>();
  for (const m of modifiche) {
    const i = scene.findIndex((s) => s.id === m.scena_id);
    if (i < 0) { scartate.push({ scena_id: m.scena_id ?? null, perche: "Non è una scena di quest'ad." }); continue; }
    if (viste.has(m.scena_id)) { scartate.push({ scena_id: m.scena_id, perche: "Una modifica sola per scena." }); continue; }
    const s = scene[i];
    const cosa: string[] = [];
    let clip = false, frame = false;
    if (m.speech !== undefined && m.speech.trim() && !stessaBattuta(s.speech ?? "", m.speech)) {
      cosa.push("battuta"); clip = !!s.video_url;
    }
    if (m.durata !== undefined && !opts.ripresa) {
      const d = dentro(m.durata);
      if (d !== Number(s.duration_s)) { cosa.push(`durata ${d} s`); clip = clip || !!s.video_url; }
    }
    if (m.idea_regia && m.idea_regia.trim()) { cosa.push("regia"); clip = clip || !!s.video_url; frame = !!s.start_image_url; }
    if (m.emozione && emozioniValide.includes(m.emozione) && m.emozione !== undefined) { cosa.push(`emozione ${m.emozione}`); clip = clip || !!s.video_url; frame = frame || !!s.start_image_url; }
    if (!cosa.length) { scartate.push({ scena_id: m.scena_id, perche: "Non cambia niente di quello che c'è." }); continue; }
    viste.add(m.scena_id);
    const parti = [frame ? costi.immagine : 0, clip ? costi.clip(s) : 0];
    const euroRifare = parti.some((p) => p == null) ? null : tondo2((parti[0] ?? 0) + (parti[1] ?? 0));
    effetti.push({ scena_id: s.id, n: i + 1, cosa, clipDaRifare: clip, frameDaRifare: frame, euroRifare });
  }
  const senza = effetti.some((e) => e.euroRifare == null);
  return {
    effetti, scartate, scene: effetti.length,
    euroRifare: senza ? null : tondo2(effetti.reduce((a, e) => a + (e.euroRifare ?? 0), 0)),
    costoTesto: 0,
  };
}

/** La frase con cui la chat apre: prima quali scene cambiano, poi quanto costa. */
export function riassuntoPiano(p: PianoChat, euro: (n: number | null) => string): string {
  if (!p.scene) return "Niente da cambiare: nessuna scena viene toccata.";
  const elenco = p.effetti.map((e) => `scena ${e.n} (${e.cosa.join(", ")})`).join("; ");
  const costo = p.euroRifare == null ? "il costo di rifare le clip non è calcolabile" : p.euroRifare === 0 ? "non c'è niente da rifare a pagamento" : `rifare le clip che diventano vecchie costa circa ${euro(p.euroRifare)}`;
  return `Cambiano ${p.scene} ${p.scene === 1 ? "scena" : "scene"}: ${elenco}. Il testo è gratis; ${costo}. Non spendo niente finché non confermi.`;
}

// ── Le azioni su una clip, come le mostra la scheda ─────────────────────────

export type AzioneClip = { id: "dividi" | "broll" | "sfondo" | "azione" | "corta" | "lunga"; etichetta: string; motivo: string | null };

/** Sei azioni su UNA clip; quella che non si può fare dice perché. Nessuna spende. */
export function azioniClip(s: Pick<ScenaUI, "speech" | "duration_s" | "status">, o: { ripresa: boolean; vecchia: boolean }): AzioneClip[] {
  const fissa = o.ripresa ? "La ripresa unica ha due parti fisse." : null;
  const occupata = s.status === "generating" ? "Sta già lavorando: aspetta che finisca." : null;
  const base = o.vecchia ? "Ad fatta prima di wizzad: qui si guarda e si scarica, non si rifà." : occupata;
  const d = Number(s.duration_s) || 8;
  return [
    { id: "dividi", etichetta: "Dividi in due", motivo: base ?? fissa ?? ("errore" in pianoDivisione(s) ? "La battuta è troppo corta per farne due." : null) },
    { id: "broll", etichetta: "Aggiungi un B-roll", motivo: base },
    { id: "sfondo", etichetta: "Cambia sfondo", motivo: base },
    { id: "azione", etichetta: "Cambia cosa succede", motivo: base },
    { id: "corta", etichetta: "Più corta", motivo: base ?? fissa ?? (d <= DURATA_MIN ? `Meno di ${DURATA_MIN} secondi non è una scena.` : null) },
    { id: "lunga", etichetta: "Più lunga", motivo: base ?? fissa ?? (d >= DURATA_MAX ? `Più di ${DURATA_MAX} secondi una clip sola non regge.` : null) },
  ];
}

/** L'istruzione per il regista quando si cambia lo sfondo o l'azione. */
export function istruzioneRegia(tipo: "sfondo" | "azione", testo: string): string {
  const t = testo.trim();
  return tipo === "sfondo"
    ? `Cambia SOLO lo sfondo e il luogo: ora la scena si svolge in «${t}». Persona, azione, inquadratura e luce restano quelli di prima.`
    : `Cambia SOLO cosa succede nella scena: ${t}. Luogo, persona, inquadratura e luce restano quelli di prima.`;
}
