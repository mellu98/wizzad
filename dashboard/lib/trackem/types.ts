// Track'em — vocabolario condiviso fra collector, inoltro e attribuzione.
// Nessun segreto e nessuna dipendenza server: questo file può attraversare
// il confine client/server.

export const TRACKEM_EVENTS = [
  "page_view",
  "view_content",
  "add_to_cart",
  "initiate_checkout",
  "purchase",
  "lead",
] as const;

export type TrackemEventName = (typeof TRACKEM_EVENTS)[number];

export function isTrackemEvent(name: unknown): name is TrackemEventName {
  return typeof name === "string" && (TRACKEM_EVENTS as readonly string[]).includes(name);
}

// Nome dell'evento sul lato Meta. Serve alla Conversions API, che usa la
// nomenclatura del pixel e non la nostra.
export const META_EVENT_NAME: Record<TrackemEventName, string> = {
  page_view: "PageView",
  view_content: "ViewContent",
  add_to_cart: "AddToCart",
  initiate_checkout: "InitiateCheckout",
  purchase: "Purchase",
  lead: "Lead",
};

export const TRACKEM_SOURCES = ["meta", "google", "tiktok", "organic", "referral", "direct"] as const;
export type TrackemSource = (typeof TRACKEM_SOURCES)[number];

export const SOURCE_LABEL: Record<string, string> = {
  meta: "Meta",
  google: "Google",
  tiktok: "TikTok",
  organic: "Organico",
  referral: "Referral",
  direct: "Diretto",
};

// Come è stato agganciato un ordine alla sua sessione. L'ordine di forza è
// esattamente questo: il click id è una prova, la finestra di checkout è un
// indizio. La differenza resta visibile in dashboard invece di sparire.
export const MATCH_LABEL: Record<string, string> = {
  click_id: "click id",
  order_ref: "id ordine",
  visitor: "stesso visitatore",
  checkout_window: "checkout vicino",
  none: "non attribuito",
};

export type TrackemPayload = {
  brand?: string;
  event_id: string;
  event_name: string;
  session_id: string;
  visitor_id: string;
  occurred_at?: string;
  url?: string;
  referrer?: string;
  value?: number;
  currency?: string;
  order_ref?: string;
  props?: Record<string, unknown>;
  // dati identificativi per la Conversions API: arrivano già in chiaro dal
  // browser e vengono hashati server-side, mai salvati come sono.
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  city?: string;
  zip?: string;
  country?: string;
  // contesto sessione, inviato solo al primo evento della visita
  session?: {
    landing_url?: string;
    referrer?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    utm_term?: string;
    fbclid?: string;
    ttclid?: string;
    gclid?: string;
    fbp?: string;
    fbc?: string;
    device?: string;
    started_at?: string;
  };
};

// Sorgente normalizzata: prima i click id (sono una prova del click su una ad),
// poi l'utm, poi il referrer. Direct è l'ultima spiaggia, non il default comodo.
export function normalizeSource(s: {
  fbclid?: string | null; ttclid?: string | null; gclid?: string | null;
  utm_source?: string | null; utm_medium?: string | null; referrer?: string | null;
}): TrackemSource {
  if (s.fbclid) return "meta";
  if (s.ttclid) return "tiktok";
  if (s.gclid) return "google";
  const utm = (s.utm_source ?? "").toLowerCase();
  if (/facebook|meta|instagram|ig\b|fb\b/.test(utm)) return "meta";
  if (/tiktok|tt\b/.test(utm)) return "tiktok";
  if (/google|adwords|gads|youtube/.test(utm)) return "google";
  if (utm) return "referral";
  const ref = (s.referrer ?? "").toLowerCase();
  if (!ref) return "direct";
  if (/facebook|instagram/.test(ref)) return "meta";
  if (/tiktok/.test(ref)) return "tiktok";
  if (/google|bing|duckduckgo|ecosia|yahoo/.test(ref)) return "organic";
  return "referral";
}
