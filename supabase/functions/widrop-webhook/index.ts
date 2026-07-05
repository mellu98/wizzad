// Edge Function: riceve i webhook di WiDrop (aggiornamenti stato ordini COD).
// Sicurezza: URL con ?token=<API_KEY>, verificato contro integration_settings.
// WiDrop identifica gli ordini con l'ID Shopify (= nostro shopify_id): il match
// cerca qualunque ID Shopify presente nel payload e lo abbina in modo esatto.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const BRAND = "onyx";

function mapStatus(raw: string): string | null {
  const s = (raw ?? "").toLowerCase();
  if (/consegnat|delivered|evaso|rimessa|incassat/.test(s)) return "delivered";
  if (/giacenz/.test(s)) return "giacenza";
  if (/annullat|cancell|rifiut|storno|rimbors|non ritirat/.test(s)) return "cancelled";
  if (/res[oi]\b|return|rientr/.test(s)) return "returned";
  if (/transit|spedit|ship|in consegna|affidat|preso in carico|lavorazione|partit/.test(s))
    return "shipped";
  return null;
}

function pick(obj: Record<string, unknown>, keys: string[]): string | null {
  const flat: Record<string, unknown> = { ...obj };
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) {
        flat[`${k}.${k2}`] = v2;
      }
    }
  }
  for (const want of keys) {
    for (const [k, v] of Object.entries(flat)) {
      if (k.toLowerCase().endsWith(want) && v != null && v !== "") return String(v);
    }
  }
  return null;
}

const STATUS_KEYS = ["status", "stato", "state", "order_status", "shipment_status", "esito", "situazione", "descrizione", "evento"];
const REF_KEYS = ["shopify_id", "shopify_order_id", "order_id", "orderid", "order_number", "ordernumber", "reference", "ref", "order", "external_id", "id"];

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-api-key") ?? "";
  const { data: st } = await supabase
    .from("integration_settings").select("secrets").eq("connector", "widrop").single();
  const expected = (st?.secrets as Record<string, string> | null)?.api_key;
  if (!expected || token !== expected) return new Response("Unauthorized", { status: 401 });

  const raw = await req.text();
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    await supabase.from("widrop_events").insert({ payload: { _raw: raw }, note: "JSON non valido" });
    return new Response("Bad JSON", { status: 400 });
  }

  const refPick = pick(payload, REF_KEYS);
  const rawStatus = pick(payload, STATUS_KEYS) ?? "";
  const mapped = mapStatus(rawStatus);

  // candidati shopify_id: dal campo ref + tutti i numeri lunghi nel payload
  const candidates = new Set<string>();
  if (refPick) { const d = refPick.replace(/\D/g, ""); if (d.length >= 10) candidates.add(d); }
  for (const m of raw.matchAll(/\d{12,16}/g)) candidates.add(m[0]);

  let matched = false;
  let note: string | null = null;
  let orderId: number | null = null;

  if (candidates.size) {
    const { data } = await supabase
      .from("orders").select("id, shopify_id")
      .eq("brand", BRAND).in("shopify_id", [...candidates]).limit(2);
    if (data && data.length === 1) orderId = data[0].id;
    else if (data && data.length > 1) note = "più ordini corrispondenti";
  }

  if (orderId && mapped) {
    const { error } = await supabase
      .from("orders")
      .update({ cod_status: mapped, cod_status_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", orderId);
    if (error) note = `update err: ${error.message}`;
    else matched = true;
  } else if (!orderId) {
    note = note ?? "ordine non trovato (nessun shopify_id abbinato)";
  } else if (!mapped) {
    note = `stato non mappato: "${rawStatus}"`;
  }

  await supabase.from("widrop_events").insert({
    payload, order_ref: refPick, raw_status: rawStatus || null,
    mapped_status: mapped, matched, note,
  });

  return new Response(JSON.stringify({ ok: true, matched }), {
    status: 200, headers: { "Content-Type": "application/json" },
  });
});
