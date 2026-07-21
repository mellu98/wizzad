"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Plan = { id: number; name: string; description: string | null; status: string };

const STATUS_LABEL: Record<string, string> = { draft: "bozza", active: "attivo", paused: "in pausa", done: "concluso" };

export default function PlanManager({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(payload: unknown) {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/hermes/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await r.json();
      if (!json.ok) throw new Error(json.error ?? "Errore");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div>
      {plans.map((p) => (
        <div key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
          <span className={p.status === "active" ? "dot-ok" : "dot-ko"} style={{ flex: "none" }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{p.name} <span style={{ color: "var(--ink-muted)", fontWeight: 400 }}>· {STATUS_LABEL[p.status] ?? p.status}</span></div>
            {p.description && <div style={{ fontSize: 12, color: "var(--ink-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.description}</div>}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            {p.status !== "active" && <button className="btn" disabled={busy} onClick={() => call({ action: "set_status", id: p.id, status: "active" })}>Attiva</button>}
            {p.status === "active" && <button className="btn" disabled={busy} onClick={() => call({ action: "set_status", id: p.id, status: "paused" })}>Pausa</button>}
          </div>
        </div>
      ))}
      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuovo piano: nome (es. Landing per ogni pain point)"
          style={{ background: "var(--bg-deep, #0b0e14)", color: "var(--ink)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 12px", fontSize: 13 }} />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
          placeholder="Obiettivo e impostazioni (es. per ogni pain point in Bibbia/Avatar: 1 landing + review)…"
          style={{ background: "var(--bg-deep, #0b0e14)", color: "var(--ink)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 12px", fontSize: 13, resize: "vertical" }} />
        <button className="btn" disabled={busy || !name.trim()} onClick={() => { call({ action: "create", name, description }); setName(""); setDescription(""); }}>
          Crea piano (bozza)
        </button>
      </div>
      {error && <div className="error-box" style={{ marginTop: 8 }}><strong>Errore:</strong> {error}</div>}
      <p className="sim-note" style={{ marginBottom: 0 }}>
        I piani in bozza vengono scomposti in task da Hermes al prossimo ciclo Strategize e presentati come plan simulation per il tuo OK.
      </p>
    </div>
  );
}
