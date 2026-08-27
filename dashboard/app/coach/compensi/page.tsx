import Link from "next/link";
import { mieiCompensi } from "@/lib/coach";
import CoachBarra from "@/components/CoachBarra";

export const dynamic = "force-dynamic";
export const metadata = { title: "I miei compensi" };

// Quanto sto guadagnando, e per cosa.
//
// Semplice di proposito: un numero grande in cima — quello che deve ancora
// entrare — e sotto un mese per riga con le voci separate. Non è una
// contabilità: è la risposta a «cosa sto facendo e cosa no».
//
// Le voci restano separate perché un totale solo non si verifica: se il mese
// non torna, la riga sbagliata deve saltare all'occhio senza chiedere niente
// a nessuno.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const n = (v: unknown) => Number(v ?? 0);
const mese = (v: string) => new Date(v).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "long" }) : "—";

export default async function MieiCompensiPage() {
  const dati = await mieiCompensi();

  if (!dati) {
    return (
      <>
        <CoachBarra />
        <main className="main co-solo">
          <div className="co-chiuso">
            <h1>Accesso non attivo</h1>
            <p>Questa area è dei coach abilitati.</p>
          </div>
        </main>
      </>
    );
  }

  const { io, mesi, livello, daIncassare } = dati;
  const corrente = mesi[0] ?? null;

  return (
    <>
      <CoachBarra nome={io.nome} />
      <main className="main co-solo">
        <Link className="kb-back" href="/coach">← i miei studenti</Link>

        <div className="tc-head">
          <div className="tc-kicker">I MIEI COMPENSI</div>
          <h1 className="tc-title">Cosa hai maturato.</h1>
          <p className="tc-sub">
            Tutto il maturato di un mese si liquida <b>il 5 del mese successivo</b>, in un
            bonifico solo — non alla chiusura del singolo cliente. Le ore vanno rendicontate
            entro il 30: dopo, si intendono rinunciate.
          </p>
        </div>

        {/* Un numero solo, in cima: quello che deve ancora entrare. */}
        <div className="del-somma">
          <span className="del-somma-n">{eur.format(daIncassare)}</span>
          <span className="del-somma-l">
            {daIncassare > 0 ? "da incassare" : daIncassare < 0 ? "ricevuto in più" : "tutto incassato"}
          </span>
          {corrente && n(corrente.residuo) > 0 && (
            <span className="tk-muted">prossimo bonifico il {giorno(corrente.liquidazione)}</span>
          )}
        </div>

        {/* Il livello: non è una decisione di qualcuno, è un conteggio — e
            vederlo salire è la ragione per cui questa pagina è del coach. */}
        {livello && (
          <section className="del-blocco">
            <h2>Livello</h2>
            <div className="co-liv">
              <span className={`co-liv-b ${livello.livello >= 2 ? "due" : ""}`}>Livello {livello.livello}</span>
              {livello.livello >= 2 ? (
                <span className="tk-muted">
                  Ore a tariffa piena, più la fee per ogni percorso assegnato e chiuso.
                </span>
              ) : (
                <>
                  <span className="kb-barra grande">
                    <i style={{ width: `${Math.min(100, Math.round(livello.call_alte / Math.max(1, livello.soglia_call) * 100))}%` }} />
                  </span>
                  <span className="co-liv-n">{livello.call_alte} su {livello.soglia_call}</span>
                  {livello.livello2_dal
                    ? <b className="del-bene">Livello 2 dal {giorno(livello.livello2_dal)}</b>
                    : <span className="tk-muted">
                        {livello.mancanti === 1 ? "manca una call" : `mancano ${livello.mancanti} call`} di
                        livello alto: condotta in autonomia, almeno {livello.soglia_punteggio}/10, senza criticità
                      </span>}
                </>
              )}
            </div>
          </section>
        )}

        <section className="del-blocco">
          <h2>Mese per mese</h2>
          {mesi.length === 0 ? (
            <p className="kb-vuoto">
              Non c&apos;è ancora niente da calcolare: il maturato nasce dalle call fatte e dai
              percorsi assegnati.
            </p>
          ) : (
            <div className="co-mesi">
              {mesi.map((m) => {
                const voci: [string, string, string | null][] = [
                  ["Ore erogate", eur.format(n(m.da_ore)),
                   n(m.ore_a_ora) > 0
                     ? `${n(m.ore_a_ora).toLocaleString("it-IT")} h${m.tariffa_oraria ? ` × ${eur.format(n(m.tariffa_oraria))}` : ""}`
                     : null],
                  ["Percorsi assegnati", eur.format(n(m.da_tranche1)),
                   m.clienti_assegnati > 0 ? `${m.clienti_assegnati} · prima metà della fee` : null],
                  ["Percorsi chiusi", eur.format(n(m.da_tranche2)),
                   m.percorsi_chiusi > 0 ? `${m.percorsi_chiusi} · seconda metà della fee` : null],
                  ["Bonus", eur.format(n(m.da_bonus)), null],
                ];
                return (
                  <article key={m.mese} className="co-mese">
                    <div className="co-mese-testa">
                      <b>{mese(m.mese)}</b>
                      {m.livello && <span className="kb-tag">Livello {m.livello}</span>}
                      <span className="co-mese-tot">
                        {m.contratto_mancante
                          ? <span className="del-male" title="Nessun contratto copre questo mese">ignoto</span>
                          : eur.format(n(m.dovuto))}
                      </span>
                    </div>

                    <ul className="co-voci">
                      {voci.filter(([, v]) => v !== eur.format(0)).map(([nome, val, det]) => (
                        <li key={nome}>
                          <span>{nome}</span>
                          {det && <span className="tk-muted">{det}</span>}
                          <b>{val}</b>
                        </li>
                      ))}
                    </ul>

                    {/* La riga che spiega perché non tutte le ore sono pagate
                        a ora: quelle su un percorso a fee sono già dentro la
                        fee. Senza dirlo, il conto sembra sbagliato. */}
                    {n(m.ore_dentro_fee) > 0 && (
                      <p className="co-mese-nota">
                        {n(m.ore_dentro_fee).toLocaleString("it-IT")} h su percorsi che hanno già una
                        fee: quelle non si sommano alle ore, sono dentro la fee.
                      </p>
                    )}

                    <div className="co-mese-piede">
                      {n(m.pagato) > 0 && <span>pagato {eur.format(n(m.pagato))}</span>}
                      {n(m.residuo) > 0
                        ? <b>da incassare {eur.format(n(m.residuo))} · bonifico il {giorno(m.liquidazione)}</b>
                        : n(m.pagato) > 0 ? <span className="del-bene">✓ incassato</span> : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="tk-muted">
            Se un mese non ti torna, scrivilo entro 15 giorni: dopo, gli importi si intendono
            accettati.
          </p>
        </section>
      </main>
    </>
  );
}
