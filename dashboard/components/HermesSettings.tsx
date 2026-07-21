"use client";

import { useEffect, useState } from "react";

type Settings = { full_access: boolean; can_read: boolean; can_manage_agents: boolean; can_manage_tasks: boolean; can_manage_runs: boolean; can_audit: boolean; can_web: boolean; can_self_improve: boolean };
const FALLBACK: Settings = { full_access: true, can_read: true, can_manage_agents: true, can_manage_tasks: true, can_manage_runs: true, can_audit: true, can_web: true, can_self_improve: true };
const ITEMS: Array<[keyof Omit<Settings, "full_access">, string, string]> = [
  ["can_read", "Lettura operativa", "Task, agenti, run e step"],
  ["can_manage_agents", "Gestione agenti", "Creazione e aggiornamento del registro agenti"],
  ["can_manage_tasks", "Gestione task", "Creazione, assegnazione, stati, completamento e archivio"],
  ["can_manage_runs", "Gestione esecuzioni", "Run agente e relativi step"],
  ["can_audit", "Audit autonomo", "Task bloccati/in corso e dipendenze orfane"],
  ["can_web", "Accesso al web", "Ricerca web nativa per informazioni aggiornate"],
  ["can_self_improve", "Auto-improvement", "Modifica autonoma di istruzioni, capacità, modello, configurazione e gerarchia agenti"],
];

export default function HermesSettings() {
  const [settings, setSettings] = useState<Settings>(FALLBACK);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [executorSecret, setExecutorSecret] = useState("");
  useEffect(() => { fetch("/api/hermes/settings").then((r) => r.json()).then((json) => { if (!json.ok) throw new Error(json.error); setSettings(json.settings); }).catch((e) => setMessage(e.message)).finally(() => setBusy(false)); }, []);

  async function save(next: Settings) {
    setSettings(next); setBusy(true); setMessage("");
    try {
      if (!executorSecret) throw new Error("Inserisci HERMES_EXECUTOR_SECRET per modificare i permessi.");
      const res = await fetch("/api/hermes/settings", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${executorSecret}` }, body: JSON.stringify(next) });
      const json = await res.json();
      if (!json.ok || !json.verified) throw new Error(json.error ?? "Salvataggio non verificato");
      setSettings(json.settings); setMessage("Impostazioni salvate e verificate nel database.");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  return (
    <section className="hermes-settings">
      <div className="hermes-unlock">
        <input type="password" autoComplete="off" aria-label="Executor secret" placeholder="HERMES_EXECUTOR_SECRET per sbloccare i toggle" value={executorSecret} onChange={(e) => { setExecutorSecret(e.target.value); setMessage(""); }} />
        <span>{executorSecret ? "Controlli sbloccati" : "La chiave resta solo in memoria in questa pagina."}</span>
      </div>
      <div className={`hermes-full ${settings.full_access ? "enabled" : ""}`}>
        <div><span className="hermes-kicker">AUTONOMIA</span><h2>Full access</h2><p>Hermes usa liberamente tutti i tool operativi registrati, continua dopo ogni successo e non chiede conferme intermedie.</p></div>
        <label className="toggle"><input aria-label="Full access" type="checkbox" checked={settings.full_access} disabled={busy || !executorSecret} onChange={(e) => save({ ...settings, full_access: e.target.checked })} /><span /></label>
      </div>
      <div className="panel hermes-permissions">
        <div className="panel-head"><div><h3>Controlli granulari</h3><p>Usati quando Full access è disattivato.</p></div></div>
        {ITEMS.map(([key, title, description]) => (
          <div className="permission-row" key={key}>
            <div><strong>{title}</strong><p>{description}</p></div>
            <label className="toggle"><input aria-label={title} type="checkbox" checked={settings[key]} disabled={busy || !executorSecret || settings.full_access} onChange={(e) => save({ ...settings, [key]: e.target.checked })} /><span /></label>
          </div>
        ))}
      </div>
      {message && <div className="hermes-message" role="status">{message}</div>}
      <p className="hermes-boundary">Full access non espone credenziali e non abilita SQL, shell, tabelle o colonne libere: ogni capacità resta un tool server-side validato, tracciato e verificato.</p>
    </section>
  );
}
