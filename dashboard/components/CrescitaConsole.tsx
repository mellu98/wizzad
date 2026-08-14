"use client";

// La console della crescita.
//
// Quattro tavoli, e uno di questi regala soldi. Sul tavolo della ruota ogni
// riga porta tre numeri che di solito non stanno insieme e dovrebbero:
// la probabilità reale, il «una volta su quante» — che è come la legge una
// persona — e quanto costa in media quel premio a ogni giro.
//
// Il totale in fondo è il numero che decide se la ruota è marketing o un buco.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { percento, unaVoltaSu } from "@/lib/ruota";

type Piano = {
  slug: string; nome: string; descrizione: string | null; prezzo_mese: number;
  prova_giorni: number; tetto_ai: number | null; max_brand: number; max_utenti: number;
  prezzo_brand_extra: number; pubblico: boolean; attivo: boolean;
};
type Abbonato = {
  brand: string; name: string; plan: string; status: string;
  prova_fino_al: string | null; rinnovo_il: string | null; pagamento_stato: string;
  referral_da: string | null; listino: number; prezzo: number;
  scontoAttivo: number | null; coupon: number; giorniProva: number | null;
  /** quanti brand tiene questo cliente, e quanto costano quelli oltre l'incluso */
  posizioni: number; extra: number;
};
type Referral = {
  id: number; codice: string; referrer_brand: string; invitato_brand: string | null;
  invitato_email: string | null; stato: string; creato_il: string; convertito_il: string | null;
};
type PremioRiga = {
  id: number; nome: string; tipo: string; valore_eur: number; peso: number;
  stock: number | null; attivo: boolean; p: number; costoAtteso: number;
  fuori: null | "spento" | "esaurito" | "peso zero";
};
type Giro = { id: number; brand: string; prize_nome: string; prize_tipo: string; probabilita: number | null; creato_il: string };
type Premiato = { id: number; brand: string; tipo: string; nome: string; valore_eur: number; stato: string; creato_il: string; nota: string | null };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(v);
const giorno = (v: string | null) => (v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—");

const TIPI = ["niente", "crediti", "ricarica", "coupon", "servizio", "consulenza"];

export default function CrescitaConsole({
  piani, abbonati, referral, codici, premi, costoGiro, giri, daConsegnare, ticketLiberi,
}: {
  piani: Piano[]; abbonati: Abbonato[]; referral: Referral[];
  codici: { codice: string; brand: string; attivo: boolean; usi: number }[];
  premi: PremioRiga[]; costoGiro: number; giri: Giro[];
  daConsegnare: Premiato[]; ticketLiberi: Record<string, number>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [nuovo, setNuovo] = useState(false);

  async function invia(corpo: Record<string, unknown>, chiave: string, messaggio: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/admin/crescita", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return false; }
      setOk(messaggio); router.refresh(); return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const campi = (f: HTMLFormElement) => Object.fromEntries(new FormData(f).entries()) as Record<string, string>;
  const pesoTot = premi.filter((p) => p.fuori === null).reduce((a, p) => a + p.peso, 0);

  return (
    <div className="cre">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      {/* ── I piani ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Piani</h3>
          <span className="tk-muted">i prezzi stanno qui, non nel codice: cambiarli non è un deploy</span>
        </div>
        <div className="cre-piani">
          {piani.map((p) => (
            <form className="cre-piano" key={p.slug} onSubmit={(e) => {
              e.preventDefault();
              invia({ azione: "piano_salva", slug: p.slug, ...campi(e.currentTarget) }, `p${p.slug}`, `Piano ${p.nome} salvato`);
            }}>
              <div className="cre-piano-h">
                <b>{p.nome}</b>
                <code>{p.slug}</code>
                {!p.attivo && <span className="adm-pill bad">spento</span>}
              </div>
              <div className="cre-tre">
                <label><span>€ / mese</span><input name="prezzo_mese" type="number" step="1" defaultValue={p.prezzo_mese} /></label>
                <label><span>Prova (giorni)</span><input name="prova_giorni" type="number" defaultValue={p.prova_giorni} /></label>
                <label><span>Tetto AI € / g</span><input name="tetto_ai" type="number" step="1" defaultValue={p.tetto_ai ?? ""} /></label>
                <label><span>Brand inclusi</span><input name="max_brand" type="number" defaultValue={p.max_brand} /></label>
                <label><span>€ per brand extra</span><input name="prezzo_brand_extra" type="number" step="0.10" defaultValue={p.prezzo_brand_extra} /></label>
                <label><span>Max utenti</span><input name="max_utenti" type="number" defaultValue={p.max_utenti} /></label>
                <label><span>Nome</span><input name="nome" defaultValue={p.nome} /></label>
              </div>
              <label><span>Descrizione</span><input name="descrizione" defaultValue={p.descrizione ?? ""} /></label>
              <button className="lp2-cta" type="submit" disabled={busy === `p${p.slug}`}>
                {busy === `p${p.slug}` ? "…" : "Salva"}
              </button>
            </form>
          ))}
        </div>
      </div>

      {/* ── Gli abbonati ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Abbonamenti</h3>
          <span className="tk-muted">listino → prezzo del prossimo periodo</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th><th>Piano</th><th>Prova</th>
                <th style={{ textAlign: "right" }}>Prossimo periodo</th>
                <th>Pagamento</th><th>Giri</th><th></th>
              </tr>
            </thead>
            <tbody>
              {abbonati.map((a) => (
                <tr key={a.brand}>
                  <td>
                    <b>{a.name}</b>
                    <span className="tk-muted"> · {a.brand}</span>
                    {a.posizioni > 1 && (
                      <em className="cre-da"> {a.posizioni} brand{a.extra > 0 ? ` (+${eur(a.extra)})` : ""}</em>
                    )}
                    {a.referral_da && <em className="cre-da"> invitato da {a.referral_da}</em>}
                  </td>
                  <td>
                    <select defaultValue={a.plan} disabled={busy === `a${a.brand}`}
                      onChange={(e) => invia({ azione: "abbonamento", brand: a.brand, plan: e.target.value }, `a${a.brand}`, "Piano aggiornato")}>
                      {piani.map((p) => <option key={p.slug} value={p.slug}>{p.nome}</option>)}
                    </select>
                  </td>
                  <td className={a.giorniProva !== null && a.giorniProva < 0 ? "tk-bad" : "tk-muted"}>
                    {a.prova_fino_al
                      ? a.giorniProva! >= 0 ? `${a.giorniProva} giorni` : `scaduta il ${giorno(a.prova_fino_al)}`
                      : "—"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {a.scontoAttivo ? (
                      <>
                        <s className="tk-muted">{eur(a.listino)}</s>{" "}
                        <b className="tk-good">{eur(a.prezzo)}</b>
                        <span className="tk-muted"> −{a.scontoAttivo}%{a.coupon > 1 ? ` (+${a.coupon - 1} in coda)` : ""}</span>
                      </>
                    ) : eur(a.listino)}
                  </td>
                  <td className={a.pagamento_stato === "attivo" ? "tk-good" : "tk-muted"}>{a.pagamento_stato}</td>
                  <td>{ticketLiberi[a.brand] ?? 0}</td>
                  <td className="cre-az">
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia({ azione: "prova_avvia", brand: a.brand, plan: a.plan }, `a${a.brand}`, "Prova avviata")}>
                      Avvia prova
                    </button>
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia({ azione: "coupon_crea", brand: a.brand, percentuale: 50, motivo: "assegnato a mano" }, `a${a.brand}`, "Sconto 50% in coda")}>
                      −50%
                    </button>
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia({ azione: "ticket_assegna", brand: a.brand, quanti: 1 }, `a${a.brand}`, "Un giro assegnato")}>
                      +1 giro
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Affiliati ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Affiliati</h3>
          <span className="tk-muted">il premio scatta alla conversione, non alla registrazione</span>
        </div>
        {codici.length > 0 && (
          <div className="cre-codici">
            {codici.map((c) => (
              <span className={`cre-codice${c.attivo ? "" : " off"}`} key={c.codice}>
                <code>{c.codice}</code> {c.brand} · {c.usi} inviti
              </span>
            ))}
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Invitato</th><th>Da</th><th>Quando</th><th>Stato</th><th></th></tr>
            </thead>
            <tbody>
              {referral.map((r) => (
                <tr key={r.id}>
                  <td>{r.invitato_brand ?? r.invitato_email ?? "—"}</td>
                  <td className="tk-muted">{r.referrer_brand} · <code>{r.codice}</code></td>
                  <td className="tk-muted">{giorno(r.creato_il)}</td>
                  <td className={r.stato === "convertito" ? "tk-good" : r.stato === "annullato" ? "tk-bad" : "tk-muted"}>
                    {r.stato}
                  </td>
                  <td className="cre-az">
                    {r.stato === "registrato" && (
                      <>
                        <button className="lp2-cta" disabled={busy === `r${r.id}`}
                          onClick={() => invia({ azione: "referral_converti", id: r.id, percentuale: 50 }, `r${r.id}`, "Convertito: sconto 50% e un giro a chi ha invitato")}>
                          Converti
                        </button>
                        <button className="skl-ghost" disabled={busy === `r${r.id}`}
                          onClick={() => invia({ azione: "referral_annulla", id: r.id }, `r${r.id}`, "Invito annullato")}>
                          Annulla
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!referral.length && <tr><td colSpan={5} className="tk-muted">Nessun invito ancora.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── La ruota ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Ruota — premi e probabilità</h3>
          <span className="tk-muted">somma dei pesi in corsa: {pesoTot}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Premio</th><th>Tipo</th>
                <th style={{ textAlign: "right" }}>Valore</th>
                <th style={{ textAlign: "right" }}>Peso</th>
                <th style={{ textAlign: "right" }}>Probabilità</th>
                <th>Si legge</th>
                <th style={{ textAlign: "right" }}>Costo atteso</th>
                <th style={{ textAlign: "right" }}>Scorte</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {premi.map((p) => (
                <tr key={p.id} className={p.fuori ? "cre-fuori" : ""}>
                  <td><b>{p.nome}</b>{p.fuori && <span className="adm-pill bad">{p.fuori}</span>}</td>
                  <td className="tk-muted">{p.tipo}</td>
                  <td style={{ textAlign: "right" }}>{eur(p.valore_eur)}</td>
                  <td style={{ textAlign: "right" }}>
                    <input className="cre-peso" type="number" min={0} defaultValue={p.peso}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== p.peso) invia({ azione: "premio_salva", id: p.id, peso: v }, `w${p.id}`, `Peso di «${p.nome}» aggiornato`);
                      }} />
                  </td>
                  <td style={{ textAlign: "right" }}>{percento(p.p)}</td>
                  <td className="tk-muted">{unaVoltaSu(p.p)}</td>
                  <td style={{ textAlign: "right" }}>{eur(p.costoAtteso)}</td>
                  <td style={{ textAlign: "right" }} className="tk-muted">{p.stock === null ? "∞" : p.stock}</td>
                  <td className="cre-az">
                    <button className="skl-ghost" disabled={busy === `w${p.id}`}
                      onClick={() => invia({ azione: "premio_salva", id: p.id, attivo: !p.attivo }, `w${p.id}`, p.attivo ? "Premio spento" : "Premio acceso")}>
                      {p.attivo ? "Spegni" : "Accendi"}
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="cre-tot">
                <td colSpan={6}><b>Costo atteso di un giro</b></td>
                <td style={{ textAlign: "right" }}><b>{eur(costoGiro)}</b></td>
                <td colSpan={2} className="tk-muted">
                  se supera quello che vale un cliente, la ruota paga per esistere
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <button className="skl-ghost" style={{ marginTop: 12 }} onClick={() => setNuovo(!nuovo)}>
          {nuovo ? "Chiudi" : "Aggiungi un premio"}
        </button>
        {nuovo && (
          <form className="skl-sotto" style={{ marginTop: 10 }} onSubmit={(e) => {
            e.preventDefault();
            const f = campi(e.currentTarget);
            invia({
              azione: "premio_salva", nome: f.nome, tipo: f.tipo, descrizione: f.descrizione,
              valore_eur: Number(f.valore_eur) || 0, peso: Number(f.peso) || 1,
              sconto_pct: f.sconto_pct ? Number(f.sconto_pct) : undefined,
              stock: f.stock === "" ? null : Number(f.stock), attivo: true,
            }, "wnew", "Premio aggiunto").then((esito) => { if (esito) setNuovo(false); });
          }}>
            <div className="cre-tre">
              <label><span>Nome</span><input name="nome" required /></label>
              <label><span>Tipo</span>
                <select name="tipo" defaultValue="crediti">{TIPI.map((t) => <option key={t}>{t}</option>)}</select>
              </label>
              <label><span>Valore €</span><input name="valore_eur" type="number" step="1" defaultValue={0} /></label>
              <label><span>Peso</span><input name="peso" type="number" min={0} defaultValue={1} /></label>
              <label><span>Sconto % (solo coupon)</span><input name="sconto_pct" type="number" min={1} max={100} /></label>
              <label><span>Scorte (vuoto = ∞)</span><input name="stock" type="number" min={0} /></label>
            </div>
            <label><span>Descrizione</span><input name="descrizione" /></label>
            <button className="lp2-cta" type="submit" disabled={busy === "wnew"}>
              {busy === "wnew" ? "…" : "Aggiungi"}
            </button>
          </form>
        )}
      </div>

      {/* ── Premi da consegnare ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Premi da consegnare</h3>
          <span className="tk-muted">i coupon si applicano da soli, una consulenza la fa una persona</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Premio</th><th>Account</th><th>Quando</th><th style={{ textAlign: "right" }}>Valore</th><th>Stato</th><th></th></tr>
            </thead>
            <tbody>
              {daConsegnare.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nome}</b> <span className="tk-muted">{p.tipo}</span></td>
                  <td className="tk-muted">{p.brand}</td>
                  <td className="tk-muted">{giorno(p.creato_il)}</td>
                  <td style={{ textAlign: "right" }}>{eur(p.valore_eur)}</td>
                  <td className={p.stato === "aperto" ? "tk-bad" : p.stato === "riscattato" ? "tk-good" : "tk-muted"}>{p.stato}</td>
                  <td className="cre-az">
                    {p.stato === "aperto" && (
                      <>
                        <button className="lp2-cta" disabled={busy === `x${p.id}`}
                          onClick={() => invia({ azione: "premio_stato", id: p.id, stato: "riscattato" }, `x${p.id}`, "Segnato come consegnato")}>
                          Consegnato
                        </button>
                        <button className="skl-ghost" disabled={busy === `x${p.id}`}
                          onClick={() => invia({ azione: "premio_stato", id: p.id, stato: "annullato" }, `x${p.id}`, "Premio annullato")}>
                          Annulla
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!daConsegnare.length && <tr><td colSpan={6} className="tk-muted">Nessun premio assegnato finora.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── I giri ── */}
      {giri.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>Ultimi giri</h3>
            <span className="tk-muted">con la probabilità che aveva quel premio in quel momento</span>
          </div>
          <div className="adm-registro">
            {giri.map((g) => (
              <div className="adm-riga-reg ok" key={g.id}>
                <span className="adm-reg-quando">{giorno(g.creato_il)}</span>
                <span className="adm-reg-chi">{g.brand}</span>
                <span className="adm-reg-cosa">
                  {g.prize_nome}
                  <em> · {g.probabilita !== null ? percento(Number(g.probabilita)) : "—"}</em>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
