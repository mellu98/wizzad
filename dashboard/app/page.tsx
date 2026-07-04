import { getServerSupabase } from "@/lib/supabase";
import DailyChart from "@/components/DailyChart";
import OrdersChart from "@/components/OrdersChart";
import Sparkline from "@/components/Sparkline";

export const dynamic = "force-dynamic";

type MonthlyRow = {
  brand: string;
  month: string;
  revenue: number | null;
  ad_spend: number | null;
  shipping: number | null;
  giacenze_cost: number | null;
  fees: number | null;
  manual_costs: number | null;
  net_profit: number | null;
};

type DailyRow = MonthlyRow & {
  date: string;
  orders_card: number | null;
  orders_cod: number | null;
  cod_delivered: number | null;
  cod_cancelled: number | null;
  cod_giacenze: number | null;
};

const eur = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
});

const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

function monthLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}

function dayLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function currentMonthStart(): string {
  const ym = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  return `${ym}-01`;
}

function todayRome(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function greeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Rome",
      hour: "2-digit",
      hour12: false,
    }).format(new Date())
  );
  if (hour < 12) return "Buongiorno";
  if (hour < 18) return "Buon pomeriggio";
  return "Buonasera";
}

function pct(cur: number, prev: number | null): number | null {
  if (prev === null || prev === 0) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

function Trend({ value }: { value: number | null }) {
  if (value === null) return <span className="trend flat">—</span>;
  const up = value >= 0;
  return (
    <span
      className={`trend ${up ? "up" : "down"}`}
      title="vs stesso periodo del mese scorso"
    >
      {up ? "↗" : "↘"} {up ? "+" : ""}
      {value.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%
    </span>
  );
}

function NetCell({ value }: { value: number | null }) {
  const v = n(value);
  return <td className={v >= 0 ? "num-good" : "num-bad"}>{fmt(v)}</td>;
}

type NavItem = {
  label: string;
  ic: string;
  active?: boolean;
  soon?: boolean;
  badge?: string;
};
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Panoramica", items: [{ label: "Dashboard", ic: "▚", active: true }] },
  {
    group: "Vendite",
    items: [
      { label: "Ordini", ic: "🛒", soon: true },
      { label: "Prodotti", ic: "◫", soon: true },
    ],
  },
  {
    group: "Analisi",
    items: [
      { label: "Analytics", ic: "◵", soon: true, badge: "Beta" },
      { label: "Giacenze", ic: "⧗", soon: true },
    ],
  },
  { group: "Altro", items: [{ label: "Impostazioni", ic: "⚙", soon: true }] },
];

export default async function Home() {
  let monthly: MonthlyRow[] = [];
  let daily: DailyRow[] = [];
  let loadError: string | null = null;

  try {
    const supabase = getServerSupabase();
    const since = new Date();
    since.setDate(since.getDate() - 60);
    const sinceIso = since.toISOString().slice(0, 10);

    const [monthlyRes, dailyRes] = await Promise.all([
      supabase
        .from("v_monthly_pnl")
        .select("*")
        .order("month", { ascending: false }),
      supabase
        .from("v_daily_pnl")
        .select("*")
        .gte("date", sinceIso)
        .order("date", { ascending: true }),
    ]);

    if (monthlyRes.error) throw monthlyRes.error;
    if (dailyRes.error) throw dailyRes.error;
    monthly = (monthlyRes.data as MonthlyRow[]) ?? [];
    daily = (dailyRes.data as DailyRow[]) ?? [];
  } catch (e) {
    loadError = e instanceof Error ? e.message : String(e);
  }

  const monthStart = currentMonthStart();
  const today = todayRome();
  const thisMonth = monthly.find((m) => m.month === monthStart);
  const monthDaily = daily.filter((d) => d.date >= monthStart);

  // confronto a parità di periodo: primi N giorni del mese scorso
  const daysElapsed = Number(today.slice(8, 10));
  const prevStart = new Date(monthStart + "T00:00:00");
  prevStart.setMonth(prevStart.getMonth() - 1);
  const prevStartIso = prevStart.toISOString().slice(0, 10);
  const prevEnd = new Date(prevStart);
  prevEnd.setDate(prevEnd.getDate() + daysElapsed - 1);
  const prevEndIso = prevEnd.toISOString().slice(0, 10);
  const prevPeriod = daily.filter(
    (d) => d.date >= prevStartIso && d.date <= prevEndIso
  );
  const prevOk = prevPeriod.length > 0;
  const sumPrev = (f: (d: DailyRow) => number) =>
    prevOk ? prevPeriod.reduce((a, d) => a + f(d), 0) : null;

  const ordersThisMonth = monthDaily.reduce(
    (a, d) => a + n(d.orders_card) + n(d.orders_cod),
    0
  );
  const giacenzeThisMonth = monthDaily.reduce(
    (a, d) => a + n(d.cod_giacenze),
    0
  );
  const deliveredThisMonth = monthDaily.reduce(
    (a, d) => a + n(d.cod_delivered),
    0
  );
  const codThisMonth = monthDaily.reduce((a, d) => a + n(d.orders_cod), 0);
  const deliveryRate =
    codThisMonth > 0 ? (deliveredThisMonth / codThisMonth) * 100 : null;

  const last = daily[daily.length - 1];
  const spark = (f: (d: DailyRow) => number) => monthDaily.slice(-14).map(f);

  const chartDaily = daily.slice(-30);
  const lineData = chartDaily.map((d) => ({
    date: d.date,
    revenue: n(d.revenue),
    net: n(d.net_profit),
  }));
  const barData = chartDaily.map((d) => ({
    date: d.date,
    card: n(d.orders_card),
    cod: n(d.orders_cod),
  }));

  const dailyDesc = [...daily].reverse();
  const hasData = monthly.length > 0 || daily.length > 0;

  const todayLabel = new Date(today + "T00:00:00").toLocaleDateString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const netRow = (b: string) => (
    <span className="brand-badge">
      <span className="chip">{b.slice(0, 2).toUpperCase()}</span>
      {b}
    </span>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">◈</span>
          <span>
            <span className="name">Jarvis</span>
            <br />
            <span className="tag">P&amp;L multi-brand</span>
          </span>
        </div>
        {NAV.map((sec) => (
          <div key={sec.group}>
            <div className="nav-group">{sec.group}</div>
            {sec.items.map((it) =>
              it.active ? (
                <a key={it.label} className="nav-item active" href="/">
                  <span className="ic">{it.ic}</span>
                  {it.label}
                </a>
              ) : (
                <span key={it.label} className="nav-item soon" title="In arrivo">
                  <span className="ic">{it.ic}</span>
                  {it.label}
                  <span className={`badge ${it.badge ? "beta" : ""}`}>
                    {it.badge ?? "presto"}
                  </span>
                </span>
              )
            )}
          </div>
        ))}
        <div className="spacer" />
        <div className="foot">
          Fonte dati: Supabase
          <br />
          view v_daily_pnl · v_monthly_pnl
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Panoramica</span>
            <span>/</span>
            <span className="cur">Dashboard</span>
          </div>
          <div className="topbar-right">
            <span className="update-chip">
              <span className="dot" /> Dati aggiornati in tempo reale
            </span>
            <span className="date-chip">{todayLabel}</span>
          </div>
        </div>

        {loadError ? (
          <section>
            <div className="error-box">
              <strong>Errore di caricamento dati:</strong> {loadError}
            </div>
          </section>
        ) : !hasData ? (
          <section>
            <div className="empty">
              <strong>Nessun dato ancora.</strong> Il database è collegato ma
              non contiene ordini né spesa ads: appena parte l&apos;ingestione
              (backfill Shopify e sync Meta — Sessioni 2 e 3), i numeri
              compaiono qui da soli. Le view sono già attive e verificate.
            </div>
          </section>
        ) : (
          <>
            <div className="ticker">
              <div className="cell">
                <span className="k">Netto mese</span>
                <span
                  className={`v ${
                    n(thisMonth?.net_profit) >= 0 ? "up" : "down"
                  }`}
                >
                  {fmt(thisMonth?.net_profit)}
                </span>
              </div>
              <div className="cell">
                <span className="k">Ordini mese</span>
                <span className="v">{ordersThisMonth}</span>
              </div>
              <div className="cell">
                <span className="k">Fatturato mese</span>
                <span className="v">{fmt(thisMonth?.revenue)}</span>
              </div>
              <div className="cell">
                <span className="k">Consegna COD</span>
                <span className="v">
                  {deliveryRate === null
                    ? "—"
                    : `${deliveryRate.toFixed(0)}%`}
                </span>
              </div>
              <div className="cell">
                <span className="k">Giacenze</span>
                <span className={`v ${giacenzeThisMonth > 0 ? "down" : ""}`}>
                  {giacenzeThisMonth}
                </span>
              </div>
            </div>

            <div className="hero">
              <div className="greet">
                {greeting()} · ultimo dato {last ? dayLabel(last.date) : "—"}
              </div>
              <h1>Bentornato 👋</h1>
              <div className="hero-net">
                <span className="big">{fmt(thisMonth?.net_profit)}</span>
                <Trend value={pct(n(thisMonth?.net_profit), sumPrev((d) => n(d.net_profit)))} />
                <span className="greet">netto di {monthLabel(monthStart)}</span>
              </div>
            </div>

            <section>
              <div className="kpis">
                <div className="kpi" style={{ "--kpi-accent": "var(--series-1)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Fatturato</span>
                    <Trend value={pct(n(thisMonth?.revenue), sumPrev((d) => n(d.revenue)))} />
                  </div>
                  <div className="value">{fmt(thisMonth?.revenue)}</div>
                  <div className="detail">{ordersThisMonth} ordini nel mese</div>
                  <Sparkline id="rev" color="var(--series-1)" data={spark((d) => n(d.revenue))} />
                </div>

                <div className="kpi" style={{ "--kpi-accent": "var(--accent-2)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Spesa ads</span>
                    <Trend value={pct(n(thisMonth?.ad_spend), sumPrev((d) => n(d.ad_spend)))} />
                  </div>
                  <div className="value">{fmt(thisMonth?.ad_spend)}</div>
                  <div className="detail">Meta · mese corrente</div>
                  <Sparkline id="ads" color="var(--accent-2)" data={spark((d) => n(d.ad_spend))} />
                </div>

                <div className="kpi" style={{ "--kpi-accent": "var(--series-2)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Giacenze</span>
                    <span className="trend flat">{fmt(thisMonth?.giacenze_cost)}</span>
                  </div>
                  <div className="value">{giacenzeThisMonth}</div>
                  <div className="detail">ordini COD in giacenza</div>
                  <Sparkline id="gia" color="var(--series-2)" data={spark((d) => n(d.cod_giacenze))} />
                </div>

                <div className="kpi" style={{ "--kpi-accent": n(thisMonth?.net_profit) >= 0 ? "var(--good)" : "var(--bad)" } as React.CSSProperties}>
                  <div className="head">
                    <span className="label">Netto</span>
                    <Trend value={pct(n(thisMonth?.net_profit), sumPrev((d) => n(d.net_profit)))} />
                  </div>
                  <div
                    className="value"
                    style={{
                      color:
                        n(thisMonth?.net_profit) >= 0
                          ? "var(--good)"
                          : "var(--bad)",
                    }}
                  >
                    {fmt(thisMonth?.net_profit)}
                  </div>
                  <div className="detail">dopo tutti i costi</div>
                  <Sparkline
                    id="net"
                    color={n(thisMonth?.net_profit) >= 0 ? "var(--good)" : "var(--bad)"}
                    data={spark((d) => n(d.net_profit))}
                  />
                </div>
              </div>
            </section>

            <section>
              <div className="grid-2">
                <div className="panel">
                  <div className="panel-head">
                    <h3>Ordini per giorno</h3>
                    <div className="legend">
                      <span className="item">
                        <span className="dot" style={{ background: "var(--series-1)" }} />
                        COD
                      </span>
                      <span className="item">
                        <span className="dot" style={{ background: "var(--series-2)" }} />
                        Carta
                      </span>
                    </div>
                  </div>
                  <OrdersChart data={barData} />
                </div>

                <div className="panel">
                  <div className="panel-head">
                    <h3>Andamento ultimi 30 giorni</h3>
                    <div className="legend">
                      <span className="item">
                        <span className="dot" style={{ background: "var(--series-1)" }} />
                        Fatturato
                      </span>
                      <span className="item">
                        <span className="dot" style={{ background: "var(--series-2)" }} />
                        Netto
                      </span>
                    </div>
                  </div>
                  <DailyChart data={lineData} />
                </div>
              </div>
            </section>

            <section>
              <h2>P&amp;L mensile</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mese</th>
                      <th>Brand</th>
                      <th>Fatturato <span className="chev">⌄</span></th>
                      <th>Ads</th>
                      <th>Shipping</th>
                      <th>Giacenze</th>
                      <th>Fee</th>
                      <th>Manuali</th>
                      <th>Netto <span className="chev">⌄</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.map((m) => (
                      <tr key={`${m.brand}-${m.month}`}>
                        <td>{monthLabel(m.month)}</td>
                        <td>{netRow(m.brand)}</td>
                        <td>{fmt(m.revenue)}</td>
                        <td>{fmt(m.ad_spend)}</td>
                        <td>{fmt(m.shipping)}</td>
                        <td>{fmt(m.giacenze_cost)}</td>
                        <td>{fmt(m.fees)}</td>
                        <td>{fmt(m.manual_costs)}</td>
                        <NetCell value={m.net_profit} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h2>Dettaglio giornaliero · ultimi 60 giorni</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Giorno</th>
                      <th>Ordini carta</th>
                      <th>Ordini COD</th>
                      <th>Consegnati</th>
                      <th>Annullati</th>
                      <th>Giacenze</th>
                      <th>Fatturato</th>
                      <th>Ads</th>
                      <th>Netto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyDesc.map((d) => (
                      <tr key={`${d.brand}-${d.date}`}>
                        <td>{dayLabel(d.date)}</td>
                        <td>{n(d.orders_card)}</td>
                        <td>{n(d.orders_cod)}</td>
                        <td>{n(d.cod_delivered)}</td>
                        <td>{n(d.cod_cancelled)}</td>
                        <td>{n(d.cod_giacenze)}</td>
                        <td>{fmt(d.revenue)}</td>
                        <td>{fmt(d.ad_spend)}</td>
                        <NetCell value={d.net_profit} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
