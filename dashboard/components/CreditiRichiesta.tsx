"use client";

/**
 * Il bottone che chiede il passaggio ai crediti Jarvis.
 *
 * Non è un mailto e non è un form che manda una email. Deposita una riga in
 * `crediti_richieste`, che il superadmin vede nella plancia: una richiesta che
 * finisce in una casella di posta non è tracciata da nessuna parte, e chi la
 * manda non sa nemmeno se è arrivata.
 *
 * Cambiare modo sposta CHI paga il fornitore — è una decisione commerciale,
 * non una spunta — quindi il bottone chiede, non esegue. Lo dice.
 */

import { useState } from "react";

type Props = {
  tipo: "passa_a_jarvis" | "torna_a_chiave";
  aperta: boolean;
  etichetta: string;
  spiegazione: string;
};

export default function CreditiRichiesta({ tipo, aperta, etichetta, spiegazione }: Props) {
  const [stato, setStato] = useState<"fermo" | "invio" | "fatta" | "errore">(aperta ? "fatta" : "fermo");
  const [nota, setNota] = useState("");
  const [errore, setErrore] = useState<string | null>(null);

  async function chiedi() {
    setStato("invio"); setErrore(null);
    try {
      const r = await fetch("/api/crediti", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ azione: "richiesta", tipo, nota: nota.trim() || undefined }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non è partita"); setStato("errore"); return; }
      setStato("fatta");
    } catch {
      setErrore("Il server non ha risposto"); setStato("errore");
    }
  }

  if (stato === "fatta") {
    return (
      <div className="crd-rich crd-rich-fatta">
        <b>Richiesta registrata</b>
        <span>
          È nella plancia, con la data. Ti scriviamo appena è evasa — e finché resta aperta,
          ripremere non crea una seconda richiesta.
        </span>
      </div>
    );
  }

  return (
    <div className="crd-rich">
      <b>{etichetta}</b>
      <span>{spiegazione}</span>
      <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)}
        placeholder="Qualcosa che dobbiamo sapere? (facoltativo)" />
      {errore && <em className="crd-rich-err">{errore}</em>}
      <button type="button" onClick={() => void chiedi()} disabled={stato === "invio"}>
        {stato === "invio" ? "Mando…" : "Chiedi il passaggio"}
      </button>
    </div>
  );
}
