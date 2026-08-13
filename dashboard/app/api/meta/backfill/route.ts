import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const API = "v21.0";

// POST { from?: 'YYYY-MM-DD', to?: 'YYYY-MM-DD' }
// Backfill storico della spesa Meta (Insights API, livello account, per giorno).
// Idempotente: upsert su ad_spend_daily (brand,date,account_id,campaign_id).
// Usa le credenziali salvate in Integrazioni (service role), come il cron.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { from?: string; to?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* body vuoto ok: usa i default */
  }

  const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const today = new Date().toISOString().slice(0, 10);
  const from = isDate(body.from) ? body.from! : "2026-05-01";
  const to = isDate(body.to) ? body.to! : today;

  if (from > to) {
    return NextResponse.json(
      { ok: false, error: "La data «da» è successiva alla data «a»." },
      { status: 400 }
    );
  }
  // limite di sicurezza: max 400 giorni per richiesta
  const spanDays = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (spanDays > 400) {
    return NextResponse.json(
      { ok: false, error: "Intervallo troppo ampio (max ~13 mesi per volta)." },
      { status: 400 }
    );
  }

  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  let account = config.account_id;
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Token Meta mancante. Salvalo qui sopra e riprova." },
      { status: 400 }
    );
  }
  if (!account) {
    return NextResponse.json(
      { ok: false, error: "Account ID mancante. Salvalo qui sopra e riprova." },
      { status: 400 }
    );
  }
  if (!account.startsWith("act_")) account = `act_${account}`;

  type InsightRow = { spend?: string; date_start: string };
  const rows: InsightRow[] = [];
  let url =
    `https://graph.facebook.com/${API}/${account}/insights` +
    `?level=account&fields=spend&time_increment=1` +
    `&time_range=${encodeURIComponent(JSON.stringify({ since: from, until: to }))}` +
    `&limit=500&access_token=${encodeURIComponent(token)}`;

  try {
    // paginazione difensiva (max 50 pagine)
    for (let i = 0; url && i < 50; i++) {
      const res = await fetch(url);
      const json = await res.json();
      if (json.error) {
        return NextResponse.json(
          { ok: false, error: `Meta: ${json.error.message?.slice(0, 180) ?? "errore API"}` },
          { status: 502 }
        );
      }
      for (const r of json.data ?? []) rows.push(r as InsightRow);
      url = json.paging?.next ?? "";
    }
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: `Rete Meta: ${e instanceof Error ? e.message : String(e)}` },
      { status: 502 }
    );
  }

  if (!rows.length) {
    return NextResponse.json({ ok: true, days: 0, total: 0, from, to, note: "Nessuna spesa nel periodo." });
  }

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
  if (error) {
    return NextResponse.json({ ok: false, error: `Salvataggio: ${error.message}` }, { status: 500 });
  }

  const total = upserts.reduce((a, r) => a + r.spend, 0);
  return NextResponse.json({ ok: true, days: upserts.length, total, from, to });
}
