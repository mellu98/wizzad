import Link from "next/link";
import { headers } from "next/headers";
import Sidebar from "@/components/Sidebar";
import CopyBlock from "@/components/CopyBlock";
import BudgetAI from "@/components/BudgetAI";
import McpKeys from "@/components/McpKeys";
import StudioNewProject from "@/components/StudioNewProject";
import StudioProjectDelete from "@/components/StudioProjectDelete";
import AvatarManager from "@/components/AvatarManager";
import { stileById } from "@/lib/studio/styles";
import { getServerSupabase } from "@/lib/supabase";
import { statoProvider } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

type Budget = { daily_cap: number; autonomous: boolean; prenotato: number; speso: number; residuo: number; operazioni_oggi: number };
type Progetto = { id: number; name: string; angle: string | null; status: string; created_at: string; style: string | null };
type Avatar = { id: number; name: string; description: string | null; reference_urls: string[]; voice_id: string | null };
type Clip = { id: number; avatar_id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string };
type Job = { id: number; kind: string; status: string; error: string | null; cost_actual: number | null; cost_estimate: number; created_at: string };
type Key = { id: number; name: string; scopes: string[]; last_used_at: string | null; uses: number; revoked: boolean };

export default async function StudioPage() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "il-tuo-dominio.vercel.app";
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${proto}://${host}`;

  const supabase = getServerSupabase();
  const [budRes, progRes, avRes, clipRes, jobRes, keyRes, prov, angRes] = await Promise.all([
    supabase.from("v_ai_budget_today").select("*").eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_projects").select("id, name, angle, status, created_at, style").eq("brand", BRAND).order("id", { ascending: false }).limit(12),
    supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id").eq("brand", BRAND).order("id"),
    supabase.from("studio_assets").select("id, avatar_id, kind, url, prompt, style, created_at")
      .eq("brand", BRAND).not("avatar_id", "is", null).order("id", { ascending: false }).limit(200),
    supabase.from("studio_jobs").select("id, kind, status, error, cost_actual, cost_estimate, created_at").eq("brand", BRAND).order("id", { ascending: false }).limit(10),
    supabase.from("mcp_keys").select("id, name, scopes, last_used_at, uses, revoked").eq("brand", BRAND).order("id", { ascending: false }),
    statoProvider(),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND).eq("path", "04-strategia/angle").maybeSingle(),
  ]);

  // Gli angoli della Bibbia: si sceglie da lì quando non se ne scrive uno nuovo.
  const angoliBibbia = [...new Set(
    (((angRes.data as { content: string | null } | null)?.content ?? "")
      .split("\n")
      .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
  )].slice(0, 12);

  const b = (budRes.data as Budget | null) ?? { daily_cap: 0, autonomous: false, prenotato: 0, speso: 0, residuo: 0, operazioni_oggi: 0 };
  const progetti = (progRes.data as Progetto[]) ?? [];
  const avatars = (avRes.data as Avatar[]) ?? [];
  const clip = (clipRes.data as Clip[]) ?? [];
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
            <a className="kpi kpi-link" href="#budget"
              style={{ ["--kpi-accent" as string]: b.daily_cap > 0 ? "var(--series-1)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Budget AI di oggi</span></div>
              <div className="value">{b.daily_cap > 0 ? eur.format(b.residuo) : "Fermo"}</div>
              <div className="detail">
                {b.daily_cap > 0
                  ? `residuo su ${eur.format(b.daily_cap)} · speso ${eur.format(b.speso)}`
                  : "tetto a zero: nessuna generazione può partire — impostalo qui sotto"}
              </div>
            </a>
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

        <section style={{ marginTop: 18 }} id="budget">
          <div className={`panel ${b.daily_cap > 0 ? "" : "panel-allarme"}`}>
            <div className="panel-head">
              <h3>Budget AI — il rubinetto del lavoro creativo</h3>
              <span className={b.daily_cap > 0 ? "tk-good" : "tk-bad"}>
                {b.daily_cap > 0 ? `${eur.format(b.residuo)} disponibili oggi` : "fermo"}
              </span>
            </div>
            <p className="sim-note">
              Tetto <b>giornaliero in euro, separato dalla spesa pubblicitaria</b>. Il sistema
              <b> prenota prima di spendere</b>: senza capienza il job non parte, e un fallimento
              rilascia la prenotazione. {b.daily_cap === 0 && (
                <b>Adesso è a zero: nessuna generazione può partire finché non alzi questo numero.</b>
              )}
            </p>
            <BudgetAI
              cap={b.daily_cap} autonomous={b.autonomous}
              prenotato={b.prenotato} speso={b.speso} residuo={b.residuo}
              operazioni={b.operazioni_oggi}
            />
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Le tue ads</h3>
              <StudioNewProject avatars={avatars.map((a) => ({ id: a.id, name: a.name }))} angoli={angoliBibbia} />
            </div>
            {progetti.length === 0 ? (
              <p className="tk-muted">
                Nessuna ad in lavorazione. Premi <b>＋ Nuova ad</b>: scegli il formato (UGC, Skeleton,
                Claymation, Podcast…), l&apos;angolo, l&apos;avatar — e il progetto parte già con i 7 beat.
              </p>
            ) : (
              <div className="st-grid">
                {progetti.map((p) => {
                  const st = stileById(p.style);
                  return (
                    <div key={p.id} className="st-card-wrap">
                      <Link className="st-card" href={`/studio/${p.id}`}>
                        <div className="st-card-top">
                          <span className="st-card-ic">{st.icon}</span>
                          <span className={`st-card-status st-${p.status}`}>{p.status}</span>
                        </div>
                        <b>{p.name}</b>
                        <em>{p.angle ?? st.nome}</em>
                        <span className="st-card-stile">{st.nome}</span>
                      </Link>
                      <StudioProjectDelete id={p.id} nome={p.name} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Avatar — i personaggi ricorrenti</h3>
              <span className="tk-muted">{clip.length} scene e clip in libreria</span>
            </div>
            <p className="sim-note">
              L&apos;avatar non è una descrizione nel prompt: è un personaggio con <b>foto di riferimento
              bloccate</b>, allegate a ogni generazione. Le foto tengono il volto; la <b>libreria</b> qui
              sotto raccoglie tutte le scene fatte con lui, pronte da animare o da riusare in un&apos;ad.
            </p>
            <AvatarManager avatars={avatars} clip={clip} />
          </div>
        </section>

        <details className="st-settings">
          <summary>Impostazioni: accesso MCP e configurazione Claude Desktop</summary>
          <section style={{ marginTop: 14 }}>
            <div className="panel">
              <div className="panel-head"><h3>Il tuo Claude entra da qui</h3></div>
              <p className="sim-note">
                Genera una chiave e incollala in Claude Desktop: vede numeri veri, Bibbia e Studio.
                <b> Il ragionamento lo paga il tuo abbonamento</b>, non il budget API di Jarvis.
                Tutti i collegamenti (Higgsfield, ElevenLabs, KIE) stanno in{" "}
                <Link className="day-link" href="/integrazioni/mcp">Integrazioni → Collegamenti MCP</Link>.
              </p>
              <McpKeys chiavi={chiavi} base={base} />
            </div>
          </section>
          <section style={{ marginTop: 14 }}>
            <div className="panel">
              <div className="panel-head"><h3>Configurazione per Claude Desktop</h3></div>
              <p className="sim-note">
                File <code>claude_desktop_config.json</code> (Impostazioni → Sviluppatore). Sostituisci{" "}
                <code>IL_TUO_TOKEN</code> e riavvia Claude. In alternativa usa{" "}
                <code>{base}/api/mcp/&lt;token&gt;</code> come connettore remoto: il token nell&apos;URL
                vale quanto una password.
              </p>
              <CopyBlock code={config} />
            </div>
          </section>
        </details>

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
