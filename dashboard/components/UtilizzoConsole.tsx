"use client";

// Chi consuma, con che margine, e la cassa dei crediti.
//
// Due tavoli e una regola sola che li tiene insieme: **il saldo non è una
// colonna**. Ogni movimento qui sotto è una riga del libro mastro, accrediti e
// storni compresi — non esiste un campo «saldo» da correggere a mano, e non
// deve esistere: su soldi di un cliente, un saldo scritto diverge al primo
// aggiornamento perso, e divergere significa dovergliene o rubargliene.
//
// Lo storno è un accredito negativo, non una cancellazione. Cancellare una
// riga toglierebbe la prova che quei soldi sono passati; uno storno lascia
// entrambe, e la somma resta giusta.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Conti = {
  valore: number; costo: number | null; ricavo: number | null;
  ricarico: number | null; ricaricoPct: number | null;
};
type Account = {
  brand: string; name: string; modo: string; piano: string; stato: string;
  valore: number; generazioni: number; media: number;
  picco: { day: string; valore: number } | null;
  tetto: number | null; piccoSulTetto: number | null;
  saldo: number | null; giorniAlSaldoZero: number | null;
  prezzoUnitario: number | null; prezzoStimato: boolean;
  c: Conti;
};
type Movimento = {
  id: number; brand: string; tipo: string; importo: number;
  nota: string | null; attore: string | null; quando: string;
};

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);
const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(0)}%`);
const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const TIPO: Record<string, string> = {
  acquisto: "acquisto", bonus: "bonus", premio: "premio",
  rimborso: "rimborso", correzione: "correzione", consumo: "consumo", storno: "storno",
};

export default function UtilizzoConsole({
  accounts, movimenti, giorni, costoUnitario, prezzoMedio,
}: {
  accounts: Account[]; movimenti: Movimento[]; giorni: number;
  costoUnitario: number | null; prezzoMedio: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function invia(corpo: Record<string, unknown>, chiave: string, messaggio: string) {
    setBusy(chiave); setErrore(null); setOk(null);
    try {
      const r = await fetch("/api/admin/utilizzo", {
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

      {/* ── Chi consuma ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Chi consuma</h3>
          <span className="tk-muted">ultimi {giorni} giorni · tetto = velocità, saldo = totale</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Account</th><th>Paga</th>
                <th style={{ textAlign: "right" }}>Consumato</th>
                <th style={{ textAlign: "right" }}>Al giorno</th>
                <th>Picco sul tetto</th>
                <th style={{ textAlign: "right" }}>Saldo</th>
                <th style={{ textAlign: "right" }}>Ricarico</th>
                <th>Tetto €/g</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.brand}>
                  <td>
                    <b>{a.name}</b> <span className="tk-muted">{a.brand}</span>
                    <em className="cre-da">{a.piano}{a.stato !== "active" ? ` · ${a.stato}` : ""}</em>
                  </td>
                  <td className={a.modo === "jarvis" ? "" : "tk-muted"}>
                    {a.modo === "jarvis" ? "crediti nostri" : "chiave sua"}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {eur(a.valore)}
                    <em className="cre-da">{a.generazioni} gen.</em>
                  </td>
                  <td style={{ textAlign: "right" }} className="tk-muted">{eur(a.media)}</td>
                  <td>
                    {a.piccoSulTetto === null ? (
                      <span className="tk-muted">{a.tetto === null ? "tetto non impostato" : a.tetto === 0 ? "fermo" : "—"}</span>
                    ) : (
                      <span className="ut-tetto" title={`picco ${eur(a.picco!.valore)} su un tetto di ${eur(a.tetto!)}`}>
                        <b>
                          <i style={{ width: `${Math.min(100, a.piccoSulTetto * 100)}%` }}
                            className={a.piccoSulTetto >= 0.9 ? "pieno" : ""} />
                        </b>
                        <em>{pct(Math.min(1, a.piccoSulTetto))}</em>
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}
                    className={a.saldo === null ? "tk-muted" : a.saldo > 0 ? "tk-good" : "tk-bad"}>
                    {a.saldo === null ? "—" : eur(a.saldo)}
                    {a.giorniAlSaldoZero !== null && (
                      <em className="cre-da">
                        {a.giorniAlSaldoZero === 0 ? "finito" : `~${a.giorniAlSaldoZero} g a questo ritmo`}
                      </em>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}
                    className={a.c.ricarico === null ? "tk-muted" : a.c.ricarico >= 0 ? "tk-good" : "tk-bad"}>
                    {a.c.ricarico === null ? "—" : eur(a.c.ricarico)}
                    <em className="cre-da">
                      {a.modo !== "jarvis" ? "paga il fornitore" : a.prezzoStimato ? "prezzo medio" : pct(a.c.ricaricoPct)}
                    </em>
                  </td>
                  <td>
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const f = campi(e.currentTarget);
                      invia({ azione: "tetto", brand: a.brand, tetto: f.tetto }, `t${a.brand}`, `Tetto di ${a.name} aggiornato`);
                    }} style={{ display: "flex", gap: 5 }}>
                      <input className="cre-peso" name="tetto" type="number" step="1" min="0"
                        defaultValue={a.tetto ?? 0} />
                      <button className="skl-ghost" type="submit" disabled={busy === `t${a.brand}`}>ok</button>
                    </form>
                  </td>
                  <td className="cre-az">
                    <form onSubmit={(e) => {
                      e.preventDefault();
                      const f = campi(e.currentTarget);
                      const imp = Number(f.importo);
                      invia({
                        azione: imp < 0 ? "storna" : "accredita", brand: a.brand,
                        importo: Math.abs(imp), tipo: f.tipo, nota: f.nota || null,
                      }, `c${a.brand}`, imp < 0
                        ? `Stornati ${eur(Math.abs(imp))} a ${a.name}`
                        : `Accreditati ${eur(imp)} a ${a.name}`)
                        .then((esito) => { if (esito) (document.getElementById(`f${a.brand}`) as HTMLFormElement)?.reset(); });
                    }} id={`f${a.brand}`} style={{ display: "flex", gap: 5 }}>
                      <input className="cre-peso" name="importo" type="number" step="1" placeholder="±€" required
                        title="positivo accredita, negativo storna" />
                      <select name="tipo" defaultValue="correzione" className="cre-peso">
                        <option value="correzione">correzione</option>
                        <option value="acquisto">acquisto</option>
                        <option value="bonus">bonus</option>
                        <option value="premio">premio</option>
                        <option value="rimborso">rimborso</option>
                      </select>
                      <input name="nota" placeholder="perché" style={{ width: 120 }} />
                      <button className="skl-ghost" type="submit" disabled={busy === `c${a.brand}`}>Applica</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!accounts.length && <tr><td colSpan={9} className="tk-muted">Nessun account.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="sim-note">
          Il <b>ricarico</b> esiste solo su chi compra crediti da noi: con la propria chiave il
          fornitore lo paga il cliente e un margine lì sarebbe inventato.
          {costoUnitario === null && " Manca una ricarica del pool: finché non c'è, quanto ti costa un euro di generazione non è calcolabile e la colonna resta vuota invece di indovinare."}
          {costoUnitario !== null && prezzoMedio === null && " Nessun pacchetto ancora venduto: il prezzo di vendita non esiste, quindi non c'è margine da mostrare."}
          {" "}Un importo <b>negativo</b> storna: resta scritto come movimento, non cancella quello di prima.
        </p>
      </div>

      {/* ── Il libro mastro ── */}
      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h3>Movimenti dei crediti</h3>
          <span className="tk-muted">tutta la piattaforma · il saldo è la somma di queste righe</span>
        </div>
        <div className="adm-registro">
          {movimenti.map((m) => (
            <div className={`adm-riga-reg ${m.importo < 0 && m.tipo !== "consumo" ? "errore" : "ok"}`} key={m.id}>
              <span className="adm-reg-quando">{quando(m.quando)}</span>
              <span className="adm-reg-chi">{m.brand}</span>
              <span className="adm-reg-cosa">
                {TIPO[m.tipo] ?? m.tipo}
                {m.nota && <em> · {m.nota}</em>}
                {m.attore && <em className="tk-muted"> · {m.attore}</em>}
              </span>
              <span className={m.importo >= 0 ? "tk-good" : "tk-muted"}>
                {m.importo >= 0 ? "+" : "−"}{eur(Math.abs(m.importo))}
              </span>
            </div>
          ))}
          {!movimenti.length && (
            <p className="tk-muted">
              Nessun movimento. Il libro mastro si popola da solo: ogni acquisto, ogni premio e
              ogni generazione pagata coi crediti lascia una riga qui.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
