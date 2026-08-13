import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import PlanManager from "@/components/PlanManager";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Plan = { id: number; name: string; description: string | null; status: string };
type Task = { id: number; plan_id: number | null; title: string; status: string; agent: string | null };

const STATUS_LABEL: Record<string, string> = { draft: "bozza", active: "attivo", paused: "in pausa", done: "concluso" };
const TASK_LABEL: Record<string, string> = {
  todo: "da fare", in_progress: "in corso", review: "in revisione",
  blocked: "bloccato", done: "fatto", cancelled: "cestinato",
};

export default async function PianiPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [plansRes, tasksRes] = await Promise.all([
    supabase.from("hermes_plans").select("id, name, description, status").eq("brand", BRAND).order("id", { ascending: false }),
    supabase.from("hermes_tasks").select("id, plan_id, title, status, agent").eq("brand", BRAND).is("archived_at", null).order("priority"),
  ]);

  const plans = (plansRes.data as Plan[] | null) ?? [];
  const tasks = (tasksRes.data as Task[] | null) ?? [];
  const byPlan: Record<number, Task[]> = {};
  for (const t of tasks) if (t.plan_id) (byPlan[t.plan_id] ??= []).push(t);

  const active = plans.filter((p) => p.status === "active" || p.status === "draft");

  return (
    <div className="shell">
      <Sidebar active="Piani" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Piani</span></div>
          <LiveRefresh intervalMs={20000} />
        </div>

        <div className="tc-head">
          <div className="tc-kicker">PIANI OPERATIVI</div>
          <h1 className="tc-title">Dagli obiettivi ai task che qualcuno esegue.</h1>
          <p className="tc-sub">
            Un piano contiene al massimo 3 task atomici, ognuno con una destinazione concreta e un agente
            che lo esegue. Qui vedi a che punto sono e cosa li blocca.
          </p>
        </div>

        <section className="pl-grid">
          {plans.length === 0 && (
            <div className="af-empty">Nessun piano. Dai un obiettivo a Hermes dalla chat e lo costruisce.</div>
          )}

          {plans.map((p) => {
            const list = byPlan[p.id] ?? [];
            const done = list.filter((t) => t.status === "done").length;
            const blocked = list.filter((t) => t.status === "blocked").length;
            const pct = list.length ? Math.round((done / list.length) * 100) : 0;
            return (
              <article className={`pl-card glow-card ${p.status}`} key={p.id}>
                <header className="pl-head">
                  <div>
                    <h2>{p.name}</h2>
                    {p.description && <p className="pl-desc">{p.description}</p>}
                  </div>
                  <span className={`pl-status ${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                </header>

                <div className="pl-prog">
                  <div className="pl-prog-bar"><div className="pl-prog-fill" style={{ width: `${pct}%` }} /></div>
                  <span className="pl-prog-n">{done}/{list.length} task · {pct}%</span>
                  {blocked > 0 && <span className="pl-blocked">{blocked} bloccati</span>}
                </div>

                {list.length > 0 && (
                  <ul className="pl-tasks">
                    {list.map((t) => (
                      <li key={t.id} className={t.status}>
                        <span className={`pl-dot ${t.status}`} />
                        <span className="pl-task-title">{t.title}</span>
                        <span className="pl-task-meta">
                          {t.agent ?? "nessun agente"} · {TASK_LABEL[t.status] ?? t.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <Link className="pl-open" href="/hermes/playground">Vedi il flusso nella pipeline →</Link>
              </article>
            );
          })}
        </section>

        <section className="af-panel glow-card" style={{ marginTop: 18, maxWidth: 720 }}>
          <div className="af-panel-head"><h3>Gestisci i piani</h3></div>
          <p className="af-hint">
            {active.length > 0
              ? `${active.length} piano/i aperto/i. Metti in pausa o concludi quelli superati per non far lavorare gli agenti su obiettivi vecchi.`
              : "Nessun piano aperto."}
          </p>
          <PlanManager plans={plans} />
        </section>
      </main>
    </div>
  );
}
