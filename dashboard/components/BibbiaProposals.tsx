"use client";

import { useEffect, useState } from "react";

type Proposal = {
  id: number; section_path: string; section_title: string | null; title: string;
  proposed_content: string; rationale: string | null; source_agent: string | null; created_at: string;
};

export default function BibbiaProposals() {
  const [items, setItems] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const r = await fetch("/api/hermes/proposals");
      const j = await r.json();
      if (j.ok) setItems(j.proposals as Proposal[]);
    } catch { /* ignora */ } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function decide(id: number, action: "approve" | "reject") {
    setBusy(id);
    try {
      await fetch("/api/hermes/proposals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      setItems((it) => it.filter((x) => x.id !== id));
    } finally { setBusy(null); }
  }

  if (loading) return <div className="bp-empty">Carico le proposte…</div>;
  if (items.length === 0) return (
    <div className="bp-empty">
      Nessuna proposta in attesa. Gli agenti depositano qui i contenuti per la Bibbia.
      <a className="bp-link" href="/hermes/approvazioni">Apri il centro approvazioni →</a>
    </div>
  );

  return (
    <div className="bp">
      <a className="bp-link top" href="/hermes/approvazioni">Vedi tutto nel centro approvazioni →</a>
      {items.map((p) => (
        <div key={p.id} className="bp-item">
          <div className="bp-top">
            <span className="bp-path">{p.section_path}</span>
            <span className="bp-title">{p.title}</span>
          </div>
          <div className="bp-meta">{p.source_agent ? `da ${p.source_agent}` : ""} · {new Date(p.created_at).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div>
          <div className={`bp-content ${open === p.id ? "open" : ""}`}>{p.proposed_content}</div>
          {p.proposed_content.length > 220 && (
            <button className="bp-more" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? "mostra meno" : "mostra tutto"}</button>
          )}
          {p.rationale && <div className="bp-rationale">↳ {p.rationale}</div>}
          <div className="bp-actions">
            <button className="bp-approve" disabled={busy === p.id} onClick={() => decide(p.id, "approve")}>{busy === p.id ? "…" : "Approva → Bibbia"}</button>
            <button className="bp-reject" disabled={busy === p.id} onClick={() => decide(p.id, "reject")}>Scarta</button>
          </div>
        </div>
      ))}
    </div>
  );
}
