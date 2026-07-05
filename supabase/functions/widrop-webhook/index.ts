// Edge Function: riceve i webhook di WiDrop (aggiornamenti stato ordini COD).
//
// Sicurezza: l'URL che diamo a WiDrop contiene ?token=<API_KEY>. Verifichiamo
// che coincida con la api_key WiDrop salvata in integration_settings.
//
// Strategia: cattura SEMPRE il payload grezzo in widrop_events (per ispezionare
// il formato), poi prova a mappare lo stato su cod_status e ad aggiornare
// l'ordine corrispondente. Il mapping si rifinisce dopo aver visto un evento reale.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const BRAND = "onyx";

// Mappa lo stato WiDrop (testo libero, IT) sull'enum cod_status.
function mapStatus(raw: string): string | null {
  const s = (raw ?? "").toLowerCase();
  if (/consegnat|delivered|evaso/.test(s)) return "delivered";
  if (/giacenz/.test(s)) return "giacenza";
  if (/annullat|cancell|rifiut|storno|rimbors/.test(s)) return "cancelled";
  if (/res[oi]\b|return|rientr/.test(s)) return "returned";
  if (/transit|spedit|ship|in consegna|affidat|preso in carico|lavorazione|partit/.test(s))
    return "shipped";
  return null;
}

// Estrae il primo valore presente tra più chiavi candidate (case-insensitive,
// anche annidate a un livello).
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

const REF_KEYS = ["order_number", "ordernumber", "order_id", "orderid", "reference", "ref", "order", "external_id", "shopify_order", "name"];
const STATUS_KEYS = ["status", "stato", "state", "order_status", "shipment_status", "esito", "situazione"];
const TRACK_KEYS = ["tracking", "tracking_number", "trackingnumber", "awb", "ldv", "waybill"];

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // verifica token
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? req.headers.get("x-api-key") ?? "";
  const { data: st } = await supabase
    .from("integration_settings")
    .select("secrets")
    .eq("connector", "widrop")
    .single();
  const expected = (st?.secrets as Record<string, string> | null)?.api_key;
  if (!expected || token !== expected) {
    return new Response("Unauthorized", { status: 401 });
  }

  const raw = await req.text();
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw);
  } catch {
    // cattura comunque il corpo grezzo per ispezione
    await supabase.from("widrop_events").insert({ payload: { _raw: raw }, note: "JSON non valido" });
    return new Response("Bad JSON", { status: 400 });
  }

  const ref = pick(payload, REF_KEYS);
  const tracking = pick(payload, TRACK_KEYS);
  const rawStatus = pick(payload, STATUS_KEYS) ?? "";
  const mapped = mapStatus(rawStatus);

  // prova a trovare l'ordine: per numero (cifre) o per tracking
  let matched = false;
  let note: string | null = null;
  if (mapped && (ref || tracking)) {
    const digits = ref ? ref.replace(/\D/g, "") : "";
    let orderRow: { id: number } | null = null;

    if (digits) {
      const { data } = await supabase
        .from("orders")
        .select("id, order_number")
        .eq("brand", BRAND)
        .ilike("order_number", `%${digits}%`)
        .limit(2);
      if (data && data.length === 1) orderRow = data[0];
      else if (data && data.length > 1) note = `ref ambiguo (${digits})`;
    }

    if (orderRow) {
      const { error } = await supabase
        .from("orders")
        .update({ cod_status: mapped, cod_status_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("id", orderRow.id);
      if (error) note = `update err: ${error.message}`;
      else matched = true;
    } else if (!note) {
      note = "ordine non trovato";
    }
  } else if (!mapped) {
    note = `stato non mappato: "${rawStatus}"`;
  } else {
    note = "nessun riferimento ordine nel payload";
  }

  await supabase.from("widrop_events").insert({
    payload,
    order_ref: ref ?? tracking,
    raw_status: rawStatus || null,
    mapped_status: mapped,
    matched,
    note,
  });

  return new Response(JSON.stringify({ ok: true, matched }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
