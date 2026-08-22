import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { getSettings } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import ChiaveConnettore from "@/components/ChiaveConnettore";

export const dynamic = "force-dynamic";

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const n = (v: number | null | undefined) => Number(v ?? 0);
const fmt = (v: number | null | undefined) => eur.format(n(v));

type Usage = { id: number; model: string | null; action: string | null; credits: number; cost_eur: number; ref: string | null; created_at: string };

export default async function KiePage() {
  const supabase = getServerSupabase();
  let usage: Usage[] = [];
  let configured = false;
  let error: string | null = null;

  try {
    const [u, s] = await Promise.all([
      supabase.from("ai_usage").select("*").eq("provider", "kie").eq("brand", await brandAttivo()).order("created_at", { ascending: false }).limit(500),
      getSettings(),
    ]);
    usage = (u.data as Usage[]) ?? [];
    configured = !!s.kie?.secrets?.api_key;
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  const totCredits = usage.reduce((a, r) => a + n(r.credits), 0);
  const totCost = usage.reduce((a, r) => a + n(r.cost_eur), 0);
  const since30 = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString(); })();
  const cost30 = usage.filter((r) => r.created_at >= since30).reduce((a, r) => a + n(r.cost_eur), 0);

  const byModel = new Map<string, { credits: number; cost: number; n: number }>();
  for (const r of usage) {
    const k = r.model || "(n/d)";
    const m = byModel.get(k) ?? { credits: 0, cost: 0, n: 0 };
    m.credits += n(r.credits); m.cost += n(r.cost_eur); m.n++;
    byModel.set(k, m);
  }
  const models = [...byModel.entries()].sort((a, b) => b[1].cost - a[1].cost);

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Integrazioni</span><span>/</span><span className="cur">KIE AI</span></div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🎬 Generazione creativi · crediti e consumi</div>
          <h1 style={{ fontSize: 24 }}>KIE AI</h1>
          <p className="sim-note" style={{ maxWidth: 680, marginTop: 8 }}>
            Qui useremo i crediti KIE per generare immagini e video pubblicitari
            (flow). Ogni generazione registra modello, crediti e costo, così i
            consumi restano sotto controllo.{" "}
            {configured ? "Connessione configurata." : "Chiave non ancora inserita (Integrazioni → KIE AI)."}
          </p>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: "#8b5cf6" }}>
                  <div className="head"><span className="label">Costo totale</span></div>
                  <div className="value">{fmt(totCost)}</div>
                  <div className="detail">ultimi 30gg {fmt(cost30)}</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Crediti usati</span></div>
                  <div className="value">{totCredits.toLocaleString("it-IT", { useGrouping: true })}</div>
                  <div className="detail">totali</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--accent)" }}>
                  <div className="head"><span className="label">Generazioni</span></div>
                  <div className="value">{usage.length}</div>
                  <div className="detail">immagini + video</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                  <div className="head"><span className="label">Costo medio</span></div>
                  <div className="value">{usage.length ? fmt(totCost / usage.length) : "—"}</div>
                  <div className="detail">per generazione</div>
                </div>
              </div>
            </section>

            <section>
              <div className="panel">
                <div className="panel-head"><h3>Consumo per modello</h3></div>
                {models.length === 0 ? (
                  <p className="sim-note" style={{ margin: 0 }}>
                    Nessuna generazione registrata. Appena colleghiamo i flow KIE,
                    ogni immagine/video comparirà qui con crediti e costo.
                  </p>
                ) : (
                  <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                    <table>
                      <thead><tr><th>Modello</th><th>Generazioni</th><th>Crediti</th><th>Costo</th></tr></thead>
                      <tbody>
                        {models.map(([m, v]) => (
                          <tr key={m}>
                            <td>{m}</td><td>{v.n}</td><td>{v.credits.toLocaleString("it-IT", { useGrouping: true })}</td><td>{fmt(v.cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {usage.length > 0 && (
              <section>
                <div className="panel">
                  <div className="panel-head"><h3>Ultime generazioni</h3></div>
                  <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
                    <table>
                      <thead><tr><th>Quando</th><th>Modello</th><th>Tipo</th><th>Crediti</th><th>Costo</th></tr></thead>
                      <tbody>
                        {usage.slice(0, 20).map((r) => (
                          <tr key={r.id}>
                            <td>{new Date(r.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                            <td>{r.model ?? "—"}</td><td>{r.action ?? "—"}</td>
                            <td>{n(r.credits).toLocaleString("it-IT", { useGrouping: true })}</td><td>{fmt(r.cost_eur)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
        <section style={{ marginTop: 22, maxWidth: 600 }}>
          {/* La chiave si cambia QUI, non solo dalla pagina generale:
              la configurazione sta dove sta il monitoraggio. */}
          <ChiaveConnettore id="kie" />
        </section>
      </main>
    </div>
  );
}
