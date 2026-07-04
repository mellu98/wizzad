// Edge Function: riceve i webhook Shopify orders/create e orders/updated.
// - VERIFICA la firma HMAC (X-Shopify-Hmac-Sha256); rifiuta richieste non firmate
// - determina channel (COD vs carta) dal gateway di pagamento
// - upsert idempotente su `orders` (chiave shopify_id)
// - NON sovrascrive cod_status già avanzato da WiDrop
//
// Segreti richiesti (Supabase → Edge Functions → Secrets):
//   SHOPIFY_WEBHOOK_SECRET   (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY sono già iniettati)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const BRAND = "onyx"; // v1 single-brand; in futuro si può derivare dallo shop domain

function detectChannel(gatewayNames: string[] = [], gateway = ""): "card" | "cod" {
  const hay = [...gatewayNames, gateway].join(" ").toLowerCase();
  if (/cash on delivery|contrassegno|\bcod\b|manual/.test(hay)) return "cod";
  return "card";
}

// HMAC-SHA256 del corpo grezzo, confronto in base64 (timing-safe)
async function validHmac(raw: string, header: string, secret: string): Promise<boolean> {
  if (!header) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  const digest = btoa(String.fromCharCode(...new Uint8Array(sig)));
  if (digest.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < digest.length; i++) diff |= digest.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

interface ShopifyLineItem {
  sku: string | null;
  quantity: number;
  price: string;
}
interface ShopifyOrder {
  id: number | string;
  name?: string;
  created_at: string;
  total_price: string;
  payment_gateway_names?: string[];
  gateway?: string;
  line_items?: ShopifyLineItem[];
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const secret = Deno.env.get("SHOPIFY_WEBHOOK_SECRET");
  if (!secret) {
    console.error("SHOPIFY_WEBHOOK_SECRET non configurato");
    return new Response("Server misconfigured", { status: 500 });
  }

  const raw = await req.text();
  const hmac = req.headers.get("X-Shopify-Hmac-Sha256") ?? "";
  if (!(await validHmac(raw, hmac, secret))) {
    return new Response("Invalid HMAC", { status: 401 });
  }

  let order: ShopifyOrder;
  try {
    order = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  const channel = detectChannel(order.payment_gateway_names, order.gateway);
  const items = (order.line_items ?? []).map((li) => ({
    sku: li.sku,
    qty: li.quantity,
    price: Number(li.price),
  }));

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // cod_status OMESSO: sull'insert resta null, sull'update non viene toccato
  const row = {
    brand: BRAND,
    shopify_id: String(order.id),
    order_number: order.name ?? null,
    created_at: order.created_at,
    channel,
    gross_total: Number(order.total_price),
    items,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("orders")
    .upsert(row, { onConflict: "shopify_id" });
  if (error) {
    console.error("upsert error:", error.message);
    return new Response("DB error", { status: 500 });
  }

  // COD appena creato senza esito → 'pending' (mai sovrascrive stati avanzati)
  if (channel === "cod") {
    await supabase
      .from("orders")
      .update({ cod_status: "pending" })
      .eq("shopify_id", row.shopify_id)
      .eq("channel", "cod")
      .is("cod_status", null);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
