"use client";

// Le trascrizioni e le proposte che ne escono.
//
// Tre zone, in ordine di quanto costa saltarle:
//
// 1. **le proposte in attesa** — è l'unica cosa che richiede una decisione, e
//    finché nessuno decide il manuale resta indietro rispetto a come si
//    lavora davvero;
// 2. **caricare una call** — il gesto ricorrente;
// 3. **le trascrizioni già lette** — la storia, che serve a rileggere una
//    lettura vecchia senza ripagare la lettura.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Lettura = {
  tappa: string | null; sicurezza: string; perche: string; riassunto: string;
  argomenti: { tema: string; su_misura: boolean }[];
  osservazioni: string[];
  modello: string;
};
type Tr = {
  id: number; titolo: string | null; quando: string | null; stato: string;
  lettura: Lettura | null; letto_il: string | null;
  studente_id: number | null; coach_id: number | null;
};
type Integ = {
  id: number; fonte: string; tappe: string[]; tipo: string; cosa: string;
  proposta: string | null; stato: string; deciso_da: string | null; deciso_il: string | null; creato_il: string;
};

const COLORE: Record<string, string> = {
  AGGIUNTA: "add", PRECISAZIONE: "prec", VARIANTE: "var", CONFLITTO: "confl",
};

const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function Trascrizioni({ apri, trascrizioni, integrazioni, studenti, coach }: {
  apri: number | null; trascrizioni: Tr[]; integrazioni: Integ[];
  studenti: { id: number; nome: string }[]; coach: { id: number; nome: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | "nuova" | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [aperta, setAperta] = useState<number | null>(apri);
  const [carica, setCarica] = useState(false);
  const [testo, setTesto] = useState("");

  const attesa = integrazioni.filter((i) => i.stato === "proposta");
  const decise = integrazioni.filter((i) => i.stato !== "proposta");

  async function post(payload: Record<string, unknown>, chi: number | "nuova") {
    setBusy(chi); setErrore(null);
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
    finally { setBusy(null); }
  }

  return (
    <>
      {errore && <div className="mk-errore">{errore}</div>}

      {/* 1. Le proposte in attesa ──────────────────────────────────────── */}
      {attesa.length > 0 && (
        <section className="del-blocco">
          <h2>Proposte in attesa <span className="tk-muted">{attesa.length}</span></h2>
          {attesa.map((i) => (
            <article key={i.id} className={`del-prop ${COLORE[i.tipo] ?? ""}`}>
              <div className="del-prop-testa">
                <span className="kb-tag">{i.tipo.toLowerCase()}</span>
                {i.tappe.length > 0 && <span className="tk-muted">tappe {i.tappe.join(", ")}</span>}
                <span className="tk-muted">{i.fonte}</span>
              </div>
              <p className="del-prop-cosa">{i.cosa}</p>
              {i.proposta && <pre className="kb-tpl-testo">{i.proposta}</pre>}
              {/* Un conflitto non si «applica»: si porta a chi decide. Il
                  bottone lo dice invece di far finta che sia uguale. */}
              {i.tipo === "CONFLITTO" && (
                <p className="del-prop-nota">
                  Contraddice quello che c&apos;è scritto. Va deciso da chi ha l&apos;autorità per
                  farlo, non risolto qui: applicarlo significa cambiare la regola per tutti.
                </p>
              )}
              <div className="kb-nuovo-azioni">
                <button className="tk-btn" type="button" disabled={busy === i.id}
                        onClick={() => post({ azione: "integrazione_decidi", id: i.id, stato: "applicata" }, i.id)}>
                  {i.tipo === "CONFLITTO" ? "deciso: si adotta" : "applicata"}
                </button>
                <button className="kb-link rosso" type="button" disabled={busy === i.id}
                        onClick={() => post({ azione: "integrazione_decidi", id: i.id, stato: "rifiutata" }, i.id)}>
                  scarta
                </button>
                {i.proposta && (
                  <button className="kb-link" type="button"
                          onClick={() => navigator.clipboard.writeText(i.proposta ?? "")}>
                    copia il testo
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {/* 2. Caricare una call ──────────────────────────────────────────── */}
      <section className="del-blocco">
        <h2>Carica una call</h2>
        {carica ? (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            const j = await post({
              azione: "trascrizione_crea", testo, titolo: f.titolo, quando: f.quando,
              studente_id: f.studente_id || null, coach_id: f.coach_id || null,
            }, "nuova");
            if (!j) return;
            setTesto(""); setCarica(false);
            // Si legge subito: caricare senza leggere lascia una trascrizione
            // in un cassetto, ed è esattamente il posto in cui il manuale
            // smette di aggiornarsi.
            await post({ azione: "leggi", id: j.id }, Number(j.id));
          }}>
            <div className="kb-nuovo-riga">
              <input className="kb-nuovo-nome" name="titolo" placeholder="Titolo — «Lara · call 4 · sito e copy»" autoFocus />
              <input name="quando" type="date" />
            </div>
            <div className="kb-nuovo-riga">
              <select name="studente_id" defaultValue="">
                <option value="">— studente —</option>
                {studenti.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
              <select name="coach_id" defaultValue="">
                <option value="">— coach —</option>
                {coach.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <textarea className="kb-edit-corpo" value={testo} onChange={(e) => setTesto(e.target.value)}
                      placeholder="Incolla qui la trascrizione per intero. Serve tutta: la tappa si riconosce da come è condotta la call, non dal titolo." />
            <p className="tk-muted">
              {testo.trim().split(/\s+/).filter(Boolean).length.toLocaleString("it-IT")} parole
              {testo.trim().length < 200 && " — troppo poche per dire qualcosa"}
            </p>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy !== null || testo.trim().length < 200}>
                {busy !== null ? "leggo…" : "carica e leggi"}
              </button>
              <button className="kb-link" type="button" onClick={() => setCarica(false)}>annulla</button>
            </div>
          </form>
        ) : (
          <button className="kb-nuovo-apri" type="button" onClick={() => setCarica(true)}>
            ＋ incolla una trascrizione
          </button>
        )}
      </section>

      {/* 3. Le trascrizioni ────────────────────────────────────────────── */}
      <section className="del-blocco">
        <h2>Call lette <span className="tk-muted">{trascrizioni.length}</span></h2>
        {trascrizioni.length === 0 ? (
          <p className="kb-vuoto">Nessuna trascrizione ancora.</p>
        ) : (
          <ul className="del-trs">
            {trascrizioni.map((t) => (
              <li key={t.id} className={aperta === t.id ? "on" : ""}>
                <button className="del-tr-testa" type="button" onClick={() => setAperta(aperta === t.id ? null : t.id)}>
                  <b>{t.titolo ?? `Trascrizione #${t.id}`}</b>
                  {t.lettura?.tappa && <span className="kb-tag redattore">tappa {t.lettura.tappa}</span>}
                  {t.lettura && t.lettura.sicurezza !== "alta" && (
                    <span className="kb-tag" title={t.lettura.perche}>riconoscimento {t.lettura.sicurezza}</span>
                  )}
                  <span className="tk-muted">{giorno(t.quando ?? t.letto_il)}</span>
                  <span className="kb-tag">{t.stato.replace("_", " ")}</span>
                </button>

                {aperta === t.id && (
                  <div className="del-tr-corpo">
                    {t.lettura ? (
                      <>
                        <p>{t.lettura.riassunto}</p>
                        {t.lettura.perche && <p className="tk-muted">Riconosciuta così: {t.lettura.perche}</p>}

                        {t.lettura.osservazioni.length > 0 && (
                          <div className="del-oss">
                            <b>Sulla conduzione</b>
                            <ul>{t.lettura.osservazioni.map((o, i) => <li key={i}>{o}</li>)}</ul>
                          </div>
                        )}

                        {t.lettura.argomenti.length > 0 && (
                          <div className="del-arg">
                            <b>Argomenti</b>
                            <ul>
                              {t.lettura.argomenti.map((a, i) => (
                                <li key={i}>
                                  <span>{a.tema}</span>
                                  {/* La distinzione che decide se una cosa
                                      diventa una lezione o resta una call. */}
                                  <span className={`kb-tag ${a.su_misura ? "" : "redattore"}`}>
                                    {a.su_misura ? "su misura" : "uguale per tutti"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <p className="tk-muted">letta con {t.lettura.modello}</p>
                      </>
                    ) : (
                      <button className="tk-btn" type="button" disabled={busy === t.id}
                              onClick={() => post({ azione: "leggi", id: t.id }, t.id)}>
                        {busy === t.id ? "leggo…" : "leggi"}
                      </button>
                    )}
                    {t.lettura && (
                      <button className="kb-link" type="button" disabled={busy === t.id}
                              onClick={() => post({ azione: "leggi", id: t.id }, t.id)}>
                        rileggi
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Il registro: da dove viene una regola, fra sei mesi. */}
      {decise.length > 0 && (
        <section className="del-blocco">
          <h2>Registro integrazioni</h2>
          <div className="del-tab">
            <table>
              <thead>
                <tr><th>data</th><th>fonte</th><th>tappe</th><th>tipo</th><th>cosa è cambiato</th><th>esito</th></tr>
              </thead>
              <tbody>
                {decise.map((i) => (
                  <tr key={i.id}>
                    <td>{giorno(i.deciso_il ?? i.creato_il)}</td>
                    <td>{i.fonte}</td>
                    <td>{i.tappe.join(", ") || "—"}</td>
                    <td>{i.tipo.toLowerCase()}</td>
                    <td>{i.cosa}</td>
                    <td>
                      <span className={`kb-tag ${i.stato === "applicata" ? "redattore" : ""}`}>{i.stato}</span>
                      {i.deciso_da && <span className="tk-muted"> {i.deciso_da}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
