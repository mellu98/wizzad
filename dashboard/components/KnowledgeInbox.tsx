"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type KnowRow = {
  id: number;
  title: string;
  kind: string;
  status: string;
  target_skill: string | null;
  proposed_skill: string | null;
  proposed_is_new: boolean;
  proposed_rationale: string | null;
  proposed_body: string | null;
  created_at: string;
};

const STATUS: Record<string, { label: string; color: string }> = {
  nuovo: { label: "da analizzare", color: "var(--series-2, #f2b84b)" },
  analizzato: { label: "proposta pronta", color: "#6f63ff" },
  integrato: { label: "integrato ✓", color: "var(--good, #35d07f)" },
  scartato: { label: "scartato", color: "var(--ink-muted)" },
};

export default function KnowledgeInbox({ rows }: { rows: KnowRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function analyze(id: number) {
    setBusy(id); setErr(null);
    try {
      const r = await fetch("/api/hermes/knowledge/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore");
      router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }

  async function decide(id: number, action: "apply" | "reject") {
    setBusy(id); setErr(null);
    try {
      const r = await fetch("/api/hermes/knowledge/apply", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore");
      router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }

  if (rows.length === 0) {
    return <p className="sim-note" style={{ margin: 0 }}>Nessuna knowledge in coda. Aggiungine una qui sopra: Hermes la studia e propone dove integrarla.</p>;
  }

  return (
    <div>
      {err && <div className="error-box" style={{ marginBottom: 10 }}><strong>Errore:</strong> {err}</div>}
      {rows.map((k) => {
        const st = STATUS[k.status] ?? STATUS.nuovo;
        return (
          <div key={k.id} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, marginBottom: 10, background: "var(--bg-deep, #0d1017)" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>{k.title}</span>
              <span style={{ fontSize: 11, color: "var(--ink-muted)" }}>{k.kind}</span>
              <span style={{ fontSize: 11, color: st.color, border: `1px solid ${st.color}55`, borderRadius: 999, padding: "1px 9px" }}>{st.label}</span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                {k.status === "nuovo" && (
                  <button className="btn" disabled={busy === k.id} onClick={() => analyze(k.id)}>
                    {busy === k.id ? "Studio…" : "Analizza"}
                  </button>
                )}
                {k.status === "analizzato" && (
                  <>
                    <button className="btn" disabled={busy === k.id} onClick={() => analyze(k.id)} title="Rianalizza">↻</button>
                    <button className="btn" disabled={busy === k.id} onClick={() => decide(k.id, "reject")}>Scarta</button>
                    <button className="hm-send" style={{ padding: "6px 14px" }} disabled={busy === k.id} onClick={() => decide(k.id, "apply")}>
                      {busy === k.id ? "…" : "Applica"}
                    </button>
                  </>
                )}
              </span>
            </div>

            {k.status === "analizzato" && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12.5 }}>
                  <span style={{ color: "var(--ink-muted)" }}>Destinazione: </span>
                  <strong>{k.proposed_skill}</strong>
                  {k.proposed_is_new && <span style={{ marginLeft: 6, fontSize: 10.5, color: "#6f63ff", border: "1px solid #6f63ff55", borderRadius: 6, padding: "0 6px" }}>NUOVA</span>}
                </div>
                {k.proposed_rationale && (
                  <p style={{ fontSize: 12.5, color: "var(--ink-secondary)", margin: "6px 0" }}>{k.proposed_rationale}</p>
                )}
                {k.proposed_body && (
                  <details>
                    <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--ink-muted)" }}>Anteprima corpo skill aggiornato</summary>
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "var(--bg, #0a0d12)", padding: 12, borderRadius: 10, border: "1px solid var(--border)", maxHeight: 340, overflow: "auto" }}>{k.proposed_body}</pre>
                  </details>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
