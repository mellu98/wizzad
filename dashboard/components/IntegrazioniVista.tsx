import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import IntegrationCard from "@/components/IntegrationCard";
import ShopifyCard from "@/components/ShopifyCard";
import { getServerSupabase } from "@/lib/supabase";
import { CONNECTORS, getSettings, toSafe, toShopifySafe } from "@/lib/integrations";
import { utenteCorrente } from "@/lib/auth";
import { brandAttivo } from "@/lib/brand";
import { LINGUA_DEFAULT } from "@/lib/lingue";
import { CONNETTORI_COMMERCE } from "@/lib/moduli";
import { leggiConto } from "@/lib/account";
import { linguaUI } from "@/lib/i18n/attiva";
import LinguaBrand from "@/components/LinguaBrand";
import { statoArchivio } from "@/lib/archivio";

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


const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

function dayShort(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

async function getMonitoring(BRAND: string) {
  const supabase = getServerSupabase();
  const since7 = new Date();
  since7.setDate(since7.getDate() - 7);
  const since30 = new Date();
  since30.setDate(since30.getDate() - 30);

  const [ordersAll, orders7, lastOrder, ads, lastAds, cod, brands, rules, pnl30] =
    await Promise.all([
      // Il filtro per brand su TUTTE e tre: senza, la pagina di un tenant
      // nuovo mostrava gli ordini di un altro. L'audit non lo vedeva perche'
      // il blocco Promise.all contiene «brand» piu' sotto, e il controllo
      // guarda il blocco intero: un motivo in piu' per non fidarsi di un
      // controllo solo.
      supabase.from("orders").select("*", { count: "exact", head: true }).eq("brand", BRAND),
      supabase
        .from("orders")
        .select("*", { count: "exact", head: true }).eq("brand", BRAND)
        .gte("created_at", since7.toISOString()),
      supabase
        .from("orders")
        .select("created_at").eq("brand", BRAND)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("ad_spend_daily")
        .select("spend")
        .eq("brand", BRAND)
        .gte("date", since30.toISOString().slice(0, 10)),
      supabase
        .from("ad_spend_daily")
        .select("date")
        .eq("brand", BRAND)
        .order("date", { ascending: false })
        .limit(1),
      supabase.from("orders").select("cod_status").eq("brand", BRAND).eq("channel", "cod"),
      supabase.from("brands").select("*", { count: "exact", head: true }),
      supabase.from("integration_settings").select("connector", { count: "exact", head: true }).eq("brand", BRAND),
      supabase
        .from("v_daily_pnl")
        .select("revenue, ad_spend").eq("brand", BRAND)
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

type Unmatched = { widrop_id: string; ultimo_stato: string | null; eventi: number; ultimo: string };

async function getUnmatchedWidrop(BRAND: string): Promise<Unmatched[]> {
  const supabase = getServerSupabase();
  // eventi WiDrop il cui order_ref non è nella mappa: raggruppa per ordine
  const { data: events } = await supabase
    .from("widrop_events")
    .select("order_ref, raw_status, received_at")
    .eq("brand", BRAND)
    .not("order_ref", "is", null)
    .order("received_at", { ascending: false })
    .limit(2000);
  const { data: mapRows } = await supabase.from("widrop_order_map").select("widrop_id").eq("brand", BRAND);
  const inMap = new Set((mapRows ?? []).map((r) => (r as { widrop_id: string }).widrop_id));

  const byId = new Map<string, Unmatched>();
  for (const e of (events ?? []) as { order_ref: string; raw_status: string | null; received_at: string }[]) {
    if (inMap.has(e.order_ref)) continue;
    const cur = byId.get(e.order_ref);
    if (!cur) {
      byId.set(e.order_ref, {
        widrop_id: e.order_ref,
        ultimo_stato: e.raw_status,
        eventi: 1,
        ultimo: e.received_at,
      });
    } else {
      cur.eventi++;
      if (!cur.ultimo_stato && e.raw_status) cur.ultimo_stato = e.raw_status;
    }
  }
  return [...byId.values()].sort((a, b) => b.ultimo.localeCompare(a.ultimo));
}

const CONNETTORI_V1 = new Set<string>(["claude", "kie", "elevenlabs"]);

export async function IntegrazioniVista({
  searchParams,
  senzaGuscio = false,
}: {
  searchParams: Promise<{ shopify?: string }>;
  /** dentro il guscio di wizzad.ai: niente sidebar dello Studio, niente briciole */
  senzaGuscio?: boolean;
}) {
  // Chi sta guardando: senza sessione i segreti restano mascherati.
  const utente = await utenteCorrente();
  // Su quale account: le chiavi sono per-brand, e va detto in pagina.
  const BRAND = await brandAttivo();
  const conto = await (async () => {
    try {
      const { data } = await getServerSupabase()
        .from("accounts").select("name, lingua, lingua_ui").eq("brand", BRAND).maybeSingle();
      return (data as { name: string; lingua: string | null; lingua_ui: string | null } | null);
    } catch { return null; }
  })();
  const nomeBrand = conto?.name ?? BRAND;
  const linguaContenuti = conto?.lingua ?? LINGUA_DEFAULT;
  // Quella davvero in uso, non quella dell'account: se hai scelto una lingua
  // su questo browser, il pannello deve segnare quella — altrimenti dice una
  // cosa e ne mostra un'altra.
  const linguaInterfaccia = await linguaUI();
  const { moduli } = await leggiConto(BRAND);
  const sp = await searchParams;
  const oauthNotice = sp.shopify ? (OAUTH_MSG[sp.shopify] ?? null) : null;
  // Gli eventi WiDrop sono del modulo COMMERCE: un piano solo-Studio non ha
  // ordini, e mostrargli un pannello di esiti di consegna — anche vuoto — e'
  // una stanza chiusa a chiave in casa d'altri. Non si legge nemmeno.
  const haCommerce = moduli.includes("commerce");
  let unmatched: Unmatched[] = [];
  if (haCommerce) {
    try {
      unmatched = await getUnmatchedWidrop(BRAND);
    } catch {
      unmatched = [];
    }
  }

  let settings: Awaited<ReturnType<typeof getSettings>> = {};
  let mon: Awaited<ReturnType<typeof getMonitoring>> | null = null;
  let error: string | null = null;

  try {
    [settings, mon] = await Promise.all([getSettings(), getMonitoring(BRAND)]);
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

  const Esterno = ({ children }: { children: React.ReactNode }) => senzaGuscio
    ? <div className="wz-integrazioni">{children}</div>
    : <div className="shell"><Sidebar active="Integrazioni" /><main className="main">{children}</main></div>;

  return (
    <Esterno>
        {!senzaGuscio && (
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Impostazioni</span>
            <span>/</span>
            <span className="cur">Integrazioni</span>
          </div>
        </div>
        )}

        {/* Dove finiscono video, foto e audio. Le chiavi AWS stanno fra le
            variabili d'ambiente del server, non in questa pagina: qui si
            vede solo se l'archivio su S3 è acceso, e cosa manca se è a metà. */}
        {(() => {
          const ar = statoArchivio();
          return (
            <div className={`panel int-archivio ${ar.errore ? "ko" : ""}`}>
              <b>Archivio dei file</b>
              <span>
                {ar.errore
                  ? ar.errore
                  : ar.dove === "AWS S3"
                    ? <>I file nuovi vanno su <b>AWS S3</b> (bucket <code>{ar.bucket}</code>, letti da <code>{ar.base}</code>). Quelli di prima restano dove sono e si leggono come sempre.</>
                    : <>I file vanno su <b>Supabase Storage</b> (bucket <code>studio</code>). Per passare ad AWS S3 servono le variabili d&apos;ambiente descritte in <code>docs/archivio-aws.md</code>.</>}
              </span>
            </div>
          );
        })()}
        <div className="hero" style={{ marginBottom: 20 }}>
          <div className="greet">Connettori dati · stato e credenziali</div>
          <h1 style={{ fontSize: 26 }}>Integrazioni</h1>
          {/* Di chi sono queste chiavi: con più account sulla stessa
              installazione, non saperlo è il modo più rapido per incollare la
              chiave giusta nel posto sbagliato. */}
          <div className="int-tenant">
            <span className="int-tenant-ic">▣</span>
            <span>
              Stai configurando <b>{nomeBrand}</b>{" "}
              <span className="tk-muted">({BRAND})</span>. Queste chiavi valgono solo per
              questo account: nessun altro brand le vede, e nessun altro brand te ne presta
              delle proprie.
            </span>
          </div>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Ogni fonte dati con il suo stato, le metriche di monitoraggio e le
            chiavi. Le chiavi sono salvate lato database e mostrate solo
            mascherate: puoi sovrascriverle e testare la connessione dal vivo.
          </p>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 6 }}>
            Per la parte creativa ci sono due pagine dedicate:{" "}
            <Link className="day-link" href="/studio/motori">Modelli e app</Link> (con quale
            motore genera lo Studio) e{" "}
            <Link className="day-link" href="/integrazioni/mcp">Collegamenti MCP</Link> (come entra
            il tuo Claude: wizzadd.ai, Higgsfield, ElevenLabs, KIE).
          </p>
        </div>

        {/* La lingua prima dei connettori: decide sia come leggi tu, sia come
            esce tutto quello che i connettori poi portano in giro. */}
        <div className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-head">
            <h3>Lingua</h3>
            <span className="tk-muted">il pannello che usi tu, e quello che legge il pubblico</span>
          </div>
          <LinguaBrand interfaccia={linguaInterfaccia} contenuti={linguaContenuti} nomeBrand={nomeBrand} />
        </div>

        {error ? (
          <div className="error-box">
            <strong>Errore:</strong> {error}
          </div>
        ) : (
          <div className="int-grid">
            {CONNECTORS.filter((def) =>
              // Chi ha solo lo Studio non ha niente da farsene di Shopify,
              // Meta o della logistica: le carte commerce compaiono solo se il
              // piano ha quel modulo.
              moduli.includes("commerce") || !CONNETTORI_COMMERCE.has(def.id)
            ).filter((def) =>
              // Dentro wizzad.ai restano le tre chiavi che la V1 usa davvero
              // (regola 7: se non serve adesso, resta fuori).
              !senzaGuscio || CONNETTORI_V1.has(def.id)
            ).map((def) => {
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
              // per WiDrop: costruisci l'URL webhook con il token (api key).
              //
              // Il token nell'URL vale quanto una password: chi ce l'ha può
              // scrivere stati di consegna, e uno stato di consegna falso
              // sposta il P&L. Senza sessione resta mascherato — finché
              // l'ambiente è aperto, questa pagina la vede chiunque.
              let webhookUrl: string | null = null;
              if (def.id === "widrop") {
                const key = settings.widrop?.secrets?.api_key;
                const supaUrl = process.env.SUPABASE_URL ?? "";
                if (key && supaUrl) {
                  webhookUrl = utente
                    ? `${supaUrl}/functions/v1/widrop-webhook?token=${key}`
                    : `${supaUrl}/functions/v1/widrop-webhook?token=•••••••• (accedi per vederlo)`;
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

        {haCommerce && (
        <section style={{ marginTop: 26 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Eventi WiDrop non agganciati</h3>
              <span className={`status-pill ${unmatched.length ? "ko" : "ok"}`}>
                <span className="d" />
                {unmatched.length} ordini
              </span>
            </div>
            <p className="sim-note" style={{ marginTop: 0, marginBottom: 12 }}>
              Ordini per cui WiDrop invia esiti ma il numero non è ancora nella
              mappa nome→ordine: i loro stati non entrano nel P&amp;L. Servono i
              nomi (dalle liste WiDrop) per collegarli.
            </p>
            {unmatched.length === 0 ? (
              <p className="sim-note" style={{ margin: 0 }}>
                Tutti gli eventi WiDrop sono agganciati. ✓
              </p>
            ) : (
              <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                <table>
                  <thead>
                    <tr>
                      <th>N° WiDrop</th>
                      <th>Ultimo stato</th>
                      <th>Eventi</th>
                      <th>Ultimo evento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unmatched.map((u) => (
                      <tr key={u.widrop_id}>
                        <td style={{ fontFamily: "ui-monospace, monospace" }}>{u.widrop_id}</td>
                        <td>{u.ultimo_stato ?? "—"}</td>
                        <td>{u.eventi}</td>
                        <td>{dayShort(u.ultimo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
        )}
    </Esterno>
  );
}
