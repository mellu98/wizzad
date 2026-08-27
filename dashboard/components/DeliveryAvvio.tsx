"use client";

// Cosa manca perché il delivery faccia il suo lavoro.
//
// Sta sopra la tabella e non in una pagina di impostazioni: un avviso che
// bisogna andare a cercare non è un avviso. E ogni riga **fa** la cosa
// invece di dire dove andare a farla — «vai in X e premi Y» è il modo in cui
// una configurazione resta a metà per sei mesi.
//
// Quando non manca niente, sparisce.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function DeliveryAvvio({ vuoto, senzaProcedura, tappe, coach, conAccesso }: {
  vuoto: boolean; senzaProcedura: number; tappe: number; coach: number; conAccesso: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>, ok: (j: Record<string, unknown>) => string) {
    setBusy(true); setErrore(null); setFatto(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return; }
      setFatto(ok(j));
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  if (vuoto) {
    return (
      <div className="dt-avvio grande">
        <div>
          <b>Il percorso non è ancora stato seminato.</b>
          <p>
            Senza la mappa delle tappe una call non si può agganciare a nessuna procedura, e
            «a che punto è» resta vuoto per tutti.
          </p>
        </div>
        <button className="tk-btn" type="button" disabled={busy}
                onClick={() => post({ azione: "semina" }, (j) => `Seminate ${j.tappe} tappe.`)}>
          {busy ? "semino…" : "semina il percorso"}
        </button>
        {errore && <div className="mk-errore">{errore}</div>}
        {fatto && <p className="tk-muted">{fatto}</p>}
      </div>
    );
  }

  const cose: { testo: React.ReactNode; azione: React.ReactNode }[] = [];

  if (senzaProcedura > 0) {
    cose.push({
      testo: <>
        <b>{senzaProcedura} tappe su {tappe} non hanno una procedura collegata.</b>{" "}
        Finché manca, il coach non vede i materiali di quella call e la verifica non parte:
        manca il metro di confronto.
      </>,
      azione: (
        <>
          <Link className="kb-link" href="/admin/procedure">importa le procedure</Link>
          {" · "}
          {/* L'aggancio per codice è deterministico: «(0) Onboarding» è la
              tappa 0. Quello che non combacia resta da collegare a mano, e la
              risposta lo dice invece di indovinare. */}
          <button className="kb-link" type="button" disabled={busy}
                  onClick={() => post({ azione: "collega_procedure" },
                    (j) => Number(j.collegate) > 0
                      ? `Collegate ${j.collegate} tappe leggendo il codice dal titolo.`
                      : "Nessun titolo che comincia con «(numero)»: vanno collegate a mano.")}>
            collega dai titoli
          </button>
        </>
      ),
    });
  }

  if (coach === 0) {
    cose.push({
      testo: <><b>Nessun coach.</b> Gli studenti si possono assegnare solo a qualcuno che esiste.</>,
      azione: <Link className="kb-link" href="/admin/delivery/coach">aggiungi un coach</Link>,
    });
  } else if (conAccesso === 0) {
    cose.push({
      testo: <>
        <b>Nessun coach ha l&apos;accesso acceso.</b> Finché è spento non entra da <code>/coach</code>,
        e le call le carichi tu.
      </>,
      azione: <Link className="kb-link" href="/admin/delivery/coach">accendi l&apos;accesso</Link>,
    });
  }

  if (!cose.length && !fatto) return null;

  return (
    <div className="dt-avvio">
      {cose.map((c, i) => (
        <div key={i} className="dt-avvio-riga">
          <span>{c.testo}</span>
          <span className="dt-avvio-az">{c.azione}</span>
        </div>
      ))}
      {errore && <div className="mk-errore">{errore}</div>}
      {fatto && <p className="tk-muted">{fatto}</p>}
    </div>
  );
}
