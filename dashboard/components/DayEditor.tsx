"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const eur = (n: number) =>
  n.toLocaleString("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

type Line = {
  key: "o_revenue" | "o_ad_spend" | "o_shipping" | "o_giacenze_cost" | "o_fees";
  label: string;
  applied: number; // valore attualmente mostrato nel P&L (calcolato o già forzato)
  override: number | null; // override esistente, se presente
};

export default function DayEditor({
  date,
  lines,
  manualTotal,
  net,
}: {
  date: string;
  lines: Line[];
  manualTotal: number;
  net: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const l of lines) init[l.key] = l.override != null ? String(l.override) : "";
    return init;
  });

  async function save() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { date, action: "save" };
      for (const l of lines) body[l.key] = vals[l.key] === "" ? null : Number(vals[l.key]);
      const res = await fetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.ok) alert(json.error ?? "Errore");
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    try {
      await fetch("/api/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, action: "reset" }),
      });
      setVals(Object.fromEntries(lines.map((l) => [l.key, ""])));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const hasAnyOverride = lines.some((l) => l.override != null);

  return (
    <div className="panel">
      <div className="panel-head">
        <h3>Modifica manuale del giorno</h3>
        {hasAnyOverride && <span className="trend flat">override attivo</span>}
      </div>
      <p className="sim-note" style={{ marginBottom: 14 }}>
        Lascia vuoto per usare il valore calcolato. Scrivi un numero per
        forzarlo (es. inserire l&apos;ad spend a mano, correggere una fee). Il
        netto si ricalcola da solo.
      </p>

      <div className="day-lines">
        {lines.map((l) => (
          <div className="day-line" key={l.key}>
            <span className="dl-label">{l.label}</span>
            <span className="dl-applied">
              {l.override != null ? "forzato" : "calcolato"}: {eur(l.applied)}
            </span>
            <input
              type="number"
              step="0.01"
              placeholder="usa calcolato"
              value={vals[l.key]}
              onChange={(e) => setVals((p) => ({ ...p, [l.key]: e.target.value }))}
            />
          </div>
        ))}
        <div className="day-line muted">
          <span className="dl-label">Costi manuali del giorno</span>
          <span className="dl-applied">{eur(manualTotal)}</span>
          <span style={{ fontSize: 11, color: "var(--ink-muted)" }}>
            si gestiscono dalla sezione Costi
          </span>
        </div>
        <div className="day-line total">
          <span className="dl-label">Netto</span>
          <span
            className="dl-applied"
            style={{ color: net >= 0 ? "var(--good)" : "var(--bad)", fontWeight: 700 }}
          >
            {eur(net)}
          </span>
          <span />
        </div>
      </div>

      <div className="int-actions">
        <button className="btn primary" disabled={busy} onClick={save}>
          {busy ? "Salvo…" : "Salva override"}
        </button>
        <button className="btn" disabled={busy || !hasAnyOverride} onClick={reset}>
          Azzera override
        </button>
      </div>
    </div>
  );
}
