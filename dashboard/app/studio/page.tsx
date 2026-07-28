import Link from "next/link";
import { headers } from "next/headers";
import Sidebar from "@/components/Sidebar";
import CopyBlock from "@/components/CopyBlock";
import BudgetAI from "@/components/BudgetAI";
import McpKeys from "@/components/McpKeys";
import StudioNewProject from "@/components/StudioNewProject";
import { getServerSupabase } from "@/lib/supabase";
import { statoProvider } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Budget = { daily_cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni_oggi: number };
type Progetto = { id: number; name: string; angle: string | null; status: string; created_at: string };
type Avatar = { id: number; name: string; description: string | null; reference_urls: string[]; voice_id: string | null };
type Job = { id: number; kind: string; status: string; error: string | null; cost_actual: number | null; cost_estimate: number; created_at: string };
type Key = { id: number; name: string; scopes: string[]; last_used_at: string | null; uses: number; revoked: boolean };

export default async function StudioPage() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "il-tuo-dominio.vercel.app";
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${proto}://${host}`;

  const supabase = getServerSupabase();
  const [budRes, progRes, avRes, jobRes, keyRes, prov] = await Promise.all([
    supabase.from("v_ai_budget_today").select("*").eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_projects").select("id, name, angle, status, created_at").eq("brand", BRAND).order("id", { ascending: false }).limit(12),
    supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id").eq("brand", BRAND).order("id"),
    supabase.from("studio_jobs").select("id, kind, status, error, cost_actual, cost_estimate, created_at").eq("brand", BRAND).order("id", { ascending: false }).limit(10),
    supabase.from("mcp_keys").select("id, name, scopes, last_used_at, uses, revoked").eq("brand", BRAND).order("id", { ascending: false }),
    statoProvider(),
  ]);

  const b = (budRes.data as Budget | null) ?? { daily_cap: 0, autonomous: false, prenotato: 0, speso: 0, residuo: 0, operazioni_oggi: 0 };
  const progetti = (progRes.data as Progetto[]) ?? [];
  const avatars = (avRes.data as Avatar[]) ?? [];
  const jobs = (jobRes.data as Job[]) ?? [];
  const chiavi = (keyRes.data as Key[]) ?? [];

  const config = `{
  "mcpServers": {
    "jarvis": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${base}/api/mcp",
        "--header", "Authorization: Bearer IL_TUO_TOKEN"
      ]
    }
  }
}`;

  return (
    <div className="shell">
      <Sidebar active="Studio" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Studio</span><span>/</span><span className="cur">Fabbrica creativa</span>
          </div>
        </div>

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: b.daily_cap > 0 ? "var(--series-1)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Budget AI di oggi</span></div>
              <div className="value">{b.daily_cap > 0 ? eur.format(b.residuo) : "Fermo"}</div>
              <div className="detail">
                {b.daily_cap > 0
                  ? `residuo su ${eur.format(b.daily_cap)} · speso ${eur.format(b.speso)}`
                  : "tetto a zero: nessuna generazione può partire"}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: prov.kie ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Provider</span></div>
              <div className="value">{prov.kie ? "KIE attivo" : "Da collegare"}</div>
              <div className="detail">
                {prov.higgsfield ? "Higgsfield collegato" : "Higgsfield non configurato"} —{" "}
                <Link className="day-link" href="/integrazioni">Integrazioni →</Link>
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: chiavi.some((k) => !k.revoked) ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Accesso MCP</span></div>
              <div className="value">{chiavi.filter((k) => !k.revoked).length}</div>
              <div className="detail">chiavi attive per il tuo Claude</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
              <div className="head"><span className="label">Progetti</span></div>
              <div className="value">{progetti.length}</div>
              <div className="detail">{avatars.length} avatar registrati</div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }} className="tk-cols">
          <div className="panel">
            <div className="panel-head"><h3>Il rubinetto del lavoro AI</h3></div>
            <p className="sim-note">
              È un tetto <b>giornaliero in euro, separato dalla spesa pubblicitaria</b>. Meta compra clic,
              questo compra lavoro. Il sistema <b>prenota prima di spendere</b>: se un video costa più di
              quello che resta, non parte — e un job fallito rilascia la prenotazione invece di bruciare il tetto.
            </p>
            <BudgetAI
              cap={b.daily_cap} autonomous={b.autonomous}
              prenotato={b.prenotato} speso={b.speso} residuo={b.residuo}
              operazioni={b.operazioni_oggi}
            />
          </div>

          <div className="panel">
            <div className="panel-head"><h3>Il tuo Claude entra da qui</h3></div>
            <p className="sim-note">
              Genera una chiave, incollala nella configurazione di Claude Desktop e il tuo Claude vede i
              numeri veri, la Bibbia e lo Studio. <b>Il ragionamento lo paga il tuo abbonamento</b>, non il
              budget API di Jarvis: qui dentro passano solo dati e comandi.
            </p>
            <McpKeys chiavi={chiavi} base={base} />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Configurazione per Claude Desktop</h3></div>
            <p className="sim-note">
              File <code>claude_desktop_config.json</code> (Impostazioni → Sviluppatore → Modifica config).
              Sostituisci <code>IL_TUO_TOKEN</code> con la chiave generata qui sopra e riavvia Claude.
              In alternativa, come connettore remoto usa direttamente{" "}
              <code>{base}/api/mcp/&lt;token&gt;</code>: il token nell&apos;URL vale quanto quello
              nell&apos;header, quindi trattalo come una password.
            </p>
            <CopyBlock code={config} />
          </div>
        </section>

        <section style={{ marginTop: 18 }} className="tk-cols">
          <div className="panel">
            <div className="panel-head"><h3>Avatar</h3></div>
            <p className="sim-note">
              L&apos;avatar non è una descrizione nel prompt: è un record con <b>immagini di riferimento
              bloccate</b>, allegate a ogni generazione. È l&apos;unico modo per avere lo stesso volto in
              tutte le clip — il motivo per cui le ads AI di solito si riconoscono è che questo passaggio manca.
            </p>
            {avatars.length === 0 ? (
              <p className="tk-muted">Nessun avatar. Il tuo Claude può crearne uno con <code>studio_avatar_crea</code>.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Nome</th><th>Riferimenti</th><th>Voce</th></tr></thead>
                  <tbody>
                    {avatars.map((a) => (
                      <tr key={a.id}>
                        <td>#{a.id} {a.name}</td>
                        <td>{a.reference_urls?.length ?? 0}{(a.reference_urls?.length ?? 0) === 0 && <span className="tk-bad"> ⚠</span>}</td>
                        <td>{a.voice_id ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <h3>Progetti</h3>
              <StudioNewProject avatars={avatars.map((a) => ({ id: a.id, name: a.name }))} />
            </div>
            {progetti.length === 0 ? (
              <p className="tk-muted">
                Nessun progetto. Creane uno qui sopra, oppure da Claude Desktop con{" "}
                <code>studio_progetto_crea</code>.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Progetto</th><th>Angolo</th><th>Stato</th></tr></thead>
                  <tbody>
                    {progetti.map((p) => (
                      <tr key={p.id}>
                        <td><Link className="day-link" href={`/studio/${p.id}`}>#{p.id} {p.name}</Link></td>
                        <td className="tk-url">{p.angle ?? "—"}</td>
                        <td>{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section style={{ marginTop: 18, marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Ultime generazioni</h3></div>
            {jobs.length === 0 ? (
              <p className="tk-muted">Nessuna generazione finora.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Job</th><th>Tipo</th><th>Stato</th><th style={{ textAlign: "right" }}>Costo</th><th>Quando</th></tr>
                  </thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id}>
                        <td>#{j.id}</td>
                        <td>{j.kind === "video" ? "Clip" : "Immagine"}</td>
                        <td className={j.status === "error" ? "tk-bad" : j.status === "done" ? "tk-good" : ""}>
                          {j.status}{j.error ? ` — ${j.error}` : ""}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {eur.format(Number(j.cost_actual ?? j.cost_estimate))}
                          {j.cost_actual == null && <span className="tk-muted"> (stima)</span>}
                        </td>
                        <td>{new Date(j.created_at).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="sim-note">
              Il flusso completo è descritto in <code>docs/studio-spec.md</code>. Il montaggio finale
              (musica, transizioni) resta fuori per ora, come nel flusso MaxFusion che chiude in Premiere.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
