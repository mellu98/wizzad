"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const eur = (n: number) =>
  n.toLocaleString("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });

export type Recurring = {
  id: number;
  name: string;
  category: string;
  amount: number;
  billing_day: number;
  active_from: string;
  active_to: string | null;
};
export type Manual = {
  id: number;
  date: string;
  category: string;
  amount: number;
  note: string | null;
};

export default function CostsManager({
  recurring,
  manual,
  month, // YYYY-MM
}: {
  recurring: Recurring[];
  manual: Manual[];
  month: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  // form abbonamento
  const [rName, setRName] = useState("");
  const [rAmount, setRAmount] = useState("");
  const [rDay, setRDay] = useState("1");
  const [rFrom, setRFrom] = useState(`${month}-01`);

  // form una tantum
  const [mDate, setMDate] = useState(`${month}-01`);
  const [mCat, setMCat] = useState("");
  const [mAmount, setMAmount] = useState("");

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/costs", {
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

  return (
    <div className="grid-2" style={{ alignItems: "start" }}>
      {/* ABBONAMENTI RICORRENTI */}
      <div className="panel">
        <div className="panel-head">
          <h3>Costi fissi (abbonamenti)</h3>
        </div>
        <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
          <table>
            <thead>
              <tr>
                <th>Voce</th>
                <th>Giorno</th>
                <th>Importo</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recurring.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: "var(--ink-muted)" }}>
                    Nessun abbonamento. Aggiungine uno qui sotto.
                  </td>
                </tr>
              ) : (
                recurring.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>giorno {r.billing_day}</td>
                    <td>{eur(Number(r.amount))}</td>
                    <td>
                      <button
                        className="btn"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        disabled={busy}
                        onClick={() =>
                          call({ kind: "recurring", action: "delete", id: r.id })
                        }
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="cost-form">
          <input
            placeholder="Nome (es. Abbonamento Shopify)"
            value={rName}
            onChange={(e) => setRName(e.target.value)}
          />
          <div className="cost-form-row">
            <input
              type="number"
              step="0.01"
              placeholder="Importo €"
              value={rAmount}
              onChange={(e) => setRAmount(e.target.value)}
            />
            <input
              type="number"
              min="1"
              max="31"
              placeholder="Giorno"
              value={rDay}
              onChange={(e) => setRDay(e.target.value)}
            />
            <input
              type="date"
              value={rFrom}
              onChange={(e) => setRFrom(e.target.value)}
              title="Attivo da"
            />
          </div>
          <button
            className="btn primary"
            disabled={busy || !rName || !rAmount}
            onClick={() =>
              call({
                kind: "recurring",
                action: "add",
                name: rName,
                amount: Number(rAmount),
                billing_day: Number(rDay),
                active_from: rFrom,
              }).then(() => {
                setRName("");
                setRAmount("");
              })
            }
          >
            + Aggiungi abbonamento
          </button>
        </div>
      </div>

      {/* COSTI UNA TANTUM DEL MESE */}
      <div className="panel">
        <div className="panel-head">
          <h3>Costi una tantum · {month}</h3>
        </div>
        <div className="table-wrap" style={{ border: "none", background: "transparent" }}>
          <table>
            <thead>
              <tr>
                <th>Giorno</th>
                <th>Categoria</th>
                <th>Importo</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {manual.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ color: "var(--ink-muted)" }}>
                    Nessun costo una tantum in questo mese.
                  </td>
                </tr>
              ) : (
                manual.map((m) => (
                  <tr key={m.id}>
                    <td>{m.date.slice(8, 10)}</td>
                    <td>{m.category}</td>
                    <td>{eur(Number(m.amount))}</td>
                    <td>
                      <button
                        className="btn"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        disabled={busy}
                        onClick={() =>
                          call({ kind: "manual", action: "delete", id: m.id })
                        }
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="cost-form">
          <input
            placeholder="Categoria (es. creativo UGC, bonifico logistica)"
            value={mCat}
            onChange={(e) => setMCat(e.target.value)}
          />
          <div className="cost-form-row">
            <input
              type="number"
              step="0.01"
              placeholder="Importo €"
              value={mAmount}
              onChange={(e) => setMAmount(e.target.value)}
            />
            <input
              type="date"
              value={mDate}
              onChange={(e) => setMDate(e.target.value)}
            />
          </div>
          <button
            className="btn primary"
            disabled={busy || !mCat || !mAmount}
            onClick={() =>
              call({
                kind: "manual",
                action: "add",
                category: mCat,
                amount: Number(mAmount),
                date: mDate,
              }).then(() => {
                setMCat("");
                setMAmount("");
              })
            }
          >
            + Aggiungi costo
          </button>
        </div>
      </div>
    </div>
  );
}
