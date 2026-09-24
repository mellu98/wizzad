"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

type Key = { id: number; name: string; scopes: string[]; last_used_at: string | null; uses: number; revoked: boolean };

// Le chiavi con cui il Claude del CEO entra in Jarvis. Il token si vede una
// volta sola: dopo resta solo nel database e nel client che lo usa.
export default function McpKeys({ chiavi, base }: { chiavi: Key[]; base: string }) {
  const router = useRouter();
  const [nome, setNome] = useState("Claude Desktop");
  const [scrittura, setScrittura] = useState(true);
  const [busy, setBusy] = useState(false);
  const [nuovo, setNuovo] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function genera() {
    if (busy) return;
    setBusy(true); setMsg(null); setNuovo(null);
    try {
      const r = await fetch("/api/studio/chiavi", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, scrittura }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error ?? "errore");
      setNuovo(j.token);
      router.refresh();
    } catch (e) {
      setMsg("Fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  async function revoca(id: number) {
    setBusy(true);
    try {
      await fetch("/api/studio/chiavi", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "revoca", id }),
      });
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <div className="mk">
      <div className="mk-new">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome della chiave" />
        <label className="am-check">
          <input type="checkbox" checked={scrittura} onChange={(e) => setScrittura(e.target.checked)} />
          Può scrivere
        </label>
        <button className="tk-btn" onClick={genera} disabled={busy} type="button">
          {busy ? "…" : "Genera chiave"}
        </button>
      </div>

      {nuovo && (
        <div className="mk-token">
          <div className="mk-token-h">Copiala adesso: non verrà mostrata di nuovo.</div>
          <code>{nuovo}</code>
          <div className="mk-token-u">URL diretto: {base}/api/mcp/{nuovo}</div>
        </div>
      )}
      {msg && <p className="tk-bad" style={{ fontSize: 12 }}>{msg}</p>}

      {chiavi.length > 0 && (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Nome</th><th>Permessi</th><th>Usi</th><th /></tr></thead>
            <tbody>
              {chiavi.map((k) => (
                <tr key={k.id} className={k.revoked ? "mk-revoked" : ""}>
                  <td>{k.name}</td>
                  <td>{k.scopes?.includes("write") ? "lettura + scrittura" : "sola lettura"}</td>
                  <td>{k.uses}{k.last_used_at ? ` · ${new Date(k.last_used_at).toLocaleDateString("it-IT")}` : ""}</td>
                  <td style={{ textAlign: "right" }}>
                    {k.revoked ? <span className="tk-muted">revocata</span> : (
                      <button className="mk-rev" onClick={() => revoca(k.id)} disabled={busy} type="button">Revoca</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
