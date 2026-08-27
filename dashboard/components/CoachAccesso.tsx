"use client";

// L'interruttore dell'accesso di un coach.
//
// Acceso, quella persona entra da `/coach` e vede i suoi studenti: la
// procedura della prossima call, i messaggi pronti, e da lì carica il link
// Fathom con la trascrizione. Niente altro del software.
//
// La password si vede UNA volta, qui: non è salvata da nessuna parte.

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CoachAccesso({ id, acceso, email }: {
  id: number; acceso: boolean; email: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [cred, setCred] = useState<{ password?: string; nota?: string } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  async function cambia(nuovo: boolean) {
    if (!nuovo && !confirm(`Togliere l'accesso a ${email}? Non entrerà più finché non lo riaccendi.`)) return;
    setBusy(true); setErrore(null); setCred(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "accesso", id, acceso: nuovo }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return; }
      if (nuovo && (j.password || j.nota)) setCred({ password: j.password, nota: j.nota });
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="co-acc">
      <button className={`co-acc-b ${acceso ? "on" : ""}`} type="button" disabled={busy}
              onClick={() => cambia(!acceso)}>
        <span className="co-acc-pallino" />
        {acceso ? "accesso attivo" : "accesso spento"}
      </button>

      {cred && (
        <div className="kb-cred">
          <b>Accesso acceso.</b>
          <p>
            <code>{email}</code>
            {cred.password && <> · password <code>{cred.password}</code></>}
          </p>
          <p className="tk-muted">
            {cred.password
              ? "Si vede una volta sola: copiala e mandagliela adesso. Entra da /coach."
              : cred.nota}
          </p>
          <button className="kb-link" type="button" onClick={() => setCred(null)}>ho copiato</button>
        </div>
      )}
      {errore && <div className="mk-errore">{errore}</div>}
    </div>
  );
}
