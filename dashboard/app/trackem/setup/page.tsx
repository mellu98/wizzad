import Link from "next/link";
import { headers } from "next/headers";
import Sidebar from "@/components/Sidebar";
import TrackemSelfTest from "@/components/TrackemSelfTest";
import TrackemTabs from "@/components/TrackemTabs";
import CopyBlock from "@/components/CopyBlock";
import { getServerSupabase } from "@/lib/supabase";
import { getCapiConfig } from "@/lib/trackem/capi";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

export default async function TrackemSetupPage() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "il-tuo-dominio.vercel.app";
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${proto}://${host}`;

  const supabase = getServerSupabase();
  const [evCount, lastEv, capi] = await Promise.all([
    supabase.from("trackem_events").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    supabase.from("trackem_events").select("occurred_at, event_name").eq("brand", BRAND).order("occurred_at", { ascending: false }).limit(1).maybeSingle(),
    getCapiConfig(),
  ]);

  const eventi = evCount.count ?? 0;
  const ultimo = lastEv.data as { occurred_at: string; event_name: string } | null;

  const snippet = `<script src="${base}/api/trackem/script" data-brand="onyx" defer></script>`;

  const purchase = `<!-- Shopify: pagina di ringraziamento / additional scripts -->
<script>
  trackem.purchase({
    order_ref: "{{ order.order_number }}",
    value: {{ order.total_price | divided_by: 100.0 }},
    currency: "{{ order.currency }}",
    email: "{{ order.email }}",
    phone: "{{ order.billing_address.phone }}",
    first_name: "{{ order.billing_address.first_name }}",
    last_name: "{{ order.billing_address.last_name }}",
    city: "{{ order.billing_address.city }}",
    zip: "{{ order.billing_address.zip }}",
    country: "{{ order.billing_address.country_code }}"
  });
</script>`;

  const altri = `// prodotto aperto
trackem.viewContent({ value: 39.90, props: { content_id: "onyx-bite" } });

// aggiunta al carrello
trackem.addToCart({ value: 39.90, props: { content_id: "onyx-bite" } });

// inizio checkout (fondamentale sul COD: è l'aggancio quando manca la thank-you page)
trackem.initiateCheckout({ value: 39.90 });`;

  const urlAds = `https://onyxsleep.it/prodotto?utm_source=meta&utm_medium=paid&utm_campaign={{campaign.id}}&utm_content={{adset.id}}&utm_term={{ad.id}}`;

  return (
    <div className="shell">
      <Sidebar active="Track'em" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Tracking</span><span>/</span>
            <Link className="day-link" href="/trackem">Track&apos;em</Link>
            <span>/</span><span className="cur">Installazione</span>
          </div>
        </div>

        <TrackemTabs />

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: eventi > 0 ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Raccolta eventi</span></div>
              <div className="value">{eventi > 0 ? "Attiva" : "Ferma"}</div>
              <div className="detail">
                {ultimo
                  ? `ultimo: ${ultimo.event_name} il ${new Date(ultimo.occurred_at).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`
                  : "nessun evento ancora ricevuto"}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: capi ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Meta Conversions API</span></div>
              <div className="value">{capi ? "Configurata" : "Da configurare"}</div>
              <div className="detail">
                {capi
                  ? `pixel ${capi.pixelId}${capi.testCode ? " · in modalità test" : ""}`
                  : <>manca pixel id o token — <Link className="day-link" href="/integrazioni/meta">Integrazioni → Meta →</Link></>}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">Eventi totali</span></div>
              <div className="value">{eventi.toLocaleString("it-IT")}</div>
              <div className="detail">dall&apos;installazione</div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>1 · Metti lo script sul negozio</h3>
              <TrackemSelfTest />
            </div>
            <p className="sim-note">
              Va nel <b>theme.liquid</b>, dentro <code>&lt;head&gt;</code>. Lo script è servito dal dominio di
              Jarvis, quindi non è una terza parte: gli adblock non lo rimuovono e i cookie restano first-party.
              Da solo traccia già le pagine viste.
            </p>
            <CopyBlock code={snippet} />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>2 · Dichiara l&apos;acquisto</h3></div>
            <p className="sim-note">
              È il pezzo che lega l&apos;ordine reale alla sessione. I dati di contatto vengono
              <b> hashati sul server</b> prima di partire verso Meta: in database non finiscono mai in chiaro.
            </p>
            <CopyBlock code={purchase} />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>3 · Gli altri eventi del funnel</h3></div>
            <p className="sim-note">
              Facoltativi ma consigliati: senza <code>initiate_checkout</code>, sugli ordini COD che non
              passano dalla thank-you page l&apos;attribuzione perde il suo unico appiglio.
            </p>
            <CopyBlock code={altri} />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>4 · Porta gli id campagna negli URL delle ads</h3></div>
            <p className="sim-note">
              Senza questo, Track&apos;em sa che l&apos;ordine viene da Meta ma non da quale campagna, e la
              tabella ROAS resta vuota. In Meta: <b>Ads Manager → Impostazioni traccia → Parametri URL</b>.
            </p>
            <CopyBlock code={urlAds} />
          </div>
        </section>

        <section style={{ marginTop: 18, marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Come funziona, in breve</h3></div>
            <ol className="tk-how">
              <li><b>Il browser</b> genera un id visitatore first-party e congela la sorgente della visita (utm, fbclid, fbp/fbc).</li>
              <li><b>Il collector</b> riceve l&apos;evento, lo deduplica per <code>event_id</code> e lo salva.</li>
              <li><b>L&apos;inoltro</b> manda lo stesso evento a Meta via Conversions API, con lo stesso <code>event_id</code>: Meta unisce browser e server invece di contarli due volte.</li>
              <li><b>L&apos;attribuzione</b> lega ogni ordine reale alla sessione — prima per id ordine, poi per checkout vicino — e scrive <i>come</i> l&apos;ha agganciato.</li>
              <li><b>Le view</b> incrociano il fatturato attribuito con la spesa reale: ROAS, CPA e accuratezza si calcolano lì, mai a mano.</li>
            </ol>
          </div>
        </section>
      </main>
    </div>
  );
}
