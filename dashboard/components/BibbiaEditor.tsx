"use client";

import { useState } from "react";

type Section = {
  path: string;
  title: string;
  hint: string | null;
  locked: boolean;
  content: string;
  updated_at: string;
};

// Editor di una sezione della Bibbia: textarea + salvataggio.
// locked = modificabile solo dal CEO (qui), mai dagli agenti.
export default function BibbiaEditor({ brand, folderId = null, section }: { brand: string; folderId?: number | null; section: Section }) {
  const [content, setContent] = useState(section.content);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(section.locked);
  const [lockBusy, setLockBusy] = useState(false);
  const dirty = content !== section.content && saved === null;

  async function toggleLock() {
    setLockBusy(true);
    try {
      const r = await fetch("/api/bibbia/lock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brand, path: section.path, locked: !locked, folder_id: folderId }) });
      const j = await r.json();
      if (j.ok) setLocked(!locked);
    } finally { setLockBusy(false); }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/bibbia/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, path: section.path, content, folder_id: folderId }),
      });
      const json = await r.json();
      if (!json.ok) throw new Error(json.error ?? "Errore sconosciuto");
      setSaved(new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel" style={{ marginBottom: 14 }}>
      <div className="panel-head" style={{ alignItems: "center" }}>
        <h3>
          {section.title}{" "}
          {locked && (
            <span title="Sezione lock"
              style={{ fontSize: 11, color: "var(--series-2)", border: "1px solid var(--border)", borderRadius: 6, padding: "1px 6px", marginLeft: 6 }}>
              🔒 lock
            </span>
          )}
        </h3>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className="btn" onClick={toggleLock} disabled={lockBusy} title={locked ? "Sblocca la sezione" : "Blocca la sezione"}>
            {lockBusy ? "…" : locked ? "🔓 Sblocca" : "🔒 Blocca"}
          </button>
          <button className="btn" onClick={save} disabled={busy || !dirty && saved === null && content === section.content}>
            {busy ? "Salvo…" : saved ? `Salvato ${saved} ✓` : "Salva"}
          </button>
        </div>
      </div>
      {section.hint && (
        <p className="sim-note" style={{ marginTop: 0 }}>{section.hint}</p>
      )}
      <textarea
        value={content}
        onChange={(e) => { setContent(e.target.value); setSaved(null); }}
        placeholder="Scrivi qui (markdown libero)…"
        rows={Math.max(6, Math.min(24, content.split("\n").length + 2))}
        style={{
          width: "100%", resize: "vertical", background: "var(--bg-deep, #0b0e14)",
          color: "var(--ink, #e6e9f0)", border: "1px solid var(--border)",
          borderRadius: 10, padding: 12, fontSize: 13.5, lineHeight: 1.55,
          fontFamily: "inherit",
        }}
      />
      {error && <div className="error-box" style={{ marginTop: 8 }}><strong>Errore:</strong> {error}</div>}
    </div>
  );
}
