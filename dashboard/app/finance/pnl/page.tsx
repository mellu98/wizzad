import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import CostsManager from "@/components/CostsManager";
import DateRangePicker from "@/components/DateRangePicker";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

type DailyRow = {
  date: string;
  orders_card: number | null;
  orders_cod: number | null;
  cod_delivered: number | null;
  cod_cancelled: number | null;
  cod_giacenze: number | null;
  revenue: number | null;
  ad_spend: number | null;
  shipping: number | null;
  giacenze_cost: number | null;
  fees: number | null;
  manual_costs: number | null;
  net_profit: number | null;
};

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

function dayLabelShort(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
  });
}

function weekday(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("it-IT", { weekday: "short" });
}

export default async function Analisi({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const BRAND = await brandAttivo();
  const sp = await searchParams;
  const isDate = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
  const hasRange = isDate(sp.from) && isDate(sp.to);
  const periodFrom = hasRange ? sp.from! : currentMonthStart();
  const periodTo = hasRange ? sp.to! : todayRome();
  const start = periodFrom;
  // end esclusivo per le query "lt": giorno dopo periodTo
  const endD = new Date(periodTo + "T00:00:00");
  endD.setDate(endD.getDate() + 1);
  const end = endD.toISOString().slice(0, 10);
  const spanMonths = periodFrom.slice(0, 7) !== periodTo.slice(0, 7);
  const costMonth = periodFrom.slice(0, 7);
  const periodLabel =
    periodFrom === periodTo
      ? dayLabelShort(periodFrom)
      : `${dayLabelShort(periodFrom)} – ${dayLabelShort(periodTo)}`;

  const supabase = getServerSupabase();
  let daily: DailyRow[] = [];
  let recurring: {
    id: number;
    name: string;
    category: string;
    amount: number;
    billing_day: number;
    active_from: string;
    active_to: string | null;
  }[] = [];
  let manual: {
    id: number;
    date: string;
    category: string;
    amount: number;
    note: string | null;
  }[] = [];
  let error: string | null = null;

  const incassato: Record<string, { reale: number; previsto: number }> = {};

  try {
    const [d, r, m, inc] = await Promise.all([
      supabase
        .from("v_daily_pnl")
        .select("*")
        .eq("brand", BRAND)
        .gte("date", start)
        .lt("date", end)
        .order("date", { ascending: true }),
      supabase
        .from("recurring_costs")
        .select("*")
        .eq("brand", BRAND)
        .order("billing_day", { ascending: true }),
      supabase
        .from("manual_costs")
        .select("*")
        .eq("brand", BRAND)
        .gte("date", start)
        .lt("date", end)
        .order("date", { ascending: true }),
      supabase
        .from("v_daily_incassato")
        .select("date, incassato_reale, previsto_pending")
        .eq("brand", BRAND)
        .gte("date", start)
        .lt("date", end),
    ]);
    if (d.error) throw d.error;
    daily = (d.data as DailyRow[]) ?? [];
    recurring = (r.data as typeof recurring) ?? [];
    manual = (m.data as typeof manual) ?? [];
    for (const row of (inc.data as { date: string; incassato_reale: number; previsto_pending: number }[]) ?? [])
      incassato[row.date] = { reale: n(row.incassato_reale), previsto: n(row.previsto_pending) };
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const incTot = Object.values(incassato).reduce(
    (a, v) => ({ reale: a.reale + v.reale, previsto: a.previsto + v.previsto }),
    { reale: 0, previsto: 0 }
  );

  const tot = daily.reduce(
    (a, r) => ({
      orders_card: a.orders_card + n(r.orders_card),
      orders_cod: a.orders_cod + n(r.orders_cod),
      cod_cancelled: a.cod_cancelled + n(r.cod_cancelled),
      cod_giacenze: a.cod_giacenze + n(r.cod_giacenze),
      revenue: a.revenue + n(r.revenue),
      ad_spend: a.ad_spend + n(r.ad_spend),
      shipping: a.shipping + n(r.shipping),
      giacenze_cost: a.giacenze_cost + n(r.giacenze_cost),
      fees: a.fees + n(r.fees),
      manual_costs: a.manual_costs + n(r.manual_costs),
      net_profit: a.net_profit + n(r.net_profit),
    }),
    {
      orders_card: 0, orders_cod: 0, cod_cancelled: 0, cod_giacenze: 0,
      revenue: 0, ad_spend: 0, shipping: 0, giacenze_cost: 0, fees: 0,
      manual_costs: 0, net_profit: 0,
    }
  );
  const marginPct = tot.revenue > 0 ? (tot.net_profit / tot.revenue) * 100 : null;

  return (
    <div className="shell">
      <Sidebar active="Analisi" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Analisi</span>
            <span>/</span>
            <span className="cur">P&amp;L · {periodLabel}</span>
          </div>
          <DateRangePicker from={periodFrom} to={periodTo} basePath="/finance/pnl" hideAll />
        </div>

        {error ? (
          <div className="error-box">
            <strong>Errore:</strong> {error}
          </div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Fatturato</span></div>
                  <div className="value">{fmt(tot.revenue)}</div>
                  <div className="detail">{tot.orders_card + tot.orders_cod} ordini</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">Costi totali</span></div>
                  <div className="value">
                    {fmt(tot.ad_spend + tot.shipping + tot.giacenze_cost + tot.fees + tot.manual_costs)}
                  </div>
                  <div className="detail">ads + shipping + giacenze + fee + costi</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Giacenze / Annullati</span></div>
                  <div className="value">{tot.cod_giacenze} / {tot.cod_cancelled}</div>
                  <div className="detail">COD del periodo</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: tot.net_profit >= 0 ? "var(--good)" : "var(--bad)" }}>
                  <div className="head">
                    <span className="label">Netto</span>
                    {marginPct !== null && (
                      <span className="trend flat">{marginPct.toFixed(1)}%</span>
                    )}
                  </div>
                  <div className="value" style={{ color: tot.net_profit >= 0 ? "var(--good)" : "var(--bad)" }}>
                    {fmt(tot.net_profit)}
                  </div>
                  <div className="detail">margine netto</div>
                </div>
              </div>
            </section>

            <section>
              <h2>Dettaglio per giorno</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Giorno</th>
                      <th>Carta</th>
                      <th>COD</th>
                      <th>Annull.</th>
                      <th>Giac.</th>
                      <th>Fatturato</th>
                      <th>Incassato</th>
                      <th>Ads</th>
                      <th>Shipping</th>
                      <th>Giacenze €</th>
                      <th>Fee</th>
                      <th>Costi</th>
                      <th>Netto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daily.length === 0 ? (
                      <tr><td colSpan={13} style={{ textAlign: "center", color: "var(--ink-muted)" }}>Nessun dato in questo periodo.</td></tr>
                    ) : (
                      daily.map((r) => {
                        const inc = incassato[r.date] ?? { reale: 0, previsto: 0 };
                        const incVal = inc.reale + inc.previsto;
                        const pred = inc.previsto > 0;
                        return (
                          <tr key={r.date}>
                            <td>
                              <Link href={`/analisi/${r.date}`} className="day-link">
                                {weekday(r.date)} {r.date.slice(8, 10)} ›
                              </Link>
                            </td>
                            <td>{n(r.orders_card)}</td>
                            <td>{n(r.orders_cod)}</td>
                            <td>{n(r.cod_cancelled)}</td>
                            <td>{n(r.cod_giacenze)}</td>
                            <td>{fmt(r.revenue)}</td>
                            <td className={pred ? "num-pred" : ""} title={pred ? `Include ${fmt(inc.previsto)} previsti dai COD in attesa (stima)` : undefined}>
                              {pred ? "~" : ""}{fmt(incVal)}
                            </td>
                            <td>{fmt(r.ad_spend)}</td>
                            <td>{fmt(r.shipping)}</td>
                            <td>{fmt(r.giacenze_cost)}</td>
                            <td>{fmt(r.fees)}</td>
                            <td>{fmt(r.manual_costs)}</td>
                            <td className={n(r.net_profit) >= 0 ? "num-good" : "num-bad"}>{fmt(r.net_profit)}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {daily.length > 0 && (
                    <tfoot>
                      <tr style={{ fontWeight: 700 }}>
                        <td>TOTALE</td>
                        <td>{tot.orders_card}</td>
                        <td>{tot.orders_cod}</td>
                        <td>{tot.cod_cancelled}</td>
                        <td>{tot.cod_giacenze}</td>
                        <td>{fmt(tot.revenue)}</td>
                        <td className={incTot.previsto > 0 ? "num-pred" : ""}>
                          {incTot.previsto > 0 ? "~" : ""}{fmt(incTot.reale + incTot.previsto)}
                        </td>
                        <td>{fmt(tot.ad_spend)}</td>
                        <td>{fmt(tot.shipping)}</td>
                        <td>{fmt(tot.giacenze_cost)}</td>
                        <td>{fmt(tot.fees)}</td>
                        <td>{fmt(tot.manual_costs)}</td>
                        <td className={tot.net_profit >= 0 ? "num-good" : "num-bad"}>{fmt(tot.net_profit)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              <p className="sim-note" style={{ marginTop: 10 }}>
                <b>Fatturato</b> = solo carta + COD consegnato (ricavo certo).
                <b> Incassato</b> = fatturato + stima su tutti i COD ancora in
                attesa, calcolata col tasso di incasso storico degli ultimi 100
                ordini (~78%). I valori in <span className="num-pred">giallo (~)</span>{" "}
                sono stime predittive, non incassi certi.
              </p>
            </section>

            {/* L'ancora è il bersaglio dell'avviso sulle soglie CPA («i costi
                fissi mancano, si aggiungono qui»): senza, il link atterra in
                cima a una pagina lunga e i costi non si trovano. */}
            <section id="costi">
              <h2>Costi{spanMonths ? ` · ${costMonth}` : " del mese"}</h2>
              {spanMonths && (
                <p className="sim-note" style={{ marginTop: -4, marginBottom: 10 }}>
                  L&apos;intervallo selezionato copre più mesi: i costi una tantum
                  mostrati sono quelli del mese {costMonth}. Per gestire un altro
                  mese, seleziona un periodo dentro quel mese.
                </p>
              )}
              <CostsManager recurring={recurring} manual={manual} month={costMonth} />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
