// Edge Function daily-sync (cron 06:00 Europe/Rome).
// Ri-scarica SEMPRE gli ultimi 3 giorni di spesa Meta (Meta corregge i dati
// retroattivamente; l'upsert su chiave unica gestisce le sovrascritture).
// In caso di errore NON scrive dati parziali e logga chiaramente.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const API = "v21.0";
const BRAND = "onyx";

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // credenziali Meta da integration_settings
  const { data: st } = await supabase
    .from("integration_settings")
    .select("secrets, config")
    .eq("connector", "meta")
    // Il brand, sempre: senza, con un secondo tenant collegato a Meta la
    // `.single()` esplodeva — o, con un solo tenant diverso da ONYX, la sua
    // spesa veniva scritta come spesa di ONYX.
    .eq("brand", BRAND)
    .single();
  const token = (st?.secrets as Record<string, string> | null)?.access_token;
  let account = (st?.config as Record<string, string> | null)?.account_id ?? "";
  if (!token || !account) {
    console.error("daily-sync: credenziali Meta mancanti, salto Meta");
    return new Response(JSON.stringify({ ok: false, reason: "meta creds missing" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (!account.startsWith("act_")) account = `act_${account}`;

  const today = new Date();
  const from = new Date();
  from.setDate(today.getDate() - 3);
  const since = from.toISOString().slice(0, 10);
  const until = today.toISOString().slice(0, 10);

  try {
    const rows: { spend?: string; date_start: string }[] = [];
    let url =
      `https://graph.facebook.com/${API}/${account}/insights` +
      `?level=account&fields=spend&time_increment=1` +
      `&time_range=${encodeURIComponent(JSON.stringify({ since, until }))}` +
      `&limit=500&access_token=${encodeURIComponent(token)}`;
    while (url) {
      const res = await fetch(url);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message);
      for (const r of json.data ?? []) rows.push(r);
      url = json.paging?.next ?? "";
    }

    if (rows.length) {
      const upserts = rows.map((r) => ({
        brand: BRAND,
        date: r.date_start,
        account_id: account,
        campaign_id: "_all",
        spend: Number(r.spend ?? 0),
      }));
      const { error } = await supabase
        .from("ad_spend_daily")
        .upsert(upserts, { onConflict: "brand,date,account_id,campaign_id" });
      if (error) throw error;
    }

    return new Response(JSON.stringify({ ok: true, days: rows.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    // NON scriviamo dati parziali: l'upsert è atomico sopra
    console.error("daily-sync Meta error:", e instanceof Error ? e.message : String(e));
    return new Response(
      JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
