// La rete del motore da riga di comando (tappa 1).
//
// Il codice dell'app parla col mondo solo dal fetch globale: database locale,
// Claude, Kie, ElevenLabs, travaso dei file. Qui quel fetch si sostituisce
// PRIMA di caricare l'app, e decide chi passa.
//
// - «finto»: passa solo il loopback (il Supabase locale). Kie, ElevenLabs e
//   Claude rispondono da qui, con file fatti in casa (media.ts) e un Claude
//   finto (claude-finto.ts). Qualunque altra chiamata si ferma con un errore:
//   una chiamata non prevista deve vedersi, non passare.
// - «vero»: passano solo le chiamate che il motore fa davvero ai tre fornitori,
//   con un tetto alle generazioni Kie per comando. Gli URL del Supabase locale
//   dentro una richiesta a Kie (da fuori non si raggiungono) si caricano prima
//   su Kie, con la stessa autorizzazione che la richiesta porta già.
//
// Nel registro (rete.jsonl) vanno metodo, host, percorso, esito e durata:
// mai un'intestazione, mai un corpo.

import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { rispostaClaudeFinta } from "./claude-finto";
import { allineamentoFinto, durata, immagineFinta, lipsyncFinto, videoAllungatoFinto, videoMutoFinto, videoNativoFinto, videoParlanteFinto, voceCambiataFinta, voceFinta, voceFintaWav } from "./media";

export type ModoRete = "finto" | "vero";

export type OpzioniRete = {
  modo: ModoRete;
  /** dove vanno registro, file finti e cache dei caricamenti */
  cartella: string;
  /** quante generazioni Kie può avviare questo comando, al massimo */
  maxTask: number;
};

export type Rete = {
  /** le generazioni Kie avviate da questo processo */
  taskAvviati: () => number;
  /**
   * Da adesso, al massimo altre `n` generazioni, mai oltre il tetto del
   * comando. Ogni passo lo chiama col numero di task del suo piano appena lo
   * conosce: un giro ripetuto per sbaglio si ferma prima di spendere di nuovo,
   * e in «tutto» ogni passo ha il suo tetto invece di ereditare quello del
   * passo prima. Restituisce quante generazioni restano davvero: se sono meno
   * di `n`, il chiamante si ferma prima di cominciare.
   */
  consentiAltri: (n: number) => number;
  registro: string;
};

const HOST_FINTO = "finto.motore.invalid";
const KIE = "api.kie.ai";
const KIE_CARICA = "https://kieai.redpandaai.co/api/file-stream-upload";
const ELEVEN = "api.elevenlabs.io";
const ANTHROPIC = "api.anthropic.com";
/** Kie tiene i file caricati tre giorni: se ne riusa uno solo se ha meno di venti ore. */
const CACHE_MS = 20 * 3600_000;

/**
 * I crediti che i task finti dichiarano di aver speso. Immagine e parlante
 * seguono il listino Kie verificato il 04/12/2026 (nano-banana-2 a 1K: 8
 * crediti; al secondo di voce InfiniTalk 3 a 480p e 12 a 720p, Kling Avatar
 * 10,1 lo standard e 20,2 il pro, OmniHuman 2.0 14), così il conto della prova
 * finta anticipa quello vero, motore per motore. Video muto e lip-sync sono
 * indicativi: la Persona che parla non li usa.
 */
const CREDITI_FINTI = { immagine: 8, videoAlSecondo: 20, lipsync: 80 } as const;
const PARLANTE_FINTO_AL_SECONDO: Record<string, number | Record<string, number>> = {
  "infinitalk/from-audio": { "480p": 3, "720p": 12 },
  "kling/ai-avatar-standard": 10.1,
  "kling/ai-avatar-pro": 20.2,
  "omnihuman-2-0": 14,
};

/** I crediti al secondo di una presa parlata finta: un motore fuori listino costa come InfiniTalk a 720p. */
function parlanteAlSecondo(modello: string, risoluzione: string): number {
  const v = PARLANTE_FINTO_AL_SECONDO[modello];
  if (typeof v === "number") return v;
  return v?.[risoluzione || "720p"] ?? 12;
}
/**
 * Gemini Omni 1.2 Flash: crediti al secondo per risoluzione. Verificati 1080p
 * (10, listino Kie del 04/12/2026) e 720p (9: un task vero da 15 s è costato
 * 135 crediti). Nel finto le altre risoluzioni costano come il 1080p.
 */
const OMNI_FINTO_AL_SECONDO: Record<string, number> = { "720p": 9, "1080p": 10 };
const costoOmni = (risoluzione: string) => OMNI_FINTO_AL_SECONDO[risoluzione] ?? OMNI_FINTO_AL_SECONDO["1080p"];
/** Omni Extend: allunga una clip Omni già generata, partendo dal suo task. */
const OMNI_ESTENSIONE = "google/gemini-omni-flash-1-2-extend";
const CAMPI_ESTENSIONE = new Set(["task_id", "prompt", "duration", "image_urls"]);
/** La battuta scritta nel prompt: Omni la recita con la sua voce. */
const RE_BATTUTA = /Dialogue \/ audio script: "(.*)"\.\s*$/m;
/** Le voci preimpostate di Gemini Omni (documentazione Kie di gemini-omni-audio). */
const VOCI_OMNI = new Set([
  "achernar", "aoede", "autonoe", "callirrhoe", "despina", "erinome", "gacrux", "kore", "laomedeia", "leda", "sulafat", "vindemiatrix", "zephyr",
  "achird", "algenib", "algieba", "alnilam", "charon", "enceladus", "fenrir", "iapetus", "orus", "puck", "rasalgethi", "sadachbia",
  "sadaltager", "schedar", "umbriel", "zubenelgenubi", "pulcherrima",
]);
/** I campi dell'input di Gemini Omni 1.2 Flash: un altro campo farebbe rifiutare il task. */
const CAMPI_OMNI = new Set(["prompt", "duration", "aspect_ratio", "resolution", "seeds", "image_urls", "character_ids", "first_frame_url", "last_frame_url", "video_list"]);
/** Gemini TTS (solo voce, WAV): i due modelli di Kie e i loro campi (docs.kie.ai, 05/12/2026). */
const MODELLI_TTS = new Set(["google/gemini-3-8-flash-tts", "google/gemini-3-8-flash-lite-tts"]);
const CAMPI_TTS = new Set(["temperature", "speakers", "filler_words", "dialogue_turns"]);
/** Crediti finti al secondo di audio: 1260 crediti per milione di token, circa 32 token al secondo. */
const TTS_FINTO_AL_SECONDO = 0.0403;
/** Le 30 voci che Omni e Gemini TTS hanno in comune, come le scrive il TTS. */
const VOCI_TTS = new Set([...VOCI_OMNI].map((v) => v[0].toUpperCase() + v.slice(1)));
const OMNI_VOCE = "/api/v1/omni/audio/create";
const OMNI_PERSONAGGIO = "/api/v1/omni/character/create";

/**
 * Cosa non va in un task Gemini Omni (modo A: testo, riferimenti, personaggi),
 * secondo la documentazione di Kie. Il finto rifiuta quello che rifiuterebbe il
 * vero: un campo sbagliato si vede a costo zero, non al primo task pagato.
 */
function difettoOmni(input: Record<string, unknown>, personaggioNoto: (id: string) => boolean): string | null {
  const estranei = Object.keys(input).filter((k) => !CAMPI_OMNI.has(k));
  if (estranei.length) return `campi che Gemini Omni non conosce: ${estranei.join(", ")}`;
  const d = input.duration;
  if (typeof d !== "number" || !Number.isInteger(d) || d < 3 || d > 15) return "duration: un intero fra 3 e 15";
  if (input.first_frame_url != null && (input.image_urls != null || input.character_ids != null)) {
    return "first_frame_url non va insieme a image_urls o character_ids";
  }
  const imm = input.image_urls;
  if (imm != null && (!Array.isArray(imm) || imm.length > 6 || imm.some((x) => typeof x !== "string"))) return "image_urls: una lista di al massimo 6 indirizzi";
  const pers = input.character_ids;
  if (pers != null) {
    if (!Array.isArray(pers) || pers.length > 2 || pers.some((x) => typeof x !== "string")) return "character_ids: una lista di al massimo 2 id";
    const ignoto = (pers as string[]).find((x) => !personaggioNoto(x));
    if (ignoto) return `character_ids: personaggio sconosciuto (${ignoto})`;
  }
  if (input.aspect_ratio != null && !["16:9", "9:16", "auto"].includes(String(input.aspect_ratio))) return "aspect_ratio: 16:9, 9:16 o auto";
  if (input.resolution != null && !["360p", "720p", "1080p", "4k"].includes(String(input.resolution))) return "resolution: 360p, 720p, 1080p o 4k";
  const p = typeof input.prompt === "string" ? input.prompt : "";
  if (p.length < 1 || p.length > 20000) return "prompt: da 1 a 20000 caratteri";
  return null;
}

/**
 * Cosa non va in un task Omni Extend, secondo la documentazione di Kie: si parte
 * da un task Omni riuscito di al massimo 15 s a 360p o 720p e si chiedono da 3
 * a 10 secondi nuovi.
 */
function difettoEstensione(input: Record<string, unknown>, sorgente: TaskFinto | undefined): string | null {
  const estranei = Object.keys(input).filter((k) => !CAMPI_ESTENSIONE.has(k));
  if (estranei.length) return `campi che Omni Extend non conosce: ${estranei.join(", ")}`;
  if (!sorgente) return "task_id: task sconosciuto";
  if (!/gemini-omni/i.test(sorgente.modello) || sorgente.secondi == null) return "task_id: non è una clip di Gemini Omni";
  if (sorgente.secondi > 15) return `task_id: la clip di partenza dura ${sorgente.secondi} s, al massimo 15`;
  if (sorgente.risoluzione !== "360p" && sorgente.risoluzione !== "720p") return "task_id: si allunga solo una clip a 360p o 720p";
  const d = input.duration;
  if (typeof d !== "number" || !Number.isInteger(d) || d < 3 || d > 10) return "duration: un intero fra 3 e 10";
  const imm = input.image_urls;
  if (imm != null && (!Array.isArray(imm) || imm.length > 3 || imm.some((x) => typeof x !== "string"))) return "image_urls: una lista di al massimo 3 indirizzi";
  const p = typeof input.prompt === "string" ? input.prompt : "";
  if (p.length < 1 || p.length > 20000) return "prompt: da 1 a 20000 caratteri";
  return null;
}

/** Cosa non va in un task Gemini TTS: il finto rifiuta quello che il vero rifiuterebbe. */
function difettoTts(input: Record<string, unknown>): string | null {
  const estranei = Object.keys(input).filter((k) => !CAMPI_TTS.has(k));
  if (estranei.length) return `campi che Gemini TTS non conosce: ${estranei.join(", ")}`;
  const t = input.temperature;
  if (t != null && (typeof t !== "number" || t < 0 || t > 2)) return "temperature: da 0 a 2";
  const parlanti = input.speakers;
  if (!Array.isArray(parlanti) || parlanti.length < 1) return "speakers: almeno un parlante";
  const ids = new Set<string>();
  for (const p of parlanti as Record<string, unknown>[]) {
    const id = String(p?.speaker_id ?? "");
    if (!/^Speaker \d+$/.test(id)) return `speaker_id: «Speaker N», non «${id}»`;
    // facoltativa per il vero (parlerebbe la voce di default): qui il motore la manda sempre
    if (!VOCI_TTS.has(String(p?.voice_name ?? ""))) return `voice_name mancante o sconosciuta: ${String(p?.voice_name)}`;
    ids.add(id);
  }
  const turni = input.dialogue_turns;
  if (!Array.isArray(turni) || turni.length < 1) return "dialogue_turns: almeno una battuta";
  for (const d of turni as Record<string, unknown>[]) {
    if (!ids.has(String(d?.speaker_id ?? ""))) return "dialogue_turns: speaker_id non dichiarato in speakers";
    if (typeof d?.text !== "string" || !d.text.trim() || d.text.length > 10000) return "dialogue_turns: text da 1 a 10000 caratteri";
  }
  return null;
}

/** Il saldo finto di partenza: scende coi crediti dei task finti. */
const SALDO_FINTO = 10000;

const TIPO_DA_ESTENSIONE: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  mp4: "video/mp4", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
};
const ESTENSIONE_DA_TIPO: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4",
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mp4": "m4a",
};

const VOCE_FINTA = {
  voice_id: "finta-voce-it",
  name: "Voce finta (italiano)",
  category: "premade",
  labels: { language: "it", accent: "italiano", use_case: "prova" },
  preview_url: null,
};

/** Una chiamata che la rete non lascia passare. */
class Bloccata extends Error {}

type Esito = { r: Response; nota?: string };
type TaskFinto = { modello: string; tipo: string; file: string; crediti: number; creato: string; ms: number; risoluzione?: string; secondi?: number };
type Caricato = { url: string; t: string };
type VoceOmniFinta = { preset: string; nome: string; t: string };
type PersonaggioOmniFinto = { descrizione: string; immagini: string[]; voci: string[]; t: string };

// ── piccoli attrezzi ─────────────────────────────────────────────────────────

function urlDi(input: RequestInfo | URL): URL {
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return input;
  return new URL(input.url);
}

function metodoDi(input: RequestInfo | URL, init?: RequestInit): string {
  return String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
}

function loopback(u: URL): boolean {
  return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname);
}

async function testoCorpo(input: RequestInfo | URL, init?: RequestInit): Promise<string> {
  const b = init?.body;
  if (typeof b === "string") return b;
  if (b instanceof ArrayBuffer) return Buffer.from(b).toString("utf8");
  if (ArrayBuffer.isView(b)) return Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString("utf8");
  if (b == null) return input instanceof Request ? await input.clone().text() : "";
  throw new Bloccata("corpo della richiesta in una forma non prevista");
}

function intestazioni(input: RequestInfo | URL, init?: RequestInit): Headers {
  return new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
}

function inArrayBuffer(b: Buffer): ArrayBuffer {
  const out = new ArrayBuffer(b.byteLength);
  new Uint8Array(out).set(b);
  return out;
}

function json(status: number, dato: unknown): Response {
  return new Response(JSON.stringify(dato), { status, headers: { "content-type": "application/json" } });
}

function binario(b: Buffer, tipo: string): Response {
  return new Response(inArrayBuffer(b), { status: 200, headers: { "content-type": tipo, "content-length": String(b.byteLength) } });
}

function impronta(b: Buffer | string): string {
  return createHash("sha256").update(b).digest("hex");
}

function eUrl(s: string): boolean {
  return /^https?:\/\/\S+$/i.test(s);
}

/** Gli URL dentro l'input di un task, in ordine (array e oggetti compresi). */
function urlNellInput(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") { if (eUrl(v)) out.push(v); }
  else if (Array.isArray(v)) v.forEach((x) => urlNellInput(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => urlNellInput(x, out));
  return out;
}

/** Lo stesso input, con ogni URL passato da `f`. */
async function sostituisciUrl(v: unknown, f: (u: string) => Promise<string>): Promise<unknown> {
  if (typeof v === "string") return eUrl(v) ? await f(v) : v;
  if (Array.isArray(v)) {
    const out: unknown[] = [];
    for (const x of v) out.push(await sostituisciUrl(x, f));
    return out;
  }
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = await sostituisciUrl(x, f);
    return out;
  }
  return v;
}

/** Un piccolo archivio chiave → valore su file, con le scritture in fila. */
class Archivio<T> {
  private dati: Record<string, T> = {};
  private coda: Promise<void> = Promise.resolve();
  constructor(private file: string) {}
  async carica(): Promise<void> {
    try { this.dati = JSON.parse(await readFile(this.file, "utf8")) as Record<string, T>; } catch { this.dati = {}; }
  }
  leggi(k: string): T | undefined { return this.dati[k]; }
  valori(): T[] { return Object.values(this.dati); }
  scrivi(k: string, v: T): Promise<void> {
    this.dati[k] = v;
    const testo = JSON.stringify(this.dati, null, 2);
    this.coda = this.coda.then(() => writeFile(this.file, testo));
    return this.coda;
  }
}

let installata = false;

/**
 * Sostituisce il fetch globale. Va chiamata prima di importare il codice
 * dell'app, perché qualche libreria si tiene il fetch che trova all'avvio.
 */
export async function installaRete(o: OpzioniRete): Promise<Rete> {
  if (installata) throw new Error("rete già installata");
  if (!Number.isInteger(o.maxTask) || o.maxTask < 0) throw new Error("maxTask non valido");
  installata = true;

  const cartella = path.resolve(o.cartella);
  const finti = path.join(cartella, "finti");
  for (const d of [cartella, finti, path.join(finti, "uscite"), path.join(finti, "voci"), path.join(finti, "caricati")]) {
    await mkdir(d, { recursive: true });
  }
  const fileRegistro = path.join(cartella, "rete.jsonl");
  const tasks = new Archivio<TaskFinto>(path.join(finti, "task.json"));
  const caricati = new Archivio<Caricato>(path.join(cartella, "caricati.json"));
  // Voci e personaggi Omni finti: su file, perché «personaggio» e «clip» sono
  // due comandi, cioè due processi.
  const vociOmni = new Archivio<VoceOmniFinta>(path.join(finti, "voci-omni.json"));
  const personaggiOmni = new Archivio<PersonaggioOmniFinto>(path.join(finti, "personaggi-omni.json"));
  await tasks.carica();
  await caricati.carica();
  await vociOmni.carica();
  await personaggiOmni.carica();

  const originale = globalThis.fetch.bind(globalThis);
  const visti = new Set<string>();
  let avviati = 0;
  let tetto = o.maxTask;
  let progressivo = 0;

  const registra = (r: { metodo: string; host: string; percorso: string; esito: number | string; ms: number; nota?: string }) =>
    appendFile(fileRegistro, JSON.stringify({ t: new Date().toISOString(), modo: o.modo, ...r }) + "\n");

  const nuovoId = (radice: string) => `${radice}${Date.now().toString(16)}${(++progressivo).toString(16).padStart(3, "0")}`;

  /** Un file del Supabase locale, letto dal loopback. */
  async function scaricaLocale(url: string): Promise<{ b: Buffer; tipo: string; est: string }> {
    const r = await originale(url);
    if (!r.ok) throw new Error(`file locale non leggibile (HTTP ${r.status})`);
    const b = Buffer.from(await r.arrayBuffer());
    const tipo = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const daNome = path.extname(new URL(url).pathname).slice(1).toLowerCase();
    const est = ESTENSIONE_DA_TIPO[tipo] ?? (daNome || "bin");
    return { b, tipo: tipo || TIPO_DA_ESTENSIONE[est] || "application/octet-stream", est };
  }

  /** Il percorso su disco di un URL finto, sempre dentro la cartella dei finti. */
  function fileFinto(url: string): string {
    const u = new URL(url);
    if (u.hostname !== HOST_FINTO) throw new Bloccata(`nella prova a costo zero un task può usare solo file locali (trovato ${u.hostname})`);
    const abs = path.resolve(finti, decodeURIComponent(u.pathname).replace(/^\/+/, ""));
    if (!abs.startsWith(finti + path.sep)) throw new Bloccata("percorso fuori dalla cartella dei finti");
    return abs;
  }

  /** Carica un file locale perché il fornitore lo raggiunga: su Kie nel modo vero, nella cartella dei finti nel finto. */
  async function caricaPerKie(url: string, autorizzazione: string): Promise<string> {
    const u = new URL(url);
    if (!loopback(u)) {
      if (o.modo === "finto" && u.hostname !== HOST_FINTO) throw new Bloccata(`URL esterno dentro un task finto (${u.hostname})`);
      return url;
    }
    const { b, tipo, est } = await scaricaLocale(url);
    const chiave = impronta(b);
    const nome = `${chiave.slice(0, 24)}.${est}`;
    if (o.modo === "finto") {
      await writeFile(path.join(finti, "caricati", nome), b);
      await registra({ metodo: "POST", host: "kieai.redpandaai.co", percorso: "/api/file-stream-upload", esito: "finto", ms: 0, nota: "caricamento finto per Kie" });
      return `https://${HOST_FINTO}/caricati/${nome}`;
    }
    const gia = caricati.leggi(chiave);
    if (gia && Date.now() - Date.parse(gia.t) < CACHE_MS) return gia.url;
    const modulo = new FormData();
    modulo.append("file", new Blob([inArrayBuffer(b)], { type: tipo }), nome);
    modulo.append("uploadPath", "wizzad-tappa1");
    modulo.append("fileName", nome);
    const t0 = Date.now();
    const r = await originale(KIE_CARICA, { method: "POST", headers: { authorization: autorizzazione }, body: modulo });
    const j = (await r.json().catch(() => null)) as { success?: boolean; code?: number; data?: { downloadUrl?: unknown } } | null;
    await registra({ metodo: "POST", host: "kieai.redpandaai.co", percorso: "/api/file-stream-upload", esito: r.status, ms: Date.now() - t0, nota: "caricamento per Kie" });
    const dl = typeof j?.data?.downloadUrl === "string" ? j.data.downloadUrl : "";
    if (!r.ok || !j?.success || !eUrl(dl)) throw new Error(`caricamento su Kie non riuscito (HTTP ${r.status}, code ${j?.code ?? "?"})`);
    await caricati.scrivi(chiave, { url: dl, t: new Date().toISOString() });
    return dl;
  }

  // ── il modo finto ──────────────────────────────────────────────────────────

  async function taskFinto(corpo: string): Promise<Esito> {
    const c = JSON.parse(corpo) as { model?: unknown; input?: unknown };
    const modello = String(c.model ?? "");
    const input = (await sostituisciUrl(c.input ?? {}, (u) => caricaPerKie(u, ""))) as Record<string, unknown>;
    const s = (k: string) => (typeof input[k] === "string" ? String(input[k]) : "");
    // Il tipo di task si legge dai file che porta, non dai nomi dei campi:
    // ogni motore li chiama a modo suo (image_url, image, input_urls…).
    const file = urlNellInput(input).map(fileFinto);
    const immagini = file.filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
    const audio = file.filter((f) => /\.(mp3|wav|m4a)$/i.test(f));
    const video = file.filter((f) => /\.mp4$/i.test(f));
    const prompt = s("prompt");
    const id = nuovoId("finto");
    const t0 = Date.now();
    let tipo: string;
    let rel: string;
    let crediti: number;
    /** Solo per i task Omni: servono a chi li allunga. */
    let omni: { risoluzione: string; secondi: number } | undefined;
    if (modello === OMNI_ESTENSIONE) {
      const sorgente = tasks.leggi(s("task_id"));
      const difetto = difettoEstensione(input, sorgente);
      if (difetto || !sorgente) return { r: json(200, { code: 422, msg: difetto, data: null }), nota: `${modello} · rifiutato: ${difetto}` };
      tipo = "estensione";
      rel = `uscite/${id}.mp4`;
      const nuovi = Number(input.duration);
      const battuta = RE_BATTUTA.exec(prompt)?.[1] ?? "";
      let voce: string | null = null;
      if (battuta) {
        voce = path.join(finti, "voci", `${id}.mp3`);
        await voceFinta(voce, battuta);
      }
      await videoAllungatoFinto(path.join(finti, rel), path.join(finti, sorgente.file), voce, nuovi);
      omni = { risoluzione: sorgente.risoluzione!, secondi: sorgente.secondi! + nuovi };
      // come il vero: si pagano solo i secondi nuovi
      crediti = nuovi * costoOmni(omni.risoluzione);
    } else if (MODELLI_TTS.has(modello)) {
      const difetto = difettoTts(input);
      if (difetto) return { r: json(200, { code: 422, msg: difetto, data: null }), nota: `${modello} · rifiutato: ${difetto}` };
      tipo = "voce";
      rel = `uscite/${id}.wav`;
      const testo = (input.dialogue_turns as { text: string }[]).map((d) => d.text).join(" ");
      const v = await voceFintaWav(path.join(finti, rel), testo);
      crediti = Math.ceil(v.secondi * TTS_FINTO_AL_SECONDO * 100) / 100;
    } else if (/gemini-omni/i.test(modello)) {
      // Gemini Omni: la voce la fa il motore (audio nativo) dalla battuta
      // scritta nel prompt. Il finto la legge da lì, e rifiuta quello che il
      // vero rifiuterebbe.
      const difetto = difettoOmni(input, (x) => personaggiOmni.leggi(x) != null);
      if (difetto) return { r: json(200, { code: 422, msg: difetto, data: null }), nota: `${modello} · rifiutato: ${difetto}` };
      tipo = "nativo";
      rel = `uscite/${id}.mp4`;
      const sec = Number(input.duration);
      const battuta = RE_BATTUTA.exec(prompt)?.[1] ?? "";
      if (battuta) {
        const voce = path.join(finti, "voci", `${id}.mp3`);
        await voceFinta(voce, battuta);
        await videoNativoFinto(path.join(finti, rel), immagini[0] ?? null, voce, sec);
      } else {
        await videoMutoFinto(path.join(finti, rel), immagini[0] ?? null, sec);
      }
      omni = { risoluzione: s("resolution") || "720p", secondi: sec };
      crediti = sec * costoOmni(omni.risoluzione);
    } else if (immagini.length && audio.length) {
      tipo = "parlante";
      rel = `uscite/${id}.mp4`;
      await videoParlanteFinto(path.join(finti, rel), immagini[0], audio[0]);
      crediti = Math.ceil(Math.ceil(await durata(path.join(finti, rel))) * parlanteAlSecondo(modello, s("resolution")));
    } else if (video.length && audio.length) {
      tipo = "lipsync";
      rel = `uscite/${id}.mp4`;
      await lipsyncFinto(path.join(finti, rel), video[0], audio[0]);
      crediti = CREDITI_FINTI.lipsync;
    } else if (/video|veo|sora|wan\/|hailuo|grok|kling|seedance/i.test(modello) || "duration" in input) {
      tipo = "video";
      rel = `uscite/${id}.mp4`;
      const sec = Math.max(1, Math.round(Number(input.duration) || 5));
      await videoMutoFinto(path.join(finti, rel), immagini[0] ?? null, sec);
      crediti = sec * CREDITI_FINTI.videoAlSecondo;
    } else {
      tipo = "immagine";
      rel = `uscite/${id}.png`;
      await immagineFinta(path.join(finti, rel), `${modello} · ${prompt.slice(0, 160)}`, immagini[0] ?? null);
      crediti = CREDITI_FINTI.immagine;
    }
    await tasks.scrivi(id, { modello, tipo, file: rel, crediti, creato: new Date(t0).toISOString(), ms: Date.now() - t0, ...omni });
    return { r: json(200, { code: 200, msg: "success", data: { taskId: id } }), nota: `${modello} · ${tipo}` };
  }

  function statoFinto(u: URL): Esito {
    const id = u.searchParams.get("taskId") ?? "";
    const t = tasks.leggi(id);
    if (!t) return { r: json(200, { code: 422, msg: `recordInfo finto: task sconosciuto (${id})`, data: null }) };
    const creato = Date.parse(t.creato);
    return {
      r: json(200, {
        code: 200,
        msg: "success",
        data: {
          taskId: id, model: t.modello, state: "success",
          resultJson: JSON.stringify({ resultUrls: [`https://${HOST_FINTO}/${t.file}`] }),
          failCode: null, failMsg: null, costTime: t.ms, createTime: creato, completeTime: creato + t.ms,
          creditsConsumed: t.crediti,
        },
      }),
    };
  }

  /** La voce Omni finta: un preset valido e un nome, come vuole il vero. Gratis: non conta nel tetto. */
  async function voceOmniFinta(corpo: string): Promise<Esito> {
    const c = JSON.parse(corpo) as Record<string, unknown>;
    const no = (msg: string): Esito => ({ r: json(200, { code: 422, msg, data: null }), nota: `voce Omni finta rifiutata: ${msg}` });
    const preset = String(c.audio_id ?? "");
    const nome = typeof c.name === "string" ? c.name.trim() : "";
    if (!VOCI_OMNI.has(preset)) return no(`audio_id: preset sconosciuto (${preset || "vuoto"})`);
    if (!nome || nome.length > 210) return no("name: da 1 a 210 caratteri");
    if (c.voice_description != null && (typeof c.voice_description !== "string" || c.voice_description.length > 20000)) return no("voice_description: al massimo 20000 caratteri");
    if (c.example_dialogue != null && (typeof c.example_dialogue !== "string" || c.example_dialogue.length > 120)) return no("example_dialogue: al massimo 120 caratteri");
    const id = nuovoId("finta-voce-omni-");
    await vociOmni.scrivi(id, { preset, nome, t: new Date().toISOString() });
    return { r: json(200, { code: 200, msg: "success", data: { audioId: id } }), nota: `voce Omni finta · ${preset}` };
  }

  /** Il personaggio Omni finto: descrizione, uno o due ritratti locali, voci già create. Gratis: non conta nel tetto. */
  async function personaggioOmniFinto(corpo: string): Promise<Esito> {
    const c = JSON.parse(corpo) as Record<string, unknown>;
    const no = (msg: string): Esito => ({ r: json(200, { code: 422, msg, data: null }), nota: `personaggio Omni finto rifiutato: ${msg}` });
    const descrizione = typeof c.descriptions === "string" ? c.descriptions.trim() : "";
    if (!descrizione) return no("descriptions: obbligatoria");
    const imm = c.image_urls;
    if (!Array.isArray(imm) || imm.length < 1 || imm.length > 2 || imm.some((x) => typeof x !== "string")) return no("image_urls: da 1 a 2 indirizzi");
    const immagini = (await sostituisciUrl(imm, (x) => caricaPerKie(x, ""))) as string[];
    for (const x of immagini) fileFinto(x);
    const voci = c.audio_ids ?? [];
    if (!Array.isArray(voci) || voci.some((x) => typeof x !== "string" || vociOmni.leggi(x) == null)) return no("audio_ids: solo voci create con gemini-omni-audio");
    const id = nuovoId("finto-personaggio-");
    await personaggiOmni.scrivi(id, { descrizione: descrizione.slice(0, 300), immagini, voci: voci as string[], t: new Date().toISOString() });
    return { r: json(200, { code: 200, msg: "success", data: { characterId: id } }), nota: "personaggio Omni finto" };
  }

  async function finto(u: URL, metodo: string, input: RequestInfo | URL, init?: RequestInit): Promise<Esito> {
    const h = u.hostname;
    if (h === HOST_FINTO && metodo === "GET") {
      const abs = fileFinto(u.href);
      const b = await readFile(abs).catch(() => null);
      if (!b) return { r: new Response("non trovato", { status: 404 }) };
      return { r: binario(b, TIPO_DA_ESTENSIONE[path.extname(abs).slice(1).toLowerCase()] ?? "application/octet-stream") };
    }
    if (h === KIE && metodo === "POST" && u.pathname === "/api/v1/jobs/createTask") {
      if (avviati >= tetto) throw new Bloccata(`tetto di ${tetto} generazioni per questo comando`);
      avviati += 1;
      return taskFinto(await testoCorpo(input, init));
    }
    if (h === KIE && metodo === "POST" && u.pathname === OMNI_VOCE) return voceOmniFinta(await testoCorpo(input, init));
    if (h === KIE && metodo === "POST" && u.pathname === OMNI_PERSONAGGIO) return personaggioOmniFinto(await testoCorpo(input, init));
    if (h === KIE && metodo === "GET" && u.pathname === "/api/v1/jobs/recordInfo") return statoFinto(u);
    if (h === KIE && metodo === "GET" && u.pathname === "/api/v1/chat/credit") {
      // Il saldo finto scende coi crediti finti dei task: così la differenza
      // prima/dopo del conto torna con quello che i task dicono di aver speso.
      const spesi = tasks.valori().reduce((t, x) => t + x.crediti, 0);
      return { r: json(200, { code: 200, msg: "success", data: SALDO_FINTO - spesi }), nota: "saldo finto" };
    }
    if (h === ELEVEN && metodo === "GET" && u.pathname === "/v1/voices") return { r: json(200, { voices: [VOCE_FINTA] }) };
    const tts = /^\/v1\/text-to-speech\/([^/]+)(\/with-timestamps)?$/.exec(u.pathname);
    if (h === ELEVEN && metodo === "POST" && tts) {
      const c = JSON.parse(await testoCorpo(input, init)) as { text?: unknown };
      const testo = String(c.text ?? "");
      const rel = `voci/${nuovoId("voce")}.mp3`;
      const { secondi, sintetica } = await voceFinta(path.join(finti, rel), testo);
      const audio = await readFile(path.join(finti, rel));
      const nota = sintetica ? "voce di sistema" : "silenzio (la voce di sistema non è partita)";
      if (tts[2]) {
        const al = allineamentoFinto(testo, secondi);
        return { r: json(200, { audio_base64: audio.toString("base64"), alignment: al, normalized_alignment: al }), nota };
      }
      return { r: binario(audio, "audio/mpeg"), nota };
    }
    if (h === ELEVEN && metodo === "POST" && /^\/v1\/speech-to-speech\/[^/]+$/.test(u.pathname)) {
      // Cambia voce: il corpo è un modulo con l'audio dentro.
      const audio = init?.body instanceof FormData ? init.body.get("audio") : null;
      if (!(audio instanceof Blob)) throw new Bloccata("cambia voce: nel modulo manca l'audio");
      const ingresso = path.join(finti, `voci/${nuovoId("ingresso")}.mp3`);
      const uscita = path.join(finti, `voci/${nuovoId("cambiata")}.mp3`);
      await mkdir(path.dirname(ingresso), { recursive: true });
      await writeFile(ingresso, Buffer.from(await audio.arrayBuffer()));
      await voceCambiataFinta(ingresso, uscita);
      return { r: binario(await readFile(uscita), "audio/mpeg"), nota: "voce cambiata finta" };
    }
    if (h === ANTHROPIC && metodo === "POST" && u.pathname === "/v1/messages") {
      const corpo = JSON.parse(await testoCorpo(input, init)) as unknown;
      const risposta = rispostaClaudeFinta(corpo);
      const nome = (corpo as { tool_choice?: { name?: unknown } })?.tool_choice?.name;
      return { r: json(risposta.status, risposta.json), nota: `Claude finto · ${typeof nome === "string" ? nome : "?"}` };
    }
    throw new Bloccata(`${metodo} ${h}${u.pathname}: nella prova a costo zero non è prevista`);
  }

  // ── il modo vero ───────────────────────────────────────────────────────────

  async function vero(u: URL, metodo: string, input: RequestInfo | URL, init?: RequestInit): Promise<Esito> {
    const h = u.hostname;
    if (h === KIE && metodo === "POST" && u.pathname === "/api/v1/jobs/createTask") {
      // Il tetto si controlla PRIMA della chiamata: oltre, non si spende.
      if (avviati >= tetto) throw new Bloccata(`tetto di ${tetto} generazioni per questo comando: mi fermo prima di spendere`);
      const hs = intestazioni(input, init);
      const autorizzazione = hs.get("authorization") ?? "";
      if (!autorizzazione) throw new Bloccata("richiesta a Kie senza autorizzazione");
      const c = JSON.parse(await testoCorpo(input, init)) as Record<string, unknown>;
      const nuovoInput = await sostituisciUrl(c.input ?? {}, (x) => caricaPerKie(x, autorizzazione));
      // Nessun richiamo: il motore locale legge lo stato da sé, e un indirizzo
      // di richiamo porterebbe il fornitore fuori da questo computer.
      const { callBackUrl: _richiamo, ...resto } = c;
      hs.delete("content-length");
      avviati += 1;
      const r = await originale(u.href, { method: "POST", headers: hs, body: JSON.stringify({ ...resto, input: nuovoInput }), signal: init?.signal ?? undefined });
      const j = (await r.clone().json().catch(() => null)) as { data?: { taskId?: unknown } } | null;
      const modello = String(c.model ?? "");
      await appendFile(path.join(cartella, "task-veri.jsonl"), JSON.stringify({ t: new Date().toISOString(), taskId: j?.data?.taskId ?? null, modello, http: r.status }) + "\n");
      return { r, nota: modello };
    }
    if (h === KIE && metodo === "POST" && (u.pathname === OMNI_VOCE || u.pathname === OMNI_PERSONAGGIO)) {
      // Voce e personaggio di Gemini Omni: gratis per Kie e senza task, quindi
      // fuori dal tetto delle generazioni (che siano gratis lo verifica il
      // saldo prima e dopo). I ritratti locali si caricano su Kie prima, come
      // in un task.
      const hs = intestazioni(input, init);
      const autorizzazione = hs.get("authorization") ?? "";
      if (!autorizzazione) throw new Bloccata("richiesta a Kie senza autorizzazione");
      const c = JSON.parse(await testoCorpo(input, init)) as Record<string, unknown>;
      const corpo = await sostituisciUrl(c, (x) => caricaPerKie(x, autorizzazione));
      hs.delete("content-length");
      const r = await originale(u.href, { method: "POST", headers: hs, body: JSON.stringify(corpo), signal: init?.signal ?? undefined });
      return { r, nota: u.pathname === OMNI_VOCE ? "voce Omni" : "personaggio Omni" };
    }
    if (h === KIE && metodo === "GET" && u.pathname === "/api/v1/jobs/recordInfo") {
      const r = await originale(input, init);
      const j = (await r.clone().json().catch(() => null)) as { data?: { state?: unknown; resultJson?: unknown } } | null;
      if (j?.data?.state === "success" && typeof j.data.resultJson === "string") {
        try {
          const ris = (JSON.parse(j.data.resultJson) as { resultUrls?: unknown }).resultUrls;
          for (const x of Array.isArray(ris) ? ris : []) {
            visti.add(String(x));
            try { visti.add(new URL(String(x)).href); } catch { /* non è un URL: non si scarica */ }
          }
        } catch { /* resultJson illeggibile: lo dirà il motore */ }
      }
      return { r };
    }
    if (h === KIE && metodo === "GET" && u.pathname === "/api/v1/chat/credit") return { r: await originale(input, init), nota: "saldo" };
    if (h === ELEVEN && metodo === "GET" && u.pathname === "/v1/voices") return { r: await originale(input, init) };
    if (h === ELEVEN && metodo === "POST" && /^\/v1\/text-to-speech\/[^/]+(\/with-timestamps)?$/.test(u.pathname)) return { r: await originale(input, init) };
    if (h === ELEVEN && metodo === "POST" && /^\/v1\/speech-to-speech\/[^/]+$/.test(u.pathname)) {
      // Cambia voce: il corpo è un modulo con l'audio dentro, si passa così
      // com'è. Quanti crediti del piano è costata lo dice la risposta, se lo dice.
      const r = await originale(input, init);
      const crediti = r.headers.get("character-cost");
      return { r, nota: crediti ? `cambia voce · character-cost ${crediti}` : "cambia voce" };
    }
    if (h === ANTHROPIC && metodo === "POST" && u.pathname === "/v1/messages") return { r: await originale(input, init) };
    if (metodo === "GET" && visti.has(u.href)) return { r: await originale(input, init), nota: "risultato di un task" };
    throw new Bloccata(`${metodo} ${h}${u.pathname} non è fra le chiamate previste`);
  }

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const u = urlDi(input);
    if (loopback(u)) return originale(input, init);
    const metodo = metodoDi(input, init);
    const t0 = Date.now();
    try {
      const { r, nota } = o.modo === "finto" ? await finto(u, metodo, input, init) : await vero(u, metodo, input, init);
      await registra({ metodo, host: u.hostname, percorso: u.pathname, esito: r.status, ms: Date.now() - t0, nota });
      return r;
    } catch (e) {
      const bloccata = e instanceof Bloccata;
      await registra({ metodo, host: u.hostname, percorso: u.pathname, esito: bloccata ? "bloccata" : "errore", ms: Date.now() - t0, nota: e instanceof Error ? e.message : String(e) });
      throw bloccata ? new Error(`Rete del motore: ${(e as Error).message}`) : e;
    }
  }) as typeof fetch;

  return {
    taskAvviati: () => avviati,
    consentiAltri: (n: number) => {
      if (!Number.isInteger(n) || n < 0) throw new Error("tetto non valido");
      tetto = Math.min(o.maxTask, avviati + n);
      return Math.max(0, tetto - avviati);
    },
    registro: fileRegistro,
  };
}
