"use client";

// Uno spazio nuovo.
//
// Sta in fondo alla lista e non in cima perché non è il gesto normale: gli
// spazi si creano una volta ogni tanto, le procedure si leggono ogni giorno.
//
// L'unica scelta che conta è quella del tipo, e non è cosmetica: un PERCORSO
// si legge in ordine e si completa (e allora l'avanzamento vuol dire
// qualcosa), un MANUALE si consulta (e una percentuale sarebbe un numero
// senza significato).

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProcedureNuovoSpazio({ base = "/procedure" }: { base?: string }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const [icona, setIcona] = useState("");
  const [percorso, setPercorso] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function crea(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !nome.trim()) return;
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "spazio_crea",
          nome: nome.trim(), descrizione: descrizione.trim(), icona: icona.trim(), percorso,
        }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non creato"); return; }
      setNome(""); setDescrizione(""); setIcona(""); setPercorso(false); setAperto(false);
      router.push(`${base}/${j.slug}`);
      router.refresh();
    } catch (err) { setErrore((err as Error).message); }
    finally { setBusy(false); }
  }

  if (!aperto) {
    return (
      <button className="kb-nuovo-apri" type="button" onClick={() => setAperto(true)}>
        ＋ nuovo spazio
      </button>
    );
  }

  return (
    <form className="kb-nuovo" onSubmit={crea}>
      <div className="kb-nuovo-riga">
        <input
          className="kb-nuovo-ic" value={icona} maxLength={2} placeholder="📘"
          onChange={(e) => setIcona(e.target.value)} aria-label="Icona"
        />
        <input
          className="kb-nuovo-nome" value={nome} autoFocus placeholder="Nome dello spazio — «Customer care», «Onboarding»"
          onChange={(e) => setNome(e.target.value)}
        />
      </div>
      <input
        className="kb-nuovo-desc" value={descrizione} placeholder="A cosa serve, in una riga (facoltativo)"
        onChange={(e) => setDescrizione(e.target.value)}
      />

      <div className="kb-tipo">
        <button type="button" className={`kb-tipo-b ${!percorso ? "on" : ""}`} onClick={() => setPercorso(false)}>
          <b>📘 Manuale</b>
          <span>Si consulta. Le pagine si cercano, non si finiscono.</span>
        </button>
        <button type="button" className={`kb-tipo-b ${percorso ? "on" : ""}`} onClick={() => setPercorso(true)}>
          <b>🎓 Percorso</b>
          <span>Si legge in ordine e si completa. Mostra a che punto è ognuno.</span>
        </button>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      <div className="kb-nuovo-azioni">
        <button className="tk-btn" type="submit" disabled={busy || !nome.trim()}>
          {busy ? "creo…" : "crea lo spazio"}
        </button>
        <button className="kb-link" type="button" onClick={() => setAperto(false)}>annulla</button>
      </div>
    </form>
  );
}
