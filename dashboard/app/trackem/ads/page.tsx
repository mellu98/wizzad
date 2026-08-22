import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TrackemTabs from "@/components/TrackemTabs";
import AdsManager, { type RigaAds, type Livello } from "@/components/AdsManager";
import AdsSyncButton from "@/components/AdsSyncButton";
import DateRangePicker from "@/components/DateRangePicker";
import { getServerSupabase } from "@/lib/supabase";
import { mediana, valutaAd, type RigaAd, type SoglieBrand } from "@/lib/ads/verdict";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

type WindowRow = {
  ad_id: string; adset_id: string | null; campaign_id: string | null;
  ad_name: string | null; adset_name: string | null; campaign_name: string | null;
  status: string | null; effective_status: string | null; adset_daily_budget: number | null;
  spend: number; impressions: number; clicks: number; link_clicks: number;
  frequency: number | null; meta_purchases: number; meta_value: number;
  ordini_reali: number; consegnati: number; terminali: number; valore_ordini: number;
  cpm: number | null; ctr: number | null; cpa_meta: number | null;
  cpa_reale: number | null; cpa_consegnato: number | null; roas_reale: number | null;
  delivery_rate_ad: number | null; cvr: number | null;
  dal: string | null; al: string | null;
};

type Soglie = {
  cpa_target: number; cpa_breakeven: number; delivery_rate: number | null;
  decision_window_days: number; kill_multiple: number; min_orders_for_verdict: number;
  target_net_margin: number;
};

type Entity = {
  entity_id: string; level: string; name: string | null;
  status: string | null; effective_status: string | null;
  campaign_id: string | null; adset_id: string | null; daily_budget: number | null;
};

/** Somma le righe figlie in una riga di livello superiore. */
function aggrega(
  id: string, level: Livello, name: string, righe: WindowRow[],
  ent: Entity | undefined, soglie: SoglieBrand
): RigaAds {
  const s = righe.reduce((a, r) => ({
    spend: a.spend + Number(r.spend ?? 0),
    impressions: a.impressions + Number(r.impressions ?? 0),
    link_clicks: a.link_clicks + Number(r.link_clicks ?? 0),
    meta_purchases: a.meta_purchases + Number(r.meta_purchases ?? 0),
    meta_value: a.meta_value + Number(r.meta_value ?? 0),
    ordini_reali: a.ordini_reali + Number(r.ordini_reali ?? 0),
    consegnati: a.consegnati + Number(r.consegnati ?? 0),
    terminali: a.terminali + Number(r.terminali ?? 0),
    valore_ordini: a.valore_ordini + Number(r.valore_ordini ?? 0),
    freqSum: a.freqSum + (r.frequency != null ? Number(r.frequency) : 0),
    freqN: a.freqN + (r.frequency != null ? 1 : 0),
  }), {
    spend: 0, impressions: 0, link_clicks: 0, meta_purchases: 0, meta_value: 0,
    ordini_reali: 0, consegnati: 0, terminali: 0, valore_ordini: 0, freqSum: 0, freqN: 0,
  });

  const frequency = s.freqN > 0 ? s.freqSum / s.freqN : null;
  const cpm = s.impressions > 0 ? (1000 * s.spend) / s.impressions : null;
  const ctr = s.impressions > 0 ? (100 * s.link_clicks) / s.impressions : null;
  const cvr = s.link_clicks > 0 && s.ordini_reali > 0 ? (100 * s.ordini_reali) / s.link_clicks : null;
  const delivery = s.terminali > 0 ? s.consegnati / s.terminali : null;

  const perVerdetto: RigaAd = {
    ad_id: id, spend: s.spend, ordini_reali: s.ordini_reali, meta_purchases: s.meta_purchases,
    consegnati: s.consegnati, terminali: s.terminali, impressions: s.impressions,
    link_clicks: s.link_clicks, frequency, ctr, cpm, cvr,
    delivery_rate_ad: delivery, effective_status: ent?.effective_status ?? null,
  };

  return {
    id, level, name,
    campaign_id: righe[0]?.campaign_id ?? ent?.campaign_id ?? null,
    adset_id: level === "ad" ? (righe[0]?.adset_id ?? null) : level === "adset" ? id : null,
    status: ent?.status ?? righe[0]?.status ?? null,
    effective_status: ent?.effective_status ?? righe[0]?.effective_status ?? null,
    budget: ent?.daily_budget ?? null,
    spend: s.spend, impressions: s.impressions, link_clicks: s.link_clicks,
    frequency, meta_purchases: s.meta_purchases, meta_value: s.meta_value,
    ordini_reali: s.ordini_reali, consegnati: s.consegnati, terminali: s.terminali,
    valore_ordini: s.valore_ordini,
    cpm, ctr,
    cpa_meta: s.meta_purchases > 0 ? s.spend / s.meta_purchases : null,
    cpa_reale: s.ordini_reali > 0 ? s.spend / s.ordini_reali : null,
    cpa_consegnato: s.consegnati > 0 ? s.spend / s.consegnati : null,
    roas_reale: s.spend > 0 ? s.valore_ordini / s.spend : null,
    delivery_rate_ad: delivery,
    esito: valutaAd(perVerdetto, soglie),
  };
}

/** Oggi in Europe/Rome, come tutte le aggregazioni giornaliere del sistema. */
function oggiRoma(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
function shiftGiorni(iso: string, giorni: number): string {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + giorni);
  return d.toISOString().slice(0, 10);
}

// Gli stati COD terminali: su questi si misura la consegna.
const TERMINALI = new Set(["delivered", "cancelled", "giacenza", "returned"]);

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const sp = await searchParams;

  const sogRes = await supabase.from("v_cpa_target")
    .select("cpa_target, cpa_breakeven, delivery_rate, decision_window_days, kill_multiple, min_orders_for_verdict, target_net_margin, lookback_days")
    .eq("brand", BRAND).maybeSingle();
  const sog = sogRes.data as (Soglie & { lookback_days?: number }) | null;

  // Il periodo: come su Meta — preset e calendario, in URL. Il default resta
  // la finestra di osservazione delle soglie: è quella su cui i verdetti
  // hanno senso statistico.
  const oggi = oggiRoma();
  const lookback = Number(sog?.lookback_days ?? 14) || 14;
  const to = isDate(sp.to) ? sp.to! : oggi;
  const from = isDate(sp.from) ? sp.from! : shiftGiorni(to, -(lookback - 1));
  // periodo precedente di pari lunghezza, adiacente: il confronto alla Meta
  const lunghezza = Math.round((new Date(to + "T00:00:00Z").getTime() - new Date(from + "T00:00:00Z").getTime()) / 864e5) + 1;
  const prevTo = shiftGiorni(from, -1);
  const prevFrom = shiftGiorni(prevTo, -(lunghezza - 1));

  const [insRes, prevRes, entRes, attrRes, coperturaRes] = await Promise.all([
    supabase.from("meta_insights_daily")
      .select("ad_id, adset_id, campaign_id, spend, impressions, clicks, link_clicks, frequency, meta_purchases, meta_value")
      .eq("brand", BRAND).gte("date", from).lte("date", to).limit(20000),
    supabase.from("meta_insights_daily")
      .select("spend, meta_purchases")
      .eq("brand", BRAND).gte("date", prevFrom).lte("date", prevTo).limit(20000),
    supabase.from("meta_entities").select("entity_id, level, name, status, effective_status, campaign_id, adset_id, daily_budget").eq("brand", BRAND),
    supabase.from("trackem_attribution")
      .select("ad_id, order_id, revenue")
      .eq("brand", BRAND).not("ad_id", "is", null)
      .gte("order_created_at", from + "T00:00:00+02:00").lte("order_created_at", to + "T23:59:59+02:00"),
    supabase.from("trackem_attribution").select("matched_by").eq("brand", BRAND).gte("order_created_at", new Date(Date.now() - 30 * 864e5).toISOString()),
  ]);

  type InsRow = { ad_id: string; adset_id: string | null; campaign_id: string | null; spend: number; impressions: number; clicks: number; link_clicks: number; frequency: number | null; meta_purchases: number; meta_value: number };
  const giorniIns = (insRes.data as InsRow[]) ?? [];

  // Gli ordini attribuiti alle inserzioni del periodo, con l'esito COD vero.
  type AttrRow = { ad_id: string; order_id: number | null; revenue: number };
  const attrRows = (attrRes.data as AttrRow[]) ?? [];
  const ordineIds = [...new Set(attrRows.map((a) => a.order_id).filter((x): x is number => x != null))];
  const statoPerOrdine = new Map<number, string>();
  if (ordineIds.length > 0) {
    const { data: ordini } = await supabase.from("orders").select("id, cod_status").eq("brand", BRAND).in("id", ordineIds);
    for (const o of ((ordini as { id: number; cod_status: string | null }[]) ?? [])) statoPerOrdine.set(o.id, o.cod_status ?? "");
  }
  const attrPerAd = new Map<string, { ordini: number; consegnati: number; terminali: number; valore: number }>();
  for (const a of attrRows) {
    const cur = attrPerAd.get(a.ad_id) ?? { ordini: 0, consegnati: 0, terminali: 0, valore: 0 };
    cur.ordini += 1; cur.valore += Number(a.revenue ?? 0);
    const st = a.order_id != null ? statoPerOrdine.get(a.order_id) ?? "" : "";
    if (st === "delivered") cur.consegnati += 1;
    if (TERMINALI.has(st)) cur.terminali += 1;
    attrPerAd.set(a.ad_id, cur);
  }

  // Aggregazione per inserzione sul periodo scelto: stessa forma di
  // v_ads_window, ma sul range chiesto dall'URL invece che sulla finestra fissa.
  const perAd = new Map<string, WindowRow>();
  for (const g of giorniIns) {
    const r = perAd.get(g.ad_id) ?? {
      ad_id: g.ad_id, adset_id: g.adset_id, campaign_id: g.campaign_id,
      ad_name: null, adset_name: null, campaign_name: null,
      status: null, effective_status: null, adset_daily_budget: null,
      spend: 0, impressions: 0, clicks: 0, link_clicks: 0,
      frequency: null, meta_purchases: 0, meta_value: 0,
      ordini_reali: 0, consegnati: 0, terminali: 0, valore_ordini: 0,
      cpm: null, ctr: null, cpa_meta: null, cpa_reale: null, cpa_consegnato: null,
      roas_reale: null, delivery_rate_ad: null, cvr: null, dal: from, al: to,
    } as WindowRow;
    r.spend += Number(g.spend ?? 0); r.impressions += Number(g.impressions ?? 0);
    r.clicks += Number(g.clicks ?? 0); r.link_clicks += Number(g.link_clicks ?? 0);
    r.meta_purchases += Number(g.meta_purchases ?? 0); r.meta_value += Number(g.meta_value ?? 0);
    if (g.frequency != null) r.frequency = r.frequency == null ? Number(g.frequency) : (Number(r.frequency) + Number(g.frequency)) / 2;
    perAd.set(g.ad_id, r);
  }
  for (const [adId, a] of attrPerAd) {
    const r = perAd.get(adId); if (!r) continue;
    r.ordini_reali = a.ordini; r.consegnati = a.consegnati; r.terminali = a.terminali; r.valore_ordini = a.valore;
  }
  for (const r of perAd.values()) {
    r.cpm = r.impressions > 0 ? (1000 * r.spend) / r.impressions : null;
    r.ctr = r.impressions > 0 ? (100 * r.link_clicks) / r.impressions : null;
    r.cvr = r.link_clicks > 0 && r.ordini_reali > 0 ? (100 * r.ordini_reali) / r.link_clicks : null;
    r.cpa_meta = r.meta_purchases > 0 ? r.spend / r.meta_purchases : null;
    r.cpa_reale = r.ordini_reali > 0 ? r.spend / r.ordini_reali : null;
    r.cpa_consegnato = r.consegnati > 0 ? r.spend / r.consegnati : null;
    r.roas_reale = r.spend > 0 ? r.valore_ordini / r.spend : null;
    r.delivery_rate_ad = r.terminali > 0 ? r.consegnati / r.terminali : null;
  }
  const rows = [...perAd.values()];

  // Il confronto alla Meta: stesso numero di giorni, subito prima.
  type PrevRow = { spend: number; meta_purchases: number };
  const prev = ((prevRes.data as PrevRow[]) ?? []).reduce(
    (a, r) => ({ spend: a.spend + Number(r.spend ?? 0), acquisti: a.acquisti + Number(r.meta_purchases ?? 0) }),
    { spend: 0, acquisti: 0 });
  const cur = rows.reduce((a, r) => ({ spend: a.spend + r.spend, acquisti: a.acquisti + r.meta_purchases, ordini: a.ordini + r.ordini_reali }), { spend: 0, acquisti: 0, ordini: 0 });
  const confronto = {
    spend: prev.spend > 0 ? (100 * (cur.spend - prev.spend)) / prev.spend : null,
    acquisti: prev.acquisti > 0 ? (100 * (cur.acquisti - prev.acquisti)) / prev.acquisti : null,
    cpa: prev.acquisti > 0 && cur.acquisti > 0
      ? (100 * (cur.spend / cur.acquisti - prev.spend / prev.acquisti)) / (prev.spend / prev.acquisti) : null,
  };
  const entities = (entRes.data as Entity[]) ?? [];
  const attr = (coperturaRes.data as { matched_by: string }[]) ?? [];
  const copertura = attr.length > 0 ? attr.filter((a) => a.matched_by !== "none").length / attr.length : 0;

  const entById = new Map(entities.map((e) => [e.entity_id, e]));

  const soglie: SoglieBrand = {
    cpaTarget: Number(sog?.cpa_target ?? 0),
    cpaBreakeven: Number(sog?.cpa_breakeven ?? 0),
    killMultiple: Number(sog?.kill_multiple ?? 2),
    minOrdini: Number(sog?.min_orders_for_verdict ?? 3),
    deliveryRate: sog?.delivery_rate != null ? Number(sog.delivery_rate) : null,
    ctrMediana: mediana(rows.map((r) => (r.ctr != null ? Number(r.ctr) : null))),
    cpmMediana: mediana(rows.map((r) => (r.cpm != null ? Number(r.cpm) : null))),
    cvrMediana: mediana(rows.map((r) => (r.cvr != null ? Number(r.cvr) : null))),
  };

  // Tre livelli dalla stessa base: le inserzioni sono le righe, gruppi e
  // campagne sono le loro somme. Un verdetto ha senso a ogni livello.
  const perGruppo = new Map<string, WindowRow[]>();
  const perCampagna = new Map<string, WindowRow[]>();
  for (const r of rows) {
    if (r.adset_id) perGruppo.set(r.adset_id, [...(perGruppo.get(r.adset_id) ?? []), r]);
    if (r.campaign_id) perCampagna.set(r.campaign_id, [...(perCampagna.get(r.campaign_id) ?? []), r]);
  }

  const righe: RigaAds[] = [
    ...[...perCampagna.entries()].map(([id, rs]) =>
      aggrega(id, "campaign", entById.get(id)?.name ?? rs[0]?.campaign_name ?? `Campagna ${id}`, rs, entById.get(id), soglie)),
    ...[...perGruppo.entries()].map(([id, rs]) =>
      aggrega(id, "adset", entById.get(id)?.name ?? rs[0]?.adset_name ?? `Gruppo ${id}`, rs, entById.get(id), soglie)),
    ...rows.map((r) =>
      aggrega(r.ad_id, "ad", entById.get(r.ad_id)?.name ?? r.ad_name ?? `Inserzione ${r.ad_id}`, [r], entById.get(r.ad_id), soglie)),
  ];

  const daDecidere = righe.filter((r) => r.level === "ad" && (r.esito.verdetto === "stacca" || r.esito.verdetto === "modifica"));
  const daStaccare = righe.filter((r) => r.level === "ad" && r.esito.verdetto === "stacca");
  const sprecato = daStaccare.reduce((a, r) => a + r.spend, 0);

  // Lo stato-onboarding (mai sincronizzato) è diverso da «niente in questo
  // periodo»: il primo si risolve col sync, il secondo cambiando le date.
  const maiSincronizzato = entities.length === 0;
  const vuoto = rows.length === 0 && maiSincronizzato;
  const periodoVuoto = rows.length === 0 && !maiSincronizzato;

  return (
    <div className="shell">
      <Sidebar active="Track'em" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Tracking</span><span>/</span><span className="cur">Inserzioni</span>
          </div>
          {/* Il periodo come su Meta: preset, calendario, URL. Il default è la
              finestra delle soglie — quella su cui i verdetti hanno senso. */}
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <DateRangePicker from={from} to={to} basePath="/trackem/ads" hideAll align="right" />
            <AdsSyncButton />
          </div>
        </div>

        <TrackemTabs />

        {periodoVuoto && (
          <div className="panel tk-empty" style={{ marginTop: 12 }}>
            <h3>Nessuna spesa nel periodo scelto</h3>
            <p>Dal {from} al {to} Meta non ha righe per queste inserzioni. Allarga il periodo dal selettore in alto, o premi «Aggiorna da Meta» se il periodo è recente.</p>
          </div>
        )}

        {/* Il confronto alla Meta: stesso numero di giorni, subito prima. Un
            numero senza il suo ieri è un numero a metà. */}
        {!vuoto && !periodoVuoto && (
          <div className="am-confronto">
            <span>Periodo <b>{from === to ? from : `${from} → ${to}`}</b> vs i {lunghezza} giorni prima:</span>
            <span>spesa <b>{eur.format(cur.spend)}</b>{confronto.spend != null && (
              <em className={confronto.spend <= 0 ? "giu" : "su"}> {confronto.spend > 0 ? "+" : ""}{confronto.spend.toFixed(0)}%</em>)}</span>
            <span>acquisti Meta <b>{Math.round(cur.acquisti)}</b>{confronto.acquisti != null && (
              <em className={confronto.acquisti >= 0 ? "giu" : "su"}> {confronto.acquisti > 0 ? "+" : ""}{confronto.acquisti.toFixed(0)}%</em>)}</span>
            {confronto.cpa != null && (
              <span>CPA Meta{" "}
                <em className={confronto.cpa <= 0 ? "giu" : "su"}>{confronto.cpa > 0 ? "+" : ""}{confronto.cpa.toFixed(0)}%</em>
              </span>
            )}
            <span>ordini reali <b>{cur.ordini}</b></span>
          </div>
        )}

        {vuoto ? (
          <div className="panel tk-empty">
            <div className="tk-empty-ic">▤</div>
            <h3>Nessun dato per inserzione</h3>
            <p>
              La spesa che vedi nella pagina Meta Ads è <b>aggregata per giorno</b>: una riga sola,
              nessuna decisione possibile. Per i verdetti servono campagne, gruppi e inserzioni con
              i loro numeri giornalieri — si scaricano da qui, col bottone qui sotto (è lo stesso
              «Aggiorna da Meta» in alto). La connessione è già a posto: è solo un download mai fatto.
            </p>
            {/* L'azione DENTRO la pagina vuota: il vecchio bottone portava alla
                pagina della connessione — che è sana — e da lì si tornava qui
                confusi, con il download per inserzione mai partito. */}
            <AdsSyncButton />
          </div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">CPA target</span></div>
                  <div className="value">{sog ? eur.format(Number(sog.cpa_target)) : "—"}</div>
                  <div className="detail">
                    break-even {sog ? eur.format(Number(sog.cpa_breakeven)) : "—"} · margine{" "}
                    {sog ? (100 * Number(sog.target_net_margin)).toFixed(0) + "%" : "—"}
                  </div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Da decidere</span></div>
                  <div className="value">{daDecidere.length}</div>
                  <div className="detail">{daStaccare.length} da staccare · {daDecidere.length - daStaccare.length} da modificare</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">Speso da fermare</span></div>
                  <div className="value">{eur.format(sprecato)}</div>
                  <div className="detail">nelle inserzioni con verdetto “stacca”</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
                  <div className="head"><span className="label">Finestra</span></div>
                  <div className="value">{sog?.decision_window_days ?? 7} giorni</div>
                  <div className="detail">attribuzione al {(100 * copertura).toFixed(0)}% degli ordini</div>
                </div>
              </div>
            </section>

            <section style={{ marginTop: 18, marginBottom: 24 }}>
              <div className="panel">
                <AdsManager
                  righe={righe}
                  cpaTarget={sog ? Number(sog.cpa_target) : null}
                  cpaBreakeven={sog ? Number(sog.cpa_breakeven) : null}
                  attribuzioneParziale={copertura < 0.6}
                />
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
