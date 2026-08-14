"use client";

// Il programma inviti, dal lato di chi invita.
//
// La ruota qui è solo l'animazione: il premio l'ha già deciso il server e
// arriva nella risposta. Il disco si ferma sullo spicchio giusto perché
// sappiamo dove deve fermarsi, non perché stia estraendo qualcosa — una ruota
// che estrae nel browser si vince aprendo la console.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { percento } from "@/lib/ruota";

type Premio = { id: number; nome: string; descrizione: string | null; colore: string | null; p: number; fuori: string | null };
type Invito = { id: number; chi: string; stato: string; quando: string };
type Mio = { id: number; nome: string; tipo: string; stato: string; quando: string };

const giorno = (v: string) => new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

export default function Invita({
  codice, inviti, ticket, premi, miei,
}: { codice: string | null; inviti: Invito[]; ticket: number; premi: Premio[]; miei: Mio[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [copiato, setCopiato] = useState(false);
  const [gira, setGira] = useState(false);
  const [vinto, setVinto] = useState<{ nome: string; descrizione: string | null; tipo: string } | null>(null);

  const link = codice && typeof window !== "undefined"
    ? `${window.location.origin}/?ref=${codice}`
    : codice ? `/?ref=${codice}` : null;

  const inCorsa = premi.filter((p) => !p.fuori);
  const convertiti = inviti.filter((i) => i.stato === "convertito").length;

  async function creaCodice() {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/invito", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "codice" }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Codice non creato"); return; }
      router.refresh();
    } finally { setBusy(false); }
  }

  async function giraLaRuota() {
    setBusy(true); setErrore(null); setVinto(null); setGira(true);
    try {
      const r = await fetch("/api/ruota", { method: "POST" });
      const j = await r.json();
      // L'animazione dura comunque il suo tempo: un premio che compare prima
      // che il disco si fermi racconta che il disco non contava niente.
      await new Promise((res) => setTimeout(res, 2200));
      setGira(false);
      if (!j.ok) { setErrore(j.error ?? "Il giro non è partito"); return; }
      setVinto({ nome: j.premio.nome, descrizione: j.premio.descrizione, tipo: j.premio.tipo });
      router.refresh();
    } catch (e) {
      setGira(false); setErrore((e as Error).message);
    } finally { setBusy(false); }
  }

  return (
    <div className="inv">
      <div className="hero" style={{ marginBottom: 20 }}>
        <div className="greet">programma inviti</div>
        <h1 style={{ fontSize: 26 }}>Porta qualcuno, paga meno</h1>
        <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
          Per ogni persona che entra col tuo link e diventa cliente: <b>50% di sconto sul tuo
          mese successivo</b> e un giro di ruota. Lo sconto vale un mese ciascuno e i mesi si
          mettono in fila — due inviti sono due mesi a metà prezzo, non un mese gratis.
        </p>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      <div className="inv-due">
        {/* ── Il link ── */}
        <div className="panel">
          <div className="panel-head"><h3>Il tuo link</h3></div>
          {codice ? (
            <>
              <div className="inv-link">
                <code>{link}</code>
                <button className="lp2-cta" onClick={() => {
                  if (link) navigator.clipboard?.writeText(link);
                  setCopiato(true); setTimeout(() => setCopiato(false), 1800);
                }}>
                  {copiato ? "Copiato" : "Copia"}
                </button>
              </div>
              <p className="tk-muted" style={{ fontSize: 12, lineHeight: 1.6, marginTop: 10 }}>
                Lo sconto arriva quando l&apos;invitato <b>diventa cliente</b>, non quando si
                registra. È la regola che tiene fuori gli account finti — e che rende il
                premio una cosa che vale davvero quando arriva.
              </p>
            </>
          ) : (
            <>
              <p className="tk-muted">Non hai ancora un link. Se ne genera uno solo, e resta il tuo.</p>
              <button className="lp2-cta" disabled={busy} onClick={creaCodice}>
                {busy ? "…" : "Crea il mio link"}
              </button>
            </>
          )}

          <div className="inv-conto">
            <div><b>{inviti.length}</b><em>registrati</em></div>
            <div><b>{convertiti}</b><em>diventati clienti</em></div>
            <div><b>{ticket}</b><em>giri disponibili</em></div>
          </div>

          {inviti.length > 0 && (
            <div className="inv-lista">
              {inviti.map((i) => (
                <div className="inv-riga" key={i.id}>
                  <span>{i.chi}</span>
                  <em className="tk-muted">{giorno(i.quando)}</em>
                  <span className={i.stato === "convertito" ? "tk-good" : i.stato === "annullato" ? "tk-bad" : "tk-muted"}>
                    {i.stato}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── La ruota ── */}
        <div className="panel">
          <div className="panel-head">
            <h3>La ruota</h3>
            <span className="tk-muted">{ticket} {ticket === 1 ? "giro" : "giri"}</span>
          </div>

          <div className={`inv-ruota${gira ? " gira" : ""}`}>
            <div className="inv-disco">
              {inCorsa.map((p, i) => (
                <span key={p.id} className="inv-fetta"
                  style={{
                    ["--i" as string]: i,
                    ["--n" as string]: inCorsa.length,
                    background: p.colore ?? "var(--accent)",
                  }} />
              ))}
            </div>
            <span className="inv-ago">▼</span>
          </div>

          {vinto ? (
            <div className={`inv-vinto${vinto.tipo === "niente" ? " niente" : ""}`}>
              <b>{vinto.nome}</b>
              {vinto.descrizione && <p>{vinto.descrizione}</p>}
              {vinto.tipo === "coupon" && <em>Lo sconto è già in coda sul tuo prossimo rinnovo.</em>}
              {(vinto.tipo === "servizio" || vinto.tipo === "consulenza") && <em>Ti contattiamo noi per organizzarlo.</em>}
            </div>
          ) : (
            <button className="lp2-cta inv-gira" disabled={busy || ticket < 1} onClick={giraLaRuota}>
              {gira ? "Sta girando…" : ticket < 1 ? "Nessun giro disponibile" : "Gira"}
            </button>
          )}

          {/* Le probabilità dichiarate: costa niente e toglie l'unica obiezione
              seria che un cliente può fare a una ruota. */}
          <div className="inv-quote">
            <span className="skl-campo">cosa può uscire, e con che probabilità</span>
            {inCorsa.map((p) => (
              <div className="inv-quota" key={p.id}>
                <span className="inv-pallino" style={{ background: p.colore ?? "var(--accent)" }} />
                <span className="inv-q-nome">{p.nome}</span>
                <span className="tk-muted">{percento(p.p)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {miei.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head"><h3>I tuoi premi</h3></div>
          <div className="inv-lista">
            {miei.map((m) => (
              <div className="inv-riga" key={m.id}>
                <span><b>{m.nome}</b> <em className="tk-muted">{m.tipo}</em></span>
                <em className="tk-muted">{giorno(m.quando)}</em>
                <span className={m.stato === "riscattato" ? "tk-good" : m.stato === "aperto" ? "tk-muted" : "tk-bad"}>
                  {m.stato === "aperto" ? "in consegna" : m.stato}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
