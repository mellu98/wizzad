import Link from "next/link";
import LiveRefresh from "@/components/LiveRefresh";
import Sidebar from "@/components/Sidebar";
import SystemGraph from "@/components/SystemGraph";
import { getAgentSnapshot } from "@/lib/agent-activity";
import { GRAPHIFY_MAP } from "@/lib/graphify-map";

export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Rome",
});

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    running: "in movimento",
    working: "in movimento",
    in_progress: "in movimento",
    queued: "in coda",
    done: "completata",
    completed: "completata",
    error: "errore",
    failed: "errore",
  };
  return labels[status] ?? status.replaceAll("_", " ");
}

export default async function GraphPage() {
  const snapshot = await getAgentSnapshot();
  const active = snapshot.activities.filter((activity) => activity.active);
  const recent = snapshot.activities.slice(0, 6);

  return (
    <div className="shell graph-shell">
      <Sidebar active="System Map" />
      <main className="main graph-main">
        <div className="topbar graph-topbar">
          <div className="breadcrumb">
            <Link href="/">Mission Control</Link>
            <span>/</span>
            <span className="cur">System Map</span>
          </div>
          <LiveRefresh intervalMs={15000} />
        </div>

        <header className="graph-page-head">
          <div>
            <div className="os-eyebrow">
              <span className={active.length ? "os-live-dot" : "os-idle-dot"} />
              GRAPHIFY · LIVE OPERATING MAP
            </div>
            <h1>Dentro il sistema.</h1>
            <p>
              Funzioni, file e relazioni estratte da Graphify. Le scie luminose
              compaiono solo quando Supabase registra una run agente reale.
            </p>
          </div>
          <div className="graph-snapshot">
            <span>SNAPSHOT</span>
            <strong>{GRAPHIFY_MAP.snapshot.nodes}</strong>
            <small>concetti</small>
            <strong>{GRAPHIFY_MAP.snapshot.edges}</strong>
            <small>relazioni</small>
          </div>
        </header>

        <SystemGraph activities={snapshot.activities} variant="full" />

        <section className="graph-bottom">
          <article className="graph-live-panel">
            <div className="graph-panel-head">
              <div>
                <span>TELEMETRIA AGENTI</span>
                <h2>
                  {active.length
                    ? `${active.length} agent${active.length === 1 ? "e" : "i"} in movimento`
                    : "Sistema in ascolto"}
                </h2>
              </div>
              <Link href="/ai">Apri AI Workspace →</Link>
            </div>

            <div className="graph-event-list">
              {!snapshot.available ? (
                <div className="graph-empty-event">
                  Supabase non è raggiungibile: il grafo resta disponibile, la
                  telemetria live è temporaneamente sospesa.
                </div>
              ) : recent.length === 0 ? (
                <div className="graph-empty-event">
                  <span className="graph-empty-orb" />
                  <div>
                    <strong>Nessuna run agente registrata</strong>
                    <p>
                      La scena è in modalità ascolto. Il primo evento apparirà qui
                      e accenderà il percorso verso la sua area.
                    </p>
                  </div>
                </div>
              ) : (
                recent.map((activity) => {
                  const area = GRAPHIFY_MAP.areas.find(
                    (candidate) => candidate.id === activity.area
                  );
                  return (
                    <article className="graph-event" key={activity.id}>
                      <span
                        className={activity.active ? "is-active" : ""}
                        style={{ borderColor: area?.color, color: area?.color }}
                      />
                      <div>
                        <div>
                          <strong>{activity.agent}</strong>
                          <em>{statusLabel(activity.status)}</em>
                        </div>
                        <p>{activity.summary}</p>
                      </div>
                      <aside>
                        <b>{area?.label ?? activity.area}</b>
                        <time>{dateTime.format(new Date(activity.startedAt))}</time>
                      </aside>
                    </article>
                  );
                })
              )}
            </div>
          </article>

          <aside className="graph-truth-panel">
            <span className="graph-truth-mark">◎</span>
            <div>
              <small>DATA TRUTH</small>
              <h3>Niente teatro.</h3>
              <p>
                Gli archi sono relazioni estratte; le attività arrivano da
                Supabase. Quando non succede nulla, Jarvis lo dice.
              </p>
            </div>
          </aside>
        </section>
      </main>
    </div>
  );
}
