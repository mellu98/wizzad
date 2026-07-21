"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function KnowledgeForm({ skills }: { skills: string[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("sop");
  const [target, setTarget] = useState("");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/hermes/knowledge", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, kind, content, target_skill: target || undefined }),
      });
      const json = await r.json();
      if (!json.ok) throw new Error(json.error ?? "Errore");
      setTitle(""); setContent(""); setTarget("");
      setMsg("Knowledge ricevuta \u2713 \u2014 Hermes la sta studiando per proporre dove integrarla\u2026");
      router.refresh();
      if (json.id) {
        try {
          const a = await fetch("/api/hermes/knowledge/analyze", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: json.id }),
          });
          const aj = await a.json();
          setMsg(aj.ok
            ? `Analisi pronta \u2713 \u2014 proposta: integrare in ${aj.is_new ? "nuova skill " : "skill "}${aj.target_skill}. Rivedila qui sotto e applica.`
            : "Aggiunta ok, ma l'analisi automatica \u00e8 fallita: usa il pulsante Analizza qui sotto.");
          router.refresh();
        } catch {
          setMsg("Aggiunta ok. Avvia l'analisi con il pulsante Analizza qui sotto.");
        }
      }
    } catch (e) { setMsg("Errore: " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  }

  const inputStyle = { background: "var(--bg-deep, #0b0e14)", color: "var(--ink)", border: "1px solid var(--border)", borderRadius: 10, padding: "9px 12px", fontSize: 13 } as const;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titolo (es. Script video winner luglio)" style={{ ...inputStyle, flex: 1 }} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} style={inputStyle}>
          <option value="sop">SOP</option><option value="script">Script</option>
          <option value="nota">Nota</option><option value="link">Link</option>
        </select>
        <select value={target} onChange={(e) => setTarget(e.target.value)} style={inputStyle}>
          <option value="">Skill: decide Hermes</option>
          {skills.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={5}
        placeholder="Incolla lo script/SOP, oppure solo un link (YouTube o pagina): Hermes lo apre e lo studia…" style={{ ...inputStyle, resize: "vertical" }} />
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn" disabled={busy || !title.trim() || !content.trim()} onClick={send}>+ Aggiungi knowledge</button>
        {msg && <span style={{ fontSize: 12.5, color: msg.startsWith("Errore") ? "var(--bad)" : "var(--good)" }}>{msg}</span>}
      </div>
    </div>
  );
}
