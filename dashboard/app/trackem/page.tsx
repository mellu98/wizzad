import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import DateRangePicker from "@/components/DateRangePicker";
import TrackemActions from "@/components/TrackemActions";
import TrackemTabs from "@/components/TrackemTabs";
import { getServerSupabase } from "@/lib/supabase";
import { MATCH_LABEL, SOURCE_LABEL } from "@/lib/trackem/types";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const num = new Intl.NumberFormat("it-IT", { useGrouping: true });

type DailyRow = {
  giorno: string; visitatori: number; sessioni: number;
  page_view: number; view_content: number; add_to_cart: number;
  initiate_checkout: number; purchase: number;
};
type SourceRow = { giorno: string; source: string; campaign_id: string | null; ordini: number; revenue: number; match_forte: number };
type CampRow = { giorno: string; campaign_id: string | null; spend: number; ordini: number; revenue: number; roas: number | null; cpa: number | null };
type AccRow = { giorno: string; ordini_totali: number; ordini_attribuiti: number; match_forte: number; accuratezza_pct: number };
type EventRow = { event_id: string; event_name: string; occurred_at: string; url: string | null; value: number | null; order_ref: string | null; forwarded: Record<string, { ok?: boolean; error?: string; skipped?: string }> | null };
type PaceRow = {
  cpa_target: number; cpa_breakeven: number; spesa_oggi: number; ordini_oggi: number;
  cpa_oggi: number | null; budget_residuo_target: number; budget_residuo_breakeven: number; ora_corrente: number;
};
type AttrRow = { order_ref: string; order_created_at: string | null; revenue: number; source: string; campaign_id: string | null; matched_by: string };

const EVENT_LABEL: Record<string, string> = {
  page_view: "Pagina", view_content: "Prodotto", add_to_cart: "Carrello",
  initiate_checkout: "Checkout", purchase: "Acquisto", lead: "Lead",
};

function pct(a: number, b: number) {
  if (!b) return "—";
  return (100 * a / b).toFixed(1).replace(".", ",") + "%";
}

export default async function TrackemPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const BRAND = await brandAttivo();
  const sp = await searchParams;
  const supabase = getServerSupabase();

  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const start = new Date(today);
  start.setDate(start.getDate() - 27);
  const from = sp.from ?? iso(start);
  const to = sp.to ?? iso(today);
  const toEnd = to + "T23:59:59.999Z";

  const [dailyRes, srcRes, campRes, accRes, evRes, attrRes, paceRes] = await Promise.all([
    supabase.from("v_trackem_daily").select("*").eq("brand", BRAND).gte("giorno", from).lte("giorno", to).order("giorno", { ascending: false }),
    supabase.from("v_trackem_source_daily").select("*").eq("brand", BRAND).gte("giorno", from).lte("giorno", to),
    supabase.from("v_trackem_campaign_performance").select("*").eq("brand", BRAND).gte("giorno", from).lte("giorno", to),
    supabase.from("v_trackem_accuracy").select("*").eq("brand", BRAND).gte("giorno", from).lte("giorno", to).order("giorno", { ascending: false }),
    supabase.from("trackem_events").select("event_id, event_name, occurred_at, url, value, order_ref, forwarded").eq("brand", BRAND).order("occurred_at", { ascending: false }).limit(25),
    supabase.from("trackem_attribution").select("order_ref, order_created_at, revenue, source, campaign_id, matched_by").eq("brand", BRAND).gte("order_created_at", from).lte("order_created_at", toEnd).order("order_created_at", { ascending: false }).limit(30),
    supabase.from("v_today_pace").select("*").eq("brand", BRAND).maybeSingle(),
  ]);

  const error = dailyRes.error?.message ?? srcRes.error?.message ?? campRes.error?.message ?? accRes.error?.message ?? null;
  const daily = (dailyRes.data as DailyRow[]) ?? [];
  const sources = (srcRes.data as SourceRow[]) ?? [];
  const camps = (campRes.data as CampRow[]) ?? [];
  const acc = (accRes.data as AccRow[]) ?? [];
  const events = (evRes.data as EventRow[]) ?? [];
  const attrib = (attrRes.data as AttrRow[]) ?? [];
  const pace = paceRes.data as PaceRow | null;

  const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + (Number(f(r)) || 0), 0);

  const visitatori = sum(daily, (r) => r.visitatori);
  const sessioni = sum(daily, (r) => r.sessioni);
  const carrelli = sum(daily, (r) => r.add_to_cart);
  const checkout = sum(daily, (r) => r.initiate_checkout);
  const acquisti = sum(daily, (r) => r.purchase);

  const ordiniTot = sum(acc, (r) => r.ordini_totali);
  const ordiniAttr = sum(acc, (r) => r.ordini_attribuiti);
  const accuratezza = ordiniTot > 0 ? (100 * ordiniAttr / ordiniTot) : 0;

  const spesa = sum(camps, (r) => r.spend);
  const revenueAttr = sum(camps, (r) => r.revenue);
  const ordiniCamp = sum(camps, (r) => r.ordini);
  const roas = spesa > 0 ? revenueAttr / spesa : null;
  const cpa = ordiniCamp > 0 ? spesa / ordiniCamp : null;

  // Aggregazione per campagna sull'intero periodo (la view è per giorno).
  const perCamp = new Map<string, { spend: number; ordini: number; revenue: number }>();
  for (const c of camps) {
    const k = c.campaign_id ?? "—";
    const cur = perCamp.get(k) ?? { spend: 0, ordini: 0, revenue: 0 };
    cur.spend += Number(c.spend) || 0;
    cur.ordini += Number(c.ordini) || 0;
    cur.revenue += Number(c.revenue) || 0;
    perCamp.set(k, cur);
  }
  const campagne = [...perCamp.entries()]
    .map(([campaign_id, v]) => ({ campaign_id, ...v, roas: v.spend > 0 ? v.revenue / v.spend : null, cpa: v.ordini > 0 ? v.spend / v.ordini : null }))
    .sort((a, b) => b.spend - a.spend);

  const perSource = new Map<string, { ordini: number; revenue: number; forte: number }>();
  for (const s of sources) {
    const cur = perSource.get(s.source) ?? { ordini: 0, revenue: 0, forte: 0 };
    cur.ordini += Number(s.ordini) || 0;
    cur.revenue += Number(s.revenue) || 0;
    cur.forte += Number(s.match_forte) || 0;
    perSource.set(s.source, cur);
  }
  const sorgenti = [...perSource.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.revenue - a.revenue);

  const vuoto = daily.length === 0 && events.length === 0;

  return (
    <div className="shell">
      <Sidebar active="Track'em" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Tracking</span><span>/</span><span className="cur">Track&apos;em</span>
          </div>
          <DateRangePicker from={from} to={to} basePath="/trackem" />
        </div>

        <TrackemTabs />

        {pace && (
          <div className="tk-oggi">
            <div className="tk-oggi-t">Oggi, ore {pace.ora_corrente}</div>
            <div className="tk-oggi-g">
              <div><span>Spesa</span><b>{eur.format(Number(pace.spesa_oggi))}</b></div>
              <div><span>Ordini</span><b>{num.format(Number(pace.ordini_oggi))}</b></div>
              <div>
                <span>CPA di oggi</span>
                <b className={pace.cpa_oggi == null ? "" : Number(pace.cpa_oggi) <= Number(pace.cpa_target) ? "tk-good" : Number(pace.cpa_oggi) <= Number(pace.cpa_breakeven) ? "tk-warn" : "tk-bad"}>
                  {pace.cpa_oggi != null ? eur.format(Number(pace.cpa_oggi)) : "—"}
                </b>
              </div>
              <div><span>Target</span><b>{eur.format(Number(pace.cpa_target))}</b></div>
              <div className="tk-oggi-hi">
                <span>Puoi ancora spendere</span>
                <b>{eur.format(Number(pace.budget_residuo_target))}</b>
              </div>
            </div>
            <p className="tk-oggi-n">
              Restando al CPA target sugli ordini gia arrivati oggi. Fino al break-even il margine e{" "}
              {eur.format(Number(pace.budget_residuo_breakeven))}. Il dato di oggi e rumoroso per costruzione:
              e un ritmo, non un verdetto.
            </p>
          </div>
        )}

        {error && <div className="error-box"><strong>Errore:</strong> {error}</div>}

        {vuoto && (
          <div className="panel tk-empty">
            <div className="tk-empty-ic">◎</div>
            <h3>Track&apos;em non sta ancora ricevendo eventi</h3>
            <p>
              Serve una riga di script sul negozio. Da quel momento ogni visita, carrello,
              checkout e acquisto arriva qui, e ogni ordine viene legato alla campagna che l&apos;ha pagato.
            </p>
            <Link className="tk-cta" href="/trackem/setup">Installa Track&apos;em →</Link>
          </div>
        )}

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">Fatturato attribuito</span></div>
              <div className="value">{eur.format(revenueAttr)}</div>
              <div className="detail">{num.format(ordiniCamp)} ordini legati a una campagna</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
              <div className="head"><span className="label">ROAS reale</span></div>
              <div className="value">{roas != null ? roas.toFixed(2).replace(".", ",") + "×" : "—"}</div>
              <div className="detail">su {eur.format(spesa)} di spesa reale</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
              <div className="head"><span className="label">CPA</span></div>
              <div className="value">{cpa != null ? eur.format(cpa) : "—"}</div>
              <div className="detail">costo per ordine attribuito</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
              <div className="head"><span className="label">Accuratezza</span></div>
              <div className="value">{ordiniTot ? accuratezza.toFixed(1).replace(".", ",") + "%" : "—"}</div>
              <div className="detail">{num.format(ordiniAttr)} di {num.format(ordiniTot)} ordini agganciati</div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Funnel del periodo</h3>
              <TrackemActions />
            </div>
            <div className="tk-funnel">
              {[
                { l: "Visitatori", v: visitatori, base: visitatori },
                { l: "Sessioni", v: sessioni, base: visitatori },
                { l: "Carrelli", v: carrelli, base: sessioni },
                { l: "Checkout", v: checkout, base: carrelli },
                { l: "Acquisti", v: acquisti, base: checkout },
              ].map((s, i) => (
                <div className="tk-step" key={s.l}>
                  <div className="tk-step-v">{num.format(s.v)}</div>
                  <div className="tk-step-l">{s.l}</div>
                  <div className="tk-step-r">{i === 0 ? "—" : pct(s.v, s.base)}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Campagne — spesa reale contro fatturato attribuito</h3></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Campagna</th>
                    <th style={{ textAlign: "right" }}>Spesa</th>
                    <th style={{ textAlign: "right" }}>Ordini</th>
                    <th style={{ textAlign: "right" }}>Fatturato</th>
                    <th style={{ textAlign: "right" }}>ROAS</th>
                    <th style={{ textAlign: "right" }}>CPA</th>
                  </tr>
                </thead>
                <tbody>
                  {campagne.length === 0 && (
                    <tr><td colSpan={6} className="tk-muted">Nessuna campagna con spesa o fatturato nel periodo.</td></tr>
                  )}
                  {campagne.map((c) => (
                    <tr key={c.campaign_id}>
                      <td>{c.campaign_id}</td>
                      <td style={{ textAlign: "right" }}>{eur.format(c.spend)}</td>
                      <td style={{ textAlign: "right" }}>{num.format(c.ordini)}</td>
                      <td style={{ textAlign: "right" }}>{eur.format(c.revenue)}</td>
                      <td style={{ textAlign: "right" }} className={c.roas != null && c.roas >= 1 ? "tk-good" : c.roas != null ? "tk-bad" : ""}>
                        {c.roas != null ? c.roas.toFixed(2).replace(".", ",") + "×" : "—"}
                      </td>
                      <td style={{ textAlign: "right" }}>{c.cpa != null ? eur.format(c.cpa) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="sim-note">
              Il legame fra spesa e fatturato passa dall&apos;id campagna negli URL delle ads.
              Se questa tabella è vuota ma la spesa c&apos;è, mancano i parametri:{" "}
              <Link className="day-link" href="/trackem/setup">vedi il setup →</Link>
            </p>
          </div>
        </section>

        <section style={{ marginTop: 18 }} className="tk-cols">
          <div className="panel">
            <div className="panel-head"><h3>Da dove arriva il fatturato</h3></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Sorgente</th><th style={{ textAlign: "right" }}>Ordini</th><th style={{ textAlign: "right" }}>Fatturato</th><th style={{ textAlign: "right" }}>Match forte</th></tr>
                </thead>
                <tbody>
                  {sorgenti.length === 0 && <tr><td colSpan={4} className="tk-muted">Ancora nessun ordine attribuito.</td></tr>}
                  {sorgenti.map((s) => (
                    <tr key={s.source}>
                      <td>{SOURCE_LABEL[s.source] ?? s.source}</td>
                      <td style={{ textAlign: "right" }}>{num.format(s.ordini)}</td>
                      <td style={{ textAlign: "right" }}>{eur.format(s.revenue)}</td>
                      <td style={{ textAlign: "right" }}>{pct(s.forte, s.ordini)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Ordini attribuiti di recente</h3></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Ordine</th><th>Sorgente</th><th>Come</th><th style={{ textAlign: "right" }}>Valore</th></tr>
                </thead>
                <tbody>
                  {attrib.length === 0 && <tr><td colSpan={4} className="tk-muted">Nessun ordine nel periodo.</td></tr>}
                  {attrib.map((a) => (
                    <tr key={a.order_ref}>
                      <td>#{a.order_ref}</td>
                      <td>{SOURCE_LABEL[a.source] ?? a.source}</td>
                      <td><span className={`tk-match tk-match-${a.matched_by}`}>{MATCH_LABEL[a.matched_by] ?? a.matched_by}</span></td>
                      <td style={{ textAlign: "right" }}>{eur.format(Number(a.revenue) || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Ultimi eventi ricevuti</h3></div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Quando</th><th>Evento</th><th>Pagina</th><th>Valore</th><th>Meta</th></tr>
                </thead>
                <tbody>
                  {events.length === 0 && <tr><td colSpan={5} className="tk-muted">Nessun evento ricevuto finora.</td></tr>}
                  {events.map((e) => {
                    const meta = e.forwarded?.meta;
                    return (
                      <tr key={e.event_id}>
                        <td>{new Date(e.occurred_at).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                        <td>{EVENT_LABEL[e.event_name] ?? e.event_name}</td>
                        <td className="tk-url">{e.url ? e.url.replace(/^https?:\/\//, "").slice(0, 60) : "—"}</td>
                        <td>{e.value != null ? eur.format(Number(e.value)) : "—"}</td>
                        <td>
                          {!meta ? <span className="tk-muted">—</span>
                            : meta.ok ? <span className="tk-good">inviato</span>
                            : <span className="tk-bad" title={meta.error ?? meta.skipped ?? ""}>{meta.skipped ? "saltato" : "errore"}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
