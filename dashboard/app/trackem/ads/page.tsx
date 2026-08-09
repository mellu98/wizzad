import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TrackemTabs from "@/components/TrackemTabs";
import AdsManager, { type RigaAds, type Livello } from "@/components/AdsManager";
import AdsSyncButton from "@/components/AdsSyncButton";
import { getServerSupabase } from "@/lib/supabase";
import { mediana, valutaAd, type RigaAd, type SoglieBrand } from "@/lib/ads/verdict";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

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

export default async function AdsPage() {
  const supabase = getServerSupabase();
  const [winRes, sogRes, entRes, ordRes] = await Promise.all([
    supabase.from("v_ads_window").select("*").eq("brand", BRAND),
    supabase.from("v_cpa_target")
      .select("cpa_target, cpa_breakeven, delivery_rate, decision_window_days, kill_multiple, min_orders_for_verdict, target_net_margin")
      .eq("brand", BRAND).maybeSingle(),
    supabase.from("meta_entities").select("entity_id, level, name, status, effective_status, campaign_id, adset_id, daily_budget").eq("brand", BRAND),
    supabase.from("trackem_attribution").select("matched_by").eq("brand", BRAND).gte("order_created_at", new Date(Date.now() - 30 * 864e5).toISOString()),
  ]);

  const rows = (winRes.data as WindowRow[]) ?? [];
  const sog = sogRes.data as Soglie | null;
  const entities = (entRes.data as Entity[]) ?? [];
  const attr = (ordRes.data as { matched_by: string }[]) ?? [];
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

  const vuoto = rows.length === 0;

  return (
    <div className="shell">
      <Sidebar active="Track'em" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Tracking</span><span>/</span><span className="cur">Inserzioni</span>
          </div>
          <AdsSyncButton />
        </div>

        <TrackemTabs />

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
