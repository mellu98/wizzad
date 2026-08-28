"use client";

// Il fascicolo di un cliente.
//
// Risponde a una domanda sola: **domani questo cliente lo segue un altro
// coach — cosa deve sapere?**
//
// L'ordine della pagina è quello: prima il passaggio di consegne, che si
// copia; poi cosa non torna; poi la storia call per call, che è la prova di
// quello che c'è scritto sopra. I materiali e le note stanno in fondo — si
// leggono quando servono, non per capire dove sta.

import { useState } from "react";
import Link from "next/link";
import type { Fascicolo as Dati } from "@/lib/delivery-fascicolo";

const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";
const oraGiorno = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const FONTE: Record<string, string> = { promessa: "✋", capo: "◆", sistema: "⚑" };

export default function Fascicolo({ d, base }: { d: Dati; base: string }) {
  const [copiato, setCopiato] = useState(false);
  const [apri, setApri] = useState<number | null>(null);
  const s = d.studente;

  const senzaTrascrizione = d.call.filter((c) => c.stato === "fatta" && !c.trascrizione).length;

  return (
    <div className="fa">
      <div className="fa-testa">
        <div>
          <h1 className="tc-title">{s.nome}</h1>
          <p className="tc-sub">
            {s.pacchetto_nome}
            {s.percorso && <> · percorso {s.percorso}</>}
            {s.coach && <> · segue {s.coach}</>}
            {s.stato !== "attivo" && <> · <b className="del-male">{s.stato}</b></>}
          </p>
        </div>
        <div className="fa-numeri">
          <span><b>{d.call.filter((c) => c.stato === "fatta").length}</b>call fatte</span>
          <span>
            <b className={d.conti.finite ? "del-male" : d.conti.agliSgoccioli ? "co-giallo" : ""}>
              {d.conti.rimaste === null ? "∞" : d.conti.rimaste}
            </b>
            {d.conti.rimaste === null ? "illimitate" : "rimaste"}
          </span>
          <span><b>{d.giorni ?? "—"}</b>giorni dentro</span>
        </div>
      </div>

      {/* Dove sta, in una riga. È la prima cosa che si guarda e l'unica che
          serve sapere prima di una call. */}
      <div className="fa-dove">
        <span className="fa-dove-t">
          {d.prossima.tappa
            ? <>Tocca la <b>({d.prossima.tappa.codice}) {d.prossima.tappa.nome}</b></>
            : d.call.length ? <b className="del-bene">Percorso completo</b> : <b>Non è ancora partito</b>}
        </span>
        <span className="tk-muted">{d.prossima.perche}</span>
        <span className={d.prossimaInCalendario ? "" : "del-male"}>
          {d.prossimaInCalendario
            ? `in calendario il ${giorno(d.prossimaInCalendario)}`
            : "nessuna call in calendario"}
        </span>
      </div>

      {/* Il passaggio di consegne: si copia e si manda. Un fascicolo che si
          può solo guardare non serve a passare un cliente a un altro. */}
      <section className="fa-cons">
        <div className="fa-cons-testa">
          <h2>Passaggio di consegne</h2>
          <button className="tk-btn" type="button" onClick={() => {
            navigator.clipboard.writeText(d.consegne).then(() => {
              setCopiato(true);
              setTimeout(() => setCopiato(false), 2200);
            }, () => setCopiato(false));
          }}>
            {copiato ? "copiato ✓" : "copia tutto"}
          </button>
        </div>
        <pre>{d.consegne}</pre>
      </section>

      {/* Cosa non torna. Prima della storia, perché la storia si legge per
          capire questi. */}
      {(d.buchi.length > 0 || senzaTrascrizione > 0 || !d.prossimaInCalendario) && (
        <section className="fa-male">
          <h2>Cosa non torna</h2>
          <ul>
            {!d.prossimaInCalendario && s.stato === "attivo" && (
              <li><b>Nessuna call in calendario.</b> È così che i percorsi si allungano di una settimana alla volta.</li>
            )}
            {senzaTrascrizione > 0 && (
              <li>
                <b>{senzaTrascrizione} {senzaTrascrizione === 1 ? "call fatta senza trascrizione" : "call fatte senza trascrizione"}.</b>{" "}
                Senza, la verifica non parte e il recap non esiste.
              </li>
            )}
            {d.buchi.map((b, i) => (
              <li key={i}>
                {b.tipo === "tappa"
                  ? <>
                      <b>Fra la ({b.fra[0]}) e la ({b.fra[1]}) mancano {b.saltate.map((x) => `(${x})`).join(" ")}.</b>{" "}
                      O sono state fatte e non registrate — e allora il conto delle call è sbagliato — o sono state saltate.
                    </>
                  : <>
                      <b>{b.giorni} giorni fra due call, di solito {b.solito}.</b>{" "}
                      Un buco così di solito è un blocco che nessuno ha detto.
                    </>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Cosa gli è stato promesso: è la cosa che un coach nuovo non può
          ricostruire da nessuna parte. */}
      {d.aperte.length > 0 && (
        <section className="del-blocco">
          <h2>Gli è stato promesso <span className="tk-muted">{d.aperte.length}</span></h2>
          <ul className="fa-imp">
            {d.aperte.map((a) => (
              <li key={a.id}>
                <span title={a.fonte}>{FONTE[a.fonte] ?? "◆"}</span>
                <b>{a.titolo}</b>
                {a.dettaglio && <span className="tk-muted">{a.dettaglio}</span>}
                {a.scadenza && <span className="fa-quando">entro {giorno(a.scadenza)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* La storia. Dalla più recente: aprendo un fascicolo si cerca l'ultima
          cosa successa, non la prima. */}
      <section className="del-blocco">
        <h2>Le call <span className="tk-muted">{d.call.length}</span></h2>
        {d.call.length === 0 ? (
          <p className="pt-vuoto">Nessuna call registrata. Il percorso comincia quando ne viene fissata una.</p>
        ) : (
          <ul className="fa-call">
            {d.call.map((c) => (
              <li key={c.id} className={c.stato}>
                <button className="fa-call-r" type="button" onClick={() => setApri(apri === c.id ? null : c.id)}>
                  <span className="fa-call-q">{oraGiorno(c.quando)}</span>
                  <span className="fa-call-t">
                    {c.tappa ? `(${c.tappa}) ${c.tappa_nome ?? ""}` : c.tipo === "consulenza" ? "senza tappa" : c.tipo}
                  </span>
                  <span className={`fa-call-s ${c.stato}`}>{c.stato}</span>
                  {c.stato === "fatta" && (
                    <span className={c.trascrizione ? "fa-ok" : "fa-ko"}>
                      {c.trascrizione ? "trascrizione ✓" : "trascrizione mancante"}
                    </span>
                  )}
                  {c.recap_inviato && <span className="fa-ok">recap ✓</span>}
                </button>

                {apri === c.id && (
                  <div className="fa-call-d">
                    {(c.fathom_url || c.registrazione) && (
                      <p>
                        <a href={c.fathom_url ?? c.registrazione ?? "#"} target="_blank" rel="noreferrer">
                          guarda la registrazione ↗
                        </a>
                        {c.durata_min != null && <span className="tk-muted"> · {c.durata_min} minuti</span>}
                      </p>
                    )}
                    {c.note && <p className="fa-note">{c.note}</p>}
                    {c.verifica ? (
                      <p className="tk-muted">
                        Verificata: {(c.verifica.coperti?.length ?? 0)} punti coperti,{" "}
                        {(c.verifica.mancanti?.length ?? 0)} mancanti.
                      </p>
                    ) : c.stato === "fatta" && (
                      <p className="tk-muted">Non verificata: manca la trascrizione, o non è ancora stata letta.</p>
                    )}
                    {!c.fathom_url && !c.registrazione && !c.note && !c.verifica && (
                      <p className="tk-muted">Di questa call non è rimasto niente oltre alla data.</p>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="fa-piede">
        <section>
          <h3>Materiali</h3>
          {[["sito", s.sito_url], ["store", s.store_url], ["cartella", s.drive_url],
            ["gruppo", s.gruppo_url], ["Skool", s.skool_url]].some(([, u]) => u) ? (
            <ul className="fa-link">
              {([["sito", s.sito_url], ["store", s.store_url], ["cartella", s.drive_url],
                 ["gruppo", s.gruppo_url], ["Skool", s.skool_url]] as [string, string | null][])
                .filter(([, u]) => !!u)
                .map(([cosa, url]) => (
                  <li key={cosa}><span>{cosa}</span><a href={url!} target="_blank" rel="noreferrer">{url}</a></li>
                ))}
            </ul>
          ) : (
            <p className="tk-muted">Nessun link salvato: vanno chiesti a lui.</p>
          )}
          {(s.email || s.whatsapp) && (
            <p className="tk-muted">{[s.email, s.whatsapp].filter(Boolean).join(" · ")}</p>
          )}
        </section>

        <section>
          <h3>Chi l&apos;ha seguito</h3>
          {d.passaggi.length ? (
            <ul className="fa-link">
              {d.passaggi.map((p, i) => (
                <li key={i}><span>{p.coach}</span><span className="tk-muted">dal {giorno(p.dal)} · {p.stato}</span></li>
              ))}
            </ul>
          ) : (
            <p className="tk-muted">Nessuna assegnazione registrata.</p>
          )}
          {s.note && <><h3>Note</h3><p className="fa-note">{s.note}</p></>}
        </section>
      </div>

      <p className="fa-vai"><Link className="kb-link" href={base}>← torna indietro</Link></p>
    </div>
  );
}
