"use client";

// I percorsi e le loro tappe, in una schermata sola.
//
// Tre regole, e nascono tutte dallo stesso posto — questa pagina è dove si
// decide cosa un coach farà in call:
//
// 1. **un percorso senza tappe si dichiara vuoto.** È il caso di done4you e
//    agency finché le loro mappe non sono scritte, e la risposta giusta non è
//    la mappa del mentorship: è «questa mappa manca, si scrive qui»;
// 2. **una tappa senza procedura collegata è un buco**, e si vede: il coach
//    apre quella call e non trova i materiali, la verifica non ha un metro e
//    la lettura della trascrizione non parte;
// 3. **si scrive dove si legge.** Nome e criteri si correggono in riga: una
//    procedura che si aggiusta leggendo le trascrizioni si corregge spesso, e
//    un modulo da aprire è un giro che non si fa.

import { useState } from "react";
import { useRouter } from "next/navigation";
import TappaProcedura from "@/components/TappaProcedura";
import type { PercorsoRiga, TappaRiga, Collegabile } from "@/lib/delivery-percorsi";

const TIPI = ["call", "loop", "gate", "asincrona"];
const FASI = ["A", "B", "C"];

export default function PercorsiTappe({ percorsi, pagine, orfane }: {
  percorsi: PercorsoRiga[]; pagine: Collegabile[]; orfane: TappaRiga[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [nuovaSu, setNuovaSu] = useState<string | null>(null);
  const [nuovoPercorso, setNuovoPercorso] = useState(false);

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

  const senzaProcedura = percorsi.reduce(
    (n, p) => n + p.tappe.filter((t) => !t.pagina_id).length, 0);

  return (
    <div className="pt">
      {errore && <div className="mk-errore">{errore}</div>}

      {senzaProcedura > 0 && (
        <p className="kb-nota">
          {senzaProcedura === 1
            ? "Una tappa non ha una procedura collegata."
            : `${senzaProcedura} tappe non hanno una procedura collegata.`}
          {" "}Finché manca, il coach apre quella call e non trova i materiali, e la
          verifica della trascrizione non ha un metro di confronto.
        </p>
      )}

      {percorsi.map((p) => (
        <section className="pt-p" key={p.id}>
          <div className="pt-p-testa">
            <div>
              <input className="dt-in pt-nome" defaultValue={p.nome}
                     onBlur={(e) => e.target.value.trim() !== p.nome
                       && post({ azione: "percorso_salva", id: p.id, nome: e.target.value })} />
              <span className="pt-cod">{p.codice}</span>
            </div>
            <span className="pt-conta">
              {p.tappe.length} {p.tappe.length === 1 ? "tappa" : "tappe"}
              {" · "}{p.studenti} {p.studenti === 1 ? "cliente attivo" : "clienti attivi"}
              {p.pacchetti.length > 0 && ` · ${p.pacchetti.join(", ")}`}
            </span>
          </div>

          <input className="dt-in pt-nota" defaultValue={p.nota ?? ""} placeholder="a cosa serve questo percorso"
                 onBlur={(e) => e.target.value.trim() !== (p.nota ?? "")
                   && post({ azione: "percorso_salva", id: p.id, nota: e.target.value })} />

          {p.tappe.length === 0 ? (
            <p className="pt-vuoto">
              Questa mappa non c&apos;è ancora. I clienti su questo percorso non ricevono
              nessuna prossima tappa — ed è la risposta giusta finché le call non sono
              scritte: mostrargli quelle di un altro percorso vorrebbe dire fargli fare
              una call che non devono fare.
            </p>
          ) : (
            <table className="pt-tab">
              <thead>
                <tr>
                  <th>codice</th><th>nome</th><th>tipo</th><th>fase</th>
                  <th>criterio di uscita</th><th>procedura</th><th />
                </tr>
              </thead>
              <tbody>
                {p.tappe.map((t) => (
                  <tr key={t.id} className={t.pagina_id ? "" : "senza"}>
                    <td className="pt-c">{t.codice}</td>
                    <td>
                      <input className="dt-in" defaultValue={t.nome}
                             onBlur={(e) => e.target.value.trim() !== t.nome
                               && post({ azione: "tappa_salva", id: t.id, nome: e.target.value })} />
                    </td>
                    <td>
                      <select className="dt-in" value={t.tipo}
                              onChange={(e) => post({ azione: "tappa_salva", id: t.id, tipo: e.target.value })}>
                        {TIPI.map((x) => <option key={x} value={x}>{x}</option>)}
                      </select>
                    </td>
                    <td className="pt-c">{t.fase}</td>
                    <td>
                      <input className="dt-in" defaultValue={t.criteri ?? ""} placeholder="cosa deve esistere per passare"
                             onBlur={(e) => e.target.value.trim() !== (t.criteri ?? "")
                               && post({ azione: "tappa_salva", id: t.id, criteri: e.target.value })} />
                    </td>
                    <td>
                      <TappaProcedura tappaId={t.id} paginaId={t.pagina_id} pagine={pagine} />
                    </td>
                    <td>
                      {/* Si elimina solo una tappa su cui nessuna call si
                          appoggia: il rifiuto arriva dal server, che è l'unico
                          che sa contarle. */}
                      <button className="kb-link pt-butta" type="button" disabled={busy}
                              onClick={() => post({ azione: "tappa_elimina", id: t.id })}>
                        elimina
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {nuovaSu === p.codice ? (
            <form className="dt-nuova-form pt-nuova" onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
              if (await post({ azione: "tappa_crea", percorso: p.codice, ...f })) setNuovaSu(null);
            }}>
              <input name="codice" placeholder="codice (0, 1, gate_a…)" required autoFocus style={{ width: 150 }} />
              <input name="nome" placeholder="Nome della tappa" required style={{ flex: "1 1 220px" }} />
              <select name="tipo" defaultValue="call">{TIPI.map((x) => <option key={x} value={x}>{x}</option>)}</select>
              <select name="fase" defaultValue="A">{FASI.map((x) => <option key={x} value={x}>fase {x}</option>)}</select>
              <input name="durata_min" type="number" min="0" placeholder="minuti" style={{ width: 90 }} />
              <button className="tk-btn" type="submit" disabled={busy}>aggiungi</button>
              <button className="kb-link" type="button" onClick={() => setNuovaSu(null)}>annulla</button>
            </form>
          ) : (
            <button className="kb-link" type="button" onClick={() => setNuovaSu(p.codice)}>
              ＋ una tappa in «{p.nome}»
            </button>
          )}
        </section>
      ))}

      {/* Le tappe di un percorso cancellato non spariscono: si vedono qui,
          perché una call registrata ci si appoggia ancora. */}
      {orfane.length > 0 && (
        <section className="pt-p">
          <div className="pt-p-testa"><div><b>Tappe senza percorso</b></div></div>
          <p className="pt-vuoto">
            Queste tappe hanno un percorso che non esiste più fra quelli dichiarati.
            Non sono state toccate: le call registrate ci si appoggiano ancora.
          </p>
          <ul className="pt-orfane">
            {orfane.map((t) => <li key={t.id}>({t.codice}) {t.nome} <span className="tk-muted">{t.percorso}</span></li>)}
          </ul>
        </section>
      )}

      {nuovoPercorso ? (
        <form className="dt-nuova-form pt-nuova" onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
          if (await post({ azione: "percorso_crea", ...f })) setNuovoPercorso(false);
        }}>
          <input name="codice" placeholder="codice (la linea del pacchetto)" required autoFocus style={{ width: 220 }} />
          <input name="nome" placeholder="Nome del percorso" required style={{ flex: "1 1 220px" }} />
          <button className="tk-btn" type="submit" disabled={busy}>aggiungi</button>
          <button className="kb-link" type="button" onClick={() => setNuovoPercorso(false)}>annulla</button>
        </form>
      ) : (
        <button className="kb-link" type="button" onClick={() => setNuovoPercorso(true)}>＋ un percorso</button>
      )}
    </div>
  );
}
