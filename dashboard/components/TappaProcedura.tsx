"use client";

// Agganciare una tappa alla sua procedura scritta.
//
// Non si indovina dal titolo: «(1) Ricerca prodotto» e «Ricerca prodotto +
// concetto DTC» sono la stessa cosa per una persona e due cose diverse per
// un confronto di stringhe, e un aggancio sbagliato manda la lettura di una
// trascrizione a confrontarsi con la procedura di un'altra tappa.
//
// Si sceglie a mano, una volta.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function TappaProcedura({ tappaId, paginaId, pagine }: {
  tappaId: number; paginaId: number | null; pagine: { id: number; titolo: string; spazio: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function collega(id: string) {
    setBusy(true);
    try {
      await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "tappa_salva", id: tappaId, pagina_id: id ? Number(id) : null }),
      });
      router.refresh();
    } finally { setBusy(false); }
  }

  if (!pagine.length) return <span className="tk-muted">nessuna pagina</span>;

  return (
    <select className="del-collega" value={paginaId ?? ""} disabled={busy}
            onChange={(e) => collega(e.target.value)}>
      <option value="">— collega —</option>
      {pagine.map((p) => (
        <option key={p.id} value={p.id}>{p.titolo} · {p.spazio}</option>
      ))}
    </select>
  );
}
