import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "—" : eur.format(Number(v)));

// CPD UFFICIALE = solo Acquisition Cohort (v_cpd_cohort_*).
// Il confidence score DESCRIVE l'affidabilità: non modifica mai i numeri.

type MonthlyRow = {
  month: string;
  orders_acquired: number;
  deliveries: number;
  pending_orders: number;
  realized_revenue: number;
  advertising_cost: number;
  cohort_cost_non_ad: number;
  advertising_cpd: number | null;
  logistic_cpd: number | null;
  total_cpd: number | null;
  contribution_after_ads: number;
  maturity: string | null;
  terminal_rate: number | null;
  missing_components: string[];
  confidence: number | null;
};

const MATURITY_LABEL: Record<string, { label: string; color: string }> = {
  matured: { label: "Matura", color: "var(--good)" },
  partially_matured: { label: "Parziale", color: "var(--series-2)" },
  immature: { label: "Immatura", color: "var(--bad)" },
};

function Confidence({ v }: { v: number | null }) {
  if (v === null) return <span style={{ color: "var(--ink-muted)" }}>—</span>;
  const color = v >= 70 ? "var(--good)" : v >= 40 ? "var(--series-2)" : "var(--bad)";
  return <span style={{ color, fontWeight: 600 }}>{v}</span>;
}

export default async function CpdPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let engineMissing = false;
  let error: string | null = null;
  let monthly: MonthlyRow[] = [];

  const res = await supabase
    .from("v_cpd_cohort_monthly")
    .select(
      "month, orders_acquired, deliveries, pending_orders, realized_revenue, advertising_cost, cohort_cost_non_ad, advertising_cpd, logistic_cpd, total_cpd, contribution_after_ads, maturity, terminal_rate, missing_components, confidence"
    )
    .eq("brand", BRAND)
    .order("month", { ascending: false });

  if (res.error) {
    if (/does not exist|schema cache/i.test(res.error.message)) engineMissing = true;
    else error = res.error.message;
  } else {
    monthly = (res.data as MonthlyRow[]) ?? [];
  }

  const latestMature = monthly.find((m) => m.maturity === "matured" || m.maturity === "partially_matured");

  return (
    <div className="shell">
      <Sidebar active="CPD Coorti" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <span>Finance</span>
            <span>/</span>
            <span className="cur">CPD · Coorti di acquisizione</span>
          </div>
        </div>

        {engineMissing ? (
          <div className="error-box">
            <strong>Motore coorti non ancora attivo.</strong> Le view v_cpd_cohort_* (migration
            0018) sono pronte sul branch e in attesa di approvazione: appena applicate questa
            schermata si popola da sola con il CPD ufficiale.
          </div>
        ) : error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Advertising CPD</span></div>
                  <div className="value">{fmt(latestMature?.advertising_cpd)}</div>
                  <div className="detail">
                    ultima coorte affidabile ({latestMature ? new Date(latestMature.month).toLocaleDateString("it-IT", { month: "long" }) : "—"})
                  </div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Logistic CPD</span></div>
                  <div className="value">{fmt(latestMature?.logistic_cpd)}</div>
                  <div className="detail">costi logistici / consegne coorte</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">CPD totale (parziale)</span></div>
                  <div className="value">{fmt(latestMature?.total_cpd)}</div>
                  <div className="detail">
                    mancano: {latestMature?.missing_components?.join(", ") || "—"}
                  </div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: (latestMature?.contribution_after_ads ?? 0) >= 0 ? "var(--good)" : "var(--bad)" }}>
                  <div className="head">
                    <span className="label">Contribuzione post-ads</span>
                    {latestMature?.confidence != null && (
                      <span className="trend flat">conf. {latestMature.confidence}</span>
                    )}
                  </div>
                  <div className="value" style={{ color: (latestMature?.contribution_after_ads ?? 0) >= 0 ? "var(--good)" : "var(--bad)" }}>
                    {fmt(latestMature?.contribution_after_ads)}
                  </div>
                  <div className="detail">ricavi reali − costi coorte − ads</div>
                </div>
              </div>
            </section>

            <section style={{ marginTop: 18 }}>
              <div className="panel">
                <div className="panel-head"><h3>Coorti mensili (per data di acquisizione)</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Coorte</th>
                        <th style={{ textAlign: "right" }}>Acquisiti</th>
                        <th style={{ textAlign: "right" }}>Consegnati</th>
                        <th style={{ textAlign: "right" }}>Adv CPD</th>
                        <th style={{ textAlign: "right" }}>Log CPD</th>
                        <th style={{ textAlign: "right" }}>CPD tot</th>
                        <th style={{ textAlign: "right" }}>Contribuzione</th>
                        <th>Maturità</th>
                        <th style={{ textAlign: "right" }}>Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {monthly.map((m) => {
                        const mat = m.maturity ? MATURITY_LABEL[m.maturity] : null;
                        return (
                          <tr key={m.month}>
                            <td>{new Date(m.month).toLocaleDateString("it-IT", { month: "long", year: "numeric" })}</td>
                            <td style={{ textAlign: "right" }}>{m.orders_acquired}</td>
                            <td style={{ textAlign: "right" }}>{m.deliveries} <span style={{ color: "var(--ink-muted)" }}>({m.pending_orders} aperti)</span></td>
                            <td style={{ textAlign: "right" }}>{fmt(m.advertising_cpd)}</td>
                            <td style={{ textAlign: "right" }}>{fmt(m.logistic_cpd)}</td>
                            <td style={{ textAlign: "right", fontWeight: 600 }}>{fmt(m.total_cpd)}</td>
                            <td style={{ textAlign: "right", color: m.contribution_after_ads >= 0 ? "var(--good)" : "var(--bad)" }}>
                              {fmt(m.contribution_after_ads)}
                            </td>
                            <td>{mat ? <span style={{ color: mat.color }}>{mat.label}</span> : "—"}
                              {m.terminal_rate != null && (
                                <span style={{ color: "var(--ink-muted)", fontSize: 11.5 }}> {(Number(m.terminal_rate) * 100).toFixed(0)}%</span>
                              )}
                            </td>
                            <td style={{ textAlign: "right" }}><Confidence v={m.confidence} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="sim-note">
                  CPD = costi della coorte / consegne generate dagli ordini acquisiti nel
                  periodo. Il CPD è PARZIALE finché mancano componenti (es. COGS) — la
                  confidence lo dichiara, senza mai alterare i numeri. Le coorti immature
                  non vanno usate per giudicare l&apos;advertising: il lag logistico COD
                  sposta consegne e costi in avanti.
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
