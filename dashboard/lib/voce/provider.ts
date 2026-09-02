import "server-only";
import { resa, MODELLO_TTS_DEFAULT } from "./espressione";
import { resolveCreds } from "@/lib/integrations";

// Il fornitore di voce, dietro una porta sola.
//
// Oggi è ElevenLabs. Domani potrebbe non esserlo — i motori vocali cambiano
// più in fretta di quanto si riscriva un'applicazione, e la voce clonata di un
// cliente è la cosa che meno di tutte si può permettere di dipendere da un
// contratto. Tutto il resto del sistema parla con questa interfaccia: clonare,
// sintetizzare, elencare, cancellare. Cambiare fornitore vuol dire scrivere un
// altro oggetto che la rispetta, non rincorrere le chiamate sparse.
//
// Nota su `synthesize`: restituisce i BYTE, non un URL. Dove finisce il file
// (storage, cache, riga di database) non è mestiere del fornitore, ed è la
// ragione per cui la cache può stare sopra invece che dentro.

export type StatoClone = "in_coda" | "in_addestramento" | "pronto" | "fallito";

export type VoceRemota = { voice_id: string; name: string; category: string | null; preview_url: string | null };

export type Campione = { nome: string; tipo: string; dati: Blob };

export type EsitoClone =
  | { ok: true; voiceId: string; stato: StatoClone }
  | { ok: false; error: string };

export type EsitoSintesi =
  | { ok: true; audio: Buffer; formato: string }
  | { ok: false; error: string };

export interface VoiceProvider {
  readonly nome: string;
  /** Crea un clone dai campioni audio. */
  clone(opts: { nome: string; campioni: Campione[]; nota?: string }): Promise<EsitoClone>;
  /** Lo stato di un clone: alcuni fornitori addestrano in coda. */
  statoClone(voiceId: string): Promise<StatoClone>;
  /** Testo → audio, coi parametri prosodici già risolti. */
  synthesize(opts: {
    testo: string; voiceId: string;
    parametri: Record<string, number | boolean>;
    lingua?: string | null;
    emozione?: string | null;
  }): Promise<EsitoSintesi>;
  listVoices(): Promise<{ ok: boolean; voci: VoceRemota[]; error?: string }>;
  deleteClone(voiceId: string): Promise<{ ok: boolean; error?: string }>;
}

const BASE = "https://api.elevenlabs.io";

async function chiave(): Promise<{ key: string; modelTts: string; formato: string } | null> {
  const { secrets, config } = await resolveCreds("elevenlabs");
  const key = String(secrets.api_key ?? "").trim();
  if (!key) return null;
  return {
    key,
    modelTts: String(config.model_tts ?? "").trim() || MODELLO_TTS_DEFAULT,
    formato: String(config.formato ?? "").trim() || "mp3_44100_128",
  };
}

class ElevenLabs implements VoiceProvider {
  readonly nome = "elevenlabs";

  async clone(opts: { nome: string; campioni: Campione[]; nota?: string }): Promise<EsitoClone> {
    const cfg = await chiave();
    if (!cfg) return { ok: false, error: "ElevenLabs non configurato: manca la API key in Integrazioni" };
    if (opts.campioni.length === 0) return { ok: false, error: "Nessun campione audio" };
    try {
      const form = new FormData();
      form.append("name", opts.nome.slice(0, 60));
      if (opts.nota) form.append("description", opts.nota.slice(0, 400));
      for (const c of opts.campioni) form.append("files", c.dati, c.nome);
      const res = await fetch(`${BASE}/v1/voices/add`, {
        method: "POST", headers: { "xi-api-key": cfg.key }, body: form,
      });
      if (!res.ok) {
        const txt = await res.text();
        return { ok: false, error: `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 200)}` };
      }
      const j = await res.json() as { voice_id?: string };
      if (!j.voice_id) return { ok: false, error: "Il fornitore non ha restituito la voce" };
      // ElevenLabs clona in sincrono: se risponde, la voce è già usabile.
      return { ok: true, voiceId: j.voice_id, stato: "pronto" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async statoClone(voiceId: string): Promise<StatoClone> {
    const cfg = await chiave();
    if (!cfg) return "fallito";
    try {
      const res = await fetch(`${BASE}/v1/voices/${encodeURIComponent(voiceId)}`, {
        headers: { "xi-api-key": cfg.key },
      });
      if (res.status === 404) return "fallito";
      if (!res.ok) return "in_addestramento";
      const j = await res.json() as { fine_tuning?: { state?: Record<string, string> } };
      const stati = Object.values(j.fine_tuning?.state ?? {});
      if (stati.some((s) => s === "failed")) return "fallito";
      if (stati.some((s) => s === "fine_tuning" || s === "queued")) return "in_addestramento";
      return "pronto";
    } catch { return "in_addestramento"; }
  }

  async synthesize(opts: {
    testo: string; voiceId: string;
    parametri: Record<string, number | boolean>;
    lingua?: string | null;
    emozione?: string | null;
  }): Promise<EsitoSintesi> {
    const cfg = await chiave();
    if (!cfg) return { ok: false, error: "ElevenLabs non configurato" };
    const testo = opts.testo.trim();
    if (!testo) return { ok: false, error: "Testo vuoto" };
    // L'emozione tradotta per il modello: tag v3 nel testo, o parametri
    // mossi su v2, sopra la prosodia scelta (lib/voce/espressione.ts).
    const r = resa({
      testo, modello: cfg.modelTts, emozione: opts.emozione,
      base: opts.parametri as { stability?: number; similarity_boost?: number; style?: number; speed?: number },
    });
    try {
      const res = await fetch(
        `${BASE}/v1/text-to-speech/${encodeURIComponent(opts.voiceId)}?output_format=${encodeURIComponent(cfg.formato)}`,
        {
          method: "POST",
          headers: { "xi-api-key": cfg.key, "content-type": "application/json" },
          body: JSON.stringify({
            text: r.testo,
            model_id: cfg.modelTts,
            // Il codice lingua lo accettano solo i modelli turbo/flash:
            // mandarlo agli altri è un 422.
            ...(opts.lingua && /turbo|flash/i.test(cfg.modelTts) ? { language_code: opts.lingua } : {}),
            voice_settings: r.settings,
          }),
        },
      );
      if (!res.ok) {
        const txt = await res.text();
        return { ok: false, error: `ElevenLabs HTTP ${res.status}: ${txt.slice(0, 200)}` };
      }
      return { ok: true, audio: Buffer.from(await res.arrayBuffer()), formato: "audio/mpeg" };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  async listVoices() {
    const cfg = await chiave();
    if (!cfg) return { ok: false, voci: [], error: "ElevenLabs non configurato" };
    try {
      const res = await fetch(`${BASE}/v1/voices`, { headers: { "xi-api-key": cfg.key } });
      if (!res.ok) return { ok: false, voci: [], error: `HTTP ${res.status}` };
      const j = await res.json() as { voices?: VoceRemota[] };
      return { ok: true, voci: (j.voices ?? []).map((v) => ({
        voice_id: v.voice_id, name: v.name, category: v.category ?? null, preview_url: v.preview_url ?? null,
      })) };
    } catch (e) {
      return { ok: false, voci: [], error: e instanceof Error ? e.message : String(e) };
    }
  }

  async deleteClone(voiceId: string) {
    const cfg = await chiave();
    if (!cfg) return { ok: false, error: "ElevenLabs non configurato" };
    try {
      const res = await fetch(`${BASE}/v1/voices/${encodeURIComponent(voiceId)}`, {
        method: "DELETE", headers: { "xi-api-key": cfg.key },
      });
      // Una voce che non c'è più è il risultato che si voleva: 404 è successo.
      if (!res.ok && res.status !== 404) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
}

/** Il fornitore attivo. Uno solo oggi, dietro la porta giusta per domani. */
export function voiceProvider(): VoiceProvider {
  return new ElevenLabs();
}
