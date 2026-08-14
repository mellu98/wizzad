import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

// Logica di sincronizzazione on-demand, riusata dal pulsante «Sincronizza»
// della dashboard. Idempotente: upsert sulle chiavi naturali. Se un
// connettore non è configurato, viene saltato senza far fallire il resto.

const SHOPIFY_API = "2025-01";
const META_API = "v21.0";

export type SyncPart = {
  ok: boolean;
  skipped?: boolean;
  detail: string;
};

// ---- Shopify: nuovi ordini (finestra recente per updated_at) ----

function detectChannel(gatewayNames: string[] = []): "card" | "cod" {
  const hay = gatewayNames.join(" ").toLowerCase();
  if (/cash on delivery|contrassegno|\bcod\b|manual/.test(hay)) return "cod";
  return "card";
}
function numericId(id: string): string {
  const m = String(id).match(/(\d+)\s*$/);
  return m ? m[1] : String(id);
}

type GqlOrder = {
  id: string;
  name: string;
  createdAt: string;
  paymentGatewayNames: string[];
  totalPriceSet: { shopMoney: { amount: string } };
  lineItems: {
    edges: { node: { sku: string | null; quantity: number; originalUnitPriceSet: { shopMoney: { amount: string } } } }[];
  };
};

const QUERY = `
query($cursor: String, $q: String) {
  orders(first: 100, after: $cursor, query: $q, sortKey: CREATED_AT) {
    edges { node {
      id name createdAt paymentGatewayNames
      totalPriceSet { shopMoney { amount } }
      lineItems(first: 100) { edges { node { sku quantity originalUnitPriceSet { shopMoney { amount } } } } }
    } }
    pageInfo { hasNextPage endCursor }
  }
}`;

export async function syncShopify(daysBack = 14): Promise<SyncPart> {
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("shopify");
  const domain = config.domain;
  const token = secrets.admin_token;
  if (!domain || !token) return { ok: false, skipped: true, detail: "Shopify non configurato" };

  const since = new Date();
  since.setDate(since.getDate() - daysBack);
  const q = `updated_at:>=${since.toISOString().slice(0, 10)}`;

  const rows: Record<string, unknown>[] = [];
  let cursor: string | null = null;
  try {
    for (let i = 0; i < 30; i++) {
      const res: Response = await fetch(
        `https://${domain}/admin/api/${SHOPIFY_API}/graphql.json`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
          body: JSON.stringify({ query: QUERY, variables: { cursor, q } }),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.errors) throw new Error(JSON.stringify(json.errors).slice(0, 160));
      const conn = json.data.orders;
      for (const e of conn.edges as { node: GqlOrder }[]) {
        const o = e.node;
        rows.push({
          brand: BRAND,
          shopify_id: numericId(o.id),
          order_number: o.name,
          created_at: o.createdAt,
          channel: detectChannel(o.paymentGatewayNames),
          gross_total: Number(o.totalPriceSet.shopMoney.amount),
          items: o.lineItems.edges.map((li) => ({
            sku: li.node.sku,
            qty: li.node.quantity,
            price: Number(li.node.originalUnitPriceSet.shopMoney.amount),
          })),
          updated_at: new Date().toISOString(),
          // cod_status OMESSO: sull'insert resta null, sull'update non si tocca
          // (non sovrascrive un esito già scritto da WiDrop).
        });
      }
      if (!conn.pageInfo.hasNextPage) break;
      cursor = conn.pageInfo.endCursor;
    }
  } catch (e) {
    return { ok: false, detail: `Shopify: ${e instanceof Error ? e.message : String(e)}` };
  }

  if (!rows.length) return { ok: true, detail: "Nessun ordine nuovo" };

  const supabase = getServerSupabase();
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase
      .from("orders")
      .upsert(rows.slice(i, i + 100), { onConflict: "shopify_id" }).eq("brand", BRAND);
    if (error) return { ok: false, detail: `Salvataggio ordini: ${error.message}` };
  }
  // COD nuovi senza esito → pending (mai sovrascrive stati avanzati)
  await supabase
    .from("orders")
    .update({ cod_status: "pending" })
    .eq("brand", BRAND)
    .eq("channel", "cod")
    .is("cod_status", null);

  return { ok: true, detail: `${rows.length} ordini sincronizzati` };
}

// ---- Meta: spesa recente (ultimi N giorni, Meta ritocca i dati ~72h) ----

export async function syncMeta(daysBack = 4): Promise<SyncPart> {
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  let account = config.account_id;
  if (!token || !account) return { ok: false, skipped: true, detail: "Meta non configurato" };
  if (!account.startsWith("act_")) account = `act_${account}`;

  const today = new Date();
  const from = new Date();
  from.setDate(today.getDate() - daysBack);
  const since = from.toISOString().slice(0, 10);
  const until = today.toISOString().slice(0, 10);

  const rows: { spend?: string; date_start: string }[] = [];
  try {
    let url =
      `https://graph.facebook.com/${META_API}/${account}/insights` +
      `?level=account&fields=spend&time_increment=1` +
      `&time_range=${encodeURIComponent(JSON.stringify({ since, until }))}` +
      `&limit=500&access_token=${encodeURIComponent(token)}`;
    for (let i = 0; url && i < 20; i++) {
      const res = await fetch(url);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message?.slice(0, 160) ?? "errore API");
      for (const r of json.data ?? []) rows.push(r);
      url = json.paging?.next ?? "";
    }
  } catch (e) {
    return { ok: false, detail: `Meta: ${e instanceof Error ? e.message : String(e)}` };
  }

  if (!rows.length) return { ok: true, detail: "Nessuna spesa recente" };

  const upserts = rows.map((r) => ({
    brand: BRAND,
    date: r.date_start,
    account_id: account,
    campaign_id: "_all",
    spend: Number(r.spend ?? 0),
  }));
  const supabase = getServerSupabase();
  const { error } = await supabase
    .from("ad_spend_daily")
    .upsert(upserts, { onConflict: "brand,date,account_id,campaign_id" });
  if (error) return { ok: false, detail: `Salvataggio spesa: ${error.message}` };

  const tot = upserts.reduce((a, r) => a + r.spend, 0);
  return { ok: true, detail: `${upserts.length} giorni · €${tot.toFixed(2)}` };
}
