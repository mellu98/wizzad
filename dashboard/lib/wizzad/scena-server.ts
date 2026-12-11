import "server-only";
// Le letture e i costi che le azioni sulla singola scena hanno in comune.
// Ogni query filtra il brand della sessione.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { prezzoUnitario } from "@/lib/costi-listino";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { formato as formatoDi } from "./formati";
import { stimaSuiSecondi } from "./conto";
import { EURO_PER_CREDITO, euroParte, type Ripresa } from "./ripresa";
import type { ScenaUI } from "./scene";

export type Contesto = {
  brand: string;
  progetto: { id: number; name: string; angle: string | null; style: string | null };
  /** null = ad fatta prima di wizzad: si guarda, non si rifà */
  vecchia: boolean;
  ripresa: Ripresa | null;
  scene: (ScenaUI & { mood: string | null; avatar_id: number | null; ref_urls: string[]; audio_mode: string | null; parent_scene_id: number | null })[];
};

const COLONNE = "id, idx, speech, prompt, direttive, duration_s, start_image_url, video_url, audio_url, status, error, mood, avatar_id, ref_urls, audio_mode, parent_scene_id";

/** L'ad di una scena (o per id) con le sue scene madri. Una scena di un altro brand non esiste. */
export async function contestoDi(chiave: { scenaId?: number; adId?: number }): Promise<Contesto | { errore: string; status: number }> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  let pid = chiave.adId ?? 0;
  if (!pid && chiave.scenaId) {
    const { data } = await sb.from("studio_scenes").select("project_id").eq("id", chiave.scenaId).eq("brand", brand).maybeSingle();
    pid = (data as { project_id: number } | null)?.project_id ?? 0;
  }
  if (!pid) return { errore: "Scena inesistente", status: 404 };
  const { data: p } = await sb.from("studio_projects").select("id, name, angle, style, wizzad").eq("id", pid).eq("brand", brand).maybeSingle();
  const pr = p as { id: number; name: string; angle: string | null; style: string | null; wizzad: { formato?: string } | null } | null;
  if (!pr) return { errore: "Ad inesistente", status: 404 };
  const { data: sc } = await sb.from("studio_scenes").select(COLONNE).eq("brand", brand).eq("project_id", pid).is("parent_scene_id", null).order("idx");
  const f = formatoDi(pr.wizzad?.formato);
  return {
    brand, progetto: { id: pr.id, name: pr.name, angle: pr.angle, style: pr.style },
    vecchia: !pr.wizzad, ripresa: pr.wizzad?.formato && f.ripresa ? f.ripresa : null,
    scene: ((sc as Contesto["scene"] | null) ?? []).map((s) => ({ ...s, ref_urls: s.ref_urls ?? [] })),
  };
}

export const MOTIVO_VECCHIA_SRV = "Ad fatta prima di wizzad: qui si guarda e si scarica, non si rifà.";

/** I prezzi di oggi: un fotogramma e una clip, in euro. null dove il listino non lo sa dire. */
export async function costiDi(c: Contesto) {
  let immagine: number | null = null, perSecondi: number | null = null;
  try { immagine = Math.ceil((await stimaCosto("image", null, c.progetto.id)) * 100) / 100; } catch { /* resta null */ }
  try { perSecondi = await stimaCosto("video", null, c.progetto.id); } catch { /* resta null */ }
  let perCredito = EURO_PER_CREDITO;
  if (c.ripresa) {
    const giorno = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    perCredito = (await prezzoUnitario("kie", "credito", giorno).catch(() => null)) ?? EURO_PER_CREDITO;
  }
  const clip = (s: ScenaUI): number | null => {
    if (c.ripresa) return euroParte(c.ripresa, c.scene[0]?.id === s.id ? "base" : "allunga", perCredito);
    return perSecondi == null ? null : stimaSuiSecondi(perSecondi, Number(s.duration_s) || 8);
  };
  return { immagine, clip };
}

/** La chiave di Claude del brand, o l'errore da mostrare. */
export async function claude(): Promise<{ apiKey: string; model: string } | { errore: string }> {
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return { errore: "Manca la chiave di Claude: si inserisce in Integrazioni." };
  return { apiKey: secrets.api_key, model: config.model || "claude-sonnet-5" };
}

/**
 * La regia di UNA scena riscritta dal modello, in inglese (la esegue un modello
 * video). Resta ciò che c'è — ambiente, luce, inquadratura, personaggi — e
 * cambia solo ciò che l'istruzione richiede. Propone: non salva.
 */
export async function riscriviRegia(o: {
  apiKey: string; model: string; brand: string; progetto: Contesto["progetto"];
  scena: { speech: string | null; prompt: string | null; direttive: string | null; mood: string | null };
  istruzione: string; vicine: string[];
}): Promise<{ ok: true; regia: string } | { ok: false; error: string }> {
  const attuale = (o.scena.prompt ?? o.scena.direttive ?? "").trim();
  type Risp = { content?: { type: string; input?: { regia?: string } }[]; error?: { message?: string } };
  try {
    const r = await chiamaClaude<Risp>({
      fonte: "wizzad-regia-scena", apiKey: o.apiKey, brand: o.brand, ref: o.progetto.id, uscita: "motore",
      body: {
        model: o.model, max_tokens: 900,
        system:
          `Sei il regista di ads a risposta diretta. Progetto: «${o.progetto.name}»${o.progetto.angle ? `, angolo: ${o.progetto.angle}` : ""}. ` +
          "Riscrivi la REGIA di una sola scena, IN INGLESE, per un modello video, in quest'ordine: cosa si vede → come è inquadrato → l'azione → la luce. " +
          "Mai descrivere il volto (lo tengono le foto di riferimento). Una sola mossa di camera. " +
          "Se esiste una regia attuale, conserva ambiente, luce, palette, inquadratura e personaggi: cambia solo ciò che l'istruzione richiede. " +
          "Se l'istruzione contraddice la battuta, vince la battuta. Mai testo scritto nell'immagine.",
        tools: [{ name: "regia", description: "La regia riscritta.", input_schema: { type: "object", properties: { regia: { type: "string" } }, required: ["regia"] } }],
        tool_choice: { type: "tool", name: "regia" },
        messages: [{
          role: "user",
          content:
            `BATTUTA: ${o.scena.speech ?? "(muta)"}\n` +
            (o.scena.mood ? `EMOZIONE: ${o.scena.mood}\n` : "") +
            (attuale ? `REGIA ATTUALE: ${attuale}\n` : "REGIA ATTUALE: nessuna, scrivila da zero.\n") +
            (o.vicine.length ? `REGIE DELLE SCENE VICINE (per restare nello stesso mondo): ${o.vicine.join(" | ")}\n` : "") +
            `ISTRUZIONE: ${o.istruzione}`,
        }],
      },
    });
    if (r.error) return { ok: false, error: r.error.message ?? "Claude non ha risposto." };
    const regia = r.content?.find((b) => b.type === "tool_use")?.input?.regia?.trim();
    return regia ? { ok: true, regia } : { ok: false, error: "Claude non ha scritto la regia." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Claude non risponde." };
  }
}
