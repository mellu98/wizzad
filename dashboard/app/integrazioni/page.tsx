import Sidebar from "@/components/Sidebar";
import IntegrationCard from "@/components/IntegrationCard";
import ShopifyCard from "@/components/ShopifyCard";
import { getServerSupabase } from "@/lib/supabase";
import { CONNECTORS, getSettings, toSafe, toShopifySafe } from "@/lib/integrations";

const OAUTH_MSG: Record<string, string> = {
  oauth_ok: "App autorizzata via OAuth. Premi «Verifica connessione».",
  missing_config: "✕ Prima salva Store domain e Client ID.",
  oauth_state_mismatch: "✕ Sessione OAuth scaduta, riprova.",
  oauth_hmac_invalid: "✕ Firma OAuth non valida.",
  oauth_exchange_failed: "✕ Scambio del token fallito: controlla Client ID/Secret.",
  oauth_no_token: "✕ Shopify non ha restituito un token.",
  oauth_unreachable: "✕ Shopify non raggiungibile durante l'OAuth.",
  oauth_bad_request: "✕ Callback OAuth incompleto.",
};

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

function dayShort(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

async function getMonitoring() {
  const supabase = getServerSupabase();
  const since7 = new Date();
  since7.setDate(since7.getDate() - 7);
  const since30 = new Date();
  since30.setDate(since30.getDate() - 30);

  const [ordersAll, orders7, lastOrder, ads, lastAds, cod, brands, rules, pnl30] =
    await Promise.all([
      supabase.from("orders").select("*", { count: "exact", head: true }),
      supabase
        .from("orders")
        .select("*", { count: "exact", head: true })
        .gte("created_at", since7.toISOString()),
      supabase
        .from("orders")
        .select("created_at")
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("ad_spend_daily")
        .select("spend")
        .gte("date", since30.toISOString().slice(0, 10)),
      supabase
        .from("ad_spend_daily")
        .select("date")
        .order("date", { ascending: false })
        .limit(1),
      supabase.from("orders").select("cod_status").eq("channel", "cod"),
      supabase.from("brands").select("*", { count: "exact", head: true }),
      supabase.from("integration_settings").select("connector", { count: "exact", head: true }),
      supabase
        .from("v_daily_pnl")
        .select("revenue, ad_spend")
        .gte("date", since30.toISOString().slice(0, 10)),
    ]);

  const adSum = (ads.data ?? []).reduce((a, r) => a + Number(r.spend), 0);
  const rev30 = (pnl30.data ?? []).reduce((a, r) => a + Number(r.revenue ?? 0), 0);
  const adSpend30 = (pnl30.data ?? []).reduce((a, r) => a + Number(r.ad_spend ?? 0), 0);
  const roas30 = adSpend30 > 0 ? rev30 / adSpend30 : null;
  const codRows = cod.data ?? [];
  const count = (st: string) => codRows.filter((r) => r.cod_status === st).length;

  return {
    ordersTotal: ordersAll.count ?? 0,
    orders7: orders7.count ?? 0,
    lastOrder: lastOrder.data?.[0]?.created_at ?? null,
    adSum,
    adRows: (ads.data ?? []).length,
    lastAds: lastAds.data?.[0]?.date ?? null,
    roas30,
    codPending: count("pending"),
    codDelivered: count("delivered"),
    codGiacenza: count("giacenza"),
    brands: brands.count ?? 0,
    dbOk: !ordersAll.error,
    rulesOk: !rules.error,
  };
}

export default async function Integrazioni({
  searchParams,
}: {
  searchParams: Promise<{ shopify?: string }>;
}) {
  const sp = await searchParams;
  const oauthNotice = sp.shopify ? (OAUTH_MSG[sp.shopify] ?? null) : null;

  let settings: Awaited<ReturnType<typeof getSettings>> = {};
  let mon: Awaited<ReturnType<typeof getMonitoring>> | null = null;
  let error: string | null = null;

  try {
    [settings, mon] = await Promise.all([getSettings(), getMonitoring()]);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const monitorFor = (id: string): { k: string; v: string }[] => {
    if (!mon) return [];
    if (id === "shopify")
      return [
        { k: "Ordini totali", v: String(mon.ordersTotal) },
        { k: "Ultimi 7 giorni", v: String(mon.orders7) },
        { k: "Ultimo ordine", v: dayShort(mon.lastOrder) },
        { k: "COD pending", v: String(mon.codPending) },
      ];
    if (id === "meta")
      return [
        { k: "Spesa 30gg", v: eur.format(mon.adSum) },
        { k: "ROAS 30gg", v: mon.roas30 != null ? `${mon.roas30.toFixed(2)}×` : "—" },
        { k: "Giorni con dati", v: String(mon.adRows) },
        { k: "Ultimo giorno", v: dayShort(mon.lastAds) },
      ];
    if (id === "widrop")
      return [
        { k: "COD consegnati", v: String(mon.codDelivered) },
        { k: "In giacenza", v: String(mon.codGiacenza) },
        { k: "In attesa esito", v: String(mon.codPending) },
      ];
    if (id === "supabase")
      return [
        { k: "Database", v: mon.dbOk ? "online" : "offline" },
        { k: "Brand", v: String(mon.brands) },
        { k: "Ordini", v: String(mon.ordersTotal) },
        { k: "Regole costo", v: mon.rulesOk ? "ok" : "—" },
      ];
    return [];
  };

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Impostazioni</span>
            <span>/</span>
            <span className="cur">Integrazioni</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 20 }}>
          <div className="greet">Connettori dati · stato e credenziali</div>
          <h1 style={{ fontSize: 26 }}>Integrazioni</h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Ogni fonte dati con il suo stato, le metriche di monitoraggio e le
            chiavi. Le chiavi sono salvate cifrate lato database e mostrate solo
            mascherate: puoi sovrascriverle e testare la connessione dal vivo.
          </p>
        </div>

        {error ? (
          <div className="error-box">
            <strong>Errore:</strong> {error}
          </div>
        ) : (
          <div className="int-grid">
            {CONNECTORS.map((def) => {
              if (def.id === "shopify") {
                const sh = toShopifySafe(settings.shopify);
                return (
                  <ShopifyCard
                    key="shopify"
                    accent={def.accent}
                    monitor={monitorFor("shopify")}
                    mode={sh.mode}
                    domain={sh.domain}
                    clientId={sh.clientId}
                    adminTokenMasked={sh.adminTokenMasked}
                    clientSecretMasked={sh.clientSecretMasked}
                    hasToken={sh.hasToken}
                    lastCheckAt={sh.lastCheckAt}
                    lastCheckOk={sh.lastCheckOk}
                    lastCheckDetail={sh.lastCheckDetail}
                    oauthNotice={oauthNotice}
                  />
                );
              }
              const safe = toSafe(def, settings[def.id]);
              // per WiDrop: costruisci l'URL webhook con il token (api key)
              let webhookUrl: string | null = null;
              if (def.id === "widrop") {
                const key = settings.widrop?.secrets?.api_key;
                const supaUrl = process.env.SUPABASE_URL ?? "";
                if (key && supaUrl) {
                  webhookUrl = `${supaUrl}/functions/v1/widrop-webhook?token=${key}`;
                }
              }
              return (
                <IntegrationCard
                  key={def.id}
                  id={def.id}
                  name={def.name}
                  icon={def.icon}
                  accent={def.accent}
                  blurb={def.blurb}
                  managed={def.managed}
                  configured={safe.configured}
                  fields={def.fields.map((f, i) => ({
                    name: f.name,
                    label: f.label,
                    secret: f.secret,
                    where: f.where,
                    placeholder: f.placeholder,
                    value: safe.fields[i].value,
                    masked: safe.fields[i].masked,
                  }))}
                  monitor={monitorFor(def.id)}
                  lastCheckAt={safe.lastCheckAt}
                  lastCheckOk={safe.lastCheckOk}
                  lastCheckDetail={safe.lastCheckDetail}
                  webhookUrl={webhookUrl}
                  backfill={def.id === "meta"}
                />
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
