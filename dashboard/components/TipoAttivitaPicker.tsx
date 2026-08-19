"use client";

// Che cosa sei — il selettore in testa alla Bibbia.
//
// La stessa domanda dell'onboarding, correggibile da qui: e-commerce,
// infobusiness, personal brand, agenzia. La risposta non è anagrafica:
// entra in TUTTI i prompt (copy, adattamento, compilazione dalla landing,
// MCP) e cambia come l'AI parla del brand — un corso non ha unboxing, un
// personal brand si scrive in prima persona.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TIPI_ATTIVITA } from "@/lib/tipo-attivita";

export default function TipoAttivitaPicker({ corrente }: { corrente: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function scegli(id: string) {
    if (busy || id === corrente) return;
    setBusy(id); setErr(null);
    try {
      const r = await fetch("/api/impostazioni", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "tipo_attivita", tipo: id }),
      });
      const j = await r.json();
      if (!j.ok) { setErr(j.error ?? "Non salvato, riprova"); return; }
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  }

  const scelto = TIPI_ATTIVITA.find((t) => t.id === corrente) ?? null;

  return (
    <div className="tap panel">
      <div className="tap-testa">
        <b>Che cosa sei</b>
        <span>la risposta adatta tutto il contesto AI: copy, adattamenti, Bibbia dalla landing, MCP</span>
      </div>
      <div className="tap-chips" role="radiogroup" aria-label="Tipo di attività">
        {TIPI_ATTIVITA.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={t.id === corrente}
            className={`tap-chip ${t.id === corrente ? "on" : ""}`}
            disabled={busy !== null} onClick={() => void scegli(t.id)} title={t.cosa}>
            <i aria-hidden>{t.icon}</i> {busy === t.id ? "…" : t.nome}
          </button>
        ))}
      </div>
      {scelto && scelto.ai && <p className="tap-nota">{scelto.ai}</p>}
      {scelto && !scelto.ai && <p className="tap-nota">Nessun adattamento: l&apos;AI lavora col contesto generico finché non scegli chi sei.</p>}
      {!scelto && <p className="tap-nota">Non ancora dichiarato: scegli, e l&apos;AI smette di tirare a indovinare che faccia hai.</p>}
      {err && <p className="tk-bad" style={{ fontSize: 12 }}>{err}</p>}
    </div>
  );
}
