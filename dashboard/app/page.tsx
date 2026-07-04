import { getServerSupabase } from "@/lib/supabase";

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
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  return `${parts}-01`;
}

function NetCell({ value }: { value: number | null }) {
  const v = n(value);
  return <td className={v >= 0 ? "num-good" : "num-bad"}>{fmt(v)}</td>;
}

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
        .order("date", { ascending: false }),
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
  const ordersThisMonth = monthDaily.reduce(
    (acc, d) => acc + n(d.orders_card) + n(d.orders_cod),
    0
  );
  const giacenzeThisMonth = monthDaily.reduce(
    (acc, d) => acc + n(d.cod_giacenze),
    0
  );
  const costsThisMonth = thisMonth
    ? n(thisMonth.ad_spend) +
      n(thisMonth.shipping) +
      n(thisMonth.giacenze_cost) +
      n(thisMonth.fees) +
      n(thisMonth.manual_costs)
    : 0;

  return (
    <main>
      <header className="page">
        <h1>Jarvis — P&amp;L</h1>
        <span className="sub">
          Fonte: Supabase · view v_daily_pnl / v_monthly_pnl · importi in €
        </span>
      </header>

      {loadError ? (
        <section>
          <div className="error-box">
            <strong>Errore di caricamento dati:</strong> {loadError}
          </div>
        </section>
      ) : monthly.length === 0 && daily.length === 0 ? (
        <section>
          <div className="empty">
            <strong>Nessun dato ancora.</strong> Il database è collegato ma non
            contiene ordini né spesa ads: appena parte l&apos;ingestione
            (backfill Shopify e sync Meta — Sessioni 2 e 3), i numeri compaiono
            qui da soli. Le view sono già attive e verificate.
          </div>
        </section>
      ) : (
        <>
          <section>
            <h2>{monthLabel(monthStart)} · mese corrente</h2>
            <div className="tiles">
              <div className="tile">
                <div className="label">Fatturato</div>
                <div className="value">{fmt(thisMonth?.revenue)}</div>
                <div className="detail">{ordersThisMonth} ordini</div>
              </div>
              <div className="tile">
                <div className="label">Spesa ads</div>
                <div className="value">{fmt(thisMonth?.ad_spend)}</div>
              </div>
              <div className="tile">
                <div className="label">Costi totali</div>
                <div className="value">{fmt(costsThisMonth)}</div>
                <div className="detail">
                  ads + shipping + giacenze + fee + manuali
                </div>
              </div>
              <div className="tile">
                <div className="label">Giacenze</div>
                <div className="value">{giacenzeThisMonth}</div>
                <div className="detail">
                  {fmt(thisMonth?.giacenze_cost)} di costo
                </div>
              </div>
              <div className="tile">
                <div className="label">Netto</div>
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
            <h2>Ultimi 60 giorni</h2>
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
                  {daily.map((d) => (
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
  );
}
