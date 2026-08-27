"use client";

// La tabella del delivery.
//
// È la forma che usate già: una riga per cliente, tutto modificabile sulla
// riga. Non c'è un pulsante «salva» — una tabella che si salva non è una
// tabella, è un modulo travestito: si scrive in una cella, si esce, è
// scritto. Se la scrittura fallisce la cella torna com'era e lo dice.
//
// Quello che è CALCOLATO non si modifica e si vede: call fatte, rimaste,
// giorni dentro, a che punto è. Sono le colonne che dicono la verità anche
// quando nessuno ha aggiornato niente — ed è il motivo per cui esiste un
// software invece di un foglio.

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Riga = {
  id: number; nome: string; stato: string; pacchetto: string;
  coach_id: number | null; coach: string | null;
  iniziato_il: string | null; consulenze_acquistate: number | null; stadio: string | null;
  email: string | null; whatsapp: string | null;
  sito_url: string | null; store_url: string | null; drive_url: string | null;
  gruppo_url: string | null; skool_url: string | null; note: string | null;
  call_fatte: number; rimaste: number | null; giorni: number | null;
  ultima_call: string | null; prossima_call: string | null;
  prossima_tappa: string | null; prossima_nome: string | null; giorni_da_ultima: number | null;
};
type Opzioni = {
  coach: { id: number; nome: string; accesso: boolean }[];
  pacchetti: { codice: string; nome: string; call_incluse: number | null; fee_coach: number | null }[];
  tappe: { id: number; codice: string; nome: string; tipo: string; pagina_id: number | null }[];
};

const STATI = ["attivo", "in pausa", "finito", "perso"];
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—";

export default function DeliveryTabella({ righe, opzioni }: { righe: Riga[]; opzioni: Opzioni }) {
  const router = useRouter();
  const [, avvia] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  const [aperta, setAperta] = useState<number | null>(null);
  const [nuova, setNuova] = useState(false);
  const [filtro, setFiltro] = useState("");
  const [soloAttivi, setSoloAttivi] = useState(true);

  async function salva(id: number, campo: string, valore: unknown) {
    setErrore(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "studente_salva", id, [campo]: valore }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non salvato"); return; }
      avvia(() => router.refresh());
    } catch (e) { setErrore((e as Error).message); }
  }

  const viste = righe
    .filter((r) => (soloAttivi ? r.stato === "attivo" : true))
    .filter((r) => !filtro || r.nome.toLowerCase().includes(filtro.toLowerCase()));

  return (
    <>
      <div className="dt-barra">
        <input className="dt-cerca" value={filtro} placeholder="cerca un cliente"
               onChange={(e) => setFiltro(e.target.value)} />
        <label className="kb-pub">
          <input type="checkbox" checked={soloAttivi} onChange={(e) => setSoloAttivi(e.target.checked)} />
          solo attivi
        </label>
        <span className="tk-muted">{viste.length} su {righe.length}</span>
        <button className="tk-btn" type="button" onClick={() => setNuova(true)}>＋ cliente</button>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      <div className="dt-scroll">
        <table className="dt">
          <thead>
            <tr>
              <th className="dt-nome">cliente</th>
              <th>stato</th>
              <th>pacchetto</th>
              <th>a che punto è</th>
              <th className="n">fatte</th>
              <th className="n">rimaste</th>
              <th>inizio</th>
              <th className="n">giorni</th>
              <th>prossima</th>
              <th>coach</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {viste.map((r) => (
              <Fila key={r.id} r={r} opzioni={opzioni} salva={salva}
                    aperta={aperta === r.id} apri={() => setAperta(aperta === r.id ? null : r.id)} />
            ))}

            {nuova && (
              <tr className="dt-nuova">
                <td colSpan={11}>
                  <form className="dt-nuova-form" onSubmit={async (e) => {
                    e.preventDefault();
                    const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
                    const rr = await fetch("/api/delivery", {
                      method: "POST", headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        azione: "studente_crea", nome: f.nome, pacchetto: f.pacchetto,
                        coach_id: f.coach_id || null, iniziato_il: f.iniziato_il || null,
                        consulenze_acquistate: f.consulenze_acquistate || null,
                      }),
                    });
                    const j = await rr.json();
                    if (!j.ok) { setErrore(j.error ?? "Non creato"); return; }
                    setNuova(false); avvia(() => router.refresh());
                  }}>
                    <input name="nome" placeholder="Nome e cognome" required autoFocus />
                    <select name="pacchetto" defaultValue={opzioni.pacchetti[0]?.codice ?? ""}>
                      {opzioni.pacchetti.map((p) => <option key={p.codice} value={p.codice}>{p.nome}</option>)}
                    </select>
                    <select name="coach_id" defaultValue="">
                      <option value="">— coach —</option>
                      {opzioni.coach.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                    <input name="iniziato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
                    {/* Vuoto significa «quelle del pacchetto», non zero. */}
                    <input name="consulenze_acquistate" type="number" min="0" placeholder="call comprate" />
                    <button className="tk-btn" type="submit">aggiungi</button>
                    <button className="kb-link" type="button" onClick={() => setNuova(false)}>annulla</button>
                  </form>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {viste.length === 0 && !nuova && (
        <p className="kb-vuoto">
          {righe.length === 0
            ? "Nessun cliente ancora. Il primo si aggiunge qui sopra."
            : "Nessun cliente con questo filtro."}
        </p>
      )}
    </>
  );
}

/** Una riga, con la sua espansione. */
function Fila({ r, opzioni, salva, aperta, apri }: {
  r: Riga; opzioni: Opzioni; aperta: boolean; apri: () => void;
  salva: (id: number, campo: string, valore: unknown) => Promise<void>;
}) {
  const cambia = (campo: string) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    void salva(r.id, campo, e.target.value || null);
  // Sui campi di testo si scrive e si esce: `onBlur` e non `onChange`, o si
  // salverebbe a ogni lettera.
  const esce = (campo: string, prima: unknown) => (e: React.FocusEvent<HTMLInputElement>) => {
    const v = e.target.value.trim();
    if (v === (prima ?? "")) return;
    void salva(r.id, campo, v || null);
  };

  const tappa = r.prossima_tappa
    ? opzioni.tappe.find((t) => t.codice === r.prossima_tappa)
    : null;
  const fermo = r.stato === "attivo" && !r.prossima_call;

  return (
    <>
      <tr className={`${aperta ? "on" : ""} ${r.stato !== "attivo" ? "spenta" : ""}`}>
        <td className="dt-nome">
          <button className="dt-apri" type="button" onClick={apri}>{aperta ? "▾" : "▸"}</button>
          <input className="dt-in dt-in-nome" defaultValue={r.nome} onBlur={esce("nome", r.nome)} />
        </td>

        <td>
          <select className={`dt-in dt-stato s-${r.stato.replace(" ", "-")}`}
                  value={r.stato} onChange={cambia("stato")}>
            {STATI.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </td>

        <td>
          <select className="dt-in" value={r.pacchetto} onChange={cambia("pacchetto")}>
            {opzioni.pacchetti.map((p) => <option key={p.codice} value={p.codice}>{p.nome}</option>)}
            {!opzioni.pacchetti.some((p) => p.codice === r.pacchetto) && (
              <option value={r.pacchetto}>{r.pacchetto}</option>
            )}
          </select>
        </td>

        {/* «A che punto è» è la tappa che tocca, calcolata dalle call fatte.
            Una parola sola per dire dove sta un cliente, invece di tre che si
            contraddicono. */}
        <td className="dt-punto">
          {tappa
            ? <span title={`Tocca la (${tappa.codice})`}>({tappa.codice}) {tappa.nome}</span>
            : r.call_fatte > 0
              ? <span className="del-bene">percorso completo</span>
              : <span className="tk-muted">non partito</span>}
        </td>

        <td className="n">{r.call_fatte}</td>

        {/* Illimitate resta «∞»: un numero grande al suo posto è una promessa
            che nessuno ha fatto. */}
        <td className="n">
          {r.rimaste === null
            ? <span className="tk-muted">∞</span>
            : <b className={r.rimaste === 0 ? "del-male" : r.rimaste <= 2 ? "co-giallo" : ""}>{r.rimaste}</b>}
        </td>

        <td>
          <input className="dt-in dt-data" type="date" value={r.iniziato_il ?? ""} onChange={cambia("iniziato_il")} />
        </td>

        <td className="n">{r.giorni ?? "—"}</td>

        {/* Nessuna call fissata è il modo in cui i percorsi si perdono: non
            con un abbandono, con una data mai messa in calendario. */}
        <td className={fermo ? "dt-fermo" : ""}>
          {r.prossima_call ? giorno(r.prossima_call)
            : fermo ? "da fissare"
            : <span className="tk-muted">—</span>}
        </td>

        <td>
          <select className="dt-in" value={r.coach_id ?? ""} onChange={cambia("coach_id")}>
            <option value="">—</option>
            {opzioni.coach.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </td>

        <td className="n">
          <Link className="kb-link" href={`/admin/delivery/studente/${r.id}`}>apri</Link>
        </td>
      </tr>

      {/* L'espansione: il contorno del cliente, sulla stessa schermata. Aprire
          una pagina per scrivere un link è il gesto che nessuno fa. */}
      {aperta && (
        <tr className="dt-dett">
          <td colSpan={11}>
            <div className="dt-dett-griglia">
              {([
                ["email", "email"], ["whatsapp", "whatsapp"],
                ["sito_url", "sito"], ["store_url", "store"],
                ["drive_url", "cartella"], ["gruppo_url", "gruppo"], ["skool_url", "Skool"],
              ] as const).map(([campo, etichetta]) => (
                <label key={campo}>
                  <span>{etichetta}</span>
                  <input className="dt-in" defaultValue={(r[campo] as string) ?? ""}
                         onBlur={esce(campo, r[campo])} />
                </label>
              ))}
              <label>
                <span>call comprate</span>
                <input className="dt-in" type="number" min="0" placeholder="quelle del pacchetto"
                       defaultValue={r.consulenze_acquistate ?? ""}
                       onBlur={esce("consulenze_acquistate", r.consulenze_acquistate)} />
              </label>
              <label className="dt-note">
                <span>note</span>
                <input className="dt-in" defaultValue={r.note ?? ""} onBlur={esce("note", r.note)} />
              </label>
            </div>
            <div className="dt-dett-piede">
              {r.ultima_call && <span>ultima call {giorno(r.ultima_call)}{r.giorni_da_ultima != null && ` · ${r.giorni_da_ultima} giorni fa`}</span>}
              <Link className="kb-link" href={`/admin/delivery/studente/${r.id}`}>percorso e call →</Link>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
