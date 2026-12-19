import "server-only";
import { resolveCreds } from "@/lib/integrations";
import { costruisciInput, risolviModello, type Modello } from "./models";
import { MODELLO_LIPSYNC, MODELLO_PARLANTE, eParlante, inputParlante } from "./modelli-input";

// Le mani dello Studio: KIE e Higgsfield.
//
// Entrambi lavorano a task asincroni, ed è giusto così: una generazione video
// dura minuti e non può stare dentro una richiesta HTTP. Qui si crea il task e
// si legge lo stato; l'attesa la gestisce la coda.

export type ProviderId = "kie" | "higgsfield" | "heygen";

export type CreaTask =
  | { ok: true; externalId: string; model: string }
  | { ok: false; error: string };

export type StatoTask = {
  ok: boolean;
  stato: "in_corso" | "completato" | "fallito";
  progresso?: number;
  urls?: string[];
  /** costo reale in EURO. Null quando il provider non lo dice in euro. */
  costo?: number | null;
  /**
   * Quello che il provider ha davvero risposto, nella sua unità.
   *
   * KIE risponde `creditsConsumed`: sono CREDITI, non euro. Finora finivano
   * dritti in `ai_spend.actual` e in `studio_jobs.cost_actual` come se fossero
   * euro — un'immagine da 8 crediti veniva contabilizzata come 8 €, contro una
   * stima di 0,05 €. Il tetto giornaliero si sarebbe svuotato in dieci
   * generazioni, e infatti è stato alzato a 10.000 per aggirare il sintomo.
   *
   * Adesso i crediti restano crediti fino in fondo: la conversione in euro
   * avviene solo in `lib/costi-listino.ts`, sul listino con validità, così il
   * costo di una generazione di marzo non cambia perché il fornitore ha
   * ritoccato il prezzo ad agosto.
   */
  crediti?: number | null;
  error?: string;
};

// ─────────────────────────────────────────────────────────────
// KIE — API unificata a task: createTask + recordInfo.
// I nomi dei modelli cambiano nel loro market, quindi sono
// configurabili: non li inchiodo nel codice.
// ─────────────────────────────────────────────────────────────

const KIE_BASE = "https://api.kie.ai";
const KIE_DEFAULT_IMAGE = "nano-banana-2-1";
const KIE_DEFAULT_VIDEO = "google/gemini-omni-flash-1-2";

// Stime prudenti in euro, sovrascrivibili da configurazione. Servono alla
// prenotazione del budget: meglio sovrastimare e rilasciare che sforare.
const STIMA_DEFAULT = { image: 0.05, video: 0.5 };

export async function kieConfig() {
  const { secrets, config } = await resolveCreds("kie");
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  return {
    key,
    base: String(config.base_url ?? "").trim() || KIE_BASE,
    modelImage: String(config.model_image ?? "").trim() || KIE_DEFAULT_IMAGE,
    modelVideo: String(config.model_video ?? "").trim() || KIE_DEFAULT_VIDEO,
    stimaImage: Number(config.stima_immagine ?? "") || STIMA_DEFAULT.image,
    stimaVideo: Number(config.stima_video ?? "") || STIMA_DEFAULT.video,
  };
}

export async function higgsfieldConfig() {
  const { secrets, config } = await resolveCreds("higgsfield");
  let key = String(secrets.api_key ?? "").trim();
  let secret = String(secrets.api_secret ?? "").trim();
  if (!key) return null;
  // La console di Higgsfield consegna la credenziale in UN campo solo,
  // «id:secret» (è la forma di HF_KEY nei loro SDK). Incollata così nel campo
  // API key, il secret restava vuoto e l'header usciva `Key id:secret:` —
  // «Invalid credentials» al primo job. Se il secret non c'è e la chiave
  // porta i due punti, si separa qui: il campo secret resta per chi li ha
  // ricevuti separati.
  if (!secret && key.includes(":")) {
    const i = key.indexOf(":");
    secret = key.slice(i + 1).trim();
    key = key.slice(0, i).trim();
  }
  return {
    key,
    secret,
    // L'API pubblica sta su api.higgsfield.ai (docs.higgsfield.ai):
    // platform.higgsfield.ai era il vecchio default e non risponde.
    base: String(config.base_url ?? "").trim() || "https://api.higgsfield.ai",
    modelVideo: String(config.model_video ?? "").trim() || "",
    stimaVideo: Number(config.stima_video ?? "") || STIMA_DEFAULT.video,
  };
}

type KieInput = Record<string, unknown>;

/**
 * Una chiamata HTTP che sopravvive a un singolo inciampo.
 *
 * Ritenta SOLO su errore di rete e su 5xx/429: sono transitori e ripeterli è
 * sicuro. Un 4xx no — «crediti insufficienti» o «modello inesistente» non
 * cambiano riprovando, e insistere allunga solo l'attesa prima di dirti la
 * verità. Il ritentativo vale per la creazione del task, che è idempotente
 * finché non ha risposto: se la risposta si perde nessun task è stato creato.
 */
async function conRitentativi(
  chiamata: () => Promise<Response>,
  tentativi = 3
): Promise<{ ok: true; res: Response } | { ok: false; error: string }> {
  let ultimo = "";
  for (let i = 0; i < tentativi; i++) {
    try {
      const res = await chiamata();
      if (res.status < 500 && res.status !== 429) return { ok: true, res };
      ultimo = `HTTP ${res.status}`;
    } catch (e) {
      ultimo = e instanceof Error ? e.message : String(e);
    }
    if (i < tentativi - 1) await new Promise((r) => setTimeout(r, 400 * 2 ** i));
  }
  return { ok: false, error: `${ultimo} dopo ${tentativi} tentativi` };
}

export async function kieCreateTask(model: string, input: KieInput, callbackUrl?: string): Promise<CreaTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, error: "KIE non configurato: manca la API key in Integrazioni → KIE AI" };
  try {
    const esito = await conRitentativi(() => fetch(`${cfg.base}/api/v1/jobs/createTask`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model, input, ...(callbackUrl ? { callBackUrl: callbackUrl } : {}) }),
    }));
    if (!esito.ok) return { ok: false, error: `KIE irraggiungibile: ${esito.error}` };
    const res = esito.res;
    const json = await res.json() as { code?: number; msg?: string; data?: { taskId?: string } };
    if (json.code !== 200 || !json.data?.taskId) {
      return { ok: false, error: json.msg ?? `KIE HTTP ${res.status}` };
    }
    return { ok: true, externalId: json.data.taskId, model };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Una chiamata sincrona di Gemini Omni (voce o personaggio): niente task,
 * niente crediti, la risposta porta già l'id. HTTP 200 anche quando fallisce:
 * decide `code`.
 */
async function kieOmniCrea(percorso: string, corpo: Record<string, unknown>, campoId: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, error: "KIE non configurato: manca la API key in Integrazioni → KIE AI" };
  try {
    const esito = await conRitentativi(() => fetch(`${cfg.base}${percorso}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify(corpo),
    }));
    if (!esito.ok) return { ok: false, error: `KIE irraggiungibile: ${esito.error}` };
    const json = await esito.res.json().catch(() => null) as { code?: number; msg?: string; data?: Record<string, unknown> } | null;
    const id = json?.data?.[campoId];
    if (json?.code !== 200 || typeof id !== "string" || !id) {
      return { ok: false, error: json?.msg ?? `KIE HTTP ${esito.res.status}` };
    }
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * La voce di un personaggio Gemini Omni: un preset del fornitore (`kore`,
 * `sulafat`…) con nome e descrizione. Gratis e sincrono; l'id vale solo per
 * l'account che l'ha creato.
 */
export function creaVoceOmni(opts: {
  preset: string; nome: string; descrizione?: string; esempio?: string;
}) {
  return kieOmniCrea("/api/v1/omni/audio/create", {
    audio_id: opts.preset,
    name: opts.nome.slice(0, 210),
    ...(opts.descrizione ? { voice_description: opts.descrizione.slice(0, 20000) } : {}),
    ...(opts.esempio ? { example_dialogue: opts.esempio.slice(0, 120) } : {}),
  }, "audioId");
}

/**
 * Il personaggio Gemini Omni: ritratto (e corpo, facoltativo) più la voce.
 * Si crea una volta e si richiama con `character_ids` in ogni clip: è come il
 * fornitore tiene lo stesso volto e la stessa voce da una clip all'altra.
 */
export function creaPersonaggioOmni(opts: {
  descrizione: string; immagini: string[]; voci?: string[]; nome?: string;
}) {
  return kieOmniCrea("/api/v1/omni/character/create", {
    descriptions: opts.descrizione,
    image_urls: opts.immagini.filter(Boolean).slice(0, 2),
    ...(opts.voci?.length ? { audio_ids: opts.voci } : {}),
    ...(opts.nome ? { character_name: opts.nome } : {}),
  }, "characterId");
}

export async function kieStato(taskId: string): Promise<StatoTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, stato: "fallito", error: "KIE non configurato" };
  try {
    const esito = await conRitentativi(() => fetch(`${cfg.base}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
      headers: { authorization: `Bearer ${cfg.key}` },
    }));
    // Una lettura di stato caduta non è un fallimento della generazione: il
    // task sta girando comunque. Si dice «in corso» e si riprova al giro dopo,
    // invece di dichiarare morto un job vivo e rilasciarne il budget.
    if (!esito.ok) return { ok: true, stato: "in_corso", progresso: 0 };
    const res = esito.res;
    const json = await res.json() as {
      code?: number; msg?: string;
      data?: { state?: string; resultJson?: string; failMsg?: string; progress?: number; creditsConsumed?: number };
    };
    if (json.code !== 200 || !json.data) return { ok: false, stato: "fallito", error: json.msg ?? `KIE HTTP ${res.status}` };

    const d = json.data;
    // I crediti restano crediti e basta. La conversione in euro avviene in UN
    // posto solo — `lib/costi-listino.ts`, sul listino versionato — perché due
    // strade verso lo stesso euro sono due euro diversi il giorno in cui una
    // delle due non viene aggiornata. Qui il tasso di configurazione non si
    // guarda più: valeva per sempre e all'indietro, e ri-prezzava la storia.
    const crediti = d.creditsConsumed ?? null;

    if (d.state === "fail") {
      return { ok: false, stato: "fallito", error: d.failMsg || "generazione fallita", costo: null, crediti };
    }
    if (d.state !== "success") {
      return { ok: true, stato: "in_corso", progresso: Number(d.progress ?? 0) };
    }
    // resultJson è una stringa JSON: { resultUrls: [...] }
    let urls: string[] = [];
    try {
      const parsed = JSON.parse(d.resultJson ?? "{}") as { resultUrls?: string[] };
      urls = Array.isArray(parsed.resultUrls) ? parsed.resultUrls : [];
    } catch { urls = []; }
    if (urls.length === 0) {
      return { ok: false, stato: "fallito", error: "task completato ma senza risultati", costo: null, crediti };
    }
    return { ok: true, stato: "completato", urls, costo: null, crediti };
  } catch (e) {
    return { ok: false, stato: "fallito", error: e instanceof Error ? e.message : String(e) };
  }
}

// ─────────────────────────────────────────────────────────────
// Higgsfield — REST diretta: POST /{model_id}, GET /requests/{id}/status.
// L'autenticazione è `Key <api_key>:<api_secret>` in Authorization.
// ─────────────────────────────────────────────────────────────

/**
 * L'errore di Higgsfield può essere un oggetto (validazione campo per campo):
 * `String()` lo rendeva «[object Object]» — è successo al job 943 — e un
 * errore che non si legge è un errore che non si corregge. Vale per la
 * creazione e per lo stato: il secondo era rimasto indietro.
 */
function hfErrore(e: unknown, ripiego: string): string {
  if (e == null || e === "") return ripiego;
  return typeof e === "string" ? e : JSON.stringify(e).slice(0, 400);
}

async function hfCreateTask(model: string, input: Record<string, unknown>): Promise<CreaTask> {
  const cfg = await higgsfieldConfig();
  if (!cfg) return { ok: false, error: "Higgsfield non configurato: mancano API key e secret in Integrazioni → Higgsfield" };
  try {
    const res = await fetch(`${cfg.base}/${model}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Key ${cfg.key}:${cfg.secret}` },
      body: JSON.stringify(input),
    });
    const json = await res.json().catch(() => ({})) as Record<string, unknown>;
    // L'errore di Higgsfield può essere un oggetto (validazione campo per
    // campo): `String()` lo rendeva «[object Object]», e un errore che non
    // si legge è un errore che non si corregge.
    if (!res.ok) {
      return { ok: false, error: hfErrore(json.error ?? json.detail ?? json.message, `Higgsfield HTTP ${res.status}`) };
    }
    // Il campo dell'id non è documentato in modo stabile: si accettano le
    // forme note e, se non c'è, si dice quali chiavi sono tornate invece di
    // fingere che il task sia partito.
    const id = json.request_id ?? json.id ?? (json.data as Record<string, unknown> | undefined)?.id;
    if (!id) return { ok: false, error: `Higgsfield: risposta senza id (chiavi: ${Object.keys(json).join(", ") || "nessuna"})` };
    return { ok: true, externalId: String(id), model };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function hfStato(requestId: string): Promise<StatoTask> {
  const cfg = await higgsfieldConfig();
  if (!cfg) return { ok: false, stato: "fallito", error: "Higgsfield non configurato" };
  try {
    const res = await fetch(`${cfg.base}/requests/${encodeURIComponent(requestId)}/status`, {
      headers: { authorization: `Key ${cfg.key}:${cfg.secret}` },
    });
    const json = await res.json().catch(() => ({})) as Record<string, unknown>;
    if (!res.ok) {
      return { ok: false, stato: "fallito", error: hfErrore(json.error ?? json.detail ?? json.message, `Higgsfield HTTP ${res.status}`) };
    }

    const stato = String(json.status ?? json.state ?? "").toLowerCase();
    if (stato === "failed" || stato === "nsfw") {
      return { ok: false, stato: "fallito", error: hfErrore(json.error ?? json.reason, stato) };
    }
    if (stato !== "completed" && stato !== "success" && stato !== "succeeded") {
      return { ok: true, stato: "in_corso", progresso: Number(json.progress ?? 0) };
    }
    const urls = estraiUrl(json);
    if (urls.length === 0) {
      return { ok: false, stato: "fallito", error: `Higgsfield: completato ma senza URL riconoscibili (chiavi: ${Object.keys(json).join(", ")})` };
    }
    return { ok: true, stato: "completato", urls, costo: null };
  } catch (e) {
    return { ok: false, stato: "fallito", error: e instanceof Error ? e.message : String(e) };
  }
}

/** Pesca gli URL del risultato dalle forme note della risposta Higgsfield. */
function estraiUrl(json: Record<string, unknown>): string[] {
  const out: string[] = [];
  const spingi = (v: unknown) => {
    if (typeof v === "string" && v.startsWith("http")) out.push(v);
    else if (v && typeof v === "object") {
      const u = (v as Record<string, unknown>).url;
      if (typeof u === "string" && u.startsWith("http")) out.push(u);
    }
  };
  for (const chiave of ["images", "results", "outputs", "videos", "assets"]) {
    const v = json[chiave];
    if (Array.isArray(v)) v.forEach(spingi);
  }
  for (const chiave of ["video", "image", "output", "result"]) spingi(json[chiave]);
  const dati = json.data as Record<string, unknown> | undefined;
  if (dati && out.length === 0) return estraiUrl(dati);
  return [...new Set(out)];
}

// ─────────────────────────────────────────────────────────────
// L'interfaccia unica: si sceglie il modello, e il modello decide
// come si chiamano i suoi campi e a quale app va la richiesta.
// ─────────────────────────────────────────────────────────────

export type Generazione = CreaTask & { modelloId?: number; riferimentiIgnorati?: number };

async function generaCon(m: Modello, opts: {
  prompt: string; aspectRatio?: string; riferimenti?: string[]; durata?: number; callbackUrl?: string;
  audioNativo?: boolean; parla?: boolean; personaggi?: string[];
}): Promise<Generazione> {
  // L'ultima rete sul limite del provider (`ai_models.prompt_max`).
  //
  // Chi monta il prompt lo comprime già in modo intelligente (`comprimi()` in
  // prompting.ts, che sacrifica i blocchi generici prima della battuta). Questo
  // taglio secco esiste per i percorsi che non passano da lì: meglio una clip
  // col prompt accorciato che un rifiuto secco del provider senza job, senza
  // errore in pagina e senza niente da guardare.
  const max = m.prompt_max ?? null;
  const prompt = max && opts.prompt.length > max ? opts.prompt.slice(0, max) : opts.prompt;
  const { input, riferimentiIgnorati, personaggiIgnorati } = costruisciInput(m, { ...opts, prompt });
  // Un personaggio che non entra è un volto (e una voce) che cambia senza che
  // nessuno lo dica: si rifiuta prima di pagare, come per il frame.
  if (personaggiIgnorati > 0) {
    return { ok: false, error: `"${m.label}" non può portare tutti i personaggi chiesti (${personaggiIgnorati} resterebbero fuori): volto e voce cambierebbero fra le clip.` };
  }
  const r = m.provider === "higgsfield"
    ? await hfCreateTask(m.model_id, input)
    : await kieCreateTask(m.model_id, input, opts.callbackUrl);
  return r.ok
    ? { ...r, modelloId: m.id, riferimentiIgnorati }
    : r;
}

/**
 * Immagine. Se arrivano `riferimenti` (le immagini bloccate dell'avatar) la
 * generazione parte da quelle: è il passaggio che tiene lo stesso personaggio
 * in tutte le scene, e non si può ottenere descrivendolo nel prompt.
 *
 * Se il modello scelto NON accetta riferimenti, la generazione viene rifiutata
 * invece di partire senza: un volto diverso a ogni scena è un danno silenzioso,
 * e lo si scopre solo dopo aver pagato tutte le clip.
 */
export async function generaImmagine(opts: {
  prompt: string;
  aspectRatio?: string;
  riferimenti?: string[];
  callbackUrl?: string;
  modello?: string | number | null;
  progettoId?: number | null;
  /** il seme dell'avatar: stesso seme, stessa faccia a parità di prompt */
  seed?: string | null;
}): Promise<Generazione> {
  const r = await risolviModello({ kind: "image", richiesto: opts.modello, progettoId: opts.progettoId });
  if (!r.ok) return { ok: false, error: r.error };
  const m = r.modello;
  if ((opts.riferimenti?.length ?? 0) > 0 && !m.ref_field) {
    return {
      ok: false,
      error: `"${m.label}" non accetta immagini di riferimento: il volto dell'avatar non verrebbe rispettato. Scegli un modello con riferimenti (Integrazioni → Modelli) o genera senza avatar.`,
    };
  }
  return generaCon(m, opts);
}

/**
 * Video parlante lungo, audio-driven: una immagine + un audio, e il
 * personaggio parla per TUTTA la durata dell'audio. È il contrario del
 * text-to-video a clip: qui la lunghezza la decide la voce, non il modello.
 * Questi motori vogliono immagine e audio come campi singoli — per questo
 * l'input si monta in `inputParlante` e non nel costruttore del catalogo.
 * Il motore è InfiniTalk se non se ne chiede un altro, e uno chiesto deve
 * essere dichiarato parlante nel catalogo.
 */
export async function generaParlante(opts: {
  imageUrl: string;
  audioUrl: string;
  prompt: string;
  risoluzione?: "480p" | "720p";
  modello?: string | number | null;
  callbackUrl?: string;
}): Promise<Generazione> {
  const r = await risolviModello({ kind: "video", richiesto: opts.modello ?? MODELLO_PARLANTE });
  if (!r.ok) return { ok: false, error: r.error };
  const m = r.modello;
  if (!eParlante(m)) return { ok: false, error: `"${m.label}" non fa parlare un'immagine su una voce.` };
  const input = inputParlante(m, {
    immagine: opts.imageUrl, audio: opts.audioUrl, prompt: opts.prompt, risoluzione: opts.risoluzione,
  });
  const t = await kieCreateTask(m.model_id, input, opts.callbackUrl);
  return t.ok ? { ...t, modelloId: m.id } : t;
}

/** Il modello che allunga una ripresa di Gemini Omni 1.2 Flash. */
export const MODELLO_ESTENSIONE_OMNI = "google/gemini-omni-flash-1-2-extend";

/**
 * Allunga una clip di Gemini Omni 1.2 Flash già fatta: la ripresa va avanti
 * senza stacchi. Il fornitore vuole il task di partenza (fatto sul nostro
 * conto) e restituisce un video solo: la ripresa di prima più i secondi nuovi.
 * I secondi fuori catalogo si rifiutano invece di aggiustarli: si paga quello
 * che il preventivo ha detto.
 */
export async function generaEstensione(opts: {
  taskId: string; prompt: string; secondi: number; callbackUrl?: string;
}): Promise<Generazione> {
  const r = await risolviModello({ kind: "video", richiesto: MODELLO_ESTENSIONE_OMNI });
  if (!r.ok) return { ok: false, error: r.error };
  const m = r.modello;
  const min = m.duration_min ?? 3, max = m.duration_max ?? 10;
  if (!Number.isInteger(opts.secondi) || opts.secondi < min || opts.secondi > max) {
    return { ok: false, error: `L'allungamento va da ${min} a ${max} secondi interi: chiesti ${opts.secondi}.` };
  }
  const limite = m.prompt_max ?? 20000;
  if (!opts.prompt.trim() || opts.prompt.length > limite) {
    return { ok: false, error: `Il testo dell'allungamento deve avere da 1 a ${limite} caratteri.` };
  }
  const t = await kieCreateTask(m.model_id, { task_id: opts.taskId, prompt: opts.prompt, duration: opts.secondi }, opts.callbackUrl);
  return t.ok ? { ...t, modelloId: m.id } : t;
}

/**
 * Il lip-sync del market: ridoppia una clip ESISTENTE — labbra rifatte
 * sull'audio nuovo, il resto della recitazione resta.
 *
 * Il modello è `volcengine/video-to-video-lip-sync` ed è SOLO audio-driven:
 * il vecchio modo «testo + voce KIE» non esiste sul market (il model id
 * kling/lip-sync veniva rifiutato con "model name not supported" — scoperto
 * al primo ridoppio vero). La traccia la fa ElevenLabs a monte, che è anche
 * la strada di qualità: la voce la scegli, non la subisci.
 */
export async function generaLipSync(opts: {
  videoUrl: string;
  testo?: string | null;
  voiceId?: string | null;
  linguaVoce?: string | null;
  audioUrl?: string | null;
  callbackUrl?: string;
}): Promise<Generazione> {
  const r = await risolviModello({ kind: "video", richiesto: MODELLO_LIPSYNC });
  if (!r.ok) return { ok: false, error: r.error };
  const m = r.modello;

  const audio = (opts.audioUrl ?? "").trim();
  if (!audio) {
    return { ok: false, error: "Il lip-sync del market è audio-driven: serve la traccia audio (dalla battuta la genera ElevenLabs). Il modo testo con voce KIE non esiste più sul market." };
  }

  const input: Record<string, unknown> = {
    // «basic» è la corsia di qualità; «lite» esiste ma su un'ad che vende
    // il labiale è la cosa che si guarda.
    mode: "basic",
    video_url: opts.videoUrl,
    audio_url: audio,
    // La traccia è già solo voce (ElevenLabs): separare le vocali non serve.
    separate_vocal: false,
    open_scenedet: false,
    // La durata dell'output segue l'audio: con la clip che ha il secondo di
    // respiro in coda, l'allineamento evita code mute.
    align_audio: true,
  };

  const t = await kieCreateTask(m.model_id, input, opts.callbackUrl);
  return t.ok ? { ...t, modelloId: m.id } : t;
}

/** Video. Con `immagineIniziale` è image-to-video: la scena parte dal frame. */
export async function generaVideo(opts: {
  prompt: string;
  immagineIniziale?: string;
  aspectRatio?: string;
  durata?: number;
  callbackUrl?: string;
  modello?: string | number | null;
  progettoId?: number | null;
  /**
   * Le immagini che il modello non può inventare — il pack, un logo, una
   * foto vera del prodotto. Vengono DOPO il fotogramma di partenza, che
   * resta il primo: è quello che tiene la coerenza. Quante ne entrano lo
   * decide `ref_max` del modello, e le scartate le dichiara `costruisciInput`.
   */
  riferimenti?: string[];
  /** la clip tiene la voce che il motore inventa? Solo se parla E resta nativa. */
  audioNativo?: boolean;
  /**
   * La clip parla. Non è la stessa cosa di `audioNativo` — una clip doppiata
   * parla ma butta l'audio del motore — e serve a scegliere fra le durate
   * ammesse: una battuta non si taglia, una clip muta non si allunga.
   */
  parla?: boolean;
  /**
   * I personaggi registrati presso il fornitore (Gemini Omni: volto e voce
   * fissati una volta). Solo su un motore che dichiara il campo
   * (`extra.character_field`): altrove la generazione si rifiuta.
   */
  personaggi?: string[];
}): Promise<Generazione> {
  const r = await risolviModello({ kind: "video", richiesto: opts.modello, progettoId: opts.progettoId });
  if (!r.ok) return { ok: false, error: r.error };
  const m = r.modello;
  if (opts.immagineIniziale && !m.ref_field) {
    return { ok: false, error: `"${m.label}" non accetta un frame iniziale: è il passaggio che tiene la coerenza. Scegli un modello image-to-video.` };
  }
  if ((opts.personaggi ?? []).some(Boolean) && typeof m.extra?.character_field !== "string") {
    return { ok: false, error: `"${m.label}" non accetta personaggi registrati: volto e voce del personaggio andrebbero persi. Scegli un motore che li porta (Gemini Omni).` };
  }
  return generaCon(m, {
    prompt: opts.prompt,
    aspectRatio: opts.aspectRatio,
    riferimenti: [
      ...(opts.immagineIniziale ? [opts.immagineIniziale] : []),
      ...(opts.riferimenti ?? []),
    ],
    durata: opts.durata,
    callbackUrl: opts.callbackUrl,
    audioNativo: opts.audioNativo,
    parla: opts.parla,
    personaggi: opts.personaggi,
  });
}

/** Stato di un task, instradato al provider che l'ha creato. */
export async function statoTask(provider: string, externalId: string): Promise<StatoTask> {
  // HeyGen sta in un file suo e si importa qui per non trascinare il suo
  // client in ogni percorso che chiede lo stato di un job KIE.
  if (provider === "heygen") {
    const { statoSpina } = await import("./heygen");
    return statoSpina(externalId);
  }
  return provider === "higgsfield" ? hfStato(externalId) : kieStato(externalId);
}

/**
 * Stima del costo: quella del modello scelto. Il budget si prenota su questa,
 * quindi un modello caro deve dichiararsi caro PRIMA di partire.
 */
export async function stimaCosto(kind: "image" | "video", modello?: string | number | null, progettoId?: number | null): Promise<number> {
  const r = await risolviModello({ kind, richiesto: modello, progettoId });
  if (r.ok && r.modello.stima > 0) return r.modello.stima;
  const cfg = await kieConfig();
  if (!cfg) return kind === "image" ? STIMA_DEFAULT.image : STIMA_DEFAULT.video;
  return kind === "image" ? cfg.stimaImage : cfg.stimaVideo;
}

/** Stato dei provider, per l'interfaccia e per l'MCP. */
export async function statoProvider(): Promise<{ kie: boolean; higgsfield: boolean; dettaglio: string }> {
  const [k, h] = await Promise.all([kieConfig(), higgsfieldConfig()]);
  const parti: string[] = [];
  parti.push(k ? "KIE attivo" : "KIE non configurato");
  parti.push(h ? "Higgsfield attivo" : "Higgsfield non configurato");
  return { kie: !!k, higgsfield: !!h, dettaglio: parti.join(" · ") };
}
