import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import TrackemTabs from "@/components/TrackemTabs";
import MarginTarget from "@/components/MarginTarget";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const num = new Intl.NumberFormat("it-IT", { useGrouping: true });
const pc = (v: number | null | undefined, d = 1) =>
  v == null ? "—" : (100 * Number(v)).toFixed(d).replace(".", ",") + "%";

type Target = {
  n_acq: number; n_terminali: number; n_consegnati: number; n_giacenze: number; n_resi: number;
  delivery_rate: number | null; giacenza_rate: number | null;
  r_acq: number; cvar_acq: number; cfix_acq: number; cm_acq: number; aov_lordo: number;
  cogs_acq: number; spedizione_acq: number; giacenza_acq: number; reso_acq: number;
  fee_acq: number; altri_acq: number;
  cpa_breakeven: number; cpa_target: number;
  roas_target_meta: number | null; roas_breakeven_meta: number | null;
  cpa_reale: number | null; margine_netto_attuale: number | null;
  target_net_margin: number; lookback_days: number; decision_window_days: number;
  kill_multiple: number; min_orders_for_verdict: number;
  confidence: number; costi_fissi_mancanti: boolean;
};

type Sens = {
  delta_pt: number; delivery_rate_ipotesi: number;
  cpa_target_ipotesi: number; cpa_breakeven_ipotesi: number;
};

export default async function SogliePage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [tRes, sRes] = await Promise.all([
    supabase.from("v_cpa_target").select("*").eq("brand", BRAND).maybeSingle(),
    supabase.from("v_cpa_sensitivity").select("*").eq("brand", BRAND).order("delta_pt"),
  ]);
  const t = tRes.data as Target | null;
  const sens = (sRes.data as Sens[]) ?? [];

  if (!t) {
    return (
      <div className="shell">
        <Sidebar active="Track'em" />
        <main className="main">
          <div className="topbar"><div className="breadcrumb"><span>⌂</span><span>Tracking</span><span>/</span><span className="cur">Soglie</span></div></div>
          <TrackemTabs />
          <div className="panel tk-empty">
            <div className="tk-empty-ic">◴</div>
            <h3>Non ci sono ancora ordini da cui ricavare le soglie</h3>
            <p>Il CPA target si calcola dagli ordini reali: serve almeno una finestra di dati.</p>
          </div>
        </main>
      </div>
    );
  }

  const n = (v: unknown) => Number(v ?? 0);
  // La scomposizione: da quanto incassi davvero per ordine acquisito a quanto
  // puoi permetterti di pagarlo. Ogni riga toglie qualcosa.
  const voci = [
    { l: "Fatturato incassato per ordine acquisito", v: n(t.r_acq), tipo: "in" as const,
      nota: `${num.format(t.n_consegnati)} consegnati su ${num.format(t.n_acq)} acquisiti` },
    { l: "Costo del prodotto", v: -n(t.cogs_acq), tipo: "out" as const, nota: "COGS" },
    { l: "Spedizione", v: -n(t.spedizione_acq), tipo: "out" as const, nota: "anche sugli ordini poi non consegnati" },
    { l: "Giacenze", v: -n(t.giacenza_acq), tipo: "out" as const, nota: `${num.format(t.n_giacenze)} ordini in giacenza` },
    { l: "Resi", v: -n(t.reso_acq), tipo: "out" as const, nota: `${num.format(t.n_resi)} ordini rientrati` },
    { l: "Fee (COD + carta)", v: -n(t.fee_acq), tipo: "out" as const, nota: "commissioni su incasso" },
    { l: "Altri variabili", v: -n(t.altri_acq), tipo: "out" as const, nota: "fulfillment, packaging, riconsegne" },
    { l: "Costi fissi allocati", v: -n(t.cfix_acq), tipo: "out" as const,
      nota: t.costi_fissi_mancanti ? "⚠ nessun abbonamento configurato" : "abbonamenti, tool, agenzia" },
  ];

  return (
    <div className="shell">
      <Sidebar active="Track'em" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Tracking</span><span>/</span><span className="cur">Soglie</span>
          </div>
        </div>

        <TrackemTabs />

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">CPA target</span></div>
              <div className="value">{eur.format(n(t.cpa_target))}</div>
              <div className="detail">per un margine netto del {pc(t.target_net_margin, 0)}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
              <div className="head"><span className="label">CPA break-even</span></div>
              <div className="value">{eur.format(n(t.cpa_breakeven))}</div>
              <div className="detail">oltre questo muro si perde denaro</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
              <div className="head"><span className="label">ROAS target su Meta</span></div>
              <div className="value">{t.roas_target_meta ? Number(t.roas_target_meta).toFixed(2).replace(".", ",") + "×" : "—"}</div>
              <div className="detail">break-even {t.roas_breakeven_meta ? Number(t.roas_breakeven_meta).toFixed(2).replace(".", ",") + "×" : "—"} · AOV {eur.format(n(t.aov_lordo))}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
              <div className="head"><span className="label">CPA reale</span></div>
              <div className="value">{t.cpa_reale != null ? eur.format(n(t.cpa_reale)) : "—"}</div>
              <div className="detail">
                margine netto attuale {pc(t.margine_netto_attuale)}
                {t.cpa_reale != null && n(t.cpa_reale) <= n(t.cpa_target) ? " · in target" : " · fuori target"}
              </div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }} className="tk-cols">
          <div className="panel">
            <div className="panel-head"><h3>Da dove viene la soglia</h3></div>
            <table className="sg-table">
              <tbody>
                {voci.map((v) => (
                  <tr key={v.l} className={v.tipo === "in" ? "sg-in" : ""}>
                    <td>
                      <div className="sg-l">{v.l}</div>
                      <div className="sg-nota">{v.nota}</div>
                    </td>
                    <td className={`sg-v ${v.v < 0 ? "sg-neg" : ""}`}>
                      {v.v < 0 ? "− " : ""}{eur.format(Math.abs(v.v))}
                    </td>
                  </tr>
                ))}
                <tr className="sg-tot">
                  <td><div className="sg-l">Margine prima della pubblicità</div>
                      <div className="sg-nota">= CPA break-even</div></td>
                  <td className="sg-v">{eur.format(n(t.cpa_breakeven))}</td>
                </tr>
                <tr className="sg-tot sg-target">
                  <td><div className="sg-l">Meno il margine che vuoi tenere ({pc(t.target_net_margin, 0)})</div>
                      <div className="sg-nota">= CPA target</div></td>
                  <td className="sg-v">{eur.format(n(t.cpa_target))}</td>
                </tr>
              </tbody>
            </table>
            {t.costi_fissi_mancanti && (
              <p className="sim-note sg-warn">
                <b>Attenzione:</b> nessun costo ricorrente configurato, quindi questa soglia è
                ottimista. Abbonamenti, tool e fee vanno aggiunti in{" "}
                <Link className="day-link" href="/finance/pnl#costi">Finance → Costi ricorrenti →</Link>
              </p>
            )}
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Il tuo obiettivo</h3></div>
            <MarginTarget
              margine={n(t.target_net_margin)}
              lookback={t.lookback_days}
              finestra={t.decision_window_days}
              killMultiple={n(t.kill_multiple)}
              minOrdini={t.min_orders_for_verdict}
              cpaTarget={n(t.cpa_target)}
              cpaBreakeven={n(t.cpa_breakeven)}
              rAcq={n(t.r_acq)}
              cvarAcq={n(t.cvar_acq)}
              cfixAcq={n(t.cfix_acq)}
              aovLordo={n(t.aov_lordo)}
            />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Dove conviene davvero lavorare</h3></div>
            <p className="sim-note">
              La consegna è la leva più pesante che hai. Oggi consegni il{" "}
              <b>{pc(t.delivery_rate)}</b> degli ordini terminati: ogni punto guadagnato allarga
              la soglia più di qualsiasi ritocco alla creatività. La proiezione è lineare sul
              fatturato — è un ordine di grandezza, non una previsione.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ipotesi consegna</th>
                    <th style={{ textAlign: "right" }}>Tasso</th>
                    <th style={{ textAlign: "right" }}>CPA target</th>
                    <th style={{ textAlign: "right" }}>CPA break-even</th>
                    <th style={{ textAlign: "right" }}>Differenza sul target</th>
                  </tr>
                </thead>
                <tbody>
                  {sens.map((s) => {
                    const diff = Number(s.cpa_target_ipotesi) - n(t.cpa_target);
                    return (
                      <tr key={s.delta_pt} className={s.delta_pt === 0 ? "sg-row-now" : ""}>
                        <td>{s.delta_pt === 0 ? "Oggi" : (s.delta_pt > 0 ? "+" : "") + s.delta_pt + " punti"}</td>
                        <td style={{ textAlign: "right" }}>{pc(s.delivery_rate_ipotesi)}</td>
                        <td style={{ textAlign: "right" }}><b>{eur.format(Number(s.cpa_target_ipotesi))}</b></td>
                        <td style={{ textAlign: "right" }}>{eur.format(Number(s.cpa_breakeven_ipotesi))}</td>
                        <td style={{ textAlign: "right" }} className={diff > 0 ? "tk-good" : diff < 0 ? "tk-bad" : ""}>
                          {s.delta_pt === 0 ? "—" : (diff > 0 ? "+" : "") + eur.format(diff)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18, marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Su cosa è calcolata</h3></div>
            <div className="sg-meta">
              <div><span>Finestra</span><b>{t.lookback_days} giorni</b></div>
              <div><span>Ordini acquisiti</span><b>{num.format(t.n_acq)}</b></div>
              <div><span>Terminali</span><b>{num.format(t.n_terminali)}</b></div>
              <div><span>Consegnati</span><b>{num.format(t.n_consegnati)}</b></div>
              <div><span>Tasso di consegna</span><b>{pc(t.delivery_rate)}</b></div>
              <div><span>Giacenze</span><b>{pc(t.giacenza_rate)}</b></div>
              <div><span>Affidabilità dati</span><b>{t.confidence}%</b></div>
            </div>
            <p className="sim-note">
              Tutto è normalizzato per <b>ordine acquisito</b>, non per ordine consegnato: è
              l&apos;unica unità che un&apos;inserzione può comprare. La resa della consegna non è una
              nota a piè di pagina, è già dentro questi numeri.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
