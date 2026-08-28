"use client";

// La scheda di uno studente, dal lato del coach.
//
// Tre zone, e l'ordine è quello di come si usa davvero:
//
// 1. **cosa devo fare** — la prossima call, la sua procedura, i messaggi
//    pronti. È quello che si apre dieci minuti prima;
// 2. **carico la call che ho fatto** — link Fathom e trascrizione, e la
//    verifica parte da sola. Caricare senza verificare lascia il controllo
//    in un cassetto;
// 3. **com'è andato finora** — la storia, con la verifica di ogni call.
//
// I materiali del cliente (sito, store, cartella, gruppo) stanno di lato e
// sono modificabili qui: un coach nuovo che eredita questo studente deve
// trovarli, non chiederli.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProcedureTemplate from "@/components/ProcedureTemplate";
import ProcedureTesto from "@/components/ProcedureTesto";
import { blocchi } from "@/lib/kb-conti";

type Tappa = { id: number; codice: string; nome: string; tipo: string; criteri: string | null; durata_min: number | null; pagina_id: number | null };
type Verifica = {
  recap: string | null;
  task_cliente: { cosa: string; entro: string | null }[];
  impegni: { cosa: string; entro: string | null }[];
  coperti: { step: string; prova: string }[];
  saltati: { step: string; quanto: string; perche: string }[];
  chiusura: { voce: string; fatto: boolean }[];
  inPiu: string[];
  durata_stimata_min: number | null;
  parlato_coach_pct: number | null;
  nota: string;
  ordine: { esito: string; cosa: string; saltate: string[] };
};
type Call = {
  id: number; tappa: string | null; quando: string; stato: string;
  durata_min: number | null; fathom_url: string | null; verifica: Verifica | null; recap_inviato: boolean;
};
type S = {
  id: number; nome: string; stato: string; pacchetto: string; profilo: string;
  stadio: string | null; iniziato_il: string | null; scade_il: string | null;
  whatsapp: string | null; email: string | null; note: string | null;
  sito_url: string | null; store_url: string | null; drive_url: string | null;
  gruppo_url: string | null; skool_url: string | null;
  conti: { fatte: number; acquistate: number | null; rimaste: number | null; agliSgoccioli: boolean; finite: boolean };
  prossima: { tappa: { codice: string; nome: string; criteri?: string } | null; perche: string; mancanti: number };
  giorni: number | null;
  call: Call[];
  prossimaInCalendario: string | null;
};

const dataOra = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Il recap, con il bottone che serve: copiarlo. */
function Recap({ testo }: { testo: string }) {
  const [copiato, setCopiato] = useState(false);
  return (
    <div className="co-recap">
      <div className="co-recap-testa">
        <b>Recap da mandare nel gruppo</b>
        <button className="tk-btn" type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(testo);
            setCopiato(true);
            setTimeout(() => setCopiato(false), 2200);
          } catch { setCopiato(false); }
        }}>
          {copiato ? "✓ copiato" : "copia"}
        </button>
      </div>
      <pre className="kb-tpl-testo">{testo}</pre>
      <p className="tk-muted">
        Rileggilo prima di mandarlo: è compilato con quello che si sente nella trascrizione, e
        una cosa detta a metà lì dentro diventa un impegno.
      </p>
    </div>
  );
}

const LINK: [keyof S, string][] = [
  ["sito_url", "sito"], ["store_url", "store"], ["drive_url", "cartella"],
  ["gruppo_url", "gruppo WhatsApp"], ["skool_url", "Skool"],
];

export default function CoachStudente({ s, tappe, procedura, proceduraHref, spazio, template }: {
  s: S; tappe: Tappa[];
  procedura: { titolo: string; corpo: string } | null;
  proceduraHref: string | null;
  spazio: string;
  template: { id: number; nome: string; tipo: string; corpo: string; quando: string | null;
              modello: string | null; allega: string | null; atteso: string | null;
              usato: number; pagina_id: number | null }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const [carica, setCarica] = useState(false);
  const [trascrizione, setTrascrizione] = useState("");
  const [apri, setApri] = useState<number | null>(null);
  const [materiali, setMateriali] = useState(false);
  const [vedi, setVedi] = useState(false);

  const bl = useMemo(() => (procedura ? blocchi(procedura.corpo) : []), [procedura]);
  const suggerita = s.prossima.tappa ? tappe.find((t) => t.codice === s.prossima.tappa!.codice) : null;

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null); setEsito(null);
    try {
      const r = await fetch("/api/coach", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studente_id: s.id, ...payload }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return null; }
      router.refresh();
      return j as Record<string, unknown>;
    } catch (e) { setErrore((e as Error).message); return null; }
    finally { setBusy(false); }
  }

  return (
    <>
      <div className="co-back">
        <Link className="kb-back" href="/coach">← i miei studenti</Link>
        {/* Il fascicolo è una lettura diversa: questa pagina serve a FARE la
            call, quella a capire un cliente che non si conosce. */}
        <Link className="kb-link" href={`/coach/${s.id}/fascicolo`}>fascicolo completo →</Link>
      </div>

      <div className="co-testa">
        <div>
          <h1 className="tc-title">{s.nome}</h1>
          <p className="tc-sub">
            {s.pacchetto}
            {s.profilo === "servizio" && " · profilo servizio"}
            {s.iniziato_il && ` · dal ${giorno(s.iniziato_il)}`}
            {s.giorni != null && ` · ${s.giorni} giorni dentro`}
          </p>
        </div>
        <div className="co-conti">
          <span>
            <b className={s.conti.finite ? "del-male" : s.conti.agliSgoccioli ? "co-giallo" : ""}>
              {s.conti.rimaste === null ? "∞" : s.conti.rimaste}
            </b>
            {s.conti.rimaste === null ? "illimitate" : "rimaste"}
          </span>
          <span><b>{s.conti.fatte}</b>fatte{s.conti.acquistate != null && ` su ${s.conti.acquistate}`}</span>
        </div>
      </div>

      {/* Le consulenze in scadenza si dicono al coach PRIMA che finiscano:
          scoprirlo in call è una figura, e una vendita persa. */}
      {(s.conti.agliSgoccioli || s.conti.finite) && (
        <div className={`co-avviso ${s.conti.finite ? "rosso" : ""}`}>
          {s.conti.finite
            ? "Le consulenze comprate sono finite. Prima di fissarne un'altra parlane con chi gestisce il delivery."
            : `Restano ${s.conti.rimaste} consulenze. È il momento di dirglielo, non quando è a zero.`}
        </div>
      )}

      {s.profilo === "servizio" && (
        <div className="del-nota">
          Profilo <b>servizio</b>: le undici procedure valgono per il DTC su prodotto fisico. Qui si
          applicano i principi e le 12 Dimensioni, non la struttura del percorso.
        </div>
      )}

      {errore && <div className="mk-errore">{errore}</div>}
      {esito && <div className="kb-cred"><b>{esito}</b></div>}

      {/* ── 1. Cosa devo fare ─────────────────────────────────────────── */}
      <section className="del-blocco">
        <h2>La prossima call</h2>
        {s.prossima.tappa ? (
          <div className="co-prossima">
            <div className="co-prossima-testa">
              <b>({s.prossima.tappa.codice}) {s.prossima.tappa.nome}</b>
              <span className="tk-muted">{s.prossima.perche}</span>
              {suggerita?.durata_min && <span className="kb-tag">{suggerita.durata_min} min</span>}
              {s.prossima.mancanti > 0 && <span className="kb-tag">poi ne restano {s.prossima.mancanti}</span>}
            </div>
            {s.prossima.tappa.criteri && (
              <p className="del-criteri">{s.prossima.tappa.criteri}</p>
            )}

            {procedura ? (
              <>
                <div className="co-proc-azioni">
                  <button className="kb-link" type="button" onClick={() => setVedi((v) => !v)}>
                    {vedi ? "chiudi la procedura ▴" : "apri la procedura ▾"}
                  </button>
                  {proceduraHref && (
                    <Link className="kb-link" href={proceduraHref}>aprila per intero →</Link>
                  )}
                </div>
                {vedi && <div className="co-proc"><ProcedureTesto blocchi={bl} /></div>}
              </>
            ) : (
              <p className="tk-muted">
                Questa tappa non ha ancora una procedura scritta. Senza, la call si conduce a
                memoria e la verifica non ha un metro con cui confrontarla.
              </p>
            )}
          </div>
        ) : (
          <p className="kb-vuoto">Il percorso è completo.</p>
        )}

        {/* I messaggi pronti della tappa: recap, prompt da far incollare. */}
        {spazio && template.length > 0 && (
          <ProcedureTemplate spazio={spazio} paginaId={null} iniziali={template} puoScrivere={false} />
        )}

        <div className="co-fissa">
          {s.prossimaInCalendario ? (
            <span className="tk-muted">In calendario il {dataOra(s.prossimaInCalendario)}.</span>
          ) : (
            <form className="del-call-form" onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
              if (await post({ azione: "call_programma", quando: f.quando, tappa_id: suggerita?.id ?? null })) {
                setEsito("Call fissata.");
              }
            }}>
              <span className="tk-muted">Nessuna call fissata:</span>
              <input name="quando" type="datetime-local" required />
              <button className="tk-btn" type="submit" disabled={busy}>fissa</button>
            </form>
          )}
        </div>
      </section>

      {/* ── 2. Carico la call che ho fatto ───────────────────────────── */}
      <section className="del-blocco">
        <h2>Ho fatto una call</h2>
        {carica ? (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            const j = await post({
              azione: "call_carica", quando: f.quando, tappa_id: f.tappa_id || null,
              durata_min: f.durata_min || null, fathom_url: f.fathom_url,
              titolo: `${s.nome} · ${f.quando?.slice(0, 10)}`,
              recap_inviato: f.recap === "on", note: f.note, trascrizione,
            });
            if (!j) return;
            setCarica(false); setTrascrizione("");
            setEsito(j.verificata
              ? "Call caricata e verificata: guarda l'esito qui sotto."
              : String(j.nota ?? "Call caricata."));
          }}>
            <div className="kb-nuovo-riga">
              <input name="quando" type="datetime-local" required autoFocus
                     defaultValue={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} />
              <select name="tappa_id" defaultValue={suggerita?.id ?? ""}>
                <option value="">— che call era —</option>
                {tappe.map((t) => (
                  <option key={t.id} value={t.id}>({t.codice}) {t.nome}</option>
                ))}
              </select>
              <input name="durata_min" type="number" placeholder="min" style={{ width: 80 }} />
            </div>
            <input name="fathom_url" placeholder="Link Fathom della registrazione" />
            {/* La trascrizione è ciò che rende verificabile la call. Senza,
                resta una riga che dice «fatta» e nient'altro. */}
            <textarea className="kb-edit-corpo" style={{ minHeight: 180 }} value={trascrizione}
                      onChange={(e) => setTrascrizione(e.target.value)}
                      placeholder="Incolla qui la trascrizione di Fathom. Serve tutta: è quello che permette di verificare che la call abbia fatto il suo lavoro." />
            <p className="tk-muted">
              {trascrizione.trim().split(/\s+/).filter(Boolean).length.toLocaleString("it-IT")} parole
              {trascrizione.trim().length > 0 && trascrizione.trim().length < 200 && " — troppo poche per verificare"}
            </p>
            <input name="note" placeholder="Una riga tua: com'è andata, cosa hai deciso (facoltativo)" />
            <label className="kb-pub"><input type="checkbox" name="recap" /> recap mandato nel gruppo</label>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>
                {busy ? "carico e verifico…" : "carica la call"}
              </button>
              <button className="kb-link" type="button" onClick={() => setCarica(false)}>annulla</button>
            </div>
          </form>
        ) : (
          <button className="kb-nuovo-apri" type="button" onClick={() => setCarica(true)}>
            ＋ carica link Fathom e trascrizione
          </button>
        )}
      </section>

      {/* ── 3. Com'è andata finora ───────────────────────────────────── */}
      <section className="del-blocco">
        <h2>Le call fatte <span className="tk-muted">{s.call.length}</span></h2>
        {s.call.length === 0 ? (
          <p className="kb-vuoto">Nessuna call ancora.</p>
        ) : (
          <ul className="co-call">
            {s.call.map((c) => {
              const v = c.verifica;
              const gravi = v?.saltati.filter((x) => x.quanto === "grave").length ?? 0;
              return (
                <li key={c.id} className={apri === c.id ? "on" : ""}>
                  <button className="co-call-testa" type="button" onClick={() => setApri(apri === c.id ? null : c.id)}>
                    <span className="co-call-q">{dataOra(c.quando)}</span>
                    <b>{c.tappa ? `(${c.tappa})` : "senza tappa"}</b>
                    <span className={`kb-tag ${c.stato === "fatta" ? "redattore" : ""}`}>{c.stato}</span>
                    {v && (
                      <span className={`kb-tag ${gravi > 0 ? "co-tag-male" : "redattore"}`}>
                        {gravi > 0 ? `${gravi} da recuperare` : "in linea"}
                      </span>
                    )}
                    {v?.ordine.esito !== "in ordine" && v && <span className="kb-tag co-tag-male">{v.ordine.esito}</span>}
                    {!v && c.stato === "fatta" && <span className="kb-tag">non verificata</span>}
                    <span className="kb-tpl-frec">{apri === c.id ? "▴" : "▾"}</span>
                  </button>

                  {apri === c.id && (
                    <div className="co-call-corpo">
                      {c.fathom_url && (
                        <a className="day-link" href={c.fathom_url} target="_blank" rel="noreferrer">
                          apri la registrazione ↗
                        </a>
                      )}

                      {v ? (
                        <>
                          <p>{v.nota}</p>

                          {/* Il recap è il gesto che chiude la call: la
                              procedura dice entro trenta minuti, e scriverlo
                              da zero è il motivo per cui a volte non parte.
                              Qui esce già compilato con quello che è successo
                              — si rilegge e si manda. */}
                          {v.recap && <Recap testo={v.recap} />}

                          {v.task_cliente.length > 0 && (
                            <div className="co-task-cli">
                              <b>Task assegnati al cliente</b>
                              <ul>
                                {v.task_cliente.map((t, i) => (
                                  <li key={i}>{t.cosa}{t.entro && <span className="tk-muted"> · entro {t.entro}</span>}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {v.impegni.length > 0 && (
                            <div className="co-inpiu">
                              <b>Quello che hai promesso tu</b>
                              <ul>
                                {v.impegni.map((t, i) => (
                                  <li key={i}>{t.cosa}{t.entro && <span className="tk-muted"> · entro {t.entro}</span>}</li>
                                ))}
                              </ul>
                              <p className="tk-muted">
                                Sono già nelle tue cose da fare: è la specie che si dimentica, e che
                                il cliente ricorda.
                              </p>
                            </div>
                          )}

                          {/* L'ordine lo decide il codice, non il modello: è
                              un confronto fra indici. */}
                          {v.ordine.esito !== "in ordine" && (
                            <div className="co-ordine">
                              <b>Ordine del percorso</b>
                              <span>{v.ordine.cosa}</span>
                            </div>
                          )}

                          {v.saltati.length > 0 && (
                            <div className="co-saltati">
                              <b>Non trovato nella trascrizione</b>
                              <ul>
                                {v.saltati.map((x, i) => (
                                  <li key={i} className={x.quanto}>
                                    <span>{x.step}</span>
                                    <span className="tk-muted">{x.perche}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {v.chiusura.length > 0 && (
                            <div className="co-chiusura">
                              <b>Chiusura</b>
                              <ul>
                                {v.chiusura.map((x, i) => (
                                  <li key={i} className={x.fatto ? "si" : "no"}>
                                    <span className="kb-box">{x.fatto ? "✓" : ""}</span>{x.voce}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {v.inPiu.length > 0 && (
                            <div className="co-inpiu">
                              <b>Fatto in più</b>
                              <ul>{v.inPiu.map((x, i) => <li key={i}>{x}</li>)}</ul>
                            </div>
                          )}

                          {(v.durata_stimata_min || v.parlato_coach_pct) && (
                            <p className="tk-muted">
                              {v.durata_stimata_min && `circa ${v.durata_stimata_min} minuti`}
                              {v.durata_stimata_min && v.parlato_coach_pct && " · "}
                              {v.parlato_coach_pct && `hai parlato per il ${v.parlato_coach_pct}% (il riferimento è 20-25 min su 60)`}
                            </p>
                          )}

                          {v.coperti.length > 0 && (
                            <details className="co-coperti">
                              <summary>{v.coperti.length} step coperti</summary>
                              <ul>
                                {v.coperti.map((x, i) => (
                                  <li key={i}><b>{x.step}</b><span>«{x.prova}»</span></li>
                                ))}
                              </ul>
                            </details>
                          )}

                          <button className="kb-link" type="button" disabled={busy}
                                  onClick={() => post({ azione: "verifica", call_id: c.id })}>
                            riverifica
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="tk-muted">
                            Non verificata: serve la trascrizione. Senza, di questa call resta solo
                            che è stata fatta.
                          </p>
                          <button className="kb-link" type="button" disabled={busy}
                                  onClick={() => post({ azione: "verifica", call_id: c.id })}>
                            verifica ora
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ── La roba del cliente ──────────────────────────────────────── */}
      <section className="del-blocco">
        <h2>
          Il materiale del cliente
          <span className="tk-muted">chi eredita questo studente deve trovarlo, non chiederlo</span>
        </h2>

        {materiali ? (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            if (await post({ azione: "materiali", ...f })) { setMateriali(false); setEsito("Materiale aggiornato."); }
          }}>
            <div className="del-sim-campi">
              {LINK.map(([k, l]) => (
                <label key={k}><span>{l}</span><input name={k} defaultValue={(s[k] as string) ?? ""} /></label>
              ))}
            </div>
            <input name="note" defaultValue={s.note ?? ""} placeholder="Note su questo studente" />
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>salva</button>
              <button className="kb-link" type="button" onClick={() => setMateriali(false)}>annulla</button>
            </div>
          </form>
        ) : (
          <div className="co-materiali">
            {LINK.filter(([k]) => s[k]).map(([k, l]) => (
              <a key={k} className="co-mat" href={s[k] as string} target="_blank" rel="noreferrer">{l} ↗</a>
            ))}
            {s.whatsapp && <span className="co-mat statico">{s.whatsapp}</span>}
            {s.email && <span className="co-mat statico">{s.email}</span>}
            {s.note && <p className="co-note">{s.note}</p>}
            <button className="kb-link" type="button" onClick={() => setMateriali(true)}>
              {LINK.some(([k]) => s[k]) ? "modifica" : "aggiungi sito, store, cartella, gruppo"}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
