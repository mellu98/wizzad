"use client";

import { useEffect, useState } from "react";

type Key = { id: number; name: string; model: string; is_active: boolean; key_tail: string };
type Spend = { credential: string; runs: number; tokens: number; cost_eur: number };

// I modelli offerti alle chiavi, dal più forte al più economico. Fable 5 è
// il tier sopra Opus (caro: riservalo alle analisi che lo meritano); Opus 5
// è il reasoning di punta; Sonnet 5 resta il tuttofare; Haiku il veloce.
const MODELS = ["claude-fable-5", "claude-opus-5", "claude-opus-4-8", "claude-sonnet-5", "claude-haiku-4-5"];

export default function ClaudeKeys({ compact = false }: { compact?: boolean }) {
  const [keys, setKeys] = useState<Key[]>([]);
  const [spend, setSpend] = useState<Spend[]>([]);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("claude-sonnet-5");

  async function load() {
    const r = await fetch("/api/hermes/keys"); const j = await r.json();
    if (j.ok) { setKeys(j.keys as Key[]); setSpend(j.spend as Spend[]); }
  }
  useEffect(() => { load(); }, []);

  async function post(body: unknown) { setBusy(true); try { await fetch("/api/hermes/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); await load(); } finally { setBusy(false); } }
  const spendFor = (n: string) => spend.find((s) => s.credential === n);

  if (compact) {
    return (
      <div className="ck-compact">
        <span className="ck-compact-label">Modello attivo:</span>
        <select value={keys.find((k) => k.is_active)?.id ?? ""} disabled={busy}
          onChange={(e) => post({ action: "activate", id: Number(e.target.value) })}>
          {keys.map((k) => <option key={k.id} value={k.id}>{k.name} · {k.model}</option>)}
        </select>
      </div>
    );
  }

  return (
    <div className="ck">
      <div className="ck-list">
        {keys.map((k) => {
          const sp = spendFor(k.name);
          return (
            <div key={k.id} className={`ck-item ${k.is_active ? "active" : ""}`}>
              <div className="ck-item-main">
                <div className="ck-item-top">
                  <span className={`ck-dot ${k.is_active ? "on" : ""}`} />
                  <strong>{k.name}</strong>
                  <span className="ck-tail">{k.key_tail}</span>
                  {k.is_active && <span className="ck-badge">attiva</span>}
                </div>
                <div className="ck-item-meta">
                  <select value={k.model} onChange={(e) => post({ action: "update", id: k.id, model: e.target.value })}>
                    {MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  {sp && <span>{sp.runs} run · {Number(sp.tokens).toLocaleString("it-IT", { useGrouping: true })} tok · € {Number(sp.cost_eur).toFixed(4)}</span>}
                </div>
              </div>
              <div className="ck-item-actions">
                {!k.is_active && <button className="ck-btn" disabled={busy} onClick={() => post({ action: "activate", id: k.id })}>Usa</button>}
                <button className="ck-btn danger" disabled={busy} onClick={() => { if (confirm(`Eliminare la chiave "${k.name}"?`)) post({ action: "delete", id: k.id }); }}>Elimina</button>
              </div>
            </div>
          );
        })}
        {keys.length === 0 && <div className="ck-empty">Nessuna chiave. Aggiungine una qui sotto.</div>}
      </div>

      <div className="ck-add">
        <div className="ck-add-title">Aggiungi chiave</div>
        <div className="ck-add-row">
          <input placeholder="Nome (es. Account 2, Test…)" value={name} onChange={(e) => setName(e.target.value)} />
          <select value={model} onChange={(e) => setModel(e.target.value)}>{MODELS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
        </div>
        <input placeholder="sk-ant-…" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        <button className="ck-btn primary" disabled={busy || !name.trim() || !apiKey.trim()}
          onClick={async () => { await post({ action: "add", name, api_key: apiKey, model }); setName(""); setApiKey(""); }}>
          {busy ? "…" : "Aggiungi"}
        </button>
      </div>
    </div>
  );
}
