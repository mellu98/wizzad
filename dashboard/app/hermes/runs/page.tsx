import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import DateRangePicker from "@/components/DateRangePicker";
import LiveRefresh from "@/components/LiveRefresh";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR", minimumFractionDigits: 4 });
const dt = new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

type Run = {
  id: number; task_id: number | null; kind: string; route: string | null; model: string | null;
  status: string; input_tokens: number | null; output_tokens: number | null; total_tokens: number | null;
  cost_eur: number | null; input_summary: string | null; output_summary: string | null; error: string | null;
  started_at: string; finished_at: string | null;
};
type Task = { id: number; title: string };

const ST: Record<string, string> = { success: "var(--good, #35d07f)", error: "var(--bad, #ff6b6b)", running: "var(--series-2, #f2b84b)" };

export default async function RunsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const BRAND = await brandAttivo();
  const sp = await searchParams;
  const supabase = getServerSupabase();

  // Periodo: default ultimi 30 giorni, sovrascrivibile dal selettore.
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 29);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const periodFrom = sp.from ?? iso(start);
  const periodTo = sp.to ?? iso(today);
  const toExclusive = new Date(periodTo);
  toExclusive.setDate(toExclusive.getDate() + 1);
  let error: string | null = null;
  let runs: Run[] = [];
  let tasks: Record<number, string> = {};

  const [rRes, tRes] = await Promise.all([
    supabase.from("hermes_runs").select("*").eq("brand", BRAND)
      .gte("started_at", periodFrom).lt("started_at", iso(toExclusive))
      .order("started_at", { ascending: false }).limit(200),
    supabase.from("hermes_tasks").select("id, title").eq("brand", BRAND),
  ]);
  if (rRes.error) error = rRes.error.message;
  else {
    runs = rRes.data as Run[];
    for (const t of (tRes.data as Task[]) ?? []) tasks[t.id] = t.title;
  }

  const totCost = runs.reduce((a, r) => a + Number(r.cost_eur ?? 0), 0);
  const totTok = runs.reduce((a, r) => a + Number(r.total_tokens ?? 0), 0);
  const errs = runs.filter((r) => r.status === "error").length;

  return (
    <div className="shell">
      <Sidebar active="Esecuzioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Esecuzioni &amp; consumi</span></div>
          <DateRangePicker from={periodFrom} to={periodTo} basePath="/hermes/runs" />
          <LiveRefresh intervalMs={15000} />
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Esecuzioni</span></div>
                  <div className="value">{runs.length}</div>
                  <div className="detail">azioni autonome nel periodo</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Token totali</span></div>
                  <div className="value">{totTok.toLocaleString("it-IT", { useGrouping: true })}</div>
                  <div className="detail">input + output</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">Costo stimato</span></div>
                  <div className="value">{eur.format(totCost)}</div>
                  <div className="detail">prezzi modello correnti</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: errs > 0 ? "var(--bad)" : "var(--good)" }}>
                  <div className="head"><span className="label">Errori</span></div>
                  <div className="value">{errs}</div>
                  <div className="detail">esecuzioni fallite</div>
                </div>
              </div>
            </section>

            <section style={{ marginTop: 18 }}>
              <div className="panel">
                <div className="panel-head"><h3>Log esecuzioni</h3></div>
                {runs.length === 0 && <p className="sim-note" style={{ margin: 0 }}>Nessuna esecuzione ancora. Ogni azione autonoma di Hermes (es. analisi di una knowledge) compare qui con modello, route, token, costo ed errori.</p>}
                {runs.map((r) => (
                  <details key={r.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "10px 12px", marginBottom: 8, background: "var(--bg-deep, #0d1017)" }}>
                    <summary style={{ cursor: "pointer", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                      <span style={{ width: 8, height: 8, borderRadius: "50%", background: ST[r.status] ?? "var(--ink-muted)", flex: "none" }} />
                      <strong>{r.kind}</strong>
                      {r.task_id && tasks[r.task_id] && <span style={{ color: "var(--ink-muted)" }}>· {tasks[r.task_id]}</span>}
                      <span style={{ marginLeft: "auto", color: "var(--ink-muted)", fontSize: 11.5 }}>{dt.format(new Date(r.started_at))}</span>
                    </summary>
                    <div className="table-wrap" style={{ marginTop: 8 }}>
                      <table>
                        <tbody>
                          <tr><td style={{ color: "var(--ink-muted)" }}>Stato</td><td style={{ color: ST[r.status] }}>{r.status}</td></tr>
                          <tr><td style={{ color: "var(--ink-muted)" }}>Modello</td><td>{r.model || "—"}</td></tr>
                          <tr><td style={{ color: "var(--ink-muted)" }}>Route</td><td><code>{r.route}</code></td></tr>
                          <tr><td style={{ color: "var(--ink-muted)" }}>Token input / output</td><td>{r.input_tokens ?? "—"} / {r.output_tokens ?? "—"} <span style={{ color: "var(--ink-muted)" }}>(tot {r.total_tokens ?? "—"})</span></td></tr>
                          <tr><td style={{ color: "var(--ink-muted)" }}>Costo stimato</td><td>{r.cost_eur != null ? eur.format(Number(r.cost_eur)) : "—"}</td></tr>
                          {r.error && <tr><td style={{ color: "var(--ink-muted)" }}>Errore</td><td style={{ color: "var(--bad)" }}>{r.error}</td></tr>}
                        </tbody>
                      </table>
                    </div>
                    {r.input_summary && (
                      <details style={{ marginTop: 6 }}>
                        <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--ink-muted)" }}>Input</summary>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "var(--bg, #0a0d12)", padding: 10, borderRadius: 8, border: "1px solid var(--border)", maxHeight: 260, overflow: "auto" }}>{r.input_summary}</pre>
                      </details>
                    )}
                    {r.output_summary && (
                      <details style={{ marginTop: 6 }}>
                        <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--ink-muted)" }}>Output</summary>
                        <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "var(--bg, #0a0d12)", padding: 10, borderRadius: 8, border: "1px solid var(--border)", maxHeight: 260, overflow: "auto" }}>{r.output_summary}</pre>
                      </details>
                    )}
                  </details>
                ))}
                <p className="sim-note">Ogni azione autonoma di Hermes resta qui come ricordo: cosa è stato fatto, con che modello e route, token input/output, costo ed eventuali errori. Il task collegato è visibile nel <Link className="day-link" href="/hermes/tasks">board</Link> e nel <Link className="day-link" href="/hermes/playground">playground</Link>.</p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
