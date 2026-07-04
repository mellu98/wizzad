// Backfill ordini Shopify via Admin GraphQL API.
// - paginato, idempotente (upsert su shopify_id)
// - stesso mapping della Edge Function shopify-webhook
// - non sovrascrive mai cod_status già avanzato da WiDrop (vedi nota sotto)
//
// Uso:  tsx ingest/shopify.ts --from 2026-05-01 [--brand onyx]
//
// Richiede sul token Admin API gli scope: read_orders + read_all_orders
// (quest'ultimo per leggere ordini più vecchi di 60 giorni).

import { db } from "../lib/db.js";
import { config } from "../lib/config.js";
import { detectChannel, numericId, type OrderItem } from "../lib/shopify-map.js";

const API_VERSION = "2025-01";

type Args = { from: string; brand: string };

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const get = (flag: string, def: string) => {
    const i = a.indexOf(flag);
    return i >= 0 && a[i + 1] ? a[i + 1] : def;
  };
  return { from: get("--from", "2026-05-01"), brand: get("--brand", "onyx") };
}

type GqlOrder = {
  id: string;
  name: string;
  createdAt: string;
  paymentGatewayNames: string[];
  totalPriceSet: { shopMoney: { amount: string } };
  lineItems: {
    edges: {
      node: {
        sku: string | null;
        quantity: number;
        originalUnitPriceSet: { shopMoney: { amount: string } };
      };
    }[];
  };
};

const QUERY = `
query($cursor: String, $q: String) {
  orders(first: 100, after: $cursor, query: $q, sortKey: CREATED_AT) {
    edges {
      node {
        id
        name
        createdAt
        paymentGatewayNames
        totalPriceSet { shopMoney { amount } }
        lineItems(first: 100) {
          edges { node { sku quantity originalUnitPriceSet { shopMoney { amount } } } }
        }
      }
    }
    pageInfo { hasNextPage endCursor }
  }
}`;

async function gql(cursor: string | null, q: string): Promise<{
  orders: GqlOrder[];
  hasNext: boolean;
  endCursor: string | null;
}> {
  const res = await fetch(
    `https://${config.shopifyDomain}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": config.shopifyToken,
      },
      body: JSON.stringify({ query: QUERY, variables: { cursor, q } }),
    }
  );
  if (!res.ok) {
    throw new Error(`Shopify HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors) {
    throw new Error(`Shopify GraphQL: ${JSON.stringify(json.errors)}`);
  }
  const conn = json.data.orders;
  return {
    orders: conn.edges.map((e: { node: GqlOrder }) => e.node),
    hasNext: conn.pageInfo.hasNextPage,
    endCursor: conn.pageInfo.endCursor,
  };
}

function mapOrder(o: GqlOrder, brand: string) {
  const channel = detectChannel(o.paymentGatewayNames);
  const items: OrderItem[] = o.lineItems.edges.map((e) => ({
    sku: e.node.sku,
    qty: e.node.quantity,
    price: Number(e.node.originalUnitPriceSet.shopMoney.amount),
  }));
  return {
    brand,
    shopify_id: numericId(o.id),
    order_number: o.name,
    created_at: o.createdAt,
    channel,
    gross_total: Number(o.totalPriceSet.shopMoney.amount),
    items,
    updated_at: new Date().toISOString(),
    // NB: cod_status volutamente OMESSO. Sull'insert resta null; sull'update
    // non viene toccato, così un esito già scritto da WiDrop non si perde.
  };
}

async function main() {
  const { from, brand } = parseArgs();
  const q = `created_at:>=${from}`;
  console.log(`Backfill Shopify · brand=${brand} · da ${from}\n`);

  let cursor: string | null = null;
  let total = 0;
  const rows: ReturnType<typeof mapOrder>[] = [];

  do {
    const { orders, hasNext, endCursor } = await gql(cursor, q);
    for (const o of orders) rows.push(mapOrder(o, brand));
    total += orders.length;
    cursor = hasNext ? endCursor : null;
    process.stdout.write(`  scaricati ${total} ordini...\r`);
    if (cursor) await new Promise((r) => setTimeout(r, 350)); // gentile coi rate limit
  } while (cursor);

  console.log(`\n  totale ordini scaricati: ${total}`);

  // upsert idempotente a blocchi di 100
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const { error } = await db
      .from("orders")
      .upsert(chunk, { onConflict: "shopify_id" });
    if (error) throw new Error(`Upsert orders: ${error.message}`);
  }
  console.log(`  upsert completato (${rows.length} righe)`);

  // imposta 'pending' sui COD ancora senza esito (mai sovrascrive stati avanzati)
  const { error: upErr } = await db
    .from("orders")
    .update({ cod_status: "pending" })
    .eq("brand", brand)
    .eq("channel", "cod")
    .is("cod_status", null);
  if (upErr) throw new Error(`Update cod_status pending: ${upErr.message}`);

  // riepilogo per giorno/canale, per il confronto col foglio
  await printDailySummary(brand, from);
}

async function printDailySummary(brand: string, from: string) {
  const { data, error } = await db
    .from("orders")
    .select("created_at, channel, gross_total")
    .eq("brand", brand)
    .gte("created_at", from)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Query riepilogo: ${error.message}`);

  const byDay = new Map<
    string,
    { cardN: number; cardRev: number; codN: number; codRev: number }
  >();
  for (const o of data ?? []) {
    // giorno in Europe/Rome (convenzione del progetto)
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(o.created_at as string));
    const r =
      byDay.get(day) ?? { cardN: 0, cardRev: 0, codN: 0, codRev: 0 };
    if (o.channel === "card") {
      r.cardN++;
      r.cardRev += Number(o.gross_total);
    } else {
      r.codN++;
      r.codRev += Number(o.gross_total);
    }
    byDay.set(day, r);
  }

  console.log(`\nRiepilogo per giorno (carta / COD) — confronta col foglio:\n`);
  console.log("giorno       | carta n | carta €   | COD n | COD €");
  console.log("-------------|---------|-----------|-------|----------");
  let tcN = 0,
    tcR = 0,
    tdN = 0,
    tdR = 0;
  for (const [day, r] of [...byDay.entries()].sort()) {
    tcN += r.cardN;
    tcR += r.cardRev;
    tdN += r.codN;
    tdR += r.codRev;
    console.log(
      `${day} | ${String(r.cardN).padStart(7)} | ${r.cardRev
        .toFixed(2)
        .padStart(9)} | ${String(r.codN).padStart(5)} | ${r.codRev
        .toFixed(2)
        .padStart(8)}`
    );
  }
  console.log("-------------|---------|-----------|-------|----------");
  console.log(
    `TOTALE       | ${String(tcN).padStart(7)} | ${tcR
      .toFixed(2)
      .padStart(9)} | ${String(tdN).padStart(5)} | ${tdR.toFixed(2).padStart(8)}`
  );
}

main().catch((e) => {
  console.error("\n❌", e.message);
  process.exit(1);
});
