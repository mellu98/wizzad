"use client";

// Il maturato di un coach, mese per mese, come lo dice il contratto.
//
// Quattro voci separate, e restano separate: **ore**, **tranche 1**,
// **tranche 2**, **bonus**. Un totale solo non si contesta — si accetta o si
// litiga — e queste sono le righe che una persona guarda per capire se il
// mese le torna.
//
// Due colonne che sembrano contabilità e invece sono le due regole più
// facili da sbagliare del contratto:
//
// - **ore dentro la fee**: le ore su un cliente che ha una fee di Pack NON
//   si pagano a ora. Contarle qui è come si scopre se una fee è tarata bene;
// - **liquidazione**: tutto il maturato del mese si paga il 5 del successivo,
//   in un bonifico solo. Non alla chiusura del singolo cliente.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Compenso = {
  mese: string; livello: number | null; tariffa_oraria: number | null;
  ore_a_ora: number; ore_dentro_fee: number; da_ore: number;
  clienti_assegnati: number; da_tranche1: number;
  percorsi_chiusi: number; da_tranche2: number;
  da_bonus: number; dovuto: number; pagato: number; residuo: number;
  contratto_mancante: boolean; liquidazione: string; rendiconto_entro: string;
};
type Contratto = {
  id: number; valid_from: string; valid_to: string | null;
  livello: number; tariffa_oraria: number;
  upsell_pct: number; dfy_pct: number; garanzia_pct: number;
  bonus_recensione: number; bonus_recensione_video: number;
  soglia_call: number; soglia_punteggio: number; nota: string | null;
};
type Livello = {
  livello: number; soglia_call: number; soglia_punteggio: number;
  call_valutate: number; call_alte: number; mancanti: number;
  ultima_alta_il: string | null; livello2_dal: string | null;
};

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

/** Da cosa viene il dovuto, in una riga: solo le voci che hanno un valore. */
function voci(c: Compenso): string[] {
  const v: string[] = [];
  if (Number(c.ore_a_ora ?? 0) > 0) v.push(`${Number(c.ore_a_ora).toLocaleString("it-IT")} h · ${eur.format(Number(c.da_ore ?? 0))}`);
  if (c.clienti_assegnati > 0) v.push(`${c.clienti_assegnati} assegnati · ${eur.format(Number(c.da_tranche1 ?? 0))}`);
  if (c.percorsi_chiusi > 0) v.push(`${c.percorsi_chiusi} chiusi · ${eur.format(Number(c.da_tranche2 ?? 0))}`);
  if (Number(c.da_bonus ?? 0) !== 0) v.push(`bonus ${eur.format(Number(c.da_bonus))}`);
  return v;
}
const n2 = (v: unknown) => Number(v ?? 0);
const mese = (v: string) => new Date(v).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function CoachCompensi({ coachId, compensi, contratti, vigenteId, livello }: {
  coachId: number; compensi: Compenso[]; contratti: Contratto[];
  vigenteId: number | null; livello: Livello | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [nuovoContratto, setNuovoContratto] = useState(false);
  const [paga, setPaga] = useState<string | null>(null);
  const [bonus, setBonus] = useState(false);

  const vigente = contratti.find((c) => c.id === vigenteId) ?? null;

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coach_id: coachId, ...payload }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return false; }
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  return (
    <>
      {/* Il livello: non è una decisione, è un conteggio. Vederlo mentre sale
          è metà del valore per chi lo sta scalando. */}
      {livello && (
        <section className="del-blocco">
          <h2>Livello <span className="tk-muted">il passaggio scatta da solo</span></h2>
          <div className="co-liv">
            <span className={`co-liv-b ${livello.livello >= 2 ? "due" : ""}`}>
              Livello {livello.livello}
            </span>
            {livello.livello >= 2 ? (
              <span className="tk-muted">Ore a tariffa piena più la fee per ogni Pack assegnato.</span>
            ) : (
              <>
                <span className="kb-barra grande">
                  <i style={{ width: `${Math.min(100, Math.round(livello.call_alte / Math.max(1, livello.soglia_call) * 100))}%` }} />
                </span>
                <span className="co-liv-n">
                  {livello.call_alte} su {livello.soglia_call} call di livello alto
                </span>
                {livello.livello2_dal ? (
                  <b className="del-bene">Livello 2 dal {giorno(livello.livello2_dal)}</b>
                ) : (
                  <span className="tk-muted">
                    ne mancano {livello.mancanti} · in autonomia e ≥ {livello.soglia_punteggio}/10 senza criticità
                  </span>
                )}
              </>
            )}
          </div>
          {livello.call_valutate > livello.call_alte && (
            <p className="tk-muted">
              {livello.call_valutate} valutate in tutto: le call sotto soglia o con criticità non
              contano, e non è retroattivo — il livello nuovo vale dal mese dopo.
            </p>
          )}
        </section>
      )}

      <section className="del-blocco">
        <h2>
          Maturato
          <span className="tk-muted">tutto il mese si liquida il 5 del successivo, in un bonifico solo</span>
        </h2>

        {compensi.length === 0 ? (
          <p className="kb-vuoto">Nessun mese con attività: non c'è ancora niente da calcolare.</p>
        ) : (
          <div className="del-tab">
            <table>
              <thead>
                <tr>
                  <th>mese</th><th>da cosa</th>
                  <th className="n">dovuto</th><th className="n">pagato</th><th className="n">residuo</th>
                  <th>bonifico</th><th />
                </tr>
              </thead>
              <tbody>
                {compensi.map((c) => (
                  <tr key={c.mese} className={c.contratto_mancante ? "del-riga-male" : ""}>
                    <td>
                      {mese(c.mese)}
                      {c.livello && <span className="kb-tag"> L{c.livello}</span>}
                    </td>
                    {/* Le voci su una riga sola invece che in cinque colonne:
                        undici colonne sono un muro, e le tre che si guardano
                        davvero sono dovuto, pagato, residuo. Il dettaglio
                        resta leggibile, non sparisce. */}
                    <td className="co-dacosa">
                      {voci(c).join(" · ") || <span className="tk-muted">niente</span>}
                      {n2(c.ore_dentro_fee) > 0 && (
                        <span className="tk-muted" title="Ore su percorsi che hanno gia una fee: non si sommano alle ore">
                          {" "}+ {n2(c.ore_dentro_fee).toLocaleString("it-IT")} h dentro la fee
                        </span>
                      )}
                    </td>
                    <td className="n">
                      {c.contratto_mancante
                        ? <span className="del-male" title="Nessun contratto copre questo mese">ignoto</span>
                        : <b>{eur.format(n2(c.dovuto))}</b>}
                    </td>
                    <td className="n">{eur.format(n2(c.pagato))}</td>
                    <td className="n">{n2(c.residuo) !== 0 ? <b className="del-male">{eur.format(n2(c.residuo))}</b> : "—"}</td>
                    <td>{giorno(c.liquidazione)}</td>
                    <td className="n">
                      <button className="kb-link" type="button" onClick={() => setPaga(c.mese)}>paga</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="kb-nuovo-azioni">
          <button className="kb-nuovo-apri min" type="button" onClick={() => setBonus(true)}>
            ＋ bonus, DFY o correzione
          </button>
        </div>

        {/* Il pagamento: si registra quello che è USCITO, non si ricalcola
            quello che era dovuto. */}
        {paga && (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            if (await post({ azione: "pagamento", mese: paga, importo: f.importo, pagato_il: f.pagato_il, nota: f.nota })) {
              setPaga(null);
            }
          }}>
            <b>Pagamento di {mese(paga)}</b>
            <div className="kb-nuovo-riga">
              <input name="importo" type="number" step="0.01" placeholder="importo €" required autoFocus
                     defaultValue={n2(compensi.find((c) => c.mese === paga)?.residuo).toFixed(2)} />
              <input name="pagato_il" type="date"
                     defaultValue={compensi.find((c) => c.mese === paga)?.liquidazione ?? new Date().toISOString().slice(0, 10)} />
              <input name="nota" placeholder="nota (facoltativa)" />
            </div>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>{busy ? "salvo…" : "registra"}</button>
              <button className="kb-link" type="button" onClick={() => setPaga(null)}>annulla</button>
            </div>
          </form>
        )}

        {/* I bonus maturano quando entrano i soldi, non quando si decide: la
            data è quella dell'incasso. */}
        {bonus && (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            if (await post({ azione: "bonus", ...f })) setBonus(false);
          }}>
            <div className="kb-nuovo-riga">
              <select name="tipo" defaultValue="upsell">
                <option value="upsell">upsell (% del Pack nuovo)</option>
                <option value="dfy">servizio DFY (% del ticket)</option>
                <option value="recensione">recensione Trustpilot</option>
                <option value="recensione_video">recensione + video</option>
                <option value="correzione">correzione (anche negativa)</option>
              </select>
              {/* Per upsell e DFY si scrive la BASE e la percentuale la mette
                  il contratto: così il conto si rifà a distanza di mesi. */}
              <input name="base" type="number" step="0.01" placeholder="base € (upsell/DFY)" />
              <input name="importo" type="number" step="0.01" placeholder="importo € (se lo forzi)" />
              <input name="maturato_il" type="date" required
                     defaultValue={new Date().toISOString().slice(0, 10)} />
            </div>
            <input name="nota" placeholder="Di chi e perché" />
            <p className="tk-muted">
              L&apos;upsell si calcola sul prezzo pieno del Pack nuovo, al netto delle commissioni di
              pagamento. Il DFY matura all&apos;incasso. Recensione scritta e video non si sommano.
            </p>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>registra</button>
              <button className="kb-link" type="button" onClick={() => setBonus(false)}>annulla</button>
            </div>
          </form>
        )}
      </section>

      <section className="del-blocco">
        <h2>
          Contratti
          <span className="tk-muted">un contratto non si modifica: se ne apre uno nuovo</span>
        </h2>

        {contratti.length === 0 ? (
          <p className="kb-vuoto">Nessun contratto: finché non ce n&apos;è uno, il dovuto resta ignoto.</p>
        ) : (
          <ul className="kb-lista">
            {contratti.map((c) => (
              <li key={c.id}>
                <span className="kb-lista-e">
                  dal {giorno(c.valid_from)}{c.valid_to ? ` al ${giorno(c.valid_to)}` : ""}
                </span>
                {!c.valid_to && <span className="kb-tag redattore">in vigore</span>}
                <span className="kb-tag">Livello {c.livello}</span>
                <span className="kb-lista-n">
                  {eur.format(n2(c.tariffa_oraria))}/ora · upsell {n2(c.upsell_pct)}%
                  {" · "}DFY {n2(c.dfy_pct)}% · garanzia +{n2(c.garanzia_pct)}%
                  {" · "}recensione {eur.format(n2(c.bonus_recensione))}/{eur.format(n2(c.bonus_recensione_video))}
                </span>
                {c.nota && <span className="kb-lista-nota">{c.nota}</span>}
              </li>
            ))}
          </ul>
        )}

        {nuovoContratto ? (
          <form className="kb-nuovo" onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
            if (await post({ azione: "contratto_crea", ...f })) setNuovoContratto(false);
          }}>
            <div className="del-sim-campi">
              <label><span>dal giorno</span><input name="valid_from" type="date" required
                     defaultValue={new Date().toISOString().slice(0, 10)} /></label>
              <label>
                <span>livello</span>
                <select name="livello" defaultValue={String((vigente?.livello ?? 1))}>
                  <option value="1">1 · in affiancamento</option>
                  <option value="2">2 · in autonomia, con fee</option>
                </select>
              </label>
              <label><span>€ / ora</span><input name="tariffa_oraria" type="number" step="1"
                     defaultValue={vigente?.tariffa_oraria ?? 20} /></label>
              <label><span>upsell %</span><input name="upsell_pct" type="number" step="0.1"
                     defaultValue={vigente?.upsell_pct ?? 2.5} /></label>
              <label><span>DFY %</span><input name="dfy_pct" type="number" step="0.1"
                     defaultValue={vigente?.dfy_pct ?? 10} /></label>
              <label><span>garanzia %</span><input name="garanzia_pct" type="number" step="1"
                     defaultValue={vigente?.garanzia_pct ?? 50} /></label>
              <label><span>recensione €</span><input name="bonus_recensione" type="number" step="1"
                     defaultValue={vigente?.bonus_recensione ?? 25} /></label>
              <label><span>+ video €</span><input name="bonus_recensione_video" type="number" step="1"
                     defaultValue={vigente?.bonus_recensione_video ?? 75} /></label>
              <label><span>call per il L2</span><input name="soglia_call" type="number" step="1"
                     defaultValue={vigente?.soglia_call ?? 10} /></label>
              <label><span>soglia punti</span><input name="soglia_punteggio" type="number" step="1"
                     defaultValue={vigente?.soglia_punteggio ?? 8} /></label>
            </div>
            <input name="nota" placeholder="Cosa è cambiato e perché (facoltativo)" />
            <p className="tk-muted">
              Il contratto in vigore viene chiuso il giorno prima: i mesi già passati continuano a
              calcolarsi con le tariffe di allora.
            </p>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>{busy ? "salvo…" : "apri il contratto"}</button>
              <button className="kb-link" type="button" onClick={() => setNuovoContratto(false)}>annulla</button>
            </div>
          </form>
        ) : (
          <button className="kb-nuovo-apri min" type="button" onClick={() => setNuovoContratto(true)}>
            ＋ contratto nuovo
          </button>
        )}

        {errore && <div className="mk-errore">{errore}</div>}
      </section>
    </>
  );
}
