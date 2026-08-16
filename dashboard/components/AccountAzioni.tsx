"use client";

// Le azioni sul singolo account.
//
// Sono le leve che decidono se un cliente può lavorare: sospendere, cambiare
// piano, alzare o abbassare il tetto di spesa, aggiungere o togliere una
// persona. Ognuna passa dalla rotta, che rilegge e registra — qui non c'è
// nessuna scorciatoia che scriva direttamente.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Account = {
  brand: string; name: string; plan: string; status: string;
  monthly_price: number | null; note: string | null; sospeso_motivo: string | null;
  prova_fino_al: string | null; attivato_il: string | null;
  max_brand: number; max_utenti: number; tetto_ai: number | null;
  fatturazione_email: string | null; piva: string | null;
  pagamento_metodo: string | null; pagamento_rif: string | null;
  pagamento_stato: string; ultimo_pagamento: string | null; rinnovo_il: string | null;
};
type Membro = { id: number; email: string; role: string };

export default function AccountAzioni({ account, membri }: { account: Account; membri: Membro[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  // Le credenziali appena generate: si vedono QUI, una volta, e non vengono
  // salvate da nessuna parte — si consegnano adesso o si rigenerano.
  const [credenziali, setCredenziali] = useState<{ email: string; password: string } | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string, messaggio: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/admin/account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand: account.brand, ...corpo }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return false; }
      setOk(j.nota ? `${messaggio} — ${j.nota}` : messaggio);
      if (j.password && j.email) setCredenziali({ email: String(j.email), password: String(j.password) });
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const campi = (f: HTMLFormElement) => Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
  const sospeso = account.status !== "active";

  return (
    <div className="adm-azioni">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      {/* ── La leva che conta: acceso o spento ── */}
      <div className="adm-blocco">
        <div className="adm-blocco-h">
          <b>Accesso al servizio</b>
          <span className={sospeso ? "adm-pill bad" : "adm-pill good"}>
            {sospeso ? "sospeso" : "attivo"}
          </span>
        </div>
        {sospeso ? (
          <>
            {account.sospeso_motivo && <p className="tk-muted">Motivo: {account.sospeso_motivo}</p>}
            <button className="lp2-cta" disabled={busy === "stato"}
              onClick={() => invia({ azione: "riattiva" }, "stato", "Account riattivato")}>
              {busy === "stato" ? "…" : "Riattiva l'account"}
            </button>
          </>
        ) : (
          <form onSubmit={async (e) => {
            e.preventDefault();
            await invia({ azione: "sospendi", ...campi(e.currentTarget) }, "stato", "Account sospeso");
          }}>
            <label><span>Motivo della sospensione</span>
              <input name="motivo" placeholder="es. pagamento non ricevuto" /></label>
            <button className="adm-btn-bad" disabled={busy === "stato"}>
              {busy === "stato" ? "…" : "Sospendi"}
            </button>
            <p className="tk-muted">
              Sospendere lascia i dati dove sono: cambia solo se il cliente può entrare.
            </p>
          </form>
        )}
      </div>

      {/* ── Piano e limiti ── */}
      <div className="adm-blocco">
        <div className="adm-blocco-h"><b>Piano e limiti</b></div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          await invia({ azione: "salva", ...campi(e.currentTarget) }, "piano", "Piano e limiti salvati");
        }}>
          <div className="mk-riga-campi">
            <label><span>Nome</span><input name="name" defaultValue={account.name} /></label>
            <label><span>Piano</span>
              <select name="plan" defaultValue={account.plan}>
                <option value="pro">pro — tutto</option>
                <option value="ads_ai">ads_ai — solo fabbrica</option>
                <option value="dev">dev — beta tester</option>
                <option value="base">base</option>
              </select>
            </label>
            <label><span>Canone €/mese</span>
              <input name="monthly_price" type="number" step="1" defaultValue={account.monthly_price ?? 0} /></label>
            <label><span>Max utenti</span>
              <input name="max_utenti" type="number" min={1} defaultValue={account.max_utenti} /></label>
            <label><span>Max brand</span>
              <input name="max_brand" type="number" min={1} defaultValue={account.max_brand} /></label>
            <label><span>Attivato il</span>
              <input name="attivato_il" type="date" defaultValue={account.attivato_il ?? ""} /></label>
            <label><span>Prova fino al</span>
              <input name="prova_fino_al" type="date" defaultValue={account.prova_fino_al ?? ""} /></label>
          </div>
          <label><span>Note interne</span>
            <textarea name="note" rows={2} defaultValue={account.note ?? ""}
              placeholder="quello che serve ricordare su questo cliente" /></label>
          <button className="lp2-cta" disabled={busy === "piano"}>{busy === "piano" ? "Salvo…" : "Salva"}</button>
        </form>
      </div>

      {/* ── Il tetto di spesa: la leva più delicata ── */}
      <div className="adm-blocco">
        <div className="adm-blocco-h"><b>Tetto di spesa AI</b>
          <span className="tk-muted">oggi {account.tetto_ai === null ? "non impostato" : `${account.tetto_ai} €/giorno`}</span>
        </div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          await invia({ azione: "tetto", ...campi(e.currentTarget) }, "tetto", "Tetto aggiornato");
        }}>
          <label><span>Euro al giorno</span>
            <input name="daily_cap" type="number" step="1" min={0} defaultValue={account.tetto_ai ?? 0} /></label>
          <button className="lp2-cta" disabled={busy === "tetto"}>{busy === "tetto" ? "…" : "Imposta"}</button>
          <p className="tk-muted">
            È il freno vero: la spesa viene prenotata prima di partire, quindi un tetto basso
            ferma il lavoro invece di generare una sorpresa a fine mese. Zero significa fermo.
          </p>
        </form>
      </div>

      {/* ── Pagamenti ── */}
      <div className="adm-blocco">
        <div className="adm-blocco-h"><b>Pagamento e fatturazione</b>
          <span className={account.pagamento_stato === "insoluto" ? "adm-pill bad" : "adm-pill"}>
            {account.pagamento_stato}
          </span>
        </div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          await invia({ azione: "salva", ...campi(e.currentTarget) }, "pag", "Dati di pagamento salvati");
        }}>
          <div className="mk-riga-campi">
            <label><span>Stato</span>
              <select name="pagamento_stato" defaultValue={account.pagamento_stato}>
                <option value="nessuno">non impostato</option>
                <option value="attivo">attivo</option>
                <option value="insoluto">insoluto</option>
                <option value="disdetto">disdetto</option>
              </select>
            </label>
            <label><span>Metodo</span>
              <select name="pagamento_metodo" defaultValue={account.pagamento_metodo ?? ""}>
                <option value="">—</option>
                <option value="bonifico">bonifico</option>
                <option value="stripe">Stripe</option>
                <option value="altro">altro</option>
              </select>
            </label>
            <label><span>Riferimento</span>
              <input name="pagamento_rif" defaultValue={account.pagamento_rif ?? ""} placeholder="id abbonamento / IBAN parziale" /></label>
            <label><span>Ultimo pagamento</span>
              <input name="ultimo_pagamento" type="date" defaultValue={account.ultimo_pagamento ?? ""} /></label>
            <label><span>Rinnovo</span>
              <input name="rinnovo_il" type="date" defaultValue={account.rinnovo_il ?? ""} /></label>
            <label><span>Email fatturazione</span>
              <input name="fatturazione_email" type="email" defaultValue={account.fatturazione_email ?? ""} /></label>
            <label><span>P.IVA</span>
              <input name="piva" defaultValue={account.piva ?? ""} /></label>
          </div>
          <button className="lp2-cta" disabled={busy === "pag"}>{busy === "pag" ? "Salvo…" : "Salva"}</button>
          <p className="tk-muted">
            Oggi questi campi li tieni tu. Quando arriverà Stripe li scriverà il webhook: le
            colonne sono le stesse, cambia solo la mano.
          </p>
        </form>
      </div>

      {/* ── Le persone ── */}
      <div className="adm-blocco">
        <div className="adm-blocco-h"><b>Persone</b>
          <span className="tk-muted">{membri.length} di {account.max_utenti}</span>
        </div>

        {/* Le credenziali generate: una volta sola, poi si consegnano. */}
        {credenziali && (
          <div className="adm-cred">
            <b>Credenziali generate</b> — consegnale adesso, non vengono salvate.
            <p><code>{credenziali.email}</code> · password <code>{credenziali.password}</code></p>
            <button type="button" className="day-link" style={{ background: "none", border: 0, cursor: "pointer", padding: 0 }}
              onClick={() => { void navigator.clipboard?.writeText(`${credenziali.email} / ${credenziali.password}`); }}>
              ⧉ copia
            </button>
          </div>
        )}

        <div className="adm-membri">
          {membri.map((m) => (
            <div className="adm-membro" key={m.id}>
              <span className="adm-membro-mail">{m.email}</span>
              <span className="adm-pill">{m.role}</span>
              <button type="button" disabled={busy === `me${m.id}`}
                title="Cambia l'email: aggiorna il posto E l'accesso, ovunque questa persona abbia un posto"
                onClick={() => {
                  const nuova = prompt(`Nuova email per ${m.email}:`, m.email)?.trim();
                  if (nuova && nuova !== m.email) void invia({ azione: "membro_email", id: m.id, email_nuova: nuova }, `me${m.id}`, "Email aggiornata");
                }}>
                ✎ email
              </button>
              <button type="button" disabled={busy === `mp${m.id}`}
                title="Genera una nuova password (crea l'identità se manca): si vede una volta sola"
                onClick={() => {
                  if (confirm(`Genero una NUOVA password per ${m.email}? Quella vecchia smette di funzionare.`))
                    void invia({ azione: "membro_password", id: m.id }, `mp${m.id}`, "Password rigenerata");
                }}>
                🔑 password
              </button>
              <button type="button" disabled={busy === `m${m.id}`}
                onClick={() => invia({ azione: "membro_rimuovi", id: m.id }, `m${m.id}`, "Membro rimosso")}>
                rimuovi
              </button>
            </div>
          ))}
          {!membri.length && <p className="tk-muted">Nessuna persona su questo account.</p>}
        </div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          const c = campi(f);
          if (await invia({ azione: "membro_aggiungi", email: c.email, ruolo: c.ruolo, accesso: c.accesso === "on" }, "add", "Membro aggiunto")) f.reset();
        }}>
          <div className="mk-riga-campi">
            <label><span>Email</span><input name="email" type="email" required placeholder="persona@brand.it" /></label>
            <label><span>Ruolo</span>
              <select name="ruolo" defaultValue="member">
                <option value="owner">owner — gestisce il brand</option>
                <option value="member">member — lavora</option>
              </select>
            </label>
          </div>
          <label className="adm-check">
            <input type="checkbox" name="accesso" defaultChecked />
            <span>crea anche l&apos;accesso: identità e password generata, mostrata una volta sola</span>
          </label>
          <button className="lp2-cta" disabled={busy === "add"}>{busy === "add" ? "…" : "Aggiungi"}</button>
          <p className="tk-muted">
            «Rimuovi» toglie il posto su QUESTO account, non l&apos;identità: se la persona ha
            posti altrove continua a entrare lì.
          </p>
        </form>
      </div>
    </div>
  );
}
