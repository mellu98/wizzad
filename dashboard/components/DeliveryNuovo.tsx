"use client";

// I moduli di creazione del delivery: seminare la mappa, aggiungere un coach,
// aggiungere uno studente.
//
// Sono tre gesti rari e uno solo per volta: stanno chiusi finché non servono,
// perché la plancia serve a guardare, non a inserire.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Coach = { id: number; nome: string };

export default function DeliveryNuovo({ cosa, coach = [] }: { cosa: "semina" | "coach" | "studente"; coach?: Coach[] }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null); setNota(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return null; }
      router.refresh();
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(false); }
  }

  if (cosa === "semina") {
    return (
      <>
        <button className="tk-btn" type="button" disabled={busy} onClick={async () => {
          const j = await post({ azione: "semina" });
          if (j) setNota(String(j.nota ?? `Mappa seminata: ${j.tappe} tappe.`));
        }}>
          {busy ? "semino…" : "semina la mappa del percorso"}
        </button>
        {nota && <p className="tk-muted">{nota}</p>}
        {errore && <div className="mk-errore">{errore}</div>}
      </>
    );
  }

  if (!aperto) {
    return (
      <button className="kb-nuovo-apri min" type="button" onClick={() => setAperto(true)}>
        ＋ {cosa === "coach" ? "coach" : "studente"}
      </button>
    );
  }

  async function invia(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    const j = await post(
      cosa === "coach"
        ? { azione: "coach_crea", nome: f.nome, email: f.email, telefono: f.telefono, livello: f.livello, iniziato_il: f.iniziato_il }
        : { azione: "studente_crea", nome: f.nome, email: f.email, whatsapp: f.whatsapp,
            pacchetto: f.pacchetto, profilo: f.profilo, coach_id: f.coach_id || null,
            iniziato_il: f.iniziato_il, scade_il: f.scade_il,
            consulenze_acquistate: f.consulenze_acquistate || null },
    );
    if (j) setAperto(false);
  }

  return (
    <form className="kb-nuovo" onSubmit={invia}>
      <div className="kb-nuovo-riga">
        <input className="kb-nuovo-nome" name="nome" placeholder="Nome e cognome" autoFocus required />
        <input name="email" type="email" placeholder="email" />
      </div>

      {cosa === "coach" ? (
        <div className="kb-nuovo-riga">
          <input name="telefono" placeholder="telefono" />
          <select name="livello" defaultValue="in formazione">
            <option value="in formazione">in formazione</option>
            <option value="affiancato">affiancato</option>
            <option value="autonomo">autonomo</option>
            <option value="senior">senior</option>
          </select>
          <input name="iniziato_il" type="date" />
        </div>
      ) : (
        <>
          <div className="kb-nuovo-riga">
            <input name="whatsapp" placeholder="whatsapp" />
            <select name="pacchetto" defaultValue="6k_in_60">
              <option value="6k_in_60">6K in 60</option>
              <option value="brand_ready">Brand Ready</option>
            </select>
            {/* Il profilo cambia la struttura di tutto il percorso, e va
                riconosciuto adesso — non alla quarta call. */}
            <select name="profilo" defaultValue="dtc">
              <option value="dtc">DTC · prodotto fisico</option>
              <option value="servizio">servizio · su misura</option>
            </select>
          </div>
          <div className="kb-nuovo-riga">
            <select name="coach_id" defaultValue="">
              <option value="">— coach —</option>
              {coach.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
            <label className="del-data">inizia <input name="iniziato_il" type="date" /></label>
            <label className="del-data">scade <input name="scade_il" type="date" /></label>
            {/* Quante ne ha comprate lo mette chi vende. Vuoto significa
                «quelle del pacchetto», non zero. */}
            <label className="del-data">
              call comprate
              <input name="consulenze_acquistate" type="number" min="0" placeholder="pacchetto" style={{ width: 90 }} />
            </label>
          </div>
        </>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
      <div className="kb-nuovo-azioni">
        <button className="tk-btn" type="submit" disabled={busy}>{busy ? "salvo…" : "aggiungi"}</button>
        <button className="kb-link" type="button" onClick={() => setAperto(false)}>annulla</button>
      </div>
    </form>
  );
}
