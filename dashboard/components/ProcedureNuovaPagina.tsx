"use client";

// Una pagina nuova dentro uno spazio.
//
// Un campo solo: il titolo. Il corpo si scrive nella pagina, che è dove si
// scrive — chiedere titolo e testo in un modulo significa scrivere una
// procedura dentro una casella piccola, e quello che ne esce si vede.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProcedureNuovaPagina({ spazio, parentId, compatto, base = "/procedure" }: {
  spazio: string; parentId?: number; compatto?: boolean; base?: string;
}) {
  const router = useRouter();
  const [titolo, setTitolo] = useState("");
  const [aperto, setAperto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function crea(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !titolo.trim()) return;
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "pagina_crea", spazio, titolo: titolo.trim(), parent_id: parentId ?? null }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non creata"); return; }
      setTitolo(""); setAperto(false);
      router.push(`${base}/${spazio}/${j.slug}`);
      router.refresh();
    } catch (err) { setErrore((err as Error).message); }
    finally { setBusy(false); }
  }

  if (!aperto) {
    return (
      <button className={`kb-nuovo-apri ${compatto ? "min" : ""}`} type="button" onClick={() => setAperto(true)}>
        ＋ {compatto ? "sottopagina" : "nuova pagina"}
      </button>
    );
  }

  return (
    <form className="kb-nuovo" onSubmit={crea}>
      <input
        className="kb-nuovo-nome" value={titolo} autoFocus
        placeholder="Titolo della pagina — «Come si risponde a un reso»"
        onChange={(e) => setTitolo(e.target.value)}
      />
      {errore && <div className="mk-errore">{errore}</div>}
      <div className="kb-nuovo-azioni">
        <button className="tk-btn" type="submit" disabled={busy || !titolo.trim()}>
          {busy ? "creo…" : "crea e scrivi"}
        </button>
        <button className="kb-link" type="button" onClick={() => setAperto(false)}>annulla</button>
      </div>
    </form>
  );
}
