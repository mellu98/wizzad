"use client";

// Il nome dell'ad si cambia dov'è scritto: nel breadcrumb del progetto.
//
// Nasceva dal wizard — spesso col nome d'esempio del placeholder, o con la
// data della ricetta — e non c'era nessun posto per cambiarlo: un'ad si
// riconosceva dalla copertina e si cercava per il nome sbagliato. Un clic,
// si scrive, Invio: la scrittura si rilegge sul server come ogni altra.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

export default function StudioRinomina({ id, nome }: { id: number; nome: string }) {
  const router = useRouter();
  const [modifica, setModifica] = useState(false);
  const [valore, setValore] = useState(nome);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function salva() {
    const nuovo = valore.trim();
    if (!nuovo || nuovo === nome) { setModifica(false); setValore(nome); return; }
    setBusy(true); setErr(null);
    try {
      const j = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "rinomina", id, nome: nuovo }),
      }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
      if (!j.ok) { setErr(j.error ?? "non rinominata"); return; }
      setModifica(false);
      router.refresh();
    } finally { setBusy(false); }
  }

  if (!modifica) {
    return (
      <span className="cur">
        {nome}{" "}
        <button type="button" className="sb-rinomina" title="Rinomina l'ad" aria-label="Rinomina l'ad"
          onClick={() => { setValore(nome); setModifica(true); }}>✎</button>
      </span>
    );
  }
  return (
    <span className="cur sb-rinomina-form">
      <input value={valore} autoFocus disabled={busy} maxLength={120}
        onChange={(e) => setValore(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") void salva(); if (e.key === "Escape") { setModifica(false); setValore(nome); } }}
        onBlur={() => void salva()} />
      {err && <em className="tk-bad">{err}</em>}
    </span>
  );
}
