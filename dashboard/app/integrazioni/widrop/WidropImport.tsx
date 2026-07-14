"use client";

import { useState } from "react";

type Report = {
  righe: number;
  giaMappati: number;
  mappatiTelefono: number;
  mappatiNome: number;
  ambigui: { widrop_id: string; motivo: string }[];
  senzaMatch: string[];
  statiAggiornati: number;
};

const boxStyle: React.CSSProperties = {
  width: "100%",
  background: "var(--surface-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  color: "var(--ink)",
  padding: 10,
  fontSize: 13,
  outline: "none",
  fontFamily: "inherit",
};

export default function WidropImport() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setText(String(reader.result ?? ""));
    reader.readAsText(f);
  }

  async function run() {
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const r = await fetch("/api/widrop/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const json = await r.json();
      if (json.ok) setReport(json.report as Report);
      else setError(json.error ?? "Errore durante l'import");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <textarea
        rows={6}
        style={boxStyle}
        placeholder="Incolla qui il contenuto del file/export WiDrop (numero ordine + nome/telefono)…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
        <input type="file" accept=".csv,.txt,.tsv" onChange={onFile} style={{ fontSize: 12.5, color: "var(--ink-secondary)" }} />
        <button className="btn primary" disabled={busy || !text.trim()} onClick={run}>
          {busy ? "Importo…" : "Importa e aggancia"}
        </button>
      </div>

      {error && (
        <p className="sim-note" style={{ color: "var(--bad)", marginTop: 10 }}>✕ {error}</p>
      )}

      {report && (
        <div style={{ marginTop: 12 }}>
          <p className="sim-note" style={{ margin: 0 }}>
            ✓ <b>{report.righe}</b> righe lette · <b>{report.mappatiTelefono + report.mappatiNome}</b> agganciati
            ({report.mappatiTelefono} telefono, {report.mappatiNome} nome) · {report.giaMappati} già mappati ·{" "}
            <b>{report.statiAggiornati}</b> stati aggiornati
          </p>
          {(report.ambigui.length > 0 || report.senzaMatch.length > 0) && (
            <pre style={{ ...boxStyle, fontFamily: "ui-monospace, monospace", fontSize: 12, marginTop: 8, whiteSpace: "pre-wrap" }}>
              {report.ambigui.map((a) => `${a.widrop_id}  ${a.motivo}`).join("\n")}
              {report.ambigui.length > 0 && report.senzaMatch.length > 0 ? "\n" : ""}
              {report.senzaMatch.length > 0 ? `senza match: ${report.senzaMatch.join(", ")}` : ""}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
