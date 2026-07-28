import "server-only";
import { resolveCreds } from "@/lib/integrations";

// Le mani dello Studio: KIE e Higgsfield.
//
// Entrambi lavorano a task asincroni, ed è giusto così: una generazione video
// dura minuti e non può stare dentro una richiesta HTTP. Qui si crea il task e
// si legge lo stato; l'attesa la gestisce la coda.

export type ProviderId = "kie" | "higgsfield";

export type CreaTask =
  | { ok: true; externalId: string; model: string }
  | { ok: false; error: string };

export type StatoTask = {
  ok: boolean;
  stato: "in_corso" | "completato" | "fallito";
  progresso?: number;
  urls?: string[];
  costo?: number | null;
  error?: string;
};

// ─────────────────────────────────────────────────────────────
// KIE — API unificata a task: createTask + recordInfo.
// I nomi dei modelli cambiano nel loro market, quindi sono
// configurabili: non li inchiodo nel codice.
// ─────────────────────────────────────────────────────────────

const KIE_BASE = "https://api.kie.ai";
const KIE_DEFAULT_IMAGE = "google/nano-banana";
const KIE_DEFAULT_VIDEO = "google/veo3-fast";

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
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  return {
    key,
    secret: String(secrets.api_secret ?? "").trim(),
    base: String(config.base_url ?? "").trim() || "https://platform.higgsfield.ai",
    modelVideo: String(config.model_video ?? "").trim() || "",
    stimaVideo: Number(config.stima_video ?? "") || STIMA_DEFAULT.video,
  };
}

type KieInput = Record<string, unknown>;

async function kieCreateTask(model: string, input: KieInput, callbackUrl?: string): Promise<CreaTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, error: "KIE non configurato: manca la API key in Integrazioni → KIE AI" };
  try {
    const res = await fetch(`${cfg.base}/api/v1/jobs/createTask`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model, input, ...(callbackUrl ? { callBackUrl: callbackUrl } : {}) }),
    });
    const json = await res.json() as { code?: number; msg?: string; data?: { taskId?: string } };
    if (json.code !== 200 || !json.data?.taskId) {
      return { ok: false, error: json.msg ?? `KIE HTTP ${res.status}` };
    }
    return { ok: true, externalId: json.data.taskId, model };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function kieStato(taskId: string): Promise<StatoTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, stato: "fallito", error: "KIE non configurato" };
  try {
    const res = await fetch(`${cfg.base}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`, {
      headers: { authorization: `Bearer ${cfg.key}` },
    });
    const json = await res.json() as {
      code?: number; msg?: string;
      data?: { state?: string; resultJson?: string; failMsg?: string; progress?: number; creditsConsumed?: number };
    };
    if (json.code !== 200 || !json.data) return { ok: false, stato: "fallito", error: json.msg ?? `KIE HTTP ${res.status}` };

    const d = json.data;
    if (d.state === "fail") {
      return { ok: false, stato: "fallito", error: d.failMsg || "generazione fallita", costo: d.creditsConsumed ?? null };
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
      return { ok: false, stato: "fallito", error: "task completato ma senza risultati" };
    }
    return { ok: true, stato: "completato", urls, costo: d.creditsConsumed ?? null };
  } catch (e) {
    return { ok: false, stato: "fallito", error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Immagine. Se arrivano `riferimenti` (le immagini bloccate dell'avatar) la
 * generazione parte da quelle: è il passaggio che tiene lo stesso personaggio
 * in tutte le scene, e non si può ottenere descrivendolo nel prompt.
 */
export async function generaImmagine(opts: {
  prompt: string;
  aspectRatio?: string;
  riferimenti?: string[];
  callbackUrl?: string;
}): Promise<CreaTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, error: "KIE non configurato" };
  const input: KieInput = {
    prompt: opts.prompt,
    output_format: "png",
    aspect_ratio: opts.aspectRatio ?? "9:16",
  };
  if (opts.riferimenti?.length) input.image_urls = opts.riferimenti.slice(0, 5);
  return kieCreateTask(cfg.modelImage, input, opts.callbackUrl);
}

/** Video. Con `immagineIniziale` è image-to-video: la scena parte dal frame. */
export async function generaVideo(opts: {
  prompt: string;
  immagineIniziale?: string;
  aspectRatio?: string;
  durata?: number;
  callbackUrl?: string;
}): Promise<CreaTask> {
  const cfg = await kieConfig();
  if (!cfg) return { ok: false, error: "KIE non configurato" };
  const input: KieInput = {
    prompt: opts.prompt,
    aspect_ratio: opts.aspectRatio ?? "9:16",
  };
  if (opts.immagineIniziale) input.image_urls = [opts.immagineIniziale];
  if (opts.durata) input.duration = opts.durata;
  return kieCreateTask(cfg.modelVideo, input, opts.callbackUrl);
}

export async function stimaCosto(kind: "image" | "video"): Promise<number> {
  const cfg = await kieConfig();
  if (!cfg) return kind === "image" ? STIMA_DEFAULT.image : STIMA_DEFAULT.video;
  return kind === "image" ? cfg.stimaImage : cfg.stimaVideo;
}

/** Stato dei provider, per l'interfaccia e per l'MCP. */
export async function statoProvider(): Promise<{ kie: boolean; higgsfield: boolean; dettaglio: string }> {
  const [k, h] = await Promise.all([kieConfig(), higgsfieldConfig()]);
  const parti: string[] = [];
  parti.push(k ? `KIE attivo (immagini ${k.modelImage}, video ${k.modelVideo})` : "KIE non configurato");
  parti.push(h ? "Higgsfield attivo" : "Higgsfield non configurato");
  return { kie: !!k, higgsfield: !!h, dettaglio: parti.join(" · ") };
}
