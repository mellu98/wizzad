import Link from "next/link";
import LiveRefresh from "@/components/LiveRefresh";
import Sidebar from "@/components/Sidebar";
import SystemGraph from "@/components/SystemGraph";
import { getAgentSnapshot } from "@/lib/agent-activity";
import { GRAPHIFY_MAP } from "@/lib/graphify-map";

export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("it-IT", {
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "short",
  timeZone: "Europe/Rome",
});

function activityState(status: string) {
  if (["running", "working", "in_progress"].includes(status)) return "LIVE";
  if (status === "queued") return "CODA";
  if (["error", "failed"].includes(status)) return "ERRORE";
  return "DONE";
}

export default async function Home() {
  const snapshot = await getAgentSnapshot();
  const recent = snapshot.activities.slice(0, 5);
  const pendingDecisions = snapshot.openQuestions + snapshot.pendingProposals;

  return (
    <div className="shell os-shell">
      <Sidebar active="Panoramica" />
      <main className="main os-main">
        <div className="topbar os-topbar">
          <div className="os-system-id">
            <span>JARVIS</span>
            <i>/</i>
            <b>ECOMMERCE OPERATING SYSTEM</b>
          </div>
          <LiveRefresh intervalMs={15000} />
        </div>

        <header className="os-hero">
          <div className="os-hero-copy">
            <div className="os-eyebrow">
              <span
                className={snapshot.activeCount ? "os-live-dot" : "os-idle-dot"}
              />
              {snapshot.activeCount
                ? `${snapshot.activeCount} AGENT${snapshot.activeCount === 1 ? "E" : "I"} IN MOVIMENTO`
                : "SYSTEM READY · IN ASCOLTO"}
            </div>
            <h1>
              Il tuo brand è
              <span> un sistema vivo.</span>
            </h1>
            <p>
              Una vista semplice per capire com&apos;è costruita l&apos;app, dove
              lavorano gli agenti e quali decisioni stanno emergendo. Dati reali,
              nessun movimento decorativo spacciato per attività.
            </p>
            <div className="os-actions">
              <Link href="/graph" className="os-primary-action">
                Entra nel graph
                <span>↗</span>
              </Link>
              <Link href="/ai" className="os-secondary-action">
                Apri AI Workspace
              </Link>
            </div>
          </div>

          <div className="os-command-orb" aria-hidden="true">
            <span className="os-orb-ring ring-one" />
            <span className="os-orb-ring ring-two" />
            <span className="os-orb-ring ring-three" />
            <span className="os-orb-core" />
            <small>{snapshot.activeCount ? "PROCESSING" : "LISTENING"}</small>
          </div>
        </header>

        <section className="os-status-rail" aria-label="Stato del sistema">
          <article>
            <span>GRAPHIFY</span>
            <strong>{GRAPHIFY_MAP.snapshot.nodes}</strong>
            <small>concetti mappati</small>
          </article>
          <article>
            <span>RELAZIONI</span>
            <strong>{GRAPHIFY_MAP.snapshot.edges}</strong>
            <small>connessioni estratte</small>
          </article>
          <article>
            <span>AGENTI LIVE</span>
            <strong className={snapshot.activeCount ? "is-neon" : ""}>
              {snapshot.activeCount.toString().padStart(2, "0")}
            </strong>
            <small>{snapshot.activeCount ? "ora in esecuzione" : "sistema in ascolto"}</small>
          </article>
          <article>
            <span>DECISIONI</span>
            <strong>{pendingDecisions.toString().padStart(2, "0")}</strong>
            <small>richiedono attenzione</small>
          </article>
        </section>

        <section className="os-control-grid">
          <div className="os-map-panel">
            <div className="os-panel-head">
              <div>
                <small>SYSTEM TOPOLOGY</small>
                <h2>L&apos;app, mentre lavora.</h2>
              </div>
              <Link href="/graph">Esplora tutto ↗</Link>
            </div>
            <SystemGraph activities={snapshot.activities} variant="overview" />
          </div>

          <aside className="os-activity-panel">
            <div className="os-panel-head">
              <div>
                <small>AGENT MOVEMENTS</small>
                <h2>Movimenti</h2>
              </div>
              <span className={snapshot.activeCount ? "os-feed-live" : "os-feed-idle"}>
                {snapshot.activeCount ? "LIVE" : "IDLE"}
              </span>
            </div>

            <div className="os-activity-feed">
              {!snapshot.available ? (
                <div className="os-empty-state">
                  <span className="os-empty-orb is-error" />
                  <strong>Telemetria non disponibile</strong>
                  <p>Il graph resta attivo; Supabase verrà interrogato di nuovo.</p>
                </div>
              ) : recent.length === 0 ? (
                <div className="os-empty-state">
                  <span className="os-empty-orb" />
                  <strong>Sistema in ascolto</strong>
                  <p>
                    Non ci sono run registrate. Qui compariranno agente, area e
                    obiettivo appena parte un lavoro reale.
                  </p>
                </div>
              ) : (
                recent.map((activity) => {
                  const area = GRAPHIFY_MAP.areas.find(
                    (candidate) => candidate.id === activity.area
                  );
                  return (
                    <article className="os-activity" key={activity.id}>
                      <div className="os-activity-line">
                        <span style={{ background: area?.color }} />
                        <i />
                      </div>
                      <div>
                        <div className="os-activity-meta">
                          <strong>{activity.agent}</strong>
                          <em className={activity.active ? "is-live" : ""}>
                            {activityState(activity.status)}
                          </em>
                        </div>
                        <p>{activity.summary}</p>
                        <footer>
                          <b>{area?.label ?? activity.area}</b>
                          <time>{dateTime.format(new Date(activity.startedAt))}</time>
                        </footer>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            <Link href="/ai" className="os-feed-link">
              Vedi run, insight e proposte
              <span>→</span>
            </Link>
          </aside>
        </section>

        <section className="os-loop">
          <div className="os-loop-title">
            <small>THE GROWTH LOOP</small>
            <p>Il sistema non gestisce pacchi. Trasforma segnali in crescita.</p>
          </div>
          {[
            ["01", "Data"],
            ["02", "Analysis"],
            ["03", "Opportunity"],
            ["04", "Simulation"],
            ["05", "Execution"],
            ["06", "Measure"],
          ].map(([number, label], index, items) => (
            <div className="os-loop-step" key={label}>
              <span>{number}</span>
              <strong>{label}</strong>
              {index < items.length - 1 ? <i>→</i> : null}
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
