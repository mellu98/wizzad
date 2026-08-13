import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import LiveRefresh from "@/components/LiveRefresh";
import { MoveButtons } from "@/components/HermesTaskActions";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Task = {
  id: number; title: string; brief: string | null; agent: string | null; skill: string | null;
  status: string; priority: number; estimate_eur: number | null; updated_at: string;
};

const COLS: { key: string; label: string }[] = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "blocked", label: "Blocked" },
  { key: "review", label: "Review" },
  { key: "done", label: "Done" },
];

export default async function HermesTasksPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let tasks: Task[] = [];
  let error: string | null = null;
  const res = await supabase
    .from("hermes_tasks")
    .select("id, title, brief, agent, skill, status, priority, estimate_eur, updated_at")
    .eq("brand", BRAND)
    .is("archived_at", null)
    .order("priority").order("updated_at", { ascending: false });
  if (res.error) error = res.error.message;
  else tasks = res.data as Task[];

  const blocked = tasks.filter((t) => t.status === "blocked");

  return (
    <div className="shell">
      <Sidebar active="Tasks" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Tasks</span>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Link className="btn" href="/hermes/tasks/archivio">Archivio + feedback →</Link>
            <LiveRefresh intervalMs={15000} />
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <>
            {blocked.length > 0 && (
              <div className="error-box" style={{ marginBottom: 14 }}>
                <strong>⚠ {blocked.length} task bloccati:</strong> {blocked.map((t) => `#${t.id} ${t.title}`).join(" · ")}
              </div>
            )}
            <section style={{ display: "grid", gridTemplateColumns: `repeat(${COLS.length}, minmax(0, 1fr))`, gap: 12, alignItems: "start", overflowX: "auto" }}>
              {COLS.map((col) => {
                const items = tasks.filter((t) => t.status === col.key);
                return (
                  <div key={col.key} className="panel" style={{ minWidth: 210 }}>
                    <div className="panel-head"><h3>{col.label} <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>({items.length})</span></h3></div>
                    {items.length === 0 && <p className="sim-note" style={{ margin: 0 }}>Vuoto.</p>}
                    {items.map((t) => (
                      <div key={t.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, marginBottom: 8, background: "var(--bg-deep, #0d1017)" }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 11 }}>
                          <span style={{ color: t.priority === 1 ? "var(--bad)" : t.priority === 2 ? "var(--series-2)" : "var(--ink-muted)", fontWeight: 700 }}>#{t.id} · P{t.priority}</span>
                          {t.agent && <span style={{ color: "var(--ink-muted)" }}>· {t.agent}</span>}
                          {t.skill && <span style={{ color: "var(--ink-muted)" }}>· {t.skill}</span>}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600, margin: "4px 0" }}><a className="t-link" href={`/hermes/tasks/${t.id}`}>{t.title}</a></div>
                        {t.brief && <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{t.brief}</div>}
                        <MoveButtons id={t.id} status={t.status} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </section>
            <p className="sim-note">
              La board è condivisa: la muovete tu e Hermes. Ogni transizione genera eventi nel feed; i Done finiscono nell&apos;archivio con output e feedback.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
