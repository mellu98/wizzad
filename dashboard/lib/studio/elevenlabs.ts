import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";

// La voce dello Studio: ElevenLabs.
//
// È l'abbonamento del CEO, un costo flat: NON passa dal budget AI a consumo,
// che prenota euro per le generazioni pagate a chiamata (KIE). Qui il limite
// vero sono i caratteri del piano, e li mostra la pagina Integrazioni.
//
// Tre capacità, le stesse dell'InstaClone di MaxFusion:
//  - catalogo voci (le tue + quelle di libreria);
//  - sintesi: il parlato di una scena diventa un file audio riascoltabile;
//  - trascrizione (Scribe): servirà a CopyLab per leggere le ads di riferimento.

const BASE = "https://api.elevenlabs.io";
const BRAND = "onyx";

export async function elevenConfig() {
  const { secrets, config } = await resolveCreds("elevenlabs");
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  return {
    key,
    voiceDefault: String(config.voice_id ?? "").trim() || null,
    modelTts: String(config.model_tts ?? "").trim() || "eleven_multilingual_v2",
  };
}

export type Voce = { voice_id: string; name: string; category: string | null; labels: Record<string, string> };

export async function listaVoci(): Promise<{ ok: boolean; voci: Voce[]; error?: string }> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, voci: [], error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  try {
    const res = await fetch(`${BASE}/v1/voices`, { headers: { "xi-api-key": cfg.key } });
    if (!res.ok) return { ok: false, voci: [], error: `ElevenLabs HTTP ${res.status}` };
    const j = await res.json() as { voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string> }[] };
    const voci = (j.voices ?? []).map((v) => ({
      voice_id: v.voice_id, name: v.name, category: v.category ?? null, labels: v.labels ?? {},
    }));
    return { ok: true, voci };
  } catch (e) {
    return { ok: false, voci: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export type EsitoVoce =
  | { ok: true; url: string; voiceId: string; caratteri: number }
  | { ok: false; error: string };

/**
 * Sintetizza il parlato di una scena e lo salva nel bucket `studio`.
 * Il file resta un asset con il suo testo: se la battuta cambia, si rigenera.
 */
export async function sintetizzaVoce(opts: {
  testo: string;
  voiceId?: string | null;
  sceneId?: number | null;
}): Promise<EsitoVoce> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
  const voiceId = (opts.voiceId ?? "").trim() || cfg.voiceDefault;
  if (!voiceId) {
    return { ok: false, error: "Nessuna voce scelta: imposta la voce del progetto o una voce predefinita in Integrazioni → ElevenLabs" };
  }
  const testo = opts.testo.trim();
  if (!testo) return { ok: false, error: "Testo vuoto: la scena non ha speech" };

  try {
    const res = await fetch(`${BASE}/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: { "xi-api-key": cfg.key, "content-type": "application/json" },
      body: JSON.stringify({
        text: testo,
        model_id: cfg.modelTts,
        // Assestamenti prudenti: voce stabile scena dopo scena, che è il
        // punto — niente sbalzi di tono fra una clip e l'altra.
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    const audio = Buffer.from(await res.arrayBuffer());

    const supabase = getServerSupabase();
    const path = `voce/scena-${opts.sceneId ?? "x"}-${Date.now()}.mp3`;
    const up = await supabase.storage.from("studio").upload(path, audio, {
      contentType: "audio/mpeg", upsert: true,
    });
    if (up.error) return { ok: false, error: `Storage: ${up.error.message}` };
    const { data } = supabase.storage.from("studio").getPublicUrl(path);
    if (!data?.publicUrl) return { ok: false, error: "Storage: URL pubblico non disponibile" };

    if (opts.sceneId) {
      await supabase.from("studio_scenes").update({
        audio_url: data.publicUrl, voice_id: voiceId, updated_at: new Date().toISOString(),
      }).eq("id", opts.sceneId);
      const sc = await supabase.from("studio_scenes").select("project_id").eq("id", opts.sceneId).maybeSingle();
      await supabase.from("studio_assets").insert({
        brand: BRAND,
        project_id: (sc.data as { project_id: number } | null)?.project_id ?? null,
        scene_id: opts.sceneId,
        kind: "audio", url: data.publicUrl, source: "generated",
        prompt: testo, model: cfg.modelTts, meta: { voice_id: voiceId },
      });
    }
    return { ok: true, url: data.publicUrl, voiceId, caratteri: testo.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Trascrizione (Scribe): legge le ads di riferimento caricate su Studio. */
export async function trascrivi(fileUrl: string): Promise<{ ok: boolean; testo?: string; error?: string }> {
  const cfg = await elevenConfig();
  if (!cfg) return { ok: false, error: "ElevenLabs non configurato" };
  try {
    // Il file resta nello storage: a Scribe passa solo l'URL. Scaricare un
    // video dentro una funzione serverless è il modo classico di superare i
    // limiti di memoria proprio sui riferimenti più utili.
    const form = new FormData();
    form.append("model_id", "scribe_v1");
    form.append("cloud_storage_url", fileUrl);
    const res = await fetch(`${BASE}/v1/speech-to-text`, {
      method: "POST", headers: { "xi-api-key": cfg.key }, body: form,
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `Scribe HTTP ${res.status}: ${txt.slice(0, 160)}` };
    }
    const j = await res.json() as { text?: string };
    return { ok: true, testo: j.text ?? "" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
