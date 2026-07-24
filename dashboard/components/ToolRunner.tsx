"use client";

// Esecutore di un Tool: compila il brief, lancia, mostra l'output.
// Stessa logica per tutti i tool: i campi arrivano dal registry (solo dati).

import { useState } from "react";
import Markdown from "@/components/Markdown";
import type { ToolSpec } from "@/lib/tools/registry";

type Result = { output: string; model?: string; usedWeb?: boolean; costEur?: number; runId: number | null };

export default function ToolRunner({ spec }: { spec: ToolSpec }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);

  const set = (name: string, v: string) => setValues((s) => ({ ...s, [name]: v }));
  const missing = spec.fields.filter((f) => f.required && !(values[f.name] ?? "").trim());
  const canRun = missing.length === 0 && !busy;

  async function run() {
    if (!canRun) return;
    setBusy(true); setError(null); setResult(null);
    try {
      const r = await fetch("/api/tools/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: spec.category, tool: spec.id, values }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore sconosciuto");
      setResult({ output: j.output, model: j.model, usedWeb: j.usedWeb, costEur: j.costEur, runId: j.runId });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard non disponibile */ }
  }

  return (
    <div className="tr">
      <section className="tr-brief">
        <div className="tr-brief-head">/ BRIEF</div>

        {spec.fields.map((f) => {
          const v = values[f.name] ?? "";
          return (
            <div className="tr-field" key={f.name}>
              <label className="tr-label" htmlFor={`f-${f.name}`}>
                {f.label} {f.required && <span className="tr-req">*</span>}
              </label>

              {f.type === "textarea" && (
                <>
                  <textarea id={`f-${f.name}`} className="tr-input tr-area" value={v} maxLength={f.max}
                    placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                  {f.max && <div className="tr-count">{v.length} / {f.max}</div>}
                </>
              )}

              {f.type === "text" && (
                <>
                  <input id={`f-${f.name}`} className="tr-input" value={v} maxLength={f.max}
                    placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                  {f.max && <div className="tr-count">{v.length} / {f.max}</div>}
                </>
              )}

              {f.type === "number" && (
                <input id={`f-${f.name}`} className="tr-input" type="number" value={v}
                  placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
              )}

              {f.type === "chips" && (
                <div className="tr-chips">
                  {(f.options ?? []).map((opt) => (
                    <button type="button" key={opt}
                      className={`tr-chip ${v === opt ? "on" : ""}`}
                      onClick={() => set(f.name, v === opt ? "" : opt)}>
                      {opt}
                    </button>
                  ))}
                </div>
              )}

              {f.hint && <div className="tr-hint">{f.hint}</div>}
            </div>
          );
        })}

        <div className="tr-actions">
          <button className="tr-run" disabled={!canRun} onClick={run}>
            {busy ? "Sto lavorando…" : spec.kind === "analysis" ? "Analizza" : "Genera"}
          </button>
          {missing.length > 0 && (
            <div className="tr-missing">Compila «{missing[0].label}» per continuare</div>
          )}
        </div>
      </section>

      {busy && (
        <section className="tr-out tr-loading">
          <div className="tr-spin" />
          <div>
            <strong>{spec.name}</strong> sta lavorando sul tuo brief.
            <div className="tr-loading-sub">
              {spec.useWeb ? "Sto cercando e verificando sul web…" : "Circa " + spec.minutes + " minuti."}
            </div>
          </div>
        </section>
      )}

      {error && (
        <section className="tr-out tr-error">
          <strong>Non è andata.</strong> {error}
        </section>
      )}

      {result && (
        <section className="tr-out">
          <div className="tr-out-head">
            <span className="tr-out-title">/ RISULTATO</span>
            <span className="tr-out-meta">
              {result.model}
              {result.usedWeb && <span className="tr-web">· web</span>}
              {typeof result.costEur === "number" && <span>· € {result.costEur.toFixed(4)}</span>}
            </span>
            <button className="tr-copy" onClick={copy}>{copied ? "copiato ✓" : "copia"}</button>
          </div>
          <Markdown className="tr-md">{result.output}</Markdown>
        </section>
      )}
    </div>
  );
}
