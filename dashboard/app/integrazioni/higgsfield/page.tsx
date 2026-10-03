import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { higgsfieldConfig } from "@/lib/studio/providers";
import { brandAttivo } from "@/lib/brand";
import ChiaveConnettore from "@/components/ChiaveConnettore";

export const dynamic = "force-dynamic";

type Job = { id: number; kind: string; status: string; model: string | null; cost_actual: number | null; cost_estimate: number; created_at: string };

export default async function HiggsfieldPage() {
  const supabase = getServerSupabase();
  const [cfg, jobsRes, modRes] = await Promise.all([
    higgsfieldConfig(),
    supabase.from("studio_jobs").select("id, kind, status, model, cost_actual, cost_estimate, created_at")
      .eq("brand", (await brandAttivo())).eq("provider", "higgsfield").order("id", { ascending: false }).limit(50),
    supabase.from("ai_models").select("label, model_id, kind, enabled").eq("brand", (await brandAttivo())).eq("provider", "higgsfield"),
  ]);

  const jobs = (jobsRes.data as Job[]) ?? [];
  const modelli = (modRes.data as { label: string; model_id: string; kind: string; enabled: boolean }[]) ?? [];
  const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><Link className="day-link" href="/integrazioni">Integrazioni</Link>
            <span>/</span><span className="cur">Higgsfield</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🎥 Il secondo motore video · REST diretta</div>
          <h1 style={{ fontSize: 24 }}>Higgsfield</h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Motore alternativo per immagini e clip, chiamato in REST diretta
            (<code>POST /&#123;model_id&#125;</code> con chiave e secret). I suoi modelli stanno nello
            stesso <Link className="day-link" href="/studio/motori">catalogo</Link> di KIE e passano
            dallo stesso budget prenotato. In più esiste il suo{" "}
            <Link className="day-link" href="/integrazioni/mcp">MCP ospitato</Link> per usarlo dal
            tuo Claude — ma quello consuma crediti Higgsfield fuori dal tetto di wizzadd.ai.
          </p>
        </div>

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: cfg ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Stato</span></div>
              <div className="value">{cfg ? "Attivo" : "Da collegare"}</div>
              <div className="detail">{cfg ? "chiave e secret configurati" : "servono API key e secret nella card di Integrazioni"}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">Modelli in catalogo</span></div>
              <div className="value">{modelli.length}</div>
              <div className="detail">{modelli.filter((m) => m.enabled).length} abilitati</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
              <div className="head"><span className="label">Generazioni</span></div>
              <div className="value">{jobs.length}</div>
              <div className="detail">
                {eur.format(jobs.reduce((t, j) => t + Number(j.cost_actual ?? (j.status === "done" ? j.cost_estimate : 0)), 0))} spesi
              </div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>I suoi modelli</h3></div>
            {modelli.length === 0 ? (
              <p className="tk-muted">Nessun modello Higgsfield in catalogo: si aggiungono da <Link className="day-link" href="/studio/motori">Motori e budget</Link>.</p>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr><th>Modello</th><th>Tipo</th><th>Stato</th></tr></thead>
                <tbody>
                  {modelli.map((m) => (
                    <tr key={m.model_id}>
                      <td><b>{m.label}</b> <span className="tk-muted">· {m.model_id}</span></td>
                      <td>{m.kind === "video" ? "Clip" : "Immagini"}</td>
                      <td className={m.enabled ? "tk-good" : "tk-bad"}>{m.enabled ? "abilitato" : "spento"}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            <p className="sim-note">
              Se un modello è abilitato ma Higgsfield non è collegato, la diagnosi dello Studio lo
              segnala prima che tu paghi l&apos;attesa di una generazione destinata a fallire.
            </p>
          </div>
        </section>
        <section style={{ marginTop: 22, maxWidth: 600 }}>
          {/* La chiave si cambia QUI, non solo dalla pagina generale:
              la configurazione sta dove sta il monitoraggio. */}
          <ChiaveConnettore id="higgsfield" />
        </section>
      </main>
    </div>
  );
}
