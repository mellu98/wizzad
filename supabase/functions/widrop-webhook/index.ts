// Edge Function: webhook WiDrop. WiDrop identifica gli ordini col PROPRIO id
// interno (data.id); lo risolviamo in shopify_id via widrop_order_map.
// Sicurezza: ?token=<API_KEY> verificato contro integration_settings.
//
// v5: se il widrop_id non è ancora in mappa proviamo l'auto-match prima di
// arrenderci — 1° per telefono cliente (se il payload lo contiene), 2° per
// nome cliente. Se troviamo un candidato UNICO scriviamo la mappa al volo
// (matched_by 'phone-auto' | 'name-auto') e proseguiamo col flusso normale.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

// Il brand NON e' una costante: lo dice il token della richiesta (vedi il handler).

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

// -------- normalizzazione telefono / nome per l'auto-match --------

// String -> sole cifre -> togli prefisso 0039/39 iniziale se la lunghezza
// resta ≥9. Valido se 8-11 cifre.
function normalizePhone(v: unknown): string | null {
  if (v == null) return null;
  let digits = String(v).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("0039") && digits.length - 4 >= 9) digits = digits.slice(4);
  else if (digits.startsWith("39") && digits.length - 2 >= 9) digits = digits.slice(2);
  if (digits.length >= 8 && digits.length <= 11) return digits;
  return null;
}

// campi in cui WiDrop potrebbe nascondere il telefono del cliente
const PHONE_FIELDS = ["phone", "telephone", "customer_phone", "tel", "aff_sub", "aff_sub2", "aff_sub3", "aff_sub4", "aff_sub5"];

function extractPhone(data: Record<string, unknown>): string | null {
  for (const f of PHONE_FIELDS) {
    const norm = normalizePhone(data[f]);
    if (norm) return norm;
  }
  return null;
}

const NAME_FIELDS = ["customer", "name", "customer_name"];

function extractName(data: Record<string, unknown>): string | null {
  for (const f of NAME_FIELDS) {
    const v = data[f];
    if (typeof v === "string" && v.trim().includes(" ")) return v.trim();
  }
  return null;
}

function last9(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "").slice(-9);
}

// lowercase, senza accenti, token > 2 caratteri
function nameTokens(name: string): string[] {
  const norm = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return norm.split(/[^a-z]+/).filter((t) => t.length > 2);
}

type OrderRow = { id: number; shopify_id: string; customer_phone: string | null; customer_name: string | null; cod_status: string | null };

async function matchByPhone(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  phone: string,
  brand: string,
): Promise<string | null> {
  const cutoff = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [ordersRes, mapRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, shopify_id, customer_phone, cod_status")
      .eq("brand", brand)
      .eq("channel", "cod")
      .not("customer_phone", "is", null)
      .gte("created_at", cutoff),
    supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand),
  ]);
  const mapped = new Set(((mapRes.data ?? []) as { shopify_id: string }[]).map((m) => m.shopify_id));
  const target = last9(phone);
  const candidates = ((ordersRes.data ?? []) as OrderRow[]).filter(
    (o) => !mapped.has(o.shopify_id) && last9(o.customer_phone) === target
  );
  return candidates.length === 1 ? candidates[0].shopify_id : null;
}

async function matchByName(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  name: string,
  brand: string,
): Promise<string | null> {
  const target = new Set(nameTokens(name));
  if (target.size === 0) return null;
  const cutoff = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [ordersRes, mapRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id, shopify_id, customer_phone, customer_name, cod_status")
      .eq("brand", brand)
      .eq("channel", "cod")
      .not("customer_name", "is", null)
      .gte("created_at", cutoff),
    supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand),
  ]);
  const mapped = new Set(((mapRes.data ?? []) as { shopify_id: string }[]).map((m) => m.shopify_id));
  const candidates = ((ordersRes.data ?? []) as OrderRow[]).filter((o) => {
    if (mapped.has(o.shopify_id)) return false;
    const tokens = nameTokens(o.customer_name ?? "");
    const common = tokens.filter((t) => target.has(t));
    return common.length >= 2;
  });
  return candidates.length === 1 ? candidates[0].shopify_id : null;
}

// Risolve widropId -> shopify_id: prima la mappa esistente, poi l'auto-match
// (telefono, poi nome). Se l'auto-match riesce, scrive subito la mappa.
async function resolveShopifyId(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  widropId: string,
  data: Record<string, unknown>,
  brand: string,
): Promise<{ shopifyId: string | null; autoNote: string | null }> {
  const { data: m } = await supabase.from("widrop_order_map").select("shopify_id").eq("brand", brand).eq("widrop_id", widropId).maybeSingle();
  const mapped = (m as { shopify_id: string } | null)?.shopify_id;
  if (mapped) return { shopifyId: mapped, autoNote: null };

  const phone = extractPhone(data);
  if (phone) {
    const shopifyId = await matchByPhone(supabase, phone, brand);
    if (shopifyId) {
      await supabase.from("widrop_order_map").insert({ widrop_id: widropId, shopify_id: shopifyId, brand: brand, matched_by: "phone-auto" });
      return { shopifyId, autoNote: "auto-match telefono" };
    }
  }

  const name = extractName(data);
  if (name) {
    const shopifyId = await matchByName(supabase, name, brand);
    if (shopifyId) {
      await supabase.from("widrop_order_map").insert({ widrop_id: widropId, shopify_id: shopifyId, brand: brand, matched_by: "name-auto" });
      return { shopifyId, autoNote: "auto-match nome" };
    }
  }

  return { shopifyId: null, autoNote: null };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-api-key") ?? "";
  // Il token DICE il brand: ogni tenant con WiDrop ha la sua chiave, e la
  // riga che la porta e' la riga del suo brand. Prima si leggeva UNA riga
  // (`.single()`) senza filtro — con due tenant collegati sarebbe esplosa —
  // e gli eventi venivano scritti senza brand, cioe' letti da chiunque.
  const { data: righe } = await supabase.from("integration_settings").select("brand, secrets").eq("connector", "widrop");
  const mio = ((righe ?? []) as { brand: string; secrets: Record<string, string> | null }[])
    .find((r) => token && r.secrets?.api_key === token);
  if (!mio) return new Response("Unauthorized", { status: 401 });
  const BRAND = mio.brand;

  const raw = await req.text();
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch {
    await supabase.from("widrop_events").insert({ brand: BRAND, payload: { _raw: raw }, note: "JSON non valido" });
    return new Response("Bad JSON", { status: 400 });
  }

  const data = (payload.data ?? {}) as Record<string, unknown>;
  const widropId = data.id != null ? String(data.id) : null;
  const rawStatus = data.status != null ? String(data.status) : "";
  const mapped = mapStatus(rawStatus);

  let matched = false;
  let note: string | null = null;

  if (widropId) {
    const { shopifyId, autoNote } = await resolveShopifyId(supabase, widropId, data, BRAND);
    let flowNote: string | null = null;
    if (!shopifyId) {
      flowNote = "widrop_id non in mappa";
    } else if (!mapped) {
      flowNote = `stato non mappato: "${rawStatus}"`;
    } else {
      const { data: ord } = await supabase.from("orders").select("id, cod_status").eq("brand", BRAND).eq("shopify_id", shopifyId).maybeSingle();
      const cur = (ord as { id: number; cod_status: string | null } | null);
      if (!cur) flowNote = "ordine non trovato";
      else if ((RANK[cur.cod_status ?? "pending"] ?? 0) > (RANK[mapped] ?? 0) && !(mapped === "delivered" || mapped === "returned" || mapped === "cancelled")) {
        flowNote = `no downgrade ${cur.cod_status} -> ${mapped}`;
      } else {
        const { error } = await supabase.from("orders").update({ cod_status: mapped, cod_status_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", cur.id);
        if (error) flowNote = `update err: ${error.message}`; else matched = true;
      }
    }
    note = autoNote ? (flowNote ? `${autoNote}; ${flowNote}` : autoNote) : flowNote;
  } else {
    note = "nessun id nel payload";
  }

  await supabase.from("widrop_events").insert({
    brand: BRAND, payload, order_ref: widropId, raw_status: rawStatus || null, mapped_status: mapped, matched, note,
  });
  return new Response(JSON.stringify({ ok: true, matched }), { status: 200, headers: { "Content-Type": "application/json" } });
});
