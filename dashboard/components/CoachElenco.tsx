"use client";

// L'elenco dei coach: una riga, tre informazioni, un interruttore.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CoachAccesso from "@/components/CoachAccesso";

type Riga = {
  id: number; nome: string; email: string; livello: string; stato: string; accesso: boolean;
  studenti: number; residuo: number;
  lv: { livello: number; call_alte: number; soglia_call: number; mancanti: number } | null;
};

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

export default function CoachElenco({ righe }: { righe: Riga[] }) {
  const router = useRouter();
  const [nuovo, setNuovo] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  return (
    <>
      {righe.length === 0 ? (
        <p className="kb-vuoto">Nessun coach ancora.</p>
      ) : (
        <div className="co-elenco">
          {righe.map((c) => (
            <article key={c.id} className={`co-e ${c.stato !== "attivo" ? "spento" : ""}`}>
              <div className="co-e-testa">
                <Link className="co-e-nome" href={`/admin/delivery/coach/${c.id}`}>{c.nome}</Link>
                <span className="kb-tag">{c.lv ? `Livello ${c.lv.livello}` : c.livello}</span>
                {c.stato !== "attivo" && <span className="kb-tag">{c.stato}</span>}
              </div>
              <p className="tk-muted">{c.email}</p>

              <div className="co-e-numeri">
                <span><b>{c.studenti}</b>{c.studenti === 1 ? "studente" : "studenti"}</span>
                <span>
                  <b className={c.residuo > 0 ? "del-male" : ""}>{eur.format(c.residuo)}</b>
                  {c.residuo > 0 ? "da pagare" : "in pari"}
                </span>
                {c.lv && c.lv.livello < 2 && (
                  <span><b>{c.lv.call_alte}/{c.lv.soglia_call}</b>verso il L2</span>
                )}
              </div>

              {/* L'interruttore sta sulla riga: «può entrare o no» è la prima
                  domanda su una persona che segue dei clienti, non un
                  dettaglio da cercare in una scheda. */}
              <CoachAccesso id={c.id} acceso={c.accesso} email={c.email} />
            </article>
          ))}
        </div>
      )}

      {nuovo ? (
        <form className="kb-nuovo" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
          const r = await fetch("/api/delivery", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ azione: "coach_crea", ...f }),
          });
          const j = await r.json();
          if (!j.ok) { setErrore(j.error ?? "Non creato"); return; }
          setNuovo(false); setErrore(null); router.refresh();
        }}>
          <div className="kb-nuovo-riga">
            <input className="kb-nuovo-nome" name="nome" placeholder="Nome e cognome" required autoFocus />
            <input name="email" type="email" placeholder="email" required />
            <input name="iniziato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          </div>
          <p className="tk-muted">
            Nasce con l&apos;accesso spento. Si accende dalla sua riga, e lì esce la password —
            si vede una volta sola.
          </p>
          <div className="kb-nuovo-azioni">
            <button className="tk-btn" type="submit">aggiungi</button>
            <button className="kb-link" type="button" onClick={() => setNuovo(false)}>annulla</button>
          </div>
        </form>
      ) : (
        <button className="kb-nuovo-apri min" type="button" onClick={() => setNuovo(true)}>＋ coach</button>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
    </>
  );
}
