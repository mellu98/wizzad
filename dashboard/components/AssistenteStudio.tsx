"use client";

// La chat dello Studio: una conversazione che agisce.
//
// Ogni risposta porta l'elenco delle AZIONI fatte (tool, esito): è la
// differenza fra un assistente che dice «ho creato l'avatar» e uno che
// mostra il record. La storia la tiene il browser, la spesa il registro.

import { useEffect, useRef, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";

type Azione = { tool: string; input: Record<string, unknown>; esito: string; ok: boolean };
type Msg = { role: "user" | "assistant"; testo: string; azioni?: Azione[]; errore?: boolean };
type Strumento = { nome: string; descrizione: string; scrittura: boolean; modulo: string | null; attivo: boolean };

const SUGGERIMENTI = [
  "A che punto sono con le mie ads? Cosa manca per finirne una?",
  "Crea un avatar «Anna, 38 anni, dottoressa» e generane il ritratto",
  "Quali motori video ho a disposizione e quanto costano?",
  "Scrivi lo storyboard di un'ad UGC da 5 scene sul problema principale del brand",
  "Quanto budget AI mi resta oggi?",
];

export default function AssistenteStudio() {
  const [messaggi, setMessaggi] = useState<Msg[]>([]);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [strumenti, setStrumenti] = useState<Strumento[]>([]);
  const fondo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      try {
        const r = await leggiJson(await fetch("/api/studio/assistente"));
        if (r.ok) setStrumenti(r.strumenti ?? []);
      } catch { /* la lista è una comodità: senza, la chat funziona lo stesso */ }
    })();
  }, []);
  useEffect(() => { fondo.current?.scrollIntoView({ behavior: "smooth" }); }, [messaggi, busy]);

  async function manda(t?: string) {
    const msg = (t ?? testo).trim();
    if (!msg || busy) return;
    const storia = [...messaggi, { role: "user" as const, testo: msg }];
    setMessaggi(storia); setTesto(""); setBusy(true);
    try {
      const r = await leggiJson(await fetch("/api/studio/assistente", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messaggi: storia.map((m) => ({ role: m.role, content: m.testo })) }),
      }));
      if (!r.ok) setMessaggi((c) => [...c, { role: "assistant", testo: r.error ?? "Errore", azioni: r.azioni, errore: true }]);
      else setMessaggi((c) => [...c, { role: "assistant", testo: r.risposta, azioni: r.azioni }]);
    } catch (e) {
      setMessaggi((c) => [...c, { role: "assistant", testo: e instanceof Error ? e.message : String(e), errore: true }]);
    } finally { setBusy(false); }
  }

  const attivi = strumenti.filter((s) => s.attivo);
  const spenti = strumenti.filter((s) => !s.attivo);

  return (
    <div className="ast">
      <aside className="ast-lato">
        <b>Cosa sa fare qui</b>
        <ul>
          {attivi.map((s) => <li key={s.nome} title={s.descrizione}><code>{s.nome}</code>{s.scrittura ? <em> · scrive</em> : null}</li>)}
        </ul>
        {spenti.length > 0 && (
          <>
            <b className="ast-spenti">Non nel tuo piano</b>
            <ul className="ast-spenti-lista">
              {spenti.map((s) => <li key={s.nome} title={s.descrizione}><code>{s.nome}</code><em> · modulo {s.modulo}</em></li>)}
            </ul>
            <p className="pgd-nota">Si sbloccano con un piano che include quel modulo: <a href="/impostazioni">Impostazioni → piano</a>.</p>
          </>
        )}
      </aside>

      <section className="ast-chat">
        {messaggi.length === 0 && (
          <div className="ast-vuoto">
            <p>Chiedi una cosa da fare, non da spiegare. L&apos;assistente usa gli stessi strumenti del tuo Claude via MCP, dentro il tuo brand, e ti mostra ogni azione con il suo esito.</p>
            <div className="ast-sugg">
              {SUGGERIMENTI.map((s) => <button key={s} type="button" className="btn ghost" onClick={() => void manda(s)}>{s}</button>)}
            </div>
          </div>
        )}
        <div className="ast-msgs">
          {messaggi.map((m, i) => (
            <div key={i} className={`ast-msg ${m.role} ${m.errore ? "err" : ""}`}>
              <div className="ast-testo">{m.testo}</div>
              {m.azioni && m.azioni.length > 0 && (
                <details className="ast-azioni" open={m.azioni.some((a) => !a.ok)}>
                  <summary>{m.azioni.length} {m.azioni.length === 1 ? "azione" : "azioni"} · {m.azioni.filter((a) => a.ok).length} ok</summary>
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
          {busy && <div className="ast-msg assistant attesa">Sto lavorando…</div>}
          <div ref={fondo} />
        </div>
        <form className="ast-form" onSubmit={(e) => { e.preventDefault(); void manda(); }}>
          <textarea rows={2} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Es. «crea un progetto podcast su Anna e scrivi 6 scene»"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void manda(); } }} />
          <button className="btn primary" type="submit" disabled={busy || !testo.trim()}>Manda</button>
        </form>
      </section>
    </div>
  );
}
