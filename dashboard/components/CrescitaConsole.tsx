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
import { contoPiano } from "@/lib/erogazione-conti";
import { useRouter } from "next/navigation";
import { percento, unaVoltaSu } from "@/lib/ruota";
import { statoAbbonamento } from "@/lib/abbonamento";

// Il tipo viene da `lib/crescita.ts`, non ricopiato qui: era una seconda
// dichiarazione degli stessi campi, e infatti si era gia' disallineata — il
// server ne aveva dodici, questo file dieci. `import type` sparisce in
// compilazione, quindi il "server-only" di quel modulo non arriva al browser.
import type { Piano } from "@/lib/crescita";
import type { Rilievo } from "@/lib/piani-coerenza";
type Abbonato = {
  brand: string; name: string; plan: string; status: string;
  prova_fino_al: string | null; rinnovo_il: string | null; pagamento_stato: string;
  referral_da: string | null; listino: number; prezzo: number;
  scontoAttivo: number | null; coupon: number; giorniProva: number | null;
  /** quanti brand tiene questo cliente, e quanto costano quelli oltre l'incluso */
  posizioni: number; extra: number;
  disdetta_il: string | null; attivo_fino_al: string | null;
  piano_prossimo: string | null; chiuso_il: string | null; gratuito: boolean;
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
type Codice = {
  codice: string; brand: string; attivo: boolean; usi: number; convertiti: number;
  etichetta: string | null; accordo: string | null;
  sconto_invitato_pct: number; sconto_invitato_periodi: number;
  premio_referrer_pct: number; premio_referrer_periodi: number;
  con_giro: boolean; max_usi: number | null; scade_il: string | null;
};
type Coupon = {
  id: number; brand: string; percentuale: number; periodi: number; motivo: string;
  origine: string; valido_dal: string; scade_il: string | null; usato_il: string | null;
};
type ValutaRiga = { codice: string; nome: string; tasso: number; attiva: boolean; updated_at: string };
type Premiato = { id: number; brand: string; tipo: string; nome: string; valore_eur: number; stato: string; creato_il: string; nota: string | null };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);
const giorno = (v: string | null) => (v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—");

const TIPI = ["niente", "crediti", "ricarica", "coupon", "servizio", "consulenza"];

export default function CrescitaConsole({
  piani, rilievi, abbonati, referral, codici, premi, costoGiro, giri, daConsegnare, ticketLiberi,
  coupons, valute,
}: {
  piani: Piano[]; rilievi: Rilievo[]; abbonati: Abbonato[]; referral: Referral[];
  codici: Codice[];
  premi: PremioRiga[]; costoGiro: number; giri: Giro[];
  daConsegnare: Premiato[]; ticketLiberi: Record<string, number>;
  coupons: Coupon[]; valute: ValutaRiga[];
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
  // La data di oggi entra in `statoAbbonamento()` come parametro: è ciò che
  // rende quella funzione verificabile riproducendola.
  const oggi = new Date().toISOString().slice(0, 10);

  return (
    <div className="cre">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      {/* ── Quello che il listino promette e non mantiene ──
          Un piano sbagliato non fallisce: vende, e il cliente scopre il buco
          dopo aver pagato. Sta in cima ai piani perché è il posto dove si
          corregge — una riga di tabella, non un deploy. */}
      {rilievi.length > 0 && (
        <div className="panel cre-rilievi" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>Il listino non torna</h3>
            <span className="tk-muted">{rilievi.filter((r) => r.gravita === "blocca").length} bloccano un cliente</span>
          </div>
          <ul>
            {rilievi.map((r, i) => (
              <li key={i} className={r.gravita}>
                <b>{r.slug}</b>
                <span>{r.cosa}</span>
                <em>{r.rimedio}</em>
              </li>
            ))}
          </ul>
        </div>
      )}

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
                <label><span>€ / periodo</span><input name="prezzo_mese" type="number" step="0.01" defaultValue={p.prezzo_mese} /></label>
                <label><span>Ciclo (giorni)</span><input name="ciclo_giorni" type="number" defaultValue={p.ciclo_giorni} /></label>
                <label><span>Prova (giorni)</span><input name="prova_giorni" type="number" defaultValue={p.prova_giorni} /></label>
                <label><span>Tetto AI € / sett.</span><input name="tetto_ai" type="number" step="5" defaultValue={p.tetto_ai ?? ""} /></label>
                {/* Il secondo sconto: quello del pacchetto sta nel rapporto
                    prezzo/valore, questo viaggia col piano. Separati perche'
                    fusi in un numero solo non si vedrebbe piu' quale meta' del
                    prezzo cambia salendo di piano. */}
                <label><span>Sconto crediti %</span>
                  <input name="sconto_crediti_pct" type="number" step="1" min={0} max={90}
                    defaultValue={Math.round(Number(p.sconto_crediti ?? 0) * 100)} /></label>
                <label><span>Brand inclusi</span><input name="max_brand" type="number" defaultValue={p.max_brand} /></label>
                <label><span>€ per brand extra</span><input name="prezzo_brand_extra" type="number" step="0.10" defaultValue={p.prezzo_brand_extra} /></label>
                <label><span>Max utenti</span><input name="max_utenti" type="number" defaultValue={p.max_utenti} /></label>
                <label><span>Modelli organici</span><input name="max_modelli_organici" type="number" defaultValue={p.max_modelli_organici ?? ""} placeholder="vuoto = tutti" /></label>
                <label><span>Modelli ads</span><input name="max_modelli_ads" type="number" defaultValue={p.max_modelli_ads ?? ""} placeholder="vuoto = tutti" /></label>
                <label><span>Nome</span><input name="nome" defaultValue={p.nome} /></label>
              </div>

              {/* Il rubinetto: quanto eroga ogni settimana, e cosa resta. */}
              <label>
                <span>Crediti a settimana (€, separati da virgola)</span>
                <input name="crediti_settimane" defaultValue={p.crediti_settimane.join(",")} placeholder="15,5,5,5" />
              </label>
              {p.crediti_settimane.length > 0 && (() => {
                const c = contoPiano(p.prezzo_mese, p.crediti_settimane);
                return (
                  <div className="cre-conto">
                    <span className="pia-marcia">
                      {p.crediti_settimane.map((q, i) => <i key={i}>{q} €</i>)}
                    </span>
                    <span>
                      eroga <b>{c.erogato.toFixed(2)} €</b> a ciclo · resta{" "}
                      <b className={c.nettoPieno < 0 ? "cst-crit" : ""}>{c.nettoPieno.toFixed(2)} €</b>{" "}
                      se usa tutto ({c.marginePeggiore == null ? "—" : `${Math.round(c.marginePeggiore * 100)}%`})
                      {" · "}<b>{c.nettoVuoto.toFixed(2)} €</b> se non genera
                    </span>
                  </div>
                );
              })()}

              <label><span>Funzioni (separate da virgola)</span><input name="funzioni" defaultValue={p.funzioni.join(",")} placeholder="autoediting,metatracker,whatsapp" /></label>
              <label><span>Descrizione</span><input name="descrizione" defaultValue={p.descrizione ?? ""} /></label>
              <button className="lp2-cta" type="submit" disabled={busy === `p${p.slug}`}>
                {busy === `p${p.slug}` ? "…" : "Salva"}
              </button>
            </form>
          ))}
        </div>
      </div>

      {/* ── Gli abbonati ──
          Lo stato non è una colonna: lo calcola `statoAbbonamento()` da quattro
          date e due bandierine. Uno stato scritto in tabella andrebbe
          aggiornato da qualcuno alla mezzanotte giusta, e se quel qualcuno non
          gira un cliente resta «attivo» un mese dopo aver smesso di pagare. */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Abbonamenti</h3>
          <span className="tk-muted">stato calcolato dalle date · listino → prezzo del prossimo periodo</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th><th>Piano</th><th>Stato</th><th>Scadenza</th>
                <th style={{ textAlign: "right" }}>Prossimo periodo</th>
                <th>Pagamento</th><th>Giri</th><th></th>
              </tr>
            </thead>
            <tbody>
              {abbonati.map((a) => {
                const q = statoAbbonamento({
                  status: a.status, pagamento_stato: a.pagamento_stato,
                  prova_fino_al: a.prova_fino_al, rinnovo_il: a.rinnovo_il,
                  disdetta_il: a.disdetta_il, attivo_fino_al: a.attivo_fino_al,
                  piano_prossimo: a.piano_prossimo, chiuso_il: a.chiuso_il,
                  gratuito: a.gratuito,
                }, oggi);
                return (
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
                    {a.piano_prossimo && <em className="cre-da">→ {a.piano_prossimo} al rinnovo</em>}
                  </td>
                  <td>
                    <span className={`adm-pill ${q.accesso ? (q.stato === "attivo" || q.stato === "gratuito" ? "good" : "") : "bad"}`}>
                      {q.titolo}
                    </span>
                  </td>
                  <td className={q.giorni !== null && q.giorni < 0 ? "tk-bad" : "tk-muted"}>
                    {q.scadenza
                      ? `${giorno(q.scadenza)}${q.giorni !== null ? ` · ${q.giorni >= 0 ? `${q.giorni} g` : "passata"}` : ""}`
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
                  <td>
                    <select defaultValue={a.pagamento_stato} disabled={busy === `a${a.brand}`}
                      className={a.pagamento_stato === "attivo" ? "tk-good" : a.pagamento_stato === "insoluto" ? "tk-bad" : ""}
                      onChange={(e) => invia({ azione: "abbonamento", brand: a.brand, pagamento_stato: e.target.value }, `a${a.brand}`, "Pagamento aggiornato")}>
                      <option value="nessuno">non impostato</option>
                      <option value="attivo">attivo</option>
                      <option value="insoluto">insoluto</option>
                      <option value="disdetto">disdetto</option>
                    </select>
                  </td>
                  <td>{ticketLiberi[a.brand] ?? 0}</td>
                  <td className="cre-az">
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia({ azione: "prova_avvia", brand: a.brand, plan: a.plan }, `a${a.brand}`, "Prova avviata")}>
                      Avvia prova
                    </button>
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia({ azione: "prova_estendi", brand: a.brand, giorni: 7 }, `a${a.brand}`, "Prova estesa di 7 giorni")}>
                      +7 g
                    </button>
                    <button className="skl-ghost" disabled={busy === `a${a.brand}`}
                      onClick={() => invia(
                        { azione: a.status === "active" ? "sospendi" : "riattiva", brand: a.brand },
                        `a${a.brand}`, a.status === "active" ? "Account sospeso" : "Account riattivato",
                      )}>
                      {a.status === "active" ? "Sospendi" : "Riattiva"}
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
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sim-note">
          «Sospendi» ferma l&apos;accesso e batte tutto il resto: è una decisione nostra, e
          resta finché non la togliamo. La prova estesa sposta solo la data — non riavvia il
          conteggio, così due estensioni non regalano due prove intere.
        </p>
      </div>

      {/* ── Affiliati ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Affiliati</h3>
          <span className="tk-muted">il premio scatta alla conversione, non alla registrazione</span>
        </div>
        {/* Ogni codice porta il SUO accordo: i numeri stanno sulla riga, non in
            un if nel codice. Il default (50% un mese + giro) e' l'accordo di
            piattaforma; un affiliato con patti diversi ha numeri diversi. */}
        <form className="skl-sotto" style={{ marginBottom: 14 }} onSubmit={(e) => {
          e.preventDefault();
          const f = campi(e.currentTarget);
          invia({ azione: "codice_salva", ...f, con_giro: f.con_giro === "on" }, "cod", `Accordo salvato su ${f.codice}`)
            .then((esito) => { if (esito) (e.target as HTMLFormElement).reset?.(); });
        }}>
          <b>Nuovo codice / accordo</b>
          <p className="tk-muted">
            Il codice puo' essere leggibile («CAMI20»): un codice detto a voce in un video
            deve potersi ricordare. I due lati sono separati: cosa ottiene chi entra col
            codice, e cosa ottiene chi l&apos;ha portato — a ogni conversione, non alla registrazione.
          </p>
          <div className="cre-tre">
            <label><span>Codice</span><input name="codice" required placeholder="CAMI20" /></label>
            <label><span>Brand dell&apos;affiliato</span>
              <select name="brand">{abbonati.map((a) => <option key={a.brand} value={a.brand}>{a.name}</option>)}</select>
            </label>
            <label><span>Etichetta</span><input name="etichetta" placeholder="Accordo Cami · Q3" /></label>
            <label><span>Sconto a chi entra %</span><input name="sconto_invitato_pct" type="number" min={0} max={100} defaultValue={0} /></label>
            <label><span>… per quanti mesi</span><input name="sconto_invitato_periodi" type="number" min={1} defaultValue={1} /></label>
            <label><span>Premio all&apos;affiliato %</span><input name="premio_referrer_pct" type="number" min={0} max={100} defaultValue={50} /></label>
            <label><span>… per quanti mesi</span><input name="premio_referrer_periodi" type="number" min={1} defaultValue={1} /></label>
            <label><span>Max conversioni (vuoto = ∞)</span><input name="max_usi" type="number" min={1} /></label>
            <label><span>Scade il</span><input name="scade_il" type="date" /></label>
          </div>
          <label className="stb-inline"><input type="checkbox" name="con_giro" defaultChecked /><span>Un giro di ruota a conversione</span></label>
          <label><span>L&apos;accordo, in parole</span><input name="accordo" placeholder="chi e', cosa gli spetta, fino a quando" /></label>
          <button className="lp2-cta" type="submit" disabled={busy === "cod"}>{busy === "cod" ? "…" : "Salva l'accordo"}</button>
        </form>

        {codici.length > 0 && (
          <div className="table-wrap" style={{ marginBottom: 14 }}>
            <table>
              <thead>
                <tr><th>Codice</th><th>Affiliato</th><th>Chi entra ottiene</th><th>L&apos;affiliato ottiene</th>
                  <th style={{ textAlign: "right" }}>Usi</th><th>Scade</th><th></th></tr>
              </thead>
              <tbody>
                {codici.map((c) => (
                  <tr key={c.codice} className={c.attivo ? "" : "cre-fuori"}>
                    <td><code>{c.codice}</code>{c.etichetta && <em className="cre-da"> {c.etichetta}</em>}</td>
                    <td className="tk-muted">{c.brand}</td>
                    <td>{c.sconto_invitato_pct > 0 ? `−${c.sconto_invitato_pct}% × ${c.sconto_invitato_periodi} mesi` : "—"}</td>
                    <td>−{c.premio_referrer_pct}% × {c.premio_referrer_periodi} {c.premio_referrer_periodi === 1 ? "mese" : "mesi"}{c.con_giro ? " + giro" : ""}</td>
                    <td style={{ textAlign: "right" }}>{c.convertiti}/{c.usi}{c.max_usi != null ? ` (max ${c.max_usi})` : ""}</td>
                    <td className="tk-muted">{c.scade_il ?? "—"}</td>
                    <td className="cre-az">
                      <button className="skl-ghost" disabled={busy === `cd${c.codice}`}
                        onClick={() => invia({ azione: "codice_salva", codice: c.codice, attivo: !c.attivo }, `cd${c.codice}`, c.attivo ? "Codice spento" : "Codice acceso")}>
                        {c.attivo ? "Spegni" : "Accendi"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

      {/* ── I coupon ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Coupon</h3>
          <span className="tk-muted">un coupon = un periodo scontato, in coda</span>
        </div>
        <p className="tk-muted" style={{ fontSize: 12, lineHeight: 1.65, marginTop: 0 }}>
          Cosa fa un coupon: <b>sconta UN periodo di rinnovo</b>, in percentuale. Piu' coupon
          sullo stesso account si mettono <b>in fila</b> (prima il piu' alto), non si sommano:
          due 50% sono due mesi a meta' prezzo, mai un mese gratis. La percentuale non ha
          valuta, quindi lo sconto non si rompe quando un tasso cambia. Nascono dagli inviti,
          dalla ruota, o da qui a mano.
        </p>
        <form className="cnt-riga" style={{ maxWidth: 640 }} onSubmit={(e) => {
          e.preventDefault();
          const f = campi(e.currentTarget);
          invia({ azione: "coupon_crea", brand: f.brand, percentuale: f.percentuale, periodi: f.periodi, motivo: f.motivo || "assegnato a mano", scade_il: f.scade_il || undefined }, "cp", "Coupon in coda");
        }}>
          <select name="brand">{abbonati.map((a) => <option key={a.brand} value={a.brand}>{a.name}</option>)}</select>
          <input name="percentuale" type="number" min={1} max={100} placeholder="%" required style={{ maxWidth: 70 }} />
          <input name="periodi" type="number" min={1} defaultValue={1} style={{ maxWidth: 60 }} title="periodi" />
          <input name="motivo" placeholder="motivo" />
          <input name="scade_il" type="date" title="scade il" />
          <button className="lp2-cta" type="submit" disabled={busy === "cp"}>{busy === "cp" ? "…" : "Crea"}</button>
        </form>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Account</th><th style={{ textAlign: "right" }}>Sconto</th><th>Motivo</th><th>Da dove</th><th>Valido</th><th>Stato</th><th></th></tr></thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id} className={c.usato_il ? "cre-fuori" : ""}>
                  <td>{c.brand}</td>
                  <td style={{ textAlign: "right" }}><b>−{c.percentuale}%</b></td>
                  <td className="tk-muted">{c.motivo}</td>
                  <td className="tk-muted">{c.origine}</td>
                  <td className="tk-muted">{c.valido_dal}{c.scade_il ? ` → ${c.scade_il}` : ""}</td>
                  <td className={c.usato_il ? "tk-muted" : "tk-good"}>{c.usato_il ? `usato il ${c.usato_il}` : "in coda"}</td>
                  <td className="cre-az">
                    {!c.usato_il && (
                      <button className="skl-ghost" disabled={busy === `cq${c.id}`}
                        onClick={() => invia({ azione: "coupon_annulla", id: c.id }, `cq${c.id}`, "Coupon annullato")}>
                        Annulla
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!coupons.length && <tr><td colSpan={7} className="tk-muted">Nessun coupon ancora.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Le valute ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Valute</h3>
          <span className="tk-muted">tassi manuali: li aggiorni tu, mai il mercato del giorno</span>
        </div>
        <p className="tk-muted" style={{ fontSize: 12, lineHeight: 1.65, marginTop: 0 }}>
          Il listino resta uno, in euro. Il cliente sceglie in cosa leggerlo, e la
          conversione usa questi tassi: un canone che si muove col cambio e' un prezzo che
          nessuno ha promesso. L&apos;addebito vero lo fa Whop nella valuta del prodotto collegato.
        </p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Valuta</th><th style={{ textAlign: "right" }}>Per 1 €</th><th>Aggiornato</th><th></th></tr></thead>
            <tbody>
              {valute.map((v) => (
                <tr key={v.codice} className={v.attiva ? "" : "cre-fuori"}>
                  <td><b>{v.codice}</b> <span className="tk-muted">{v.nome}</span></td>
                  <td style={{ textAlign: "right" }}>
                    <input className="cre-peso" style={{ width: 84 }} type="number" step="0.01" min="0.01" defaultValue={v.tasso}
                      disabled={v.codice === "EUR"}
                      onBlur={(e) => {
                        const t = Number(e.target.value);
                        if (t > 0 && t !== v.tasso) invia({ azione: "valuta_salva", codice: v.codice, tasso: t }, `v${v.codice}`, `Tasso ${v.codice} aggiornato`);
                      }} />
                  </td>
                  <td className="tk-muted">{giorno(v.updated_at)}</td>
                  <td className="cre-az">
                    {v.codice !== "EUR" && (
                      <button className="skl-ghost" disabled={busy === `v${v.codice}`}
                        onClick={() => invia({ azione: "valuta_salva", codice: v.codice, tasso: v.tasso, attiva: !v.attiva }, `v${v.codice}`, v.attiva ? "Valuta spenta" : "Valuta accesa")}>
                        {v.attiva ? "Spegni" : "Accendi"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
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
