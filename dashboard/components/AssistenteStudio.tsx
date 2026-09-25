"use client";

// La chat dello Studio: una conversazione che agisce, chiede e porta dove si
// lavora.
//
// Tre cose oltre al testo, e tutte vengono dal server già validate
// (`lib/studio/assistente-conti.ts`):
//   - le AZIONI fatte (tool, esito): la differenza fra «ho creato l'avatar» e
//     il record che lo prova;
//   - la DOMANDA con le opzioni: quando manca un'informazione che decide il
//     risultato, l'assistente chiede invece di indovinare, e si risponde con
//     un clic;
//   - i BOTTONI: la pagina dove guardare o agire, scelta da un catalogo.
//
// A sinistra, un bottone per ogni funzione: chi non sa da dove partire non
// deve scrivere niente. La storia resta nel browser (una comodità: senza, la
// chat riparte vuota) e la spesa nel registro.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { leggiJson } from "@/lib/leggi-json";
import TestoRicco from "@/components/TestoRicco";
import { FUNZIONI, testoPerStoria, type Bottone, type Domanda } from "@/lib/studio/assistente-conti";

type Azione = { tool: string; input: Record<string, unknown>; esito: string; ok: boolean };
type Msg = { role: "user" | "assistant"; testo: string; azioni?: Azione[]; errore?: boolean; domanda?: Domanda | null; bottoni?: Bottone[]; riprovabile?: boolean };

// «Failed to fetch» è la frase del browser, non una spiegazione: vuol dire
// che la risposta non è mai arrivata (connessione caduta, richiesta tagliata
// dalla piattaforma). Si dice cosa è successo e cosa fare.
function erroreDiRete(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return /failed to fetch|networkerror|load failed|network/i.test(m)
    ? "La risposta non è arrivata: la connessione si è interrotta o il lavoro è durato troppo. Quello che era già stato fatto resta salvato — premi «Riprova»."
    : m;
}
type Strumento = { nome: string; descrizione: string; scrittura: boolean; modulo: string | null; attivo: boolean };

const CHIAVE = "jarvis:assistente";
const leggiStoria = (): Msg[] => {
  try { const v = localStorage.getItem(CHIAVE); return v ? (JSON.parse(v) as Msg[]).slice(-40) : []; } catch { return []; }
};
const scriviStoria = (m: Msg[]) => { try { localStorage.setItem(CHIAVE, JSON.stringify(m.slice(-40))); } catch { /* comodità */ } };

// Il nome di un tool detto come lo direbbe una persona.
const NOMI_AZIONE: Record<string, string> = {
  studio_stato: "Letto lo stato delle ads", studio_progetto_crea: "Creata l'ad", studio_storyboard_scrivi: "Scritto lo storyboard",
  studio_genera_immagine: "Avviato un frame", studio_genera_video: "Avviata una clip", studio_genera_voce: "Generata una voce",
  studio_avatar_crea: "Creato un avatar", studio_avatar_lista: "Letti gli avatar", bibbia_leggi: "Letta la Bibbia",
  bibbia_scrivi: "Scritto nella Bibbia", budget_ai: "Letto il budget", studio_modelli: "Letti i motori",
  studio_modello_imposta: "Cambiato il motore", studio_voci_lista: "Lette le voci", studio_genera_libera: "Generata un'immagine",
  studio_libreria: "Letta la libreria", libreria_cerca: "Cercato nel girato", libreria_scheda: "Schedate delle clip",
};

export default function AssistenteStudio() {
  const [messaggi, setMessaggi] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [strumenti, setStrumenti] = useState<Strumento[]>([]);
  const fondo = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMessaggi(leggiStoria());
    void (async () => {
      try {
        const r = await leggiJson(await fetch("/api/studio/assistente"));
        if (r.ok) setStrumenti(r.strumenti ?? []);
      } catch { /* la lista è una comodità: senza, la chat funziona lo stesso */ }
    })();
  }, []);
  useEffect(() => { fondo.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messaggi, busy]);

  function aggiorna(m: Msg[]) { setMessaggi(m); scriviStoria(m); }

  async function manda(t?: string, ripeti = false) {
    const msg = (t ?? testo).trim();
    if (!msg || busy) return;
    // «Riprova» rimanda l'ultimo messaggio senza scriverlo due volte: si
    // toglie la bolla d'errore e si riparte dalla stessa storia.
    const base = ripeti ? messaggi.slice(0, -1) : messaggi;
    const storia = ripeti ? base : [...base, { role: "user" as const, testo: msg }];
    aggiorna(storia); setTesto(""); setBusy(true);
    try {
      const r = await leggiJson(await fetch("/api/studio/assistente", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messaggi: storia.filter((m) => !m.errore).map((m) => ({ role: m.role, content: m.role === "assistant" ? testoPerStoria(m.testo, m.domanda ?? null) : m.testo })) }),
      }));
      const risposta: Msg = r.ok
        ? { role: "assistant", testo: r.risposta ?? "", azioni: r.azioni, domanda: r.domanda ?? null, bottoni: r.bottoni ?? [] }
        : { role: "assistant", testo: erroreDiRete(r.error ?? "Errore"), azioni: r.azioni, errore: true, riprovabile: true };
      aggiorna([...storia, risposta]);
    } catch (e) {
      aggiorna([...storia, { role: "assistant", testo: erroreDiRete(e), errore: true, riprovabile: true }]);
    } finally { setBusy(false); }
  }

  const ultimo = messaggi[messaggi.length - 1];
  const domandaAperta = !busy && ultimo?.role === "assistant" ? ultimo.domanda : null;

  return (
    <div className="ast">
      <aside className="ast-lato" aria-label="Funzioni dell'assistente">
        <b className="ast-lato-tit">Cosa facciamo?</b>
        <div className="ast-funzioni">
          {FUNZIONI.map((f) => (
            <button key={f.id} type="button" className="ast-funz" disabled={busy} onClick={() => void manda(f.messaggio)}>
              <span className="ast-funz-ic" aria-hidden="true">{f.icona}</span>
              <span><b>{f.titolo}</b><small>{f.descrizione}</small></span>
            </button>
          ))}
        </div>
        {strumenti.length > 0 && (
          <details className="ast-tecnici">
            <summary>Gli strumenti che usa ({strumenti.length})</summary>
            <ul>
              {strumenti.map((s) => <li key={s.nome} title={s.descrizione}><code>{s.nome}</code>{s.scrittura ? <em> · scrive</em> : null}</li>)}
            </ul>
          </details>
        )}
        {messaggi.length > 0 && (
          <button type="button" className="btn ghost ast-nuova" disabled={busy} onClick={() => aggiorna([])}>Nuova conversazione</button>
        )}
      </aside>

      <section className="ast-chat">
        {messaggi.length === 0 && (
          <div className="ast-vuoto">
            <b>Scegli una funzione, o scrivi cosa vuoi fare.</b>
            <p>Se manca qualcosa ti faccio una domanda alla volta, con le risposte già pronte da cliccare. Ogni azione ha il suo esito vero, e alla fine c&apos;è il bottone per aprire quello che ho fatto.</p>
          </div>
        )}
        <div className="ast-msgs" aria-live="polite">
          {messaggi.map((m, i) => (
            <div key={i} className={`ast-msg ${m.role} ${m.errore ? "err" : ""}`}>
              {m.testo && <div className="ast-testo">{m.role === "assistant" && !m.errore ? <TestoRicco testo={m.testo} /> : m.testo}</div>}
              {m.errore && m.riprovabile && m === ultimo && (
                <div className="ast-bottoni">
                  <button type="button" className="btn primary" disabled={busy}
                    onClick={() => { const u = [...messaggi].reverse().find((x) => x.role === "user"); if (u) void manda(u.testo, true); }}>
                    Riprova
                  </button>
                </div>
              )}
              {m.domanda && (
                <div className="ast-domanda">
                  <b>{m.domanda.domanda}</b>
                  {m.domanda.opzioni.length > 0 && (
                    <div className="ast-opzioni">
                      {m.domanda.opzioni.map((o) => (
                        <button key={o} type="button" className="btn" disabled={busy || m !== ultimo} onClick={() => void manda(o)}>{o}</button>
                      ))}
                    </div>
                  )}
                  {m === ultimo && m.domanda.libera && <span className="ast-nota">…oppure scrivi la tua risposta qui sotto.</span>}
                </div>
              )}
              {m.bottoni && m.bottoni.length > 0 && (
                <div className="ast-bottoni">
                  {m.bottoni.map((b, k) => <Link key={b.href} href={b.href} className={`btn ${k === 0 ? "primary" : ""}`}>{b.etichetta} →</Link>)}
                </div>
              )}
              {m.azioni && m.azioni.length > 0 && (
                <details className="ast-azioni" open={m.azioni.some((a) => !a.ok)}>
                  <summary>
                    {m.azioni.map((a) => NOMI_AZIONE[a.tool] ?? a.tool).filter((v, k, arr) => arr.indexOf(v) === k).slice(0, 3).join(" · ")}
                    {" — "}{m.azioni.filter((a) => a.ok).length}/{m.azioni.length} riuscite
                  </summary>
                  {m.azioni.map((a, k) => (
                    <div key={k} className={`ast-azione ${a.ok ? "ok" : "ko"}`}>
                      <code>{a.tool}</code>
                      <span className="ast-input">{JSON.stringify(a.input).slice(0, 160)}</span>
                      <div className="ast-esito">{a.esito}</div>
                    </div>
                  ))}
                </details>
              )}
            </div>
          ))}
          {busy && <div className="ast-msg assistant attesa">Sto lavorando… (leggo, poi agisco: può volerci un minuto)</div>}
          <div ref={fondo} />
        </div>
        <form className="ast-form" onSubmit={(e) => { e.preventDefault(); void manda(); }}>
          <textarea ref={campo} rows={2} value={testo} onChange={(e) => setTesto(e.target.value)}
            aria-label="Messaggio all'assistente"
            placeholder={domandaAperta ? "Scrivi la tua risposta…" : "Es. «fammi un'ad sull'angolo del dentista, statica»"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void manda(); } }} />
          <button className="btn primary" type="submit" disabled={busy || !testo.trim()}>Manda</button>
        </form>
      </section>
    </div>
  );
}
