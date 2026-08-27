"use client";

// Lo storico di una procedura.
//
// Una procedura si corregge leggendo le trascrizioni delle call vere, quindi
// cambia spesso. Salvare la versione di prima e non farla vedere a nessuno è
// mezzo lavoro: la domanda che serve è «cosa diceva la procedura il giorno in
// cui quel coach l'ha eseguita?».
//
// Sta chiuso di default: è una cosa che si guarda quando serve, non ogni
// volta che si apre la pagina.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Versione = {
  id: number; titolo: string; corpo: string;
  motivo: string | null; scritta_da: string | null; creato_il: string;
};

const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function ProcedureVersioni({ spazio, paginaId, versioni }: {
  spazio: string; paginaId: number; versioni: Versione[];
}) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [vedi, setVedi] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  if (!versioni.length) return null;

  async function ripristina(id: number) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "ripristina", spazio, pagina_id: paginaId, versione_id: id }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return; }
      setVedi(null); setAperto(false);
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <section className="kb-vers">
      <button className="kb-link" type="button" onClick={() => setAperto(!aperto)}>
        {aperto ? "▾" : "▸"} storico · {versioni.length} {versioni.length === 1 ? "versione precedente" : "versioni precedenti"}
      </button>

      {aperto && (
        <ul className="kb-vers-l">
          {versioni.map((v) => (
            <li key={v.id}>
              <button className="kb-vers-r" type="button" onClick={() => setVedi(vedi === v.id ? null : v.id)}>
                <b>{quando(v.creato_il)}</b>
                <span>{v.motivo ?? "modificata"}</span>
                {v.scritta_da && <span className="tk-muted">{v.scritta_da}</span>}
                <span className="tk-muted">{Math.round(v.corpo.length / 1000)}k caratteri</span>
              </button>
              {vedi === v.id && (
                <div className="kb-vers-d">
                  {/* Il testo di prima si guarda com'era: senza riformattarlo,
                      o non si distingue più da quello di adesso. */}
                  <pre>{v.corpo.slice(0, 4000)}{v.corpo.length > 4000 ? "\n…" : ""}</pre>
                  <div className="kb-vers-az">
                    <button className="tk-btn" type="button" disabled={busy} onClick={() => ripristina(v.id)}>
                      {busy ? "riporto indietro…" : "riporta la pagina a questa versione"}
                    </button>
                    <span className="tk-muted">
                      Anche il ripristino è una scrittura: quella di adesso finisce nello storico.
                    </span>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
    </section>
  );
}
