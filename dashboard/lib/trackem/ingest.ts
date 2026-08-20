import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { phoneHash } from "./capi";
import { isTrackemEvent, normalizeSource, type TrackemPayload } from "./types";
import { brandAttivo } from "@/lib/brand";

// Scrittura degli eventi Track'em. Tutto è idempotente: l'unica chiave che
// conta è event_id, generato dal browser. Un retry di rete o un doppio invio
// non gonfiano i numeri.


export type IngestResult = {
  ok: boolean;
  duplicate?: boolean;
  error?: string;
  session_id?: string;
  event_name?: string;
};

function clean(v: unknown, max = 500): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

// I dati identificativi servono solo al momento dell'inoltro server-side.
// In tabella non ci finiscono mai: qui restano solo proprietà di prodotto.
const PII_KEYS = new Set(["email", "phone", "first_name", "last_name", "city", "zip", "ip", "ua"]);
function safeProps(props: unknown): Record<string, unknown> {
  if (!props || typeof props !== "object" || Array.isArray(props)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (PII_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === "string") out[k] = v.slice(0, 300);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}

export function validate(payload: unknown): { ok: true; value: TrackemPayload } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object") return { ok: false, error: "payload non valido" };
  const p = payload as Record<string, unknown>;
  const event_id = clean(p.event_id, 120);
  const event_name = clean(p.event_name, 60);
  const session_id = clean(p.session_id, 120);
  const visitor_id = clean(p.visitor_id, 120);
  if (!event_id) return { ok: false, error: "event_id mancante" };
  if (!session_id || !visitor_id) return { ok: false, error: "session_id o visitor_id mancante" };
  if (!isTrackemEvent(event_name)) return { ok: false, error: `event_name non supportato: ${event_name}` };
  return { ok: true, value: { ...(p as TrackemPayload), event_id, event_name, session_id, visitor_id } };
}

export async function ingestEvent(
  payload: TrackemPayload,
  ctx: { userAgent?: string | null; country?: string | null }
): Promise<IngestResult> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // È il collettore pubblico: lo script gira sul negozio del cliente e non ha
  // sessione, quindi il brand può solo arrivare nel payload. Resta scoperto un
  // brand senza domini registrati, ed è il motivo per cui registrarli è il
  // primo passo del setup di Track'em.
  // audit-tenant: ok — non vale la parola del client: `/api/trackem/collect`
  // risolve il brand dal DOMINIO d'origine, sovrascrive `payload.brand` e
  // rifiuta 403 se l'origine non è fra i domini registrati di quel brand.
  const brand = clean(payload.brand, 40) ?? BRAND;
  const now = new Date().toISOString();
  const occurred = clean(payload.occurred_at, 40) ?? now;
  const s = payload.session ?? {};
  const device = clean(s.device, 40);
  const userAgent = clean(ctx.userAgent, 400);
  const country = clean(payload.country, 8) ?? clean(ctx.country, 8);

  // 1) Visitatore. Se esiste aggiorno solo l'ultima attività: la prima volta
  //    che l'ho visto non si riscrive mai.
  const visitorPatch = {
    brand,
    visitor_id: payload.visitor_id,
    last_seen_at: now,
    country,
    device,
    user_agent: userAgent,
  };
  const vUp = await supabase.from("trackem_visitors")
    .upsert(visitorPatch, { onConflict: "brand,visitor_id", ignoreDuplicates: false })
    .select("id").maybeSingle();
  if (vUp.error) return { ok: false, error: vUp.error.message };

  // 2) Sessione. La sorgente si decide alla prima riga e non cambia più: una
  //    visita ha una provenienza sola, altrimenti l'attribuzione balla.
  const existing = await supabase.from("trackem_sessions")
    .select("id, events_count").eq("brand", brand).eq("session_id", payload.session_id).maybeSingle();

  if (!existing.data) {
    const source = normalizeSource({
      fbclid: s.fbclid, ttclid: s.ttclid, gclid: s.gclid,
      utm_source: s.utm_source, utm_medium: s.utm_medium,
      referrer: s.referrer ?? payload.referrer,
    });
    const ins = await supabase.from("trackem_sessions").insert({
      brand,
      session_id: payload.session_id,
      visitor_id: payload.visitor_id,
      started_at: clean(s.started_at, 40) ?? occurred,
      last_event_at: occurred,
      landing_url: clean(s.landing_url, 900) ?? clean(payload.url, 900),
      referrer: clean(s.referrer, 900) ?? clean(payload.referrer, 900),
      utm_source: clean(s.utm_source, 200),
      utm_medium: clean(s.utm_medium, 200),
      utm_campaign: clean(s.utm_campaign, 200),
      utm_content: clean(s.utm_content, 200),
      utm_term: clean(s.utm_term, 200),
      fbclid: clean(s.fbclid, 400),
      ttclid: clean(s.ttclid, 400),
      gclid: clean(s.gclid, 400),
      fbp: clean(s.fbp, 200),
      fbc: clean(s.fbc, 400),
      source,
      // Convenzione documentata nel setup: gli URL delle ads portano gli id
      // nelle utm, così il join con la spesa reale è esatto e non per nome.
      campaign_id: clean(s.utm_campaign, 200),
      adset_id: clean(s.utm_content, 200),
      ad_id: clean(s.utm_term, 200),
      country,
      device,
      user_agent: userAgent,
      events_count: 1,
    });
    // Corsa fra due eventi della stessa sessione: la unique vince, non è un errore.
    if (ins.error && !/duplicate key/i.test(ins.error.message)) {
      return { ok: false, error: ins.error.message };
    }
    if (!ins.error) {
      const cur = await supabase.from("trackem_visitors")
        .select("sessions_count").eq("brand", brand).eq("visitor_id", payload.visitor_id).maybeSingle();
      const n = Number((cur.data as { sessions_count: number } | null)?.sessions_count ?? 0) + 1;
      await supabase.from("trackem_visitors").update({ sessions_count: n })
        .eq("brand", brand).eq("visitor_id", payload.visitor_id);
    }
  } else {
    await supabase.from("trackem_sessions").update({
      last_event_at: occurred,
      events_count: Number(existing.data.events_count ?? 0) + 1,
    }).eq("brand", brand).eq("session_id", payload.session_id);
  }

  // 3) Evento. Duplicato = risposta ok, non errore: il client non deve
  //    ritentare all'infinito qualcosa che è già registrato.
  const value = typeof payload.value === "number" && Number.isFinite(payload.value) ? payload.value : null;
  const evIns = await supabase.from("trackem_events").insert({
    brand,
    event_id: payload.event_id,
    event_name: payload.event_name,
    session_id: payload.session_id,
    visitor_id: payload.visitor_id,
    occurred_at: occurred,
    url: clean(payload.url, 900),
    value,
    currency: clean(payload.currency, 8) ?? "EUR",
    order_ref: clean(payload.order_ref, 120),
    // L'impronta del telefono, MAI il numero: è l'appiglio che aggancia gli
    // ordini COD quando la thank-you page non parte. In chiaro non entra.
    phone_hash: phoneHash((payload as { phone?: string }).phone
      ?? ((payload.props as Record<string, unknown> | undefined)?.phone as string | undefined)),
    props: safeProps(payload.props),
  });
  if (evIns.error) {
    if (/duplicate key/i.test(evIns.error.message)) {
      return { ok: true, duplicate: true, session_id: payload.session_id, event_name: payload.event_name };
    }
    return { ok: false, error: evIns.error.message };
  }

  return { ok: true, session_id: payload.session_id, event_name: payload.event_name };
}
