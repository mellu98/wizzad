"use client";

// La card che sceglie davvero l'account.
//
// Era un `<Link href="/panoramica">` per tutti gli account: cliccarne uno
// qualsiasi portava alla stessa pagina col brand che era attivo prima, quindi
// il selettore non selezionava. La scelta è una scrittura — il cookie del brand
// attivo — e la scrittura passa da `/api/brand`, che rifiuta un brand che non è
// tuo: il confine sta lì, non in questo bottone.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ScegliConto({
  brand, nome, sotto,
}: { brand: string; nome: string; sotto: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function entra() {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/brand", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); setBusy(false); return; }
      // `replace` e non `push`: tornare indietro sulla scelta appena fatta
      // riporterebbe a una pagina che descrive uno stato che non c'è più.
      router.replace("/panoramica");
    } catch (e) {
      setErrore((e as Error).message); setBusy(false);
    }
  }

  return (
    <>
      <button className="sc-card" type="button" onClick={entra} disabled={busy}>
        <span className="sc-ic">▣</span>
        <span className="sc-txt">
          <b>{nome}</b>
          <em>{sotto}</em>
        </span>
        <span className="sc-vai">{busy ? "…" : "→"}</span>
      </button>
      {errore && <p className="sc-nota sc-nota-ko">{errore}</p>}
    </>
  );
}
