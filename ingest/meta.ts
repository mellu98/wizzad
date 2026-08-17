// Backfill spesa Meta Ads (Insights API, livello account, per giorno).
// - idempotente: upsert su ad_spend_daily (brand,date,account_id,campaign_id)
// - credenziali da integration_settings (o env), come la dashboard
//
// Uso:  tsx ingest/meta.ts --from 2026-05-01 --to 2026-07-05 [--brand onyx]
//       (default: ultimi 3 giorni)

import { db } from "../lib/db.js";
import { getCreds } from "../lib/integrations.js";

const API = "v21.0";

function parseArgs() {
  const a = process.argv.slice(2);
  const get = (flag: string) => {
    const i = a.indexOf(flag);
    return i >= 0 && a[i + 1] ? a[i + 1] : null;
  };
  const today = new Date();
  const d3 = new Date();
  d3.setDate(today.getDate() - 3);
  return {
    from: get("--from") ?? d3.toISOString().slice(0, 10),
    to: get("--to") ?? today.toISOString().slice(0, 10),
    brand: get("--brand") ?? "onyx",
  };
}

type InsightRow = { spend?: string; date_start: string };

async function main() {
  const { from, to, brand } = parseArgs();
  // Le credenziali del brand che si sta ribaltando, non le prime che capitano.
  const { secrets, config } = await getCreds("meta", brand);
  const token = secrets.access_token;
  let account = config.account_id;
  if (!token) throw new Error("Meta access token mancante (salvalo in Integrazioni o META_ACCESS_TOKEN)");
  if (!account) throw new Error("Meta account_id mancante (salvalo in Integrazioni o META_ACCOUNT_ID)");
  if (!account.startsWith("act_")) account = `act_${account}`;

  console.log(`Backfill Meta · ${brand} · ${from} → ${to} · account ${account}\n`);

  const rows: InsightRow[] = [];
  let url =
    `https://graph.facebook.com/${API}/${account}/insights` +
    `?level=account&fields=spend&time_increment=1` +
    `&time_range=${encodeURIComponent(JSON.stringify({ since: from, until: to }))}` +
    `&limit=500&access_token=${encodeURIComponent(token)}`;

  while (url) {
    const res = await fetch(url);
    const json = await res.json();
    if (json.error) throw new Error(`Meta: ${json.error.message}`);
    for (const r of json.data ?? []) rows.push(r);
    url = json.paging?.next ?? "";
  }

  if (!rows.length) {
    console.log("Nessun dato di spesa nel periodo.");
    return;
  }

  const upserts = rows.map((r) => ({
    brand,
    date: r.date_start,
    account_id: account,
    campaign_id: "_all",
    spend: Number(r.spend ?? 0),
  }));

  const { error } = await db
    .from("ad_spend_daily")
    .upsert(upserts, { onConflict: "brand,date,account_id,campaign_id" });
  if (error) throw new Error(`Upsert ad_spend_daily: ${error.message}`);

  const tot = upserts.reduce((a, r) => a + r.spend, 0);
  console.log(`Giorni caricati: ${upserts.length} · spesa totale periodo: €${tot.toFixed(2)}`);
  for (const r of upserts) console.log(`  ${r.date}  €${r.spend.toFixed(2)}`);
}

main().catch((e) => {
  console.error("\n❌", e.message);
  process.exit(1);
});
