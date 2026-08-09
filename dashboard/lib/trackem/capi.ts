import "server-only";
import { createHash } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { META_EVENT_NAME, type TrackemEventName, type TrackemPayload } from "./types";

// Inoltro server-side degli eventi a Meta (Conversions API).
//
// Due punti che decidono se il tracking funziona davvero:
//  1. event_id è lo STESSO del pixel browser, quindi Meta deduplica invece di
//     contare due volte;
//  2. i dati identificativi vengono hashati qui, sul server, e non vengono mai
//     salvati in chiaro da nessuna parte.

const GRAPH = "https://graph.facebook.com/v21.0";

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// Meta vuole il dato normalizzato PRIMA dell'hash, altrimenti il match fallisce
// in silenzio e sembra solo che le conversioni siano poche.
/**
 * L'impronta del telefono, riusata dall'ingest e dall'attribuzione: STESSA
 * normalizzazione della Conversions API, così l'hash scritto sull'evento e
 * quello calcolato dall'ordine combaciano per costruzione.
 */
export function phoneHash(value: string | undefined | null): string | null {
  return hashed(value, "phone");
}

function hashed(value: string | undefined | null, kind: "email" | "phone" | "text" | "zip"): string | null {
  if (!value) return null;
  let v = String(value).trim().toLowerCase();
  if (!v) return null;
  if (kind === "phone") {
    v = v.replace(/[^0-9]/g, "");
    if (!v) return null;
    // numero italiano scritto senza prefisso internazionale
    if (v.length === 10 && v.startsWith("3")) v = "39" + v;
    if (v.startsWith("00")) v = v.slice(2);
  }
  if (kind === "email") {
    if (!v.includes("@")) return null;
  }
  if (kind === "text") v = v.replace(/[^a-zà-ù]/g, "");
  if (kind === "zip") v = v.replace(/[^0-9a-z]/g, "");
  if (!v) return null;
  return sha256(v);
}

export type CapiConfig = { pixelId: string; token: string; testCode?: string };

export async function getCapiConfig(): Promise<CapiConfig | null> {
  const { secrets, config } = await resolveCreds("meta");
  const pixelId = String(config.pixel_id ?? "").trim();
  const token = String(secrets.capi_token ?? secrets.access_token ?? "").trim();
  if (!pixelId || !token) return null;
  const testCode = String(config.capi_test_code ?? "").trim();
  return { pixelId, token, testCode: testCode || undefined };
}

export type ForwardResult = { ok: boolean; error?: string; events_received?: number; skipped?: string };

export async function forwardToMeta(
  payload: TrackemPayload,
  ctx: { ip?: string | null; userAgent?: string | null }
): Promise<ForwardResult> {
  const cfg = await getCapiConfig();
  if (!cfg) return { ok: false, skipped: "Meta CAPI non configurata (pixel_id + token)" };

  const s = payload.session ?? {};
  const userData: Record<string, unknown> = {};
  const em = hashed(payload.email, "email");
  const ph = hashed(payload.phone, "phone");
  const fn = hashed(payload.first_name, "text");
  const ln = hashed(payload.last_name, "text");
  const ct = hashed(payload.city, "text");
  const zp = hashed(payload.zip, "zip");
  if (em) userData.em = [em];
  if (ph) userData.ph = [ph];
  if (fn) userData.fn = [fn];
  if (ln) userData.ln = [ln];
  if (ct) userData.ct = [ct];
  if (zp) userData.zp = [zp];
  if (s.fbp) userData.fbp = s.fbp;
  if (s.fbc) userData.fbc = s.fbc;
  else if (s.fbclid) userData.fbc = `fb.1.${Date.now()}.${s.fbclid}`;
  if (ctx.ip) userData.client_ip_address = ctx.ip;
  if (ctx.userAgent) userData.client_user_agent = ctx.userAgent;

  // Senza nessun segnale identificativo Meta scarta l'evento: meglio dirlo
  // che far finta di averlo inviato.
  if (Object.keys(userData).length === 0) {
    return { ok: false, skipped: "nessun dato di match disponibile (né fbp/fbc né contatto)" };
  }

  const custom: Record<string, unknown> = {};
  if (typeof payload.value === "number") custom.value = payload.value;
  custom.currency = payload.currency ?? "EUR";
  if (payload.order_ref) custom.order_id = payload.order_ref;
  const contentId = (payload.props ?? {})["content_id"];
  if (typeof contentId === "string") custom.content_ids = [contentId];

  const body = {
    data: [{
      event_name: META_EVENT_NAME[payload.event_name as TrackemEventName] ?? payload.event_name,
      event_time: Math.floor(new Date(payload.occurred_at ?? Date.now()).getTime() / 1000),
      event_id: payload.event_id,
      event_source_url: payload.url,
      action_source: "website",
      user_data: userData,
      custom_data: custom,
    }],
    ...(cfg.testCode ? { test_event_code: cfg.testCode } : {}),
  };

  try {
    const res = await fetch(`${GRAPH}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.token)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json() as { events_received?: number; error?: { message?: string } };
    if (!res.ok || json.error) {
      return { ok: false, error: json.error?.message ?? `Meta HTTP ${res.status}` };
    }
    return { ok: true, events_received: json.events_received };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// Registra l'esito dell'inoltro sull'evento: la dashboard mostra cosa è
// arrivato davvero a Meta e cosa no, con l'errore reale.
export async function markForwarded(brand: string, eventId: string, result: ForwardResult): Promise<void> {
  const supabase = getServerSupabase();
  await supabase.from("trackem_events").update({
    forwarded: {
      meta: {
        ok: result.ok,
        at: new Date().toISOString(),
        ...(result.error ? { error: result.error } : {}),
        ...(result.skipped ? { skipped: result.skipped } : {}),
        ...(result.events_received != null ? { events_received: result.events_received } : {}),
      },
    },
  }).eq("brand", brand).eq("event_id", eventId);
}
