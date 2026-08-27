"use client";

// Il team, una scheda per persona.
//
// Il gesto che questa pagina deve rendere immediato è **mettere una cosa da
// fare**: è quello che si fa ogni giorno, mentre il contratto e i compensi si
// guardano una volta al mese e stanno dietro un link.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CoachAccesso from "@/components/CoachAccesso";

type Riga = {
  id: number; nome: string; email: string; mansione: string; livello: string;
  stato: string; accesso: boolean;
  studenti: number; residuo: number; task: number; inRitardo: number;
  lv: { livello: number; call_alte: number; soglia_call: number; mancanti: number } | null;
};

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

const MANSIONI: Record<string, string> = {
  coach: "Coach", head_coach: "Head coach", editor: "Editor", dfy: "DFY", ops: "Ops",
};

export default function TeamElenco({ righe, studenti }: {
  righe: Riga[]; studenti: { id: number; nome: string }[];
}) {
  const router = useRouter();
  const [nuovo, setNuovo] = useState(false);
  const [task, setTask] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return false; }
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  return (
    <>
      {righe.length === 0 ? (
        <p className="kb-vuoto">Nessuno nel team ancora.</p>
      ) : (
        <div className="co-elenco">
          {righe.map((c) => (
            <article key={c.id} className={`co-e ${c.stato !== "attivo" ? "spento" : ""}`}>
              <div className="co-e-testa">
                <Link className="co-e-nome" href={`/admin/delivery/coach/${c.id}`}>{c.nome}</Link>
                <span className="kb-tag redattore">{MANSIONI[c.mansione] ?? c.mansione}</span>
                {c.lv && c.mansione === "coach" && <span className="kb-tag">L{c.lv.livello}</span>}
                {c.stato !== "attivo" && <span className="kb-tag">{c.stato}</span>}
              </div>
              <p className="tk-muted">{c.email}</p>

              <div className="co-e-numeri">
                {c.mansione === "coach" && (
                  <span><b>{c.studenti}</b>{c.studenti === 1 ? "studente" : "studenti"}</span>
                )}
                <span>
                  <b className={c.inRitardo > 0 ? "del-male" : ""}>{c.task}</b>
                  {c.inRitardo > 0 ? `da fare · ${c.inRitardo} in ritardo` : "da fare"}
                </span>
                <span>
                  <b className={c.residuo > 0 ? "del-male" : ""}>{eur.format(c.residuo)}</b>
                  {c.residuo > 0 ? "da pagare" : "in pari"}
                </span>
              </div>

              <CoachAccesso id={c.id} acceso={c.accesso} email={c.email} />

              {/* Mettergli una cosa da fare: il gesto quotidiano, sulla sua
                  scheda e non in una pagina a parte. */}
              {task === c.id ? (
                <form className="ct-nuova te-task" onSubmit={async (e) => {
                  e.preventDefault();
                  const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
                  if (await post({
                    azione: "task_assegna", coach_id: c.id, titolo: f.titolo,
                    scadenza: f.scadenza || null, studente_id: f.studente_id || null,
                    dettaglio: f.dettaglio || null,
                  })) setTask(null);
                }}>
                  <input name="titolo" placeholder="Cosa deve fare" required autoFocus />
                  <input name="scadenza" type="date" />
                  {studenti.length > 0 && (
                    <select name="studente_id" defaultValue="">
                      <option value="">— su chi (facoltativo) —</option>
                      {studenti.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                    </select>
                  )}
                  <button className="tk-btn" type="submit" disabled={busy}>assegna</button>
                  <button className="kb-link" type="button" onClick={() => setTask(null)}>annulla</button>
                </form>
              ) : (
                <button className="kb-link te-apri" type="button" onClick={() => setTask(c.id)}>
                  ＋ dagli una cosa da fare
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {nuovo ? (
        <form className="kb-nuovo" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
          if (await post({ azione: "coach_crea", ...f })) setNuovo(false);
        }}>
          <div className="kb-nuovo-riga">
            <input className="kb-nuovo-nome" name="nome" placeholder="Nome e cognome" required autoFocus />
            <input name="email" type="email" placeholder="email" required />
            <select name="mansione" defaultValue="coach">
              {Object.entries(MANSIONI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input name="iniziato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          </div>
          <p className="tk-muted">
            Nasce con l&apos;accesso spento. Si accende dalla sua scheda, e lì esce la password —
            si vede una volta sola.
          </p>
          <div className="kb-nuovo-azioni">
            <button className="tk-btn" type="submit" disabled={busy}>aggiungi</button>
            <button className="kb-link" type="button" onClick={() => setNuovo(false)}>annulla</button>
          </div>
        </form>
      ) : (
        <button className="kb-nuovo-apri min" type="button" onClick={() => setNuovo(true)}>＋ persona</button>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
    </>
  );
}
