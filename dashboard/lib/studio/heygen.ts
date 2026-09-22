import "server-only";
import { resolveCreds } from "@/lib/integrations";
import { prezzoUnitario } from "@/lib/costi-listino";
import { euroAlMinuto, motorePerSpina, euroVideo, type MotoreHeygen } from "./heygen-costo";
import type { CreaTask, StatoTask } from "./providers";

// HeyGen — il motore che regge un copione intero.
//
// ── Perché un terzo fornitore ─────────────────────────────────────────────
//
// I motori KIE fanno clip da 5-15 secondi partendo da un fotogramma. Una VSL
// da quattro minuti con quelli si costruisce a pezzi: trenta clip, trenta
// lip-sync (di cui 5 su 21 falliscono, misurato), trenta occasioni perché il
// volto derivi — e una deriva si scopre in montaggio, cioè dopo aver pagato
// tutte le clip.
//
// HeyGen fa la cosa opposta e la fa bene: un avatar solo legge un copione
// intero e torna UN file, con la sua voce e il labiale già attaccato. È la
// **spina** di un long form. Tutto il resto — i b-roll che la coprono, i
// silenzi da togliere, i sottotitoli dai tempi veri, il montaggio, il render
// — Jarvis ce l'ha già, e non cambia di una riga.
//
// ── Le regole di questo file ──────────────────────────────────────────────
//
//  - **le credenziali non si prestano.** `resolveCreds("heygen")` legge la
//    chiave del brand e basta: a differenza di KIE e Higgsfield, HeyGen non
//    è nel pool di piattaforma. Prestarla significherebbe far girare gli
//    avatar di un cliente sul conto di un altro, e gli avatar di HeyGen sono
//    persone — spesso persone vere che hanno firmato per quel brand;
//  - **la forma è quella degli altri due**: `CreaTask` e `StatoTask` sono i
//    tipi di `providers.ts`, così la coda, il callback, la prenotazione del
//    budget e la riconciliazione non sanno nemmeno che è cambiato il
//    fornitore;
//  - **niente id inventati.** Gli avatar e le voci si leggono dall'API e si
//    scelgono da una lista: un `avatar_id` scritto a mano non fallisce al
//    build, fallisce al primo job — dopo aver prenotato il budget. È già
//    successo con `google/veo3-fast`.

const BASE = "https://api.heygen.com";
const UPLOAD = "https://upload.heygen.com";

/** Quanto dura al massimo una spina, in secondi.
 *
 *  HeyGen ha un tetto per render che dipende dal piano (5 minuti sui piani
 *  bassi, di più in alto). È una **manopola dichiarata** e non una costante
 *  nel codice: chi ha un piano più alto lo alza dal connettore, e il piano
 *  del long form spezza in più render ai confini dei beat invece di
 *  consegnare un file troncato a metà frase. */
export const LIMITE_SPINA_S = 300;

export async function heygenConfig() {
  const { secrets, config } = await resolveCreds("heygen");
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  const limite = Number(config.limite_s);
  return {
    key,
    avatarId: String(config.avatar_id ?? "").trim(),
    voiceId: String(config.voice_id ?? "").trim(),
    /** Il prezzo scritto a mano nel connettore, se c'è. È un'ECCEZIONE, non
     *  la regola: serve a chi ha una tariffa negoziata. Vuoto significa «usa
     *  il listino», che è la strada normale. */
    euroAlMinutoScritto: Number(config.euro_al_minuto) > 0 ? Number(config.euro_al_minuto) : null,
    limiteS: Number.isFinite(limite) && limite > 0 ? limite : LIMITE_SPINA_S,
  };
}

/**
 * Quanto costa un secondo di spina, davvero.
 *
 * HeyGen fattura **al secondo di video prodotto**, in crediti, e i crediti al
 * secondo dipendono dal **motore**: fra uno studio avatar e un talking photo
 * ci sono 2,6 volte, fra uno studio avatar e Avatar IV ce ne sono sei. Un
 * numero piatto nel connettore era comodo e sbagliato nella direzione che
 * costa: prenotare meno del vero significa un tetto che non ferma niente.
 *
 * Il prezzo del credito viene dal **listino versionato** (`listino_fornitori`,
 * `heygen/credito`), come per KIE. Quando non è dichiarato il costo non si sa,
 * e si restituisce `null` invece di un default — ma la generazione non si
 * ferma per questo: chi chiama decide se prenotare il minimo o dichiarare
 * l'incertezza.
 */
export async function stimaSpina(secondi: number, genere?: "avatar" | "foto"): Promise<{
  euro: number | null; motore: MotoreHeygen; euroMinuto: number | null; fonte: "listino" | "connettore" | "nessuna";
}> {
  const cfg = await heygenConfig();
  const motore = motorePerSpina(genere);

  // Il prezzo scritto a mano vince: chi lo ha messo ha una ragione, ed è la
  // stessa regola del preset — quello che il singolo dichiara batte il
  // generale.
  if (cfg?.euroAlMinutoScritto) {
    const euro = Math.round((Math.ceil(secondi) / 60) * cfg.euroAlMinutoScritto * 100) / 100;
    return { euro, motore, euroMinuto: cfg.euroAlMinutoScritto, fonte: "connettore" };
  }

  const giorno = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Rome" });
  const perCredito = await prezzoUnitario("heygen", "credito", giorno);
  return {
    euro: euroVideo(secondi, motore, perCredito),
    motore,
    euroMinuto: euroAlMinuto(motore, perCredito),
    fonte: perCredito == null ? "nessuna" : "listino",
  };
}

type Risposta<T> = { ok: true; dati: T } | { ok: false; error: string };

async function chiama<T>(
  percorso: string,
  opts: { key: string; metodo?: "GET" | "POST"; corpo?: unknown; base?: string },
): Promise<Risposta<T>> {
  try {
    const res = await fetch(`${opts.base ?? BASE}${percorso}`, {
      method: opts.metodo ?? "GET",
      headers: {
        "X-Api-Key": opts.key,
        ...(opts.corpo ? { "Content-Type": "application/json" } : {}),
      },
      ...(opts.corpo ? { body: JSON.stringify(opts.corpo) } : {}),
    });
    const testo = await res.text();
    let j: unknown;
    try { j = JSON.parse(testo); } catch {
      return { ok: false, error: `HeyGen HTTP ${res.status}: ${testo.slice(0, 160)}` };
    }
    const corpo = j as { error?: unknown; message?: string; data?: T; code?: number };
    // HeyGen mette l'errore in `error` (oggetto o stringa) e risponde 200
    // lo stesso su alcune rotte: un controllo solo sullo stato HTTP direbbe
    // «riuscito» a una richiesta rifiutata.
    if (corpo.error) {
      const e = corpo.error as { message?: string; code?: string } | string;
      const msg = typeof e === "string" ? e : (e.message ?? e.code ?? "errore");
      return { ok: false, error: `HeyGen: ${msg}` };
    }
    if (!res.ok) return { ok: false, error: `HeyGen HTTP ${res.status}: ${(corpo.message ?? testo).slice(0, 160)}` };
    return { ok: true, dati: (corpo.data ?? (j as T)) as T };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ─────────────────────────────────────────────────────────────
// Chi recita e con che voce
// ─────────────────────────────────────────────────────────────

export type AvatarHeygen = {
  id: string;
  nome: string;
  /** `avatar` è un avatar di catalogo o creato, `foto` è un talking photo:
   *  vogliono due campi diversi nella richiesta, e scambiarli fa rifiutare
   *  la generazione. */
  genere: "avatar" | "foto";
  anteprima: string | null;
};

export async function avatarHeygen(): Promise<{ ok: boolean; avatar: AvatarHeygen[]; error?: string }> {
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, avatar: [], error: "HeyGen non configurato" };
  const r = await chiama<{
    avatars?: { avatar_id?: string; avatar_name?: string; preview_image_url?: string }[];
    talking_photos?: { talking_photo_id?: string; talking_photo_name?: string; preview_image_url?: string }[];
  }>("/v2/avatars", { key: cfg.key });
  if (!r.ok) return { ok: false, avatar: [], error: r.error };
  const avatar: AvatarHeygen[] = [
    ...(r.dati.avatars ?? []).map((a) => ({
      id: String(a.avatar_id ?? ""), nome: String(a.avatar_name ?? "senza nome"),
      genere: "avatar" as const, anteprima: a.preview_image_url ?? null,
    })),
    ...(r.dati.talking_photos ?? []).map((a) => ({
      id: String(a.talking_photo_id ?? ""), nome: String(a.talking_photo_name ?? "foto"),
      genere: "foto" as const, anteprima: a.preview_image_url ?? null,
    })),
  ].filter((a) => a.id);
  return { ok: true, avatar };
}

export type VoceHeygen = { id: string; nome: string; lingua: string; anteprima: string | null };

export async function vociHeygen(): Promise<{ ok: boolean; voci: VoceHeygen[]; error?: string }> {
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, voci: [], error: "HeyGen non configurato" };
  const r = await chiama<{ voices?: { voice_id?: string; name?: string; language?: string; preview_audio?: string }[] }>(
    "/v2/voices", { key: cfg.key });
  if (!r.ok) return { ok: false, voci: [], error: r.error };
  const voci = (r.dati.voices ?? [])
    .map((v) => ({
      id: String(v.voice_id ?? ""), nome: String(v.name ?? "senza nome"),
      lingua: String(v.language ?? ""), anteprima: v.preview_audio ?? null,
    }))
    .filter((v) => v.id);
  return { ok: true, voci, error: undefined };
}

// ─────────────────────────────────────────────────────────────
// La spina
// ─────────────────────────────────────────────────────────────

export type SpinaOpts = {
  testo: string;
  avatarId: string;
  /** `foto` per un talking photo: cambia il nome del campo, non il resto. */
  avatarGenere?: "avatar" | "foto";
  voiceId: string;
  /** l'audio già inciso (ElevenLabs): vince sul testo, perché una voce
   *  scelta dal brand batte quella del catalogo del fornitore. */
  audioUrl?: string | null;
  formato?: "9:16" | "1:1" | "16:9";
  velocita?: number;
  titolo?: string;
  callbackUrl?: string;
};

const MISURE: Record<string, { width: number; height: number }> = {
  "9:16": { width: 720, height: 1280 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1280, height: 720 },
};

/**
 * Manda in lavorazione una spina: un avatar che legge un copione intero.
 *
 * Il testo NON si tronca al limite del piano: chi chiama lo ha già spezzato
 * in più spine ai confini dei beat (`lib/studio/lungo.ts`). Un copione
 * tagliato a metà frase è un file da rifare, e lo scopri guardandolo.
 */
export async function creaSpina(opts: SpinaOpts): Promise<CreaTask> {
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, error: "HeyGen non configurato: incolla la chiave in Integrazioni → HeyGen." };

  const testo = (opts.testo ?? "").trim();
  if (!testo && !opts.audioUrl) return { ok: false, error: "Niente da far dire all'avatar: il copione è vuoto." };

  const avatarId = (opts.avatarId || cfg.avatarId).trim();
  if (!avatarId) return { ok: false, error: "Nessun avatar HeyGen scelto: la generazione non parte senza chi recita." };

  const voiceId = (opts.voiceId || cfg.voiceId).trim();
  if (!voiceId && !opts.audioUrl) return { ok: false, error: "Nessuna voce scelta: scegline una dal catalogo HeyGen o incidi l'audio prima." };

  const misura = MISURE[opts.formato ?? "9:16"] ?? MISURE["9:16"];
  const character = opts.avatarGenere === "foto"
    ? { type: "talking_photo", talking_photo_id: avatarId }
    : { type: "avatar", avatar_id: avatarId, avatar_style: "normal" };
  const voice = opts.audioUrl
    ? { type: "audio", audio_url: opts.audioUrl }
    : { type: "text", input_text: testo, voice_id: voiceId, ...(opts.velocita ? { speed: opts.velocita } : {}) };

  const r = await chiama<{ video_id?: string }>("/v2/video/generate", {
    key: cfg.key, metodo: "POST",
    corpo: {
      ...(opts.titolo ? { title: opts.titolo.slice(0, 80) } : {}),
      video_inputs: [{ character, voice }],
      dimension: misura,
      ...(opts.callbackUrl ? { callback_id: opts.callbackUrl } : {}),
    },
  });
  if (!r.ok) return { ok: false, error: r.error };
  const id = String(r.dati.video_id ?? "").trim();
  if (!id) return { ok: false, error: "HeyGen non ha restituito un video_id: la spina non è partita." };
  return { ok: true, externalId: id, model: "heygen/avatar-video" };
}

/**
 * Lo stato di una spina.
 *
 * HeyGen non dice quanto è costata: torna `crediti: null` e `costo: null`, e
 * la riga di `ai_spend` resta sulla stima dichiarata come stima — la stessa
 * regola già scritta per KIE, che il costo reale non lo conferma quasi mai.
 */
export async function statoSpina(videoId: string): Promise<StatoTask> {
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, stato: "fallito", error: "HeyGen non configurato" };
  const r = await chiama<{
    status?: string; video_url?: string; error?: { message?: string } | null; duration?: number;
  }>(`/v1/video_status.get?video_id=${encodeURIComponent(videoId)}`, { key: cfg.key });
  if (!r.ok) return { ok: false, stato: "fallito", error: r.error };

  const s = String(r.dati.status ?? "").toLowerCase();
  if (s === "completed") {
    const url = String(r.dati.video_url ?? "").trim();
    if (!url) return { ok: false, stato: "fallito", error: "HeyGen dice completato ma non dà il file." };
    return { ok: true, stato: "completato", urls: [url], costo: null, crediti: null };
  }
  if (s === "failed") {
    return { ok: false, stato: "fallito", error: r.dati.error?.message ?? "HeyGen: generazione fallita" };
  }
  // `pending`, `processing`, `waiting`: sta lavorando.
  return { ok: true, stato: "in_corso", progresso: s === "processing" ? 50 : 10 };
}

/**
 * Carica un file (una foto per un talking photo) su HeyGen.
 *
 * Sta qui e non in una rotta perché la chiave non esce mai dal server. Il
 * `Content-Type` è quello del file: HeyGen lo usa per capire cosa gli stai
 * dando, e un `application/json` su un JPEG lo fa rifiutare.
 */
export async function caricaFoto(bytes: ArrayBuffer, tipo: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const cfg = await heygenConfig();
  if (!cfg) return { ok: false, error: "HeyGen non configurato" };
  try {
    const res = await fetch(`${UPLOAD}/v1/talking_photo`, {
      method: "POST",
      headers: { "X-Api-Key": cfg.key, "Content-Type": tipo || "image/jpeg" },
      body: bytes,
    });
    const j = await res.json() as { data?: { talking_photo_id?: string }; error?: { message?: string } };
    if (j.error) return { ok: false, error: j.error.message ?? "HeyGen: caricamento rifiutato" };
    const id = String(j.data?.talking_photo_id ?? "").trim();
    if (!id) return { ok: false, error: "HeyGen non ha restituito un talking_photo_id" };
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
