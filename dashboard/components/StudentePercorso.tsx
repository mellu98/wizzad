"use client";

// Il percorso di uno studente, tappa per tappa.
//
// Non è un elenco di call: è la MAPPA con sopra dove è arrivato. La
// differenza conta, perché la domanda vera non è «quante call ha fatto» ma
// «quanto manca e cosa viene dopo» — e su un elenco cronologico quella
// risposta bisogna ricostruirsela ogni volta.
//
// Le gate portano i loro criteri numerici: sono checkpoint, non tappe, e se
// non passano non si prosegue.

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Tappa = {
  id: number; codice: string; nome: string; tipo: string;
  settimana_da: number | null; settimana_a: number | null;
  criteri: string | null; pagina_id: number | null;
};
type Call = {
  id: number; quando: string; durata_min: number | null; stato: string;
  gate_esito: string | null; registrazione: string | null; recap_inviato: boolean;
  note: string | null; tappa_id: number | null; coach_id: number | null;
};
type Studente = {
  studente_id: number; nome: string; stato: string; profilo: string; pacchetto: string;
  coach: string | null; coach_id: number | null; iniziato_il: string | null; scade_il: string | null;
  ritardo_settimane: number | null; giorni_da_ultima: number | null; call_fatte: number;
};

const quandoBreve = (v: string) =>
  new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
const oraDi = (v: string) => new Date(v).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

export default function StudentePercorso({ studente, call, trascrizioni, tappe, coach }: {
  studente: Studente; call: Call[];
  trascrizioni: { id: number; titolo: string | null; quando: string | null; stato: string }[];
  tappe: Tappa[]; coach: { id: number; nome: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [nuova, setNuova] = useState<number | null>(null);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/delivery", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return false; }
      router.refresh();
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  const perTappa = new Map<number, Call[]>();
  const sciolte: Call[] = [];
  for (const c of call) {
    if (c.tappa_id == null) { sciolte.push(c); continue; }
    perTappa.set(c.tappa_id, [...(perTappa.get(c.tappa_id) ?? []), c]);
  }

  return (
    <>
      <div className="del-testa">
        <div>
          <h1 className="tc-title">{studente.nome}</h1>
          <p className="tc-sub">
            {studente.pacchetto === "brand_ready" ? "Brand Ready" : "6K in 60"}
            {" · "}
            {studente.profilo === "servizio" ? "profilo servizio" : "DTC · prodotto fisico"}
            {studente.coach && <> · segue {studente.coach}</>}
            {studente.iniziato_il && <> · dal {quandoBreve(studente.iniziato_il)}</>}
          </p>
        </div>
        <span className={`kb-tag ${studente.stato === "attivo" ? "redattore" : ""}`}>{studente.stato}</span>
      </div>

      {/* Il profilo servizio non è un dettaglio anagrafico: per lui le undici
          procedure reggono solo in parte, e va detto qui invece di scoprirlo
          alla quarta call. */}
      {studente.profilo === "servizio" && (
        <div className="del-nota">
          Profilo <b>servizio</b>: le undici procedure valgono per il DTC su prodotto fisico.
          Qui si applicano i principi e le 12 Dimensioni, non la struttura del percorso.
        </div>
      )}

      <div className="del-numeri">
        <span><b>{studente.call_fatte}</b> call fatte</span>
        <span>
          <b className={studente.ritardo_settimane && studente.ritardo_settimane > 0 ? "del-male" : "del-bene"}>
            {studente.ritardo_settimane == null ? "—" : studente.ritardo_settimane > 0 ? `+${studente.ritardo_settimane}` : "in pari"}
          </b> sul percorso
        </span>
        <span>
          <b>{studente.giorni_da_ultima ?? "—"}</b> giorni dall'ultima
        </span>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      <section className="del-blocco">
        <h2>Il percorso</h2>
        <ol className="del-mappa">
          {tappe.map((t) => {
            const sue = perTappa.get(t.id) ?? [];
            const fatta = sue.some((c) => c.stato === "fatta");
            const gateKo = sue.some((c) => c.gate_esito === "non passata");
            return (
              <li key={t.id} className={`del-tappa ${fatta ? "fatta" : ""} ${t.tipo === "gate" ? "gate" : ""} ${gateKo ? "ko" : ""}`}>
                <span className="del-tappa-seg">{fatta ? "✓" : t.tipo === "gate" ? "◇" : ""}</span>
                <div className="del-tappa-c">
                  <b>{t.codice !== "gate_a" && t.codice !== "gate_b" ? `${t.codice} · ` : ""}{t.nome}</b>
                  <span className="tk-muted">
                    {t.settimana_da != null && `sett. ${t.settimana_da}${t.settimana_a && t.settimana_a !== t.settimana_da ? `–${t.settimana_a}` : ""}`}
                    {t.tipo === "loop" && " · loop"}
                    {t.tipo === "asincrona" && " · asincrona"}
                  </span>
                  {t.criteri && <span className="del-criteri">{t.criteri}</span>}

                  {sue.map((c) => (
                    <div key={c.id} className="del-call">
                      <span>{quandoBreve(c.quando)} · {oraDi(c.quando)}</span>
                      <span className={`kb-tag ${c.stato === "fatta" ? "redattore" : ""}`}>{c.stato}</span>
                      {c.gate_esito && <span className={`kb-tag ${c.gate_esito === "passata" ? "redattore" : ""}`}>{c.gate_esito}</span>}
                      {c.registrazione && <a className="day-link" href={c.registrazione} target="_blank" rel="noreferrer">registrazione</a>}
                      {c.stato === "programmata" && (
                        <button className="kb-link" type="button" disabled={busy}
                                onClick={() => post({ azione: "call_salva", id: c.id, stato: "fatta" })}>
                          segna fatta
                        </button>
                      )}
                      {c.stato === "fatta" && t.tipo === "gate" && !c.gate_esito && (
                        <>
                          <button className="kb-link" type="button" disabled={busy}
                                  onClick={() => post({ azione: "call_salva", id: c.id, gate_esito: "passata" })}>
                            passata
                          </button>
                          <button className="kb-link rosso" type="button" disabled={busy}
                                  onClick={() => post({ azione: "call_salva", id: c.id, gate_esito: "non passata" })}>
                            non passata
                          </button>
                        </>
                      )}
                      {c.stato === "fatta" && !c.recap_inviato && (
                        <button className="kb-link" type="button" disabled={busy}
                                onClick={() => post({ azione: "call_salva", id: c.id, recap_inviato: true })}>
                          recap inviato
                        </button>
                      )}
                    </div>
                  ))}

                  {nuova === t.id ? (
                    <form className="del-call-form" onSubmit={async (e) => {
                      e.preventDefault();
                      const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
                      const ok = await post({
                        azione: "call_crea", studente_id: studente.studente_id, tappa_id: t.id,
                        quando: f.quando, coach_id: f.coach_id || studente.coach_id,
                        durata_min: f.durata_min || null, stato: f.stato, registrazione: f.registrazione,
                      });
                      if (ok) setNuova(null);
                    }}>
                      <input name="quando" type="datetime-local" required autoFocus />
                      <select name="stato" defaultValue="programmata">
                        <option value="programmata">programmata</option>
                        <option value="fatta">già fatta</option>
                      </select>
                      <select name="coach_id" defaultValue={studente.coach_id ?? ""}>
                        <option value="">— coach —</option>
                        {coach.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      </select>
                      <input name="durata_min" type="number" placeholder="min" style={{ width: 70 }} />
                      <input name="registrazione" placeholder="link registrazione" />
                      <button className="tk-btn" type="submit" disabled={busy}>ok</button>
                      <button className="kb-link" type="button" onClick={() => setNuova(null)}>annulla</button>
                    </form>
                  ) : (
                    <button className="kb-link" type="button" onClick={() => setNuova(t.id)}>＋ call</button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {sciolte.length > 0 && (
          <div className="del-sciolte">
            <b>Call senza tappa</b>
            <span className="tk-muted">
              agganciarle a una procedura è quello che rende leggibile il percorso: caricando la
              trascrizione la tappa viene riconosciuta da sola
            </span>
            <ul>
              {sciolte.map((c) => <li key={c.id}>{quandoBreve(c.quando)} · {c.stato}</li>)}
            </ul>
          </div>
        )}
      </section>

      {trascrizioni.length > 0 && (
        <section className="del-blocco">
          <h2>Trascrizioni</h2>
          <ul className="kb-lista">
            {trascrizioni.map((t) => (
              <li key={t.id}>
                <Link className="kb-lista-e day-link" href={`/admin/delivery/trascrizioni?apri=${t.id}`}>
                  {t.titolo ?? `Trascrizione #${t.id}`}
                </Link>
                <span className="kb-lista-n">{t.quando ?? ""}</span>
                <span className="kb-tag">{t.stato.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
