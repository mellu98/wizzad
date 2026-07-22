"use client";

import { useState } from "react";

export default function SkillPackImport() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function run() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/hermes/skills/import", { method: "POST" });
      const j = await r.json();
      if (j.imported?.length) { setMsg(`Importate: ${j.imported.join(", ")}${j.errors?.length ? ` · errori: ${j.errors.join("; ")}` : ""}`); setTimeout(() => location.reload(), 1200); }
      else setMsg(`Errore: ${j.errors?.join("; ") ?? "nessuna skill importata"}`);
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <button className="btn" onClick={run} disabled={busy}>{busy ? "Importo…" : "⬇ Importa marketing skill pack"}</button>
      {msg && <span style={{ fontSize: 12, color: "var(--ink-secondary)" }}>{msg}</span>}
    </div>
  );
}
