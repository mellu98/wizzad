"use client";

// La ricerca nelle procedure.
//
// Con quasi trecento pagine, scorrere l'indice non è navigare: è cercare a
// occhio. E chi apre il manuale dieci minuti prima di una call cerca una
// parola — «landed cost», «MOQ», «greenscreen» — non un capitolo.
//
// La domanda sta nell'indirizzo (`?q=`): un risultato si manda a qualcuno
// incollando il link, e ricaricando la pagina la ricerca è ancora lì.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProcedureCerca({ base, valore }: { base: string; valore: string }) {
  const router = useRouter();
  const [q, setQ] = useState(valore);

  return (
    <form
      className="kb-cerca"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `${base}?q=${encodeURIComponent(q.trim())}` : base);
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="cerca nelle procedure — una parola, non un capitolo"
        aria-label="Cerca nelle procedure"
      />
      {valore
        ? <button className="kb-link" type="button" onClick={() => { setQ(""); router.push(base); }}>×</button>
        : <button className="tk-btn" type="submit">cerca</button>}
    </form>
  );
}
