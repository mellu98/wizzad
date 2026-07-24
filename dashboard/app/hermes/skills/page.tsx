import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import KnowledgeForm from "@/components/KnowledgeForm";
import KnowledgeInbox, { type KnowRow } from "@/components/KnowledgeInbox";
import SkillPackImport from "@/components/SkillPackImport";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

type SkillRow = { name: string; description: string; body: string; version: number; updated_at: string };
type AgentSk = { id: string; display_name: string; skills: unknown };

export default async function SkillsPage() {
  const supabase = getServerSupabase();
  let error: string | null = null;
  let skills: SkillRow[] = [];
  let knowledge: KnowRow[] = [];
  let agents: AgentSk[] = [];

  const [skillsRes, knowRes, agentsRes] = await Promise.all([
    supabase.from("hermes_skills").select("name, description, body, version, updated_at").order("name"),
    supabase.from("hermes_knowledge").select("id, title, kind, status, target_skill, proposed_skill, proposed_is_new, proposed_rationale, proposed_body, created_at").or(`brand.eq.${BRAND},brand.is.null`).order("created_at", { ascending: false }).limit(20),
    supabase.from("agent_registry").select("id, display_name, skills"),
  ]);
  if (skillsRes.error) error = skillsRes.error.message;
  else { skills = skillsRes.data as SkillRow[]; knowledge = (knowRes.data as KnowRow[]) ?? []; agents = (agentsRes.data as AgentSk[]) ?? []; }

  // mappa skill -> agenti che la usano
  const agentsOf = (skill: string) => agents.filter((a) => Array.isArray(a.skills) && (a.skills as string[]).includes(skill));

  return (
    <div className="shell">
      <Sidebar active="Skills" />
      <main className="main">
        <Topbar />
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Skills</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            <section className="panel" style={{ marginBottom: 14 }}>
              <div className="panel-head"><h3>Marketing skill pack</h3><span style={{ fontSize: 12, color: "var(--ink-muted)" }}>{skills.length} skill totali</span></div>
              <p className="sim-note" style={{ marginTop: 0 }}>Importa/aggiorna le skill del pack marketing (paid-ads, performance-marketing-analysis, ad-creative, text-to-speech) dal deploy. Vengono versionate e restano assegnabili agli agenti.</p>
              <SkillPackImport />
            </section>

            <section className="panel" style={{ marginBottom: 14 }}>
              <div className="panel-head"><h3>+ Aggiungi knowledge</h3></div>
              <KnowledgeForm skills={skills.map((s) => s.name)} />
            </section>

            <section className="panel" style={{ marginBottom: 14 }}>
              <div className="panel-head"><h3>Knowledge inbox</h3></div>
              <KnowledgeInbox rows={knowledge as KnowRow[]} />
            </section>

            <section>
              {skills.map((s) => (
                <div key={s.name} className="panel" style={{ marginBottom: 12 }}>
                  <div className="panel-head">
                    <h3>{s.name} <span style={{ color: "var(--ink-muted)", fontWeight: 400, fontSize: 12 }}>v{s.version}</span></h3>
                    <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>
                      agg. {new Date(s.updated_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, color: "var(--ink-secondary)", marginTop: 0 }}>{s.description}</p>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 0 8px" }}>
                    {agentsOf(s.name).length === 0
                      ? <span style={{ fontSize: 11, color: "var(--ink-muted)" }}>Nessun agente assegnato</span>
                      : agentsOf(s.name).map((a) => (
                          <span key={a.id} style={{ fontSize: 11, padding: "2px 9px", borderRadius: 999, background: "var(--accent-soft)", color: "var(--ink)" }}>◆ {a.display_name}</span>
                        ))}
                  </div>
                  <details>
                    <summary style={{ cursor: "pointer", fontSize: 12.5, color: "var(--ink-muted)" }}>SOP completa</summary>
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: 12.5, background: "var(--bg-deep, #0d1017)", padding: 12, borderRadius: 10, border: "1px solid var(--border)" }}>{s.body}</pre>
                  </details>
                </div>
              ))}
              <p className="sim-note">
                Le skill sono le fonti di verità operative (SOP), condivise tra i brand e versionate.
                La knowledge che aggiungi viene integrata da Hermes nel ciclo Improve: propone il
                diff della skill, tu approvi, la versione sale.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
