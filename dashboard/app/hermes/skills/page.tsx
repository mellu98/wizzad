import Sidebar from "@/components/Sidebar";
import KnowledgeForm from "@/components/KnowledgeForm";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

type SkillRow = { name: string; description: string; body: string; version: number; updated_at: string };
type KnowRow = { id: number; title: string; kind: string; target_skill: string | null; status: string; created_at: string };

export default async function SkillsPage() {
  const supabase = getServerSupabase();
  let error: string | null = null;
  let skills: SkillRow[] = [];
  let knowledge: KnowRow[] = [];

  const [skillsRes, knowRes] = await Promise.all([
    supabase.from("hermes_skills").select("name, description, body, version, updated_at").order("name"),
    supabase.from("hermes_knowledge").select("id, title, kind, target_skill, status, created_at").or(`brand.eq.${BRAND},brand.is.null`).order("created_at", { ascending: false }).limit(20),
  ]);
  if (skillsRes.error) error = skillsRes.error.message;
  else { skills = skillsRes.data as SkillRow[]; knowledge = (knowRes.data as KnowRow[]) ?? []; }

  return (
    <div className="shell">
      <Sidebar active="Skills" />
      <main className="main">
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
              <div className="panel-head"><h3>+ Aggiungi knowledge</h3></div>
              <KnowledgeForm skills={skills.map((s) => s.name)} />
            </section>

            {knowledge.length > 0 && (
              <section className="panel" style={{ marginBottom: 14 }}>
                <div className="panel-head"><h3>Knowledge inbox</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Titolo</th><th>Tipo</th><th>Skill destinazione</th><th>Stato</th><th>Data</th></tr></thead>
                    <tbody>
                      {knowledge.map((k) => (
                        <tr key={k.id}>
                          <td>{k.title}</td><td>{k.kind}</td>
                          <td>{k.target_skill ?? <span style={{ color: "var(--ink-muted)" }}>decide Hermes</span>}</td>
                          <td style={{ color: k.status === "integrato" ? "var(--good)" : "var(--series-2)" }}>{k.status}</td>
                          <td>{new Date(k.created_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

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
