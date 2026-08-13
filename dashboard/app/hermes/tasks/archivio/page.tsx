import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { FeedbackBox } from "@/components/HermesTaskActions";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Task = {
  id: number; title: string; brief: string | null; agent: string | null; skill: string | null;
  output: string | null; how: string | null; feedback_rating: string | null; feedback_note: string | null;
  done_at: string | null; estimate_eur: number | null; actual_eur: number | null;
};

export default async function ArchivioPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let tasks: Task[] = [];
  let error: string | null = null;
  const res = await supabase
    .from("hermes_tasks")
    .select("id, title, brief, agent, skill, output, how, feedback_rating, feedback_note, done_at, estimate_eur, actual_eur")
    .eq("brand", BRAND).not("archived_at", "is", null)
    .order("archived_at", { ascending: false });
  if (res.error) error = res.error.message;
  else tasks = res.data as Task[];

  return (
    <div className="shell">
      <Sidebar active="Tasks" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span>
            <Link href="/hermes/tasks" className="day-link">Tasks</Link><span>/</span>
            <span className="cur">Archivio</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : tasks.length === 0 ? (
          <p className="sim-note">Nessun task completato ancora. Quando un task passa in Done arriva qui con output, metodo e feedback.</p>
        ) : (
          <section>
            {tasks.map((t) => (
              <div key={t.id} className="panel" style={{ marginBottom: 14 }}>
                <div className="panel-head">
                  <h3>{t.title}</h3>
                  <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>
                    {t.done_at ? new Date(t.done_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : ""}
                    {t.agent ? ` · ${t.agent}` : ""}{t.skill ? ` · ${t.skill}` : ""}
                  </span>
                </div>
                {t.brief && <p className="sim-note" style={{ marginTop: 0 }}>{t.brief}</p>}
                {t.output && (
                  <details><summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Cosa è stato fatto (output)</summary>
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: 12.5, background: "var(--bg-deep, #0d1017)", padding: 12, borderRadius: 10, border: "1px solid var(--border)" }}>{t.output}</pre>
                  </details>
                )}
                {t.how && (
                  <details><summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Come è stato fatto (metodo)</summary>
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: 12.5, background: "var(--bg-deep, #0d1017)", padding: 12, borderRadius: 10, border: "1px solid var(--border)" }}>{t.how}</pre>
                  </details>
                )}
                <div style={{ marginTop: 8 }}>
                  <FeedbackBox id={t.id} rating={t.feedback_rating} note={t.feedback_note} />
                </div>
              </div>
            ))}
            <p className="sim-note">
              Il feedback KO con nota diventa knowledge agganciata alla skill del task: Hermes la usa nel ciclo Improve per adattare la SOP (con diff da approvare).
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
