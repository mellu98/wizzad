"use client";

// Le cose da fare di chi lavora.
//
// Una lista per data, non una griglia: un mese di caselle vuote non dice
// cosa fare oggi. In cima quello che è scaduto, poi oggi, poi il resto —
// l'ordine è per urgenza, non per data di creazione.
//
// La FONTE si vede, e non è un dettaglio: una cosa promessa in call si tratta
// diversamente da una che ha messo il capo, e la seconda non deve sembrare la
// prima.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Task = {
  id: number; titolo: string; dettaglio: string | null;
  fonte: "promessa" | "capo" | "sistema";
  scadenza: string | null; stato: string;
  studente_id: number | null; studente: string | null;
};

const FONTE: Record<string, { segno: string; titolo: string }> = {
  promessa: { segno: "✋", titolo: "L'hai detto tu in call" },
  capo: { segno: "◆", titolo: "Te l'ha messa chi guida il team" },
  sistema: { segno: "⚑", titolo: "Aperta dalla verifica: mancava dalla chiusura" },
};

const oggiISO = () => new Date().toISOString().slice(0, 10);
const giorno = (v: string) =>
  new Date(v).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });

export default function CoachTask({ task, compatto, studenteId }: {
  task: Task[]; compatto?: boolean;
  /** quando la lista è quella di UNO studente, una task nuova nasce sua */
  studenteId?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [nuova, setNuova] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function post(payload: Record<string, unknown>, chi: number | null = null) {
    setBusy(chi); setErrore(null);
    try {
      const r = await fetch("/api/coach", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return false; }
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const oggi = oggiISO();
  const scadute = task.filter((t) => t.scadenza && t.scadenza < oggi);
  const perOggi = task.filter((t) => t.scadenza === oggi);
  const dopo = task.filter((t) => t.scadenza && t.scadenza > oggi);
  const senza = task.filter((t) => !t.scadenza);

  const gruppi: [string, Task[], string][] = [
    ["In ritardo", scadute, "male"],
    ["Oggi", perOggi, "oggi"],
    ["Prossimi giorni", dopo, ""],
    ["Senza scadenza", senza, ""],
  ];

  return (
    <section className="ct">
      {task.length === 0 ? (
        <p className="kb-vuoto">Niente in sospeso.</p>
      ) : (
        gruppi.filter(([, l]) => l.length).map(([nome, lista, classe]) => (
          <div key={nome} className={`ct-gruppo ${classe}`}>
            <h3>{nome} <span>{lista.length}</span></h3>
            <ul>
              {lista.map((t) => (
                <li key={t.id}>
                  <button className="ct-spunta" type="button" disabled={busy === t.id}
                          title="Segna fatta"
                          onClick={() => post({ azione: "task_chiudi", task_id: t.id }, t.id)} />
                  <div className="ct-testo">
                    <span className="ct-titolo">
                      <span className="ct-fonte" title={FONTE[t.fonte]?.titolo}>{FONTE[t.fonte]?.segno}</span>
                      {t.titolo}
                    </span>
                    <span className="ct-sotto">
                      {t.studente && t.studente_id && (
                        <Link href={`/coach/${t.studente_id}`}>{t.studente}</Link>
                      )}
                      {t.scadenza && <span>{giorno(t.scadenza)}</span>}
                      {t.dettaglio && <span className="tk-muted">{t.dettaglio}</span>}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}

      {errore && <div className="mk-errore">{errore}</div>}

      {!compatto && (nuova ? (
        <form className="ct-nuova" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
          if (await post({ azione: "task_crea", titolo: f.titolo, scadenza: f.scadenza || null, studente_id: studenteId ?? null })) setNuova(false);
        }}>
          <input name="titolo" placeholder="Cosa devi fare" required autoFocus />
          <input name="scadenza" type="date" />
          <button className="tk-btn" type="submit">aggiungi</button>
          <button className="kb-link" type="button" onClick={() => setNuova(false)}>annulla</button>
        </form>
      ) : (
        <button className="kb-link" type="button" onClick={() => setNuova(true)}>＋ aggiungi una cosa da fare</button>
      ))}
    </section>
  );
}
