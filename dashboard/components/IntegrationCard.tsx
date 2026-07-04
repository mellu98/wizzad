"use client";

import { useState } from "react";

type Field = {
  name: string;
  label: string;
  secret: boolean;
  where: string;
  placeholder?: string;
  value: string;
  masked: boolean;
};

export type IntegrationCardProps = {
  id: string;
  name: string;
  icon: string;
  accent: string;
  blurb: string;
  managed: boolean;
  configured: boolean;
  fields: Field[];
  monitor: { k: string; v: string }[];
  lastCheckAt: string | null;
  lastCheckOk: boolean | null;
  lastCheckDetail: string | null;
};

export default function IntegrationCard(props: IntegrationCardProps) {
  const { id, name, icon, accent, blurb, managed, monitor } = props;

  // input state: per i secret parte vuoto (placeholder = valore mascherato)
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of props.fields) init[f.name] = f.secret ? "" : f.value;
    return init;
  });
  const [busy, setBusy] = useState<"" | "save" | "verify">("");
  const [result, setResult] = useState<{ ok: boolean; detail: string } | null>(
    props.lastCheckOk === null
      ? null
      : { ok: props.lastCheckOk, detail: props.lastCheckDetail ?? "" }
  );
  const [configured, setConfigured] = useState(props.configured);
  const [lastAt, setLastAt] = useState(props.lastCheckAt);

  async function call(action: "save" | "verify") {
    setBusy(action);
    try {
      const secrets: Record<string, string> = {};
      const config: Record<string, string> = {};
      for (const f of props.fields) {
        const v = vals[f.name];
        if (f.where === "secrets") {
          if (v && v.trim()) secrets[f.name] = v.trim();
        } else {
          config[f.name] = v ?? "";
        }
      }
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, connector: id, secrets, config }),
      });
      const json = await res.json();
      if (action === "save") {
        if (json.ok) {
          setResult({ ok: true, detail: "Salvato." });
          // svuota i campi secret compilati (ora sono nel DB, mascherati)
          setVals((prev) => {
            const next = { ...prev };
            for (const f of props.fields) if (f.secret && next[f.name]) next[f.name] = "";
            return next;
          });
          if (Object.keys(secrets).length) setConfigured(true);
        } else {
          setResult({ ok: false, detail: json.error ?? "Errore nel salvataggio" });
        }
      } else {
        setResult({ ok: !!json.ok, detail: json.detail ?? json.error ?? "—" });
        setLastAt(new Date().toISOString());
      }
    } catch (e) {
      setResult({ ok: false, detail: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy("");
    }
  }

  const statusClass = !managed
    ? "ok"
    : result
      ? result.ok
        ? "ok"
        : "ko"
      : configured
        ? "idle"
        : "idle";
  const statusText = !managed
    ? "Attivo"
    : result
      ? result.ok
        ? "Funzionante"
        : "Errore"
      : configured
        ? "Configurato"
        : "Da configurare";

  return (
    <div className="int-card" style={{ ["--int-accent" as string]: accent }}>
      <div className="int-head">
        <span className="ico">{icon}</span>
        <div className="t">
          <div className="nm">{name}</div>
          <div className="bl">{blurb}</div>
        </div>
        <span className={`status-pill ${statusClass}`}>
          <span className="d" />
          {statusText}
        </span>
      </div>

      {monitor.length > 0 && (
        <div className="int-monitor">
          {monitor.map((m) => (
            <div className="m" key={m.k}>
              <div className="k">{m.k}</div>
              <div className="v">{m.v}</div>
            </div>
          ))}
        </div>
      )}

      {managed && (
        <>
          {props.fields.map((f) => (
            <div className="int-field" key={f.name}>
              <label>
                {f.label}
                {f.secret && f.value ? (
                  <span style={{ color: "var(--ink-muted)" }}> · attuale {f.value}</span>
                ) : null}
              </label>
              <input
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={f.secret && f.value ? "Lascia vuoto per non cambiare" : f.placeholder}
                value={vals[f.name]}
                onChange={(e) =>
                  setVals((prev) => ({ ...prev, [f.name]: e.target.value }))
                }
              />
            </div>
          ))}

          <div className="int-actions">
            <button className="btn primary" disabled={busy !== ""} onClick={() => call("save")}>
              {busy === "save" ? "Salvo…" : "Salva"}
            </button>
            <button className="btn" disabled={busy !== ""} onClick={() => call("verify")}>
              {busy === "verify" ? "Verifico…" : "Verifica connessione"}
            </button>
          </div>
        </>
      )}

      {result && (
        <div className={`int-result ${result.ok ? "ok" : "ko"}`}>
          {result.ok ? "✓ " : "✕ "}
          {result.detail}
        </div>
      )}

      {lastAt && (
        <div className="int-check-time">
          Ultimo controllo:{" "}
          {new Date(lastAt).toLocaleString("it-IT", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      )}
    </div>
  );
}
