"use client";

// I tavoli dei pagamenti.
//
// Il pool è il primo perché è l'unico dove metti soldi tuoi: ogni riga è una
// ricarica vera fatta sull'account del fornitore, con quanto hai pagato e
// quanto valore hai ottenuto. Il prezzo unitario non si scrive, si calcola —
// se lo inserissi a mano sarebbe l'unico numero che nessuno rilegge dalla
// ricevuta, e diventerebbe falso al primo sconto diverso.

import { useState } from "react";
import { ricarico, volumeCoerente } from "@/lib/crediti-prezzo";
import { useRouter } from "next/navigation";

type Pool = { fornitore: string; pagato: number; comprato: number; costoUnitario: number | null; erogato: number; residuo: number; costoErogato: number };
type Ricarica = { id: number; fornitore: string; pagato_eur: number; valore_eur: number; nota: string | null; fatta_il: string };
type Pack = { slug: string; nome: string; descrizione: string | null; prezzo_eur: number; valore_eur: number; whop_plan_id: string | null; attivo: boolean };
type Ordine = { id: number; brand: string; pack_slug: string | null; prezzo_eur: number; valore_eur: number; provider: string; stato: string; creato_il: string };
type Conto = { brand: string; name: string; modo: string; saldo: number; accreditato: number; consumato: number; whop: string | null };
type Evento = { webhook_id: string; tipo: string; esito: string; errore: string | null; brand: string | null; ricevuto_il: string };
type Prodotto = { whop_id: string; tipo: string; target: string; nota: string | null; checkout_url: string | null };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);
const giorno = (v: string) => new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" });

export default function PagamentiConsole({
  pool, ricariche, pacchetti, ordini, conti, eventi, prodotti, piani,
}: {
  pool: Pool | null; ricariche: Ricarica[]; pacchetti: Pack[]; ordini: Ordine[];
  conti: Conto[]; eventi: Evento[]; prodotti: Prodotto[]; piani: { slug: string; nome: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string, messaggio: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/admin/pagamenti", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Operazione non riuscita"); return false; }
      setOk(messaggio); router.refresh(); return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(null); }
  }

  const campi = (f: HTMLFormElement) => Object.fromEntries(new FormData(f).entries()) as Record<string, string>;

  return (
    <div className="cre">
      {errore && <div className="mk-errore">{errore}</div>}
      {ok && <div className="adm-ok">{ok}</div>}

      {/* ── Il pool ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Il pool</h3>
          <span className="tk-muted">
            {pool ? `comprati ${eur(pool.comprato)} per ${eur(pool.pagato)} · erogati ${eur(pool.erogato)}` : "ancora vuoto"}
          </span>
        </div>

        <form className="skl-sotto" onSubmit={(e) => {
          e.preventDefault();
          const f = campi(e.currentTarget);
          invia({ azione: "pool_ricarica", ...f }, "pool", "Ricarica del pool registrata")
            .then((esito) => { if (esito) e.currentTarget?.reset?.(); });
        }}>
          <b>Ho ricaricato l&apos;account del fornitore</b>
          <p className="tk-muted">
            Due numeri, non uno. Se paghi 800 € e ottieni 1.000 € di generazione, il costo
            unitario diventa 0,80 — ed è quello che decide il margine di ogni euro che vendi.
          </p>
          <div className="cre-tre">
            <label><span>Fornitore</span>
              <select name="fornitore" defaultValue="kie"><option value="kie">KIE</option><option value="altro">altro</option></select>
            </label>
            <label><span>Quanto hai pagato €</span><input name="pagato_eur" type="number" step="0.01" required /></label>
            <label><span>Valore ottenuto €</span><input name="valore_eur" type="number" step="0.01" required /></label>
            <label><span>Quando</span><input name="fatta_il" type="date" /></label>
          </div>
          <label><span>Nota</span><input name="nota" placeholder="bonifico, sconto volume 20%" /></label>
          <button className="lp2-cta" type="submit" disabled={busy === "pool"}>
            {busy === "pool" ? "…" : "Registra la ricarica"}
          </button>
        </form>

        {ricariche.length > 0 && (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr><th>Quando</th><th>Fornitore</th><th style={{ textAlign: "right" }}>Pagato</th>
                  <th style={{ textAlign: "right" }}>Valore</th><th style={{ textAlign: "right" }}>Unitario</th><th>Nota</th><th></th></tr>
              </thead>
              <tbody>
                {ricariche.map((r) => (
                  <tr key={r.id}>
                    <td className="tk-muted">{giorno(r.fatta_il)}</td>
                    <td>{r.fornitore}</td>
                    <td style={{ textAlign: "right" }}>{eur(Number(r.pagato_eur))}</td>
                    <td style={{ textAlign: "right" }}>{eur(Number(r.valore_eur))}</td>
                    <td style={{ textAlign: "right" }} className="tk-good">
                      {eur(Number(r.pagato_eur) / Number(r.valore_eur))}
                    </td>
                    <td className="tk-muted">{r.nota ?? "—"}</td>
                    <td className="cre-az">
                      <button className="skl-ghost" disabled={busy === `pr${r.id}`}
                        onClick={() => invia({ azione: "pool_elimina", id: r.id }, `pr${r.id}`, "Ricarica eliminata")}>
                        Elimina
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Il listino ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Pacchetti crediti</h3>
          <span className="tk-muted">quanto paga il cliente, quanto valore riceve</span>
        </div>
        {/* Lo sconto a volume deve SCENDERE al crescere del pacchetto, o il
            listino insegna a comprare piccolo — e nessuno lo scopre, perche'
            e' un conto che nessun cliente fa. */}
        {(() => {
          const v = volumeCoerente(pacchetti.map((x) => ({
            slug: x.slug, nome: x.nome, prezzo_eur: Number(x.prezzo_eur), valore_eur: Number(x.valore_eur),
          })));
          return v.rilievi.length === 0 ? null : (
            <div className="pag-rilievi">
              <b>Lo sconto a volume non regge</b>
              <ul>{v.rilievi.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </div>
          );
        })()}
        <div className="cre-piani">
          {pacchetti.map((p) => {
            const margine = pool?.costoUnitario != null
              ? Number(p.prezzo_eur) - pool.costoUnitario * Number(p.valore_eur)
              : null;
            // Il ricarico di listino: quanto ci guadagniamo sopra prima ancora
            // di guardare quanto ci e' costato il pool. Negativo significa che
            // stiamo regalando generazione a chi compra grosso.
            const ric = ricarico({
              slug: p.slug, nome: p.nome, prezzo_eur: Number(p.prezzo_eur), valore_eur: Number(p.valore_eur),
            });
            return (
              <form className="cre-piano" key={p.slug} onSubmit={(e) => {
                e.preventDefault();
                invia({ azione: "pack_salva", slug: p.slug, ...campi(e.currentTarget) }, `k${p.slug}`, `Pacchetto ${p.nome} salvato`);
              }}>
                <div className="cre-piano-h">
                  <b>{p.nome}</b><code>{p.slug}</code>
                  {margine !== null && (
                    <span className={margine >= 0 ? "adm-pill good" : "adm-pill bad"}>
                      margine {eur(margine)}
                    </span>
                  )}
                  {ric !== null && (
                    <span className={ric >= 0 ? "adm-pill good" : "adm-pill bad"}>
                      ricarico {(ric * 100).toFixed(1).replace(".", ",")}%
                    </span>
                  )}
                </div>
                <div className="cre-tre">
                  <label><span>Nome</span><input name="nome" defaultValue={p.nome} /></label>
                  <label><span>Prezzo €</span><input name="prezzo_eur" type="number" step="1" defaultValue={p.prezzo_eur} /></label>
                  <label><span>Valore €</span><input name="valore_eur" type="number" step="1" defaultValue={p.valore_eur} /></label>
                </div>
                <label><span>ID prodotto su Whop</span><input name="whop_plan_id" defaultValue={p.whop_plan_id ?? ""} placeholder="prod_..." /></label>
                <button className="lp2-cta" type="submit" disabled={busy === `k${p.slug}`}>
                  {busy === `k${p.slug}` ? "…" : "Salva"}
                </button>
              </form>
            );
          })}
        </div>
      </div>

      {/* ── I conti dei clienti ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Come paga ogni account</h3>
          <span className="tk-muted">chiave sua, o crediti nostri</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Account</th><th>Modo</th><th style={{ textAlign: "right" }}>Saldo</th>
                <th style={{ textAlign: "right" }}>Comprato</th><th style={{ textAlign: "right" }}>Consumato</th><th>Whop</th><th></th></tr>
            </thead>
            <tbody>
              {conti.map((c) => (
                <tr key={c.brand}>
                  <td><b>{c.name}</b> <span className="tk-muted">{c.brand}</span></td>
                  <td>
                    <select defaultValue={c.modo} disabled={busy === `m${c.brand}`}
                      onChange={(e) => invia({ azione: "modo", brand: c.brand, modo: e.target.value }, `m${c.brand}`, "Modo aggiornato")}>
                      <option value="kie_diretto">chiave sua (KIE)</option>
                      <option value="jarvis">crediti nostri</option>
                    </select>
                  </td>
                  <td style={{ textAlign: "right" }} className={c.modo === "jarvis" ? (c.saldo > 0 ? "tk-good" : "tk-bad") : "tk-muted"}>
                    {c.modo === "jarvis" ? eur(c.saldo) : "—"}
                  </td>
                  <td style={{ textAlign: "right" }} className="tk-muted">{eur(c.accreditato)}</td>
                  <td style={{ textAlign: "right" }} className="tk-muted">{eur(Math.abs(c.consumato))}</td>
                  <td className="tk-muted">{c.whop ? c.whop.slice(0, 14) + "…" : "—"}</td>
                  <td className="cre-az">
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const f = campi(e.currentTarget);
                      invia({ azione: "accredita", brand: c.brand, importo: f.importo, tipo: "correzione", nota: "accredito manuale" },
                        `ac${c.brand}`, `Accreditati ${f.importo} € a ${c.name}`);
                    }} style={{ display: "flex", gap: 5 }}>
                      <input className="cre-peso" name="importo" type="number" step="1" placeholder="€" required />
                      <button className="skl-ghost" type="submit" disabled={busy === `ac${c.brand}`}>Accredita</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── La mappa Whop ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Prodotti Whop</h3>
          <span className="tk-muted">cosa deve fare il sistema quando quel prodotto viene pagato</span>
        </div>
        <form className="skl-sotto" onSubmit={(e) => {
          e.preventDefault();
          invia({ azione: "whop_mappa", ...campi(e.currentTarget) }, "wm", "Prodotto mappato");
        }}>
          <div className="cre-tre">
            <label><span>ID su Whop</span><input name="whop_id" required placeholder="plan_xxx / prod_xxx" /></label>
            <label><span>Vende</span>
              <select name="tipo" defaultValue="abbonamento">
                <option value="abbonamento">un abbonamento</option>
                <option value="crediti">un pacchetto crediti</option>
              </select>
            </label>
            <label><span>Corrisponde a</span>
              <select name="target">
                <optgroup label="Piani">{piani.map((p) => <option key={p.slug} value={p.slug}>{p.nome}</option>)}</optgroup>
                <optgroup label="Pacchetti">{pacchetti.map((p) => <option key={p.slug} value={p.slug}>{p.nome}</option>)}</optgroup>
              </select>
            </label>
            <label><span>Link di checkout (facoltativo)</span>
              <input name="checkout_url" type="url" placeholder="https://whop.com/checkout/…" /></label>
          </div>
          <button className="lp2-cta" type="submit" disabled={busy === "wm"}>{busy === "wm" ? "…" : "Mappa"}</button>
        </form>
        {prodotti.length > 0 && (
          <div className="cre-codici" style={{ marginTop: 12 }}>
            {prodotti.map((p) => (
              <span className="cre-codice" key={p.whop_id}>
                <code>{p.whop_id}</code> → {p.tipo} · {p.target}
                {p.checkout_url && (
                  <a href={p.checkout_url} target="_blank" rel="noreferrer" style={{ marginLeft: 8 }}>link ↗</a>
                )}
                <button className="skl-ghost" style={{ marginLeft: 8, padding: "2px 8px", fontSize: 10.5 }}
                  onClick={() => invia({ azione: "whop_mappa_elimina", whop_id: p.whop_id }, `wd${p.whop_id}`, "Mappatura rimossa")}>
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Ordini ── */}
      {ordini.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head"><h3>Ricariche vendute</h3></div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Quando</th><th>Account</th><th>Pacchetto</th>
                  <th style={{ textAlign: "right" }}>Pagato</th><th style={{ textAlign: "right" }}>Valore</th><th>Da</th></tr>
              </thead>
              <tbody>
                {ordini.map((o) => (
                  <tr key={o.id}>
                    <td className="tk-muted">{giorno(o.creato_il)}</td>
                    <td>{o.brand}</td>
                    <td className="tk-muted">{o.pack_slug ?? "—"}</td>
                    <td style={{ textAlign: "right" }}>{eur(Number(o.prezzo_eur))}</td>
                    <td style={{ textAlign: "right" }}>{eur(Number(o.valore_eur))}</td>
                    <td className="tk-muted">{o.provider}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Eventi ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Eventi Whop</h3>
          <span className="tk-muted">tutto quello che arriva, anche ciò che non sappiamo gestire</span>
        </div>
        <div className="adm-registro">
          {eventi.map((e) => (
            <div className={`adm-riga-reg ${e.esito === "errore" || e.esito === "da_abbinare" ? "errore" : "ok"}`} key={e.webhook_id}>
              <span className="adm-reg-quando">{giorno(e.ricevuto_il)}</span>
              <span className="adm-reg-chi">{e.brand ?? "—"}</span>
              <span className="adm-reg-cosa">
                {e.tipo}<em> · {e.esito}</em>
                {e.errore && <em className="tk-bad"> · {e.errore}</em>}
              </span>
              {(e.esito === "da_abbinare" || e.esito === "errore") && (
                <select defaultValue="" disabled={busy === `ev${e.webhook_id}`}
                  onChange={(ev) => ev.target.value && invia(
                    { azione: "evento_abbina", webhook_id: e.webhook_id, brand: ev.target.value },
                    `ev${e.webhook_id}`, "Evento abbinato"
                  )}>
                  <option value="">abbina a…</option>
                  {conti.map((c) => <option key={c.brand} value={c.brand}>{c.name}</option>)}
                </select>
              )}
            </div>
          ))}
          {!eventi.length && (
            <p className="tk-muted">
              Nessun evento ancora. Quando Whop chiamerà il webhook, ogni chiamata comparirà
              qui — anche quelle rifiutate per firma non valida restano nei log del server.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
