import { getServerSupabase } from "@/lib/supabase";
import DailyChart from "@/components/DailyChart";
import OrdersChart from "@/components/OrdersChart";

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

// primo giorno del mese corrente in Europe/Rome (convenzione del progetto)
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

function Trend({ cur, prev }: { cur: number; prev: number | null }) {
  if (prev === null || prev === 0) return <span className="trend flat">—</span>;
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const up = pct >= 0;
  return (
    <span
      className={`trend ${up ? "up" : "down"}`}
      title="vs stesso periodo del mese scorso"
    >
      {up ? "↗" : "↘"} {up ? "+" : ""}
      {pct.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%
    </span>
  );
}

function NetCell({ value }: { value: number | null }) {
  const v = n(value);
  return <td className={v >= 0 ? "num-good" : "num-bad"}>{fmt(v)}</td>;
}

const NAV_SOON = ["Ordini", "Prodotti", "Analisi", "Marketing"];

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
  const thisMonth = monthly.find((m) => m.month === monthStart);
  const monthDaily = daily.filter((d) => d.date >= monthStart);

  // confronto a parità di periodo: primi N giorni del mese scorso,
  // dove N = giorni trascorsi del mese corrente (badge onesti a inizio mese)
  const daysElapsed = Number(todayRome().slice(8, 10));
  const prevStart = new Date(monthStart + "T00:00:00");
  prevStart.setMonth(prevStart.getMonth() - 1);
  const prevStartIso = prevStart.toISOString().slice(0, 10);
  const prevEnd = new Date(prevStart);
  prevEnd.setDate(prevEnd.getDate() + daysElapsed - 1);
  const prevEndIso = prevEnd.toISOString().slice(0, 10);
  const prevPeriod = daily.filter(
    (d) => d.date >= prevStartIso && d.date <= prevEndIso
  );
  const prevAvailable = prevPeriod.length > 0;
  const sumPrev = (f: (d: DailyRow) => number) =>
    prevAvailable ? prevPeriod.reduce((acc, d) => acc + f(d), 0) : null;
  const prevRevenue = sumPrev((d) => n(d.revenue));
  const prevAds = sumPrev((d) => n(d.ad_spend));
  const prevNet = sumPrev((d) => n(d.net_profit));

  const ordersThisMonth = monthDaily.reduce(
    (acc, d) => acc + n(d.orders_card) + n(d.orders_cod),
    0
  );
  const giacenzeThisMonth = monthDaily.reduce(
    (acc, d) => acc + n(d.cod_giacenze),
    0
  );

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

  const today = new Date(todayRome() + "T00:00:00").toLocaleDateString(
    "it-IT",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" }
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">◆</span> Jarvis
        </div>
        <a className="nav-item active" href="/">
          ⌂ Dashboard
        </a>
        {NAV_SOON.map((label) => (
          <span key={label} className="nav-item soon" title="In arrivo">
            {label}
            <span className="badge-soon">presto</span>
          </span>
        ))}
        <div className="spacer" />
        <div className="foot">
          Fonte: Supabase
          <br />
          v_daily_pnl · v_monthly_pnl
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <h1>Dashboard</h1>
          <span className="date-chip">{today}</span>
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
            <section>
              <div className="kpis">
                <div className="kpi">
                  <div className="head">
                    <span className="label">Fatturato</span>
                    <Trend
                      cur={n(thisMonth?.revenue)}
                      prev={prevRevenue}
                    />
                  </div>
                  <div className="value">
                    <span className="accent">€</span>
                    {n(thisMonth?.revenue).toLocaleString("it-IT", {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                  <div className="detail">
                    {monthLabel(monthStart)} · {ordersThisMonth} ordini
                  </div>
                </div>

                <div className="kpi">
                  <div className="head">
                    <span className="label">Spesa ads</span>
                    <Trend
                      cur={n(thisMonth?.ad_spend)}
                      prev={prevAds}
                    />
                  </div>
                  <div className="value">{fmt(thisMonth?.ad_spend)}</div>
                  <div className="detail">Meta · mese corrente</div>
                </div>

                <div className="kpi">
                  <div className="head">
                    <span className="label">Giacenze</span>
                    <span className="trend flat">
                      {fmt(thisMonth?.giacenze_cost)}
                    </span>
                  </div>
                  <div className="value">{giacenzeThisMonth}</div>
                  <div className="detail">ordini COD in giacenza nel mese</div>
                </div>

                <div className="kpi">
                  <div className="head">
                    <span className="label">Netto</span>
                    <Trend
                      cur={n(thisMonth?.net_profit)}
                      prev={prevNet}
                    />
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
                        <span
                          className="dot"
                          style={{ background: "var(--series-1)" }}
                        />
                        COD
                      </span>
                      <span className="item">
                        <span
                          className="dot"
                          style={{ background: "var(--series-2)" }}
                        />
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
                        <span
                          className="dot"
                          style={{ background: "var(--series-1)" }}
                        />
                        Fatturato
                      </span>
                      <span className="item">
                        <span
                          className="dot"
                          style={{ background: "var(--series-2)" }}
                        />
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
                      <th>Fatturato</th>
                      <th>Ads</th>
                      <th>Shipping</th>
                      <th>Giacenze</th>
                      <th>Fee</th>
                      <th>Manuali</th>
                      <th>Netto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.map((m) => (
                      <tr key={`${m.brand}-${m.month}`}>
                        <td>{monthLabel(m.month)}</td>
                        <td>{m.brand}</td>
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
