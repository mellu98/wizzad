import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ChiaveConnettore from "@/components/ChiaveConnettore";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

function monthLabel(ym: string) {
  return new Date(ym + "-01T00:00:00").toLocaleDateString("it-IT", { month: "long", year: "numeric" });
}

export default async function MetaPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let error: string | null = null;
  let spend: { date: string; spend: number }[] = [];
  let monthly: { month: string; revenue: number; ad_spend: number; net_profit: number }[] = [];
  let deliveredCount = 0;
  let incPrev = 0;

  try {
    const since30 = new Date();
    since30.setDate(since30.getDate() - 30);
    const [sp, mo, deliv, inc] = await Promise.all([
      supabase.from("ad_spend_daily").select("date, spend").eq("brand", BRAND).order("date", { ascending: true }),
      supabase.from("v_monthly_pnl").select("month, revenue, ad_spend, net_profit").eq("brand", BRAND).order("month", { ascending: false }),
      supabase.from("orders").select("*", { count: "exact", head: true }).eq("brand", BRAND).in("cod_status", ["delivered"]),
      supabase.from("v_daily_incassato").select("incassato_reale, previsto_pending").eq("brand", BRAND),
    ]);
    if (sp.error) throw sp.error;
    spend = (sp.data as { date: string; spend: number }[]) ?? [];
    monthly = (mo.data as typeof monthly) ?? [];
    deliveredCount = deliv.count ?? 0;
    for (const r of (inc.data as { incassato_reale: number; previsto_pending: number }[]) ?? [])
      incPrev += n(r.incassato_reale) + n(r.previsto_pending);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const totalSpend = spend.reduce((a, r) => a + n(r.spend), 0);
  const since30Iso = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); })();
  const spend30 = spend.filter((r) => r.date >= since30Iso).reduce((a, r) => a + n(r.spend), 0);
  const lastDay = spend.length ? spend[spend.length - 1].date : null;

  const totalRevenue = monthly.reduce((a, m) => a + n(m.revenue), 0);
  const roas = totalSpend > 0 ? totalRevenue / totalSpend : null;
  const roasPrev = totalSpend > 0 ? incPrev / totalSpend : null;
  const cpaDelivered = deliveredCount > 0 ? totalSpend / deliveredCount : null;

  // spesa per mese
  const byMonth = new Map<string, number>();
  for (const r of spend) {
    const ym = r.date.slice(0, 7);
    byMonth.set(ym, (byMonth.get(ym) ?? 0) + n(r.spend));
  }
  const months = [...byMonth.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const maxDay = Math.max(1, ...spend.map((r) => n(r.spend)));
  const recent = spend.slice(-30);

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Integrazioni</span><span>/</span><span className="cur">Meta Ads</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">📣 Fonte spesa pubblicitaria · efficienza</div>
          <h1 style={{ fontSize: 24 }}>Meta Ads</h1>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--accent-2)" }}>
                  <div className="head"><span className="label">Spesa totale</span></div>
                  <div className="value">{fmt(totalSpend)}</div>
                  <div className="detail">ultimi 30gg {fmt(spend30)}</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
                  <div className="head"><span className="label">ROAS</span></div>
                  <div className="value">{roas != null ? `${roas.toFixed(2)}×` : "—"}</div>
                  <div className="detail">su fatturato · {roasPrev != null ? `${roasPrev.toFixed(2)}× su incassato previsto` : "—"}</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Costo per consegna</span></div>
                  <div className="value">{cpaDelivered != null ? fmt(cpaDelivered) : "—"}</div>
                  <div className="detail">spesa / {deliveredCount} COD consegnati</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Giorni con dati</span></div>
                  <div className="value">{spend.length}</div>
                  <div className="detail">ultimo {lastDay ?? "—"}</div>
                </div>
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head"><h3>Spesa giornaliera · ultimi 30 giorni</h3></div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 140, padding: "8px 0" }}>
                  {recent.map((r) => (
                    <div key={r.date} title={`${r.date}: ${fmt(r.spend)}`}
                      style={{ flex: 1, background: "var(--accent-2)", borderRadius: "3px 3px 0 0",
                        height: `${(n(r.spend) / maxDay) * 100}%`, minHeight: 2, opacity: 0.85 }} />
                  ))}
                </div>
                <div className="chart-legend"><span className="item">Barra = spesa del giorno · max {fmt(maxDay)}</span></div>
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head"><h3>Spesa vs risultato per mese</h3></div>
                <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                  <table>
                    <thead><tr><th>Mese</th><th>Spesa ads</th><th>Fatturato</th><th>ROAS</th><th>Netto</th></tr></thead>
                    <tbody>
                      {months.map(([ym, s]) => {
                        const m = monthly.find((x) => x.month.slice(0, 7) === ym);
                        const rev = n(m?.revenue);
                        const r = s > 0 ? rev / s : null;
                        return (
                          <tr key={ym}>
                            <td style={{ textTransform: "capitalize" }}>{monthLabel(ym)}</td>
                            <td>{fmt(s)}</td>
                            <td>{fmt(rev)}</td>
                            <td className={r != null && r >= 1 ? "num-good" : "num-bad"}>{r != null ? `${r.toFixed(2)}×` : "—"}</td>
                            <td className={n(m?.net_profit) >= 0 ? "num-good" : "num-bad"}>{fmt(m?.net_profit)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="sim-note" style={{ marginTop: 8 }}>
                  ROAS = fatturato ÷ spesa ads. Attenzione: il fatturato COD entra
                  solo a consegna, quindi il ROAS del mese in corso è sottostimato
                  finché i COD sono in viaggio (vedi «incassato previsto»).
                </p>
              </div>
            </section>
          </>
        )}
        <section style={{ marginTop: 22, maxWidth: 600 }}>
          {/* La chiave si cambia QUI, non solo dalla pagina generale:
              la configurazione sta dove sta il monitoraggio. */}
          <ChiaveConnettore id="meta" />
        </section>
      </main>
    </div>
  );
}
