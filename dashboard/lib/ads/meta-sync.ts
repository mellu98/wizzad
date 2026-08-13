import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

// Ingestione Meta a livello inserzione: anagrafica (cosa esiste e se è acceso)
// e insights giornalieri (quanto è costato e cosa ha prodotto).
//
// Prima di questo, Jarvis ingeriva Meta solo a livello account, con una riga
// unica e campaign_id = '_all': nessuna decisione per inserzione era possibile.
//
// Tutto è idempotente sulla chiave naturale: Meta ritocca i numeri per ~72h,
// quindi reingerire gli stessi giorni è la norma, non l'eccezione.

const API = "v21.0";

export type SyncAdsResult = {
  ok: boolean;
  skipped?: boolean;
  detail: string;
  entita?: number;
  giorni?: number;
  righe?: number;
  spesa?: number;
};

type Paged<T> = { data?: T[]; paging?: { next?: string }; error?: { message?: string } };

async function fetchAll<T>(url: string, maxPagine = 25): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = url;
  for (let i = 0; next && i < maxPagine; i += 1) {
    const res = await fetch(next);
    const json = (await res.json()) as Paged<T>;
    if (json.error) throw new Error(json.error.message?.slice(0, 200) ?? "errore API Meta");
    for (const row of json.data ?? []) out.push(row);
    next = json.paging?.next;
  }
  return out;
}

type AdRow = {
  id: string;
  name?: string;
  status?: string;
  effective_status?: string;
  created_time?: string;
  adset?: { id: string; name?: string; status?: string; daily_budget?: string; lifetime_budget?: string };
  campaign?: { id: string; name?: string; status?: string; objective?: string };
};

/** Anagrafica: serve per sapere cosa è attivo, non solo quanto ha speso. */
export async function syncMetaEntities(): Promise<SyncAdsResult> {
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  let account = config.account_id;
  if (!token || !account) return { ok: false, skipped: true, detail: "Meta non configurato" };
  if (!account.startsWith("act_")) account = `act_${account}`;

  let ads: AdRow[];
  try {
    ads = await fetchAll<AdRow>(
      `https://graph.facebook.com/${API}/${account}/ads` +
      `?fields=${encodeURIComponent("id,name,status,effective_status,created_time,adset{id,name,status,daily_budget,lifetime_budget},campaign{id,name,status,objective}")}` +
      `&limit=200&access_token=${encodeURIComponent(token)}`
    );
  } catch (e) {
    return { ok: false, detail: `Anagrafica Meta: ${e instanceof Error ? e.message : String(e)}` };
  }

  const now = new Date().toISOString();
  const righe = new Map<string, Record<string, unknown>>();

  for (const ad of ads) {
    righe.set(ad.id, {
      brand: BRAND, entity_id: ad.id, level: "ad", name: ad.name ?? null,
      status: ad.status ?? null, effective_status: ad.effective_status ?? null,
      parent_id: ad.adset?.id ?? null,
      campaign_id: ad.campaign?.id ?? null, adset_id: ad.adset?.id ?? null,
      created_time: ad.created_time ?? null, updated_at: now,
    });
    if (ad.adset?.id && !righe.has(ad.adset.id)) {
      // Meta restituisce i budget in centesimi: qui diventano euro, perché in
      // tutto il sistema gli importi sono euro e mai centesimi.
      const daily = ad.adset.daily_budget ? Number(ad.adset.daily_budget) / 100 : null;
      const life = ad.adset.lifetime_budget ? Number(ad.adset.lifetime_budget) / 100 : null;
      righe.set(ad.adset.id, {
        brand: BRAND, entity_id: ad.adset.id, level: "adset", name: ad.adset.name ?? null,
        status: ad.adset.status ?? null, effective_status: ad.adset.status ?? null,
        parent_id: ad.campaign?.id ?? null,
        campaign_id: ad.campaign?.id ?? null, adset_id: ad.adset.id,
        daily_budget: daily, lifetime_budget: life, updated_at: now,
      });
    }
    if (ad.campaign?.id && !righe.has(ad.campaign.id)) {
      righe.set(ad.campaign.id, {
        brand: BRAND, entity_id: ad.campaign.id, level: "campaign", name: ad.campaign.name ?? null,
        status: ad.campaign.status ?? null, effective_status: ad.campaign.status ?? null,
        parent_id: null, campaign_id: ad.campaign.id,
        objective: ad.campaign.objective ?? null, updated_at: now,
      });
    }
  }

  if (righe.size === 0) return { ok: true, detail: "Nessuna inserzione nell'account", entita: 0 };

  const supabase = getServerSupabase();
  const { error } = await supabase.from("meta_entities")
    .upsert([...righe.values()], { onConflict: "brand,entity_id" });
  if (error) return { ok: false, detail: `Salvataggio anagrafica: ${error.message}` };

  const attive = ads.filter((a) => a.effective_status === "ACTIVE").length;
  return { ok: true, detail: `${righe.size} entità · ${attive} inserzioni attive`, entita: righe.size };
}

type InsightRow = {
  date_start: string;
  ad_id?: string;
  adset_id?: string;
  campaign_id?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  clicks?: string;
  inline_link_clicks?: string;
  frequency?: string;
  actions?: { action_type: string; value: string }[];
  action_values?: { action_type: string; value: string }[];
};

// Meta espone lo stesso acquisto sotto più nomi. Prendere il primo che c'è, in
// quest'ordine, evita di contarlo due volte.
const CHIAVI_ACQUISTO = ["purchase", "offsite_conversion.fb_pixel_purchase", "omni_purchase"];
function estrai(lista: { action_type: string; value: string }[] | undefined): number {
  if (!lista) return 0;
  for (const chiave of CHIAVI_ACQUISTO) {
    const trovato = lista.find((a) => a.action_type === chiave);
    if (trovato) return Number(trovato.value) || 0;
  }
  return 0;
}

/** Insights giornalieri per inserzione. `daysBack` copre la finestra di ritocco. */
export async function syncMetaInsights(daysBack = 7): Promise<SyncAdsResult> {
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("meta");
  const token = secrets.access_token;
  let account = config.account_id;
  if (!token || !account) return { ok: false, skipped: true, detail: "Meta non configurato" };
  if (!account.startsWith("act_")) account = `act_${account}`;

  const oggi = new Date();
  const da = new Date();
  da.setDate(oggi.getDate() - daysBack);
  const since = da.toISOString().slice(0, 10);
  const until = oggi.toISOString().slice(0, 10);

  let rows: InsightRow[];
  try {
    rows = await fetchAll<InsightRow>(
      `https://graph.facebook.com/${API}/${account}/insights` +
      `?level=ad&time_increment=1` +
      `&fields=${encodeURIComponent("ad_id,adset_id,campaign_id,spend,impressions,reach,clicks,inline_link_clicks,frequency,actions,action_values")}` +
      `&time_range=${encodeURIComponent(JSON.stringify({ since, until }))}` +
      `&limit=500&access_token=${encodeURIComponent(token)}`
    );
  } catch (e) {
    return { ok: false, detail: `Insights Meta: ${e instanceof Error ? e.message : String(e)}` };
  }

  if (rows.length === 0) return { ok: true, detail: "Nessun dato nel periodo", righe: 0 };

  const upserts = rows
    .filter((r) => r.ad_id)
    .map((r) => ({
      brand: BRAND,
      date: r.date_start,
      ad_id: r.ad_id as string,
      adset_id: r.adset_id ?? null,
      campaign_id: r.campaign_id ?? null,
      account_id: account,
      impressions: Number(r.impressions ?? 0),
      reach: Number(r.reach ?? 0),
      clicks: Number(r.clicks ?? 0),
      link_clicks: Number(r.inline_link_clicks ?? 0),
      spend: Number(r.spend ?? 0),
      frequency: r.frequency != null ? Number(r.frequency) : null,
      meta_purchases: estrai(r.actions),
      meta_value: estrai(r.action_values),
      updated_at: new Date().toISOString(),
    }));

  const supabase = getServerSupabase();
  const { error } = await supabase.from("meta_insights_daily")
    .upsert(upserts, { onConflict: "brand,date,ad_id" });
  if (error) return { ok: false, detail: `Salvataggio insights: ${error.message}` };

  // Riallineo ad_spend_daily, che è la fonte del P&L esistente. Le vecchie
  // righe aggregate con campaign_id='_all' vanno rimosse per i giorni appena
  // ingeriti, altrimenti la spesa viene contata due volte.
  const perGiornoCampagna = new Map<string, { date: string; campaign_id: string; spend: number }>();
  for (const u of upserts) {
    const cid = u.campaign_id ?? "_sconosciuta";
    const k = `${u.date}|${cid}`;
    const cur = perGiornoCampagna.get(k) ?? { date: u.date, campaign_id: cid, spend: 0 };
    cur.spend += u.spend;
    perGiornoCampagna.set(k, cur);
  }
  const giorni = [...new Set(upserts.map((u) => u.date))];
  await supabase.from("ad_spend_daily")
    .delete().eq("brand", BRAND).eq("campaign_id", "_all").in("date", giorni);
  const spesaUpserts = [...perGiornoCampagna.values()].map((v) => ({
    brand: BRAND, date: v.date, account_id: account as string, campaign_id: v.campaign_id, spend: v.spend,
  }));
  const spesaErr = await supabase.from("ad_spend_daily")
    .upsert(spesaUpserts, { onConflict: "brand,date,account_id,campaign_id" });
  if (spesaErr.error) return { ok: false, detail: `Riallineo spesa: ${spesaErr.error.message}` };

  const tot = upserts.reduce((a, r) => a + r.spend, 0);
  return {
    ok: true,
    detail: `${upserts.length} righe · ${giorni.length} giorni · €${tot.toFixed(2)}`,
    righe: upserts.length, giorni: giorni.length, spesa: tot,
  };
}

/** Anagrafica + insights in un colpo solo. */
export async function syncMetaAds(daysBack = 7): Promise<SyncAdsResult> {
  const BRAND = await brandAttivo();
  const ent = await syncMetaEntities();
  if (!ent.ok && !ent.skipped) return ent;
  const ins = await syncMetaInsights(daysBack);
  if (!ins.ok) return ins;
  return {
    ok: true,
    detail: `${ent.detail} · ${ins.detail}`,
    entita: ent.entita, righe: ins.righe, giorni: ins.giorni, spesa: ins.spesa,
  };
}
