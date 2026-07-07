// Edge Function: webhook WiDrop. WiDrop identifica gli ordini col PROPRIO id
// interno (data.id); lo risolviamo in shopify_id via widrop_order_map.
// Sicurezza: ?token=<API_KEY> verificato contro integration_settings.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const BRAND = "onyx";

// vocabolario stati WiDrop -> cod_status
// NB: l'ordine conta. "delivered" è controllato prima di "shipped" così
// "CONSEGNATA" (consegnato) non collide con "IN CONSEGNA" (out for delivery).
function mapStatus(raw: string): string | null {
  const s = (raw ?? "").toUpperCase();
  if (!s) return null;
  if (/CONSEGNAT|DELIVERED|CLOSED|EVASO/.test(s)) return "delivered";
  if (/RIENTR|RESO|RETURN/.test(s)) return "returned";
  if (/NO_SHOW|GIACENZ/.test(s)) return "giacenza";
  if (/CANCEL|ANNULLAT|RIFIUT/.test(s)) return "cancelled";
  // spedito / in viaggio / tentativo di consegna. "AVVISO"/"ASSENTE" = avviso
  // lasciato al 2° tentativo: NON è ancora giacenza, l'ordine è ancora in giro.
  if (/PARTITA|SPEDIT|SPEDIZ|BRT|TRASMESS|SHIP|TRANSIT|FILIALE|LAVORAZIONE|IN CONSEGNA|AVVISO|ASSENTE/.test(s))
    return "shipped";
  if (/NEW|NUOVO/.test(s)) return "pending";
  return null;
}

// rank per non retrocedere da uno stato finale a uno di transito
const RANK: Record<string, number> = { pending: 0, shipped: 1, giacenza: 2, delivered: 3, returned: 3, cancelled: 3 };

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-api-key") ?? "";
  const { data: st } = await supabase.from("integration_settings").select("secrets").eq("connector", "widrop").single();
  const expected = (st?.secrets as Record<string, string> | null)?.api_key;
  if (!expected || token !== expected) return new Response("Unauthorized", { status: 401 });

  const raw = await req.text();
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch {
    await supabase.from("widrop_events").insert({ payload: { _raw: raw }, note: "JSON non valido" });
    return new Response("Bad JSON", { status: 400 });
  }

  const data = (payload.data ?? {}) as Record<string, unknown>;
  const widropId = data.id != null ? String(data.id) : null;
  const rawStatus = data.status != null ? String(data.status) : "";
  const mapped = mapStatus(rawStatus);

  let matched = false;
  let note: string | null = null;

  if (widropId) {
    const { data: m } = await supabase.from("widrop_order_map").select("shopify_id").eq("widrop_id", widropId).maybeSingle();
    const shopifyId = (m as { shopify_id: string } | null)?.shopify_id;
    if (!shopifyId) {
      note = "widrop_id non in mappa";
    } else if (!mapped) {
      note = `stato non mappato: "${rawStatus}"`;
    } else {
      const { data: ord } = await supabase.from("orders").select("id, cod_status").eq("brand", BRAND).eq("shopify_id", shopifyId).maybeSingle();
      const cur = (ord as { id: number; cod_status: string | null } | null);
      if (!cur) note = "ordine non trovato";
      else if ((RANK[cur.cod_status ?? "pending"] ?? 0) > (RANK[mapped] ?? 0) && !(mapped === "delivered" || mapped === "returned" || mapped === "cancelled")) {
        note = `no downgrade ${cur.cod_status} -> ${mapped}`;
      } else {
        const { error } = await supabase.from("orders").update({ cod_status: mapped, cod_status_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", cur.id);
        if (error) note = `update err: ${error.message}`; else matched = true;
      }
    }
  } else {
    note = "nessun id nel payload";
  }

  await supabase.from("widrop_events").insert({
    payload, order_ref: widropId, raw_status: rawStatus || null, mapped_status: mapped, matched, note,
  });
  return new Response(JSON.stringify({ ok: true, matched }), { status: 200, headers: { "Content-Type": "application/json" } });
});
