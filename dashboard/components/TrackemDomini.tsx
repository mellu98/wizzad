"use client";

// I domini autorizzati: l'ancora multi-tenant del tracking.
//
// Finché la lista è vuota il collector accetta gli eventi come oggi (un solo
// tenant, nessun vincolo). Appena registri il dominio del negozio, gli eventi
// di questo brand vengono accettati SOLO da lì — e un evento in arrivo da un
// dominio registrato appartiene a quel brand qualsiasi cosa dichiari il
// client. Con più account Jarvis è ciò che impedisce a un tenant di scrivere
// nei numeri di un altro.

import { useState } from "react";

export default function TrackemDomini({ iniziali }: { iniziali: string[] }) {
  const [domini, setDomini] = useState<string[]>(iniziali);
  const [nuovo, setNuovo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function azione(a: "aggiungi" | "rimuovi", dominio: string) {
    if (busy || !dominio.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/trackem/domini", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: a, dominio }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      setDomini(j.domini as string[]);
      setNuovo("");
      setMsg(a === "aggiungi" ? "Dominio registrato: da ora gli eventi di questo brand arrivano solo da lì." : "Dominio rimosso.");
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="td-lista">
        {domini.length === 0 && (
          <span className="tk-muted">
            Nessun dominio registrato: il collector accetta gli eventi senza vincolo di origine
            (va bene con un solo account; con più tenant registralo).
          </span>
        )}
        {domini.map((d) => (
          <span className="td-chip" key={d}>
            {d}
            <button type="button" title="Rimuovi" disabled={busy} onClick={() => azione("rimuovi", d)}>×</button>
          </span>
        ))}
      </div>
      <div className="td-riga">
        <input value={nuovo} onChange={(e) => setNuovo(e.target.value)} placeholder="tuonegozio.com"
          onKeyDown={(e) => { if (e.key === "Enter") azione("aggiungi", nuovo); }} />
        <button className="tk-btn" type="button" disabled={busy || !nuovo.trim()} onClick={() => azione("aggiungi", nuovo)}>
          {busy ? "…" : "＋ Registra dominio"}
        </button>
      </div>
      {msg && <div className="sb-msg" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
