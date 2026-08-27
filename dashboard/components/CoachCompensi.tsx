"use client";

// Il compenso di un coach, mese per mese.
//
// Tre cose che questa tabella deve fare, e nessuna è «mostrare un totale»:
//
// 1. **le voci restano separate.** Fisso, call, studenti, gate,
//    completamenti. Un totale solo non si contesta: si accetta o si litiga;
// 2. **il dovuto non è mai zero per mancanza di contratto.** Senza contratto
//    in vigore è ignoto, e lo dice — zero significherebbe «non ti devo
//    niente», che è un'altra risposta;
// 3. **il contratto non si modifica: se ne apre uno nuovo.** Cambiare una
//    tariffa in luogo riscriverebbe anche quello che si doveva sei mesi fa.
//
// Il simulatore accanto risponde a una domanda diversa e legittima: «se
// cambio la tariffa per call, quanto mi cambia il mese scorso». Le azioni
// sono quelle vere, contate dalla vista: si cambiano solo i prezzi.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { simulaContratto, type Tariffe } from "@/lib/delivery-conti";

type Compenso = {
  mese: string; fisso: number; call_fatte: number; da_call: number;
  studenti_seguiti: number; da_studenti: number; gate_passate: number; da_gate: number;
  completamenti: number; da_completamenti: number;
  dovuto: number; pagato: number; residuo: number; contratto_mancante: boolean;
};

type Contratto = Tariffe & { id: number; valid_from: string; valid_to: string | null; nota: string | null };

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const n2 = (v: unknown) => Number(v ?? 0);
const mese = (v: string) =>
  new Date(v).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function CoachCompensi({ coachId, compensi, contratti, vigenteId }: {
  coachId: number; compensi: Compenso[]; contratti: Contratto[]; vigenteId: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [nuovoContratto, setNuovoContratto] = useState(false);
  const [paga, setPaga] = useState<string | null>(null);
  const [simula, setSimula] = useState<string | null>(null);

  const vigente = contratti.find((c) => c.id === vigenteId) ?? null;
  const [tariffe, setTariffe] = useState<Tariffe>({
    fisso_mensile: n2(vigente?.fisso_mensile), per_call: n2(vigente?.per_call),
    per_studente_mese: n2(vigente?.per_studente_mese), bonus_gate: n2(vigente?.bonus_gate),
    bonus_completamento: n2(vigente?.bonus_completamento),
  });

  const meseSimulato = compensi.find((c) => c.mese === simula);
  const simulato = useMemo(() => meseSimulato ? simulaContratto(tariffe, {
    call_fatte: meseSimulato.call_fatte, studenti_seguiti: meseSimulato.studenti_seguiti,
    gate_passate: meseSimulato.gate_passate, completamenti: meseSimulato.completamenti,
  }) : null, [tariffe, meseSimulato]);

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
      <section className="del-blocco">
        <h2>Compensi</h2>

        {compensi.length === 0 ? (
          <p className="kb-vuoto">Nessun mese con call fatte: non c'è ancora niente da calcolare.</p>
        ) : (
          <div className="del-tab">
            <table>
              <thead>
                <tr>
                  <th>mese</th><th className="n">fisso</th>
                  <th className="n">call</th><th className="n">studenti</th>
                  <th className="n">gate</th><th className="n">fine percorso</th>
                  <th className="n">dovuto</th><th className="n">pagato</th><th className="n">residuo</th><th />
                </tr>
              </thead>
              <tbody>
                {compensi.map((c) => (
                  <tr key={c.mese} className={c.contratto_mancante ? "del-riga-male" : ""}>
                    <td>{mese(c.mese)}</td>
                    <td className="n">{eur.format(n2(c.fisso))}</td>
                    <td className="n">{c.call_fatte} · {eur.format(n2(c.da_call))}</td>
                    <td className="n">{c.studenti_seguiti} · {eur.format(n2(c.da_studenti))}</td>
                    <td className="n">{c.gate_passate} · {eur.format(n2(c.da_gate))}</td>
                    <td className="n">{c.completamenti} · {eur.format(n2(c.da_completamenti))}</td>
                    <td className="n">
                      {c.contratto_mancante
                        ? <span className="del-male" title="Nessun contratto copre questo mese">ignoto</span>
                        : <b>{eur.format(n2(c.dovuto))}</b>}
                    </td>
                    <td className="n">{eur.format(n2(c.pagato))}</td>
                    <td className="n">{n2(c.residuo) !== 0 ? <b className="del-male">{eur.format(n2(c.residuo))}</b> : "—"}</td>
                    <td className="n">
                      <button className="kb-link" type="button" onClick={() => setPaga(c.mese)}>paga</button>
                      {" · "}
                      <button className="kb-link" type="button" onClick={() => setSimula(simula === c.mese ? null : c.mese)}>
                        simula
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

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
              <input name="importo" type="number" step="0.01" placeholder="importo €"
                     defaultValue={n2(compensi.find((c) => c.mese === paga)?.residuo).toFixed(2)} required autoFocus />
              <input name="pagato_il" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
              <input name="nota" placeholder="nota (facoltativa)" />
            </div>
            <div className="kb-nuovo-azioni">
              <button className="tk-btn" type="submit" disabled={busy}>{busy ? "salvo…" : "registra"}</button>
              <button className="kb-link" type="button" onClick={() => setPaga(null)}>annulla</button>
            </div>
          </form>
        )}

        {/* Il simulatore: azioni vere, prezzi ipotetici. */}
        {simulato && meseSimulato && (
          <div className="del-sim">
            <b>Se {mese(meseSimulato.mese)} avesse avuto queste tariffe</b>
            <div className="del-sim-campi">
              {([
                ["fisso_mensile", "fisso al mese"], ["per_call", "per call"],
                ["per_studente_mese", "per studente"], ["bonus_gate", "per gate"],
                ["bonus_completamento", "fine percorso"],
              ] as const).map(([k, l]) => (
                <label key={k}>
                  <span>{l}</span>
                  <input type="number" step="1" value={tariffe[k]}
                         onChange={(e) => setTariffe((t) => ({ ...t, [k]: Number(e.target.value) || 0 }))} />
                </label>
              ))}
            </div>
            <p className="del-sim-out">
              <b>{eur.format(simulato.totale)}</b>
              {" invece di "}
              {meseSimulato.contratto_mancante ? "ignoto" : eur.format(n2(meseSimulato.dovuto))}
              {simulato.per_call_effettivo != null && (
                <span className="tk-muted"> · {eur.format(simulato.per_call_effettivo)} a call</span>
              )}
            </p>
            <p className="tk-muted">
              Le azioni sono quelle vere ({meseSimulato.call_fatte} call, {meseSimulato.studenti_seguiti} studenti):
              cambiano solo i prezzi. Per applicarle davvero si apre un contratto nuovo.
            </p>
          </div>
        )}
      </section>

      <section className="del-blocco">
        <h2>
          Contratti
          <span className="tk-muted">un contratto non si modifica: se ne apre uno nuovo</span>
        </h2>

        {contratti.length === 0 ? (
          <p className="kb-vuoto">Nessun contratto: finché non ce n'è uno, il dovuto resta ignoto.</p>
        ) : (
          <ul className="kb-lista">
            {contratti.map((c) => (
              <li key={c.id}>
                <span className="kb-lista-e">
                  dal {giorno(c.valid_from)}{c.valid_to ? ` al ${giorno(c.valid_to)}` : ""}
                </span>
                {!c.valid_to && <span className="kb-tag redattore">in vigore</span>}
                <span className="kb-lista-n">
                  {eur.format(n2(c.fisso_mensile))}/mese · {eur.format(n2(c.per_call))} a call
                  {" · "}{eur.format(n2(c.per_studente_mese))} a studente
                  {" · "}{eur.format(n2(c.bonus_gate))} a gate
                  {" · "}{eur.format(n2(c.bonus_completamento))} a fine percorso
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
              <label><span>fisso al mese</span><input name="fisso_mensile" type="number" step="1" defaultValue={tariffe.fisso_mensile} /></label>
              <label><span>per call</span><input name="per_call" type="number" step="1" defaultValue={tariffe.per_call} /></label>
              <label><span>per studente</span><input name="per_studente_mese" type="number" step="1" defaultValue={tariffe.per_studente_mese} /></label>
              <label><span>per gate</span><input name="bonus_gate" type="number" step="1" defaultValue={tariffe.bonus_gate} /></label>
              <label><span>fine percorso</span><input name="bonus_completamento" type="number" step="1" defaultValue={tariffe.bonus_completamento} /></label>
            </div>
            <input name="nota" placeholder="Cosa è cambiato e perché (facoltativo)" />
            <p className="tk-muted">
              Il contratto in vigore viene chiuso il giorno prima: i mesi già passati continuano
              a calcolarsi con le tariffe di allora.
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
