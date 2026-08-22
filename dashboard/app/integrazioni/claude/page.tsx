import Sidebar from "@/components/Sidebar";
import ClaudeKeys from "@/components/ClaudeKeys";
import { getServerSupabase } from "@/lib/supabase";
import { getSettings } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

const n = (v: number | null | undefined) => Number(v ?? 0);

type Usage = { id: number; tokens: number | null; created_at: string; meta: unknown };

export default async function ClaudePage() {
  const supabase = getServerSupabase();
  let usage: Usage[] = [];
  let configured = false;
  let model = "claude-sonnet-5";
  let error: string | null = null;

  try {
    const [u, s] = await Promise.all([
      supabase.from("ai_usage").select("id, tokens, created_at, meta").eq("provider", "claude").eq("brand", await brandAttivo()).order("created_at", { ascending: false }).limit(200),
      getSettings(),
    ]);
    usage = (u.data as Usage[]) ?? [];
    configured = !!s.claude?.secrets?.api_key;
    model = s.claude?.config?.model || "claude-sonnet-5";
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  // Ambito reale dei permessi: letto dal DB, non scritto a mano.
  let fullAccess = false;
  let canWeb = false;
  try {
    const perm = await supabase.from("hermes_executor_settings").select("full_access, can_web").limit(1).maybeSingle();
    const row = perm.data as { full_access: boolean; can_web: boolean } | null;
    fullAccess = !!row?.full_access;
    canWeb = !!row?.can_web;
  } catch { /* permessi non leggibili: resta il valore prudente */ }

  const totTokens = usage.reduce((a, r) => a + n(r.tokens), 0);
  const since30 = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString(); })();
  const chats30 = usage.filter((r) => r.created_at >= since30).length;

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Integrazioni</span><span>/</span><span className="cur">Claude AI</span></div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">✦ Analisi dei dati · assistente P&amp;L</div>
          <h1 style={{ fontSize: 24 }}>Claude AI</h1>
          <p className="sim-note" style={{ maxWidth: 700, marginTop: 8 }}>
            Claude è il motore di Hermes e degli agenti. I <b>dati di piattaforma</b>
            (ordini, spesa ads, esiti COD, P&amp;L) restano in <b>sola lettura</b>: il P&amp;L si
            calcola solo dalle view, nessuno li riscrive. Sulla <b>conoscenza del brand</b>
            invece scrive davvero: gli agenti compilano le sezioni della Bibbia dalle
            ricerche che gli chiedi, e le sezioni protette passano dalla tua approvazione.
          </p>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            <div className="kpis">
              <div className="kpi" style={{ ["--kpi-accent" as string]: "#d97757" }}>
                <div className="head"><span className="label">Stato</span></div>
                <div className="value" style={{ fontSize: 22 }}>{configured ? "Connesso" : "Da configurare"}</div>
                <div className="detail">modello {model}</div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--accent)" }}>
                <div className="head"><span className="label">Domande (30gg)</span></div>
                <div className="value">{chats30}</div>
                <div className="detail">{usage.length} totali</div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                <div className="head"><span className="label">Token usati</span></div>
                <div className="value">{totTokens.toLocaleString("it-IT", { useGrouping: true })}</div>
                <div className="detail">in/out cumulati</div>
              </div>
              <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
                <div className="head"><span className="label">Ambito</span></div>
                <div className="value" style={{ fontSize: 22 }}>
                  {fullAccess ? "Scrittura verificata" : "Sola lettura"}
                </div>
                <div className="detail">
                  {fullAccess
                    ? `Bibbia, task, agenti e run${canWeb ? " · web attivo" : ""} — dati di piattaforma in lettura`
                    : "nessuna modifica ai dati"}
                </div>
              </div>
            </div>
            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head"><h3>Chiavi API Claude</h3></div>
              <p className="sim-note" style={{ margin: "0 0 12px" }}>
                Più chiavi con nome e modello. Quella <b>attiva</b> è usata da tutto ciò che
                esegue Hermes; la spesa è tracciata per chiave (e per task, nelle Esecuzioni).
                Puoi cambiare la chiave attiva anche dalla chat.
              </p>
              <ClaudeKeys />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
