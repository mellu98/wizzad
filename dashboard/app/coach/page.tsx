import Link from "next/link";
import { agenda, mieiCompensi, mieiStudenti } from "@/lib/coach";
import CoachAgenda from "@/components/CoachAgenda";
import CoachBarra from "@/components/CoachBarra";

export const dynamic = "force-dynamic";
export const metadata = { title: "La mia settimana" };

// La casa del coach.
//
// L'ordine della pagina è l'ordine della giornata, e non è una preferenza:
//
//   1. **la settimana** — call e task insieme, perché sono la stessa cosa su
//      una linea del tempo. È quello che si guarda al mattino;
//   2. **chi va richiamato** — gli studenti che stanno per perdersi: quasi
//      sempre non con un abbandono, ma con una call che nessuno ha fissato;
//   3. **i miei studenti** — l'elenco, che sta lì e non scappa;
//   4. **i soldi** — in fondo, perché non cambiano cosa fai oggi. Ma ci sono,
//      e il coach li vede: un compenso che si scopre a fine mese non guida
//      nessuna decisione.
//
// Niente altro: questa persona non ha accesso al resto del software, e una
// pagina che accenna a stanze chiuse è una pagina che genera domande.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—";

export default async function CoachPage({
  searchParams,
}: { searchParams: Promise<{ da?: string }> }) {
  const { da } = await searchParams;
  const [dati, soldi, ag] = await Promise.all([mieiStudenti(), mieiCompensi(), agenda(da)]);

  if (!dati || !ag) {
    return (
      <>
        <CoachBarra />
        <main className="main co-solo">
          <div className="co-chiuso">
            <h1>Accesso non attivo</h1>
            <p>
              Questa area è dei coach abilitati. Se dovresti vederla, chiedi a chi gestisce
              l&apos;account di accendere l&apos;accesso sul tuo profilo.
            </p>
          </div>
        </main>
      </>
    );
  }

  const { io, studenti, allarmi: avvisi } = dati;
  const attivi = studenti.filter((s) => s.stato === "attivo");
  const daFare = ag.inRitardo.length + ag.daCaricare.length;

  return (
    <>
      <CoachBarra nome={io.nome} />
      <main className="main co-solo">
        <div className="tc-head">
          <div className="tc-kicker">LA MIA SETTIMANA</div>
          <h1 className="tc-title">Ciao {io.nome.split(" ")[0]}.</h1>
          <p className="tc-sub">
            {daFare > 0
              ? `${daFare} ${daFare === 1 ? "cosa è in ritardo" : "cose sono in ritardo"}. Sono in cima.`
              : attivi.length === 0
                ? "Non hai studenti attivi in questo momento."
                : `${attivi.length} ${attivi.length === 1 ? "percorso attivo" : "percorsi attivi"}, niente in ritardo.`}
          </p>
        </div>

        <CoachAgenda
          giorni={ag.giorni}
          inRitardo={ag.inRitardo}
          daCaricare={ag.daCaricare}
          senzaData={ag.senzaData}
          fatteOggi={ag.fatteOggi}
          da={ag.da}
          mese={ag.mese}
          anno={ag.anno}
          studenti={studenti.map((s) => ({ id: s.id, nome: s.nome }))}
        />

        {/* Chi va richiamato: la stessa regola della plancia, ristretta ai
            suoi. Una call non fissata è rosso, perché è così che i percorsi
            si perdono — non con un abbandono. */}
        {avvisi.length > 0 && (
          <section className="del-blocco">
            <h2>Da richiamare <span className="tk-muted">{avvisi.length}</span></h2>
            <ul className="del-allarmi">
              {avvisi.map((a, i) => (
                <li key={i} className={`del-al ${a.gravita}`}>
                  <Link href={`/coach/${a.studente_id}`} className="del-al-chi">{a.nome}</Link>
                  <span className="del-al-cosa">{a.cosa}</span>
                  <span className="del-al-fare">{a.fare}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="del-blocco">
          <h2>I miei studenti <span className="tk-muted">{studenti.length}</span></h2>
          {studenti.length === 0 ? (
            <p className="kb-vuoto">Nessuno studente assegnato. Li assegna chi gestisce il delivery.</p>
          ) : (
            <div className="co-studenti">
              {studenti.map((s) => (
                <Link key={s.id} className={`co-s ${s.stato !== "attivo" ? "spento" : ""}`} href={`/coach/${s.id}`}>
                  <div className="co-s-testa">
                    <b>{s.nome}</b>
                    <span className="kb-tag">{s.pacchetto}</span>
                  </div>

                  <span className="co-s-tappa">
                    {s.prossima.tappa
                      ? <>prossima: <b>({s.prossima.tappa.codice}) {s.prossima.tappa.nome}</b></>
                      : "percorso completo"}
                  </span>

                  <div className="co-s-numeri">
                    {/* Illimitate resta «illimitate»: un numero grande al suo
                        posto è una promessa che nessuno ha fatto. */}
                    <span>
                      <b className={s.conti.finite ? "del-male" : s.conti.agliSgoccioli ? "co-giallo" : ""}>
                        {s.conti.rimaste === null ? "∞" : s.conti.rimaste}
                      </b>
                      {s.conti.rimaste === null ? "illimitate" : s.conti.rimaste === 1 ? "call rimasta" : "call rimaste"}
                    </span>
                    <span><b>{s.giorni ?? "—"}</b>giorni dentro</span>
                    <span><b>{s.conti.fatte}</b>fatte</span>
                  </div>

                  <span className="co-s-quando">
                    {s.prossimaInCalendario
                      ? `in calendario il ${giorno(s.prossimaInCalendario)}`
                      : <b className="del-male">nessuna call fissata</b>}
                  </span>

                  {s.stadio && <span className="co-s-stadio">{s.stadio}</span>}
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Quanto deve ancora entrare: una riga, non una tabella. Sta in fondo
            perché non cambia cosa si fa oggi — ma quante call mancano al
            Livello 2 sì, e per quello non si deve aprire una pagina. */}
        {soldi && (
          <Link className="co-soldi" href="/coach/compensi">
            <b>{eur.format(soldi.daIncassare)}</b>
            <span>da incassare</span>
            {soldi.livello && soldi.livello.livello < 2 && soldi.livello.mancanti > 0 && (
              <span className="tk-muted">
                · {soldi.livello.mancanti === 1 ? "manca una call" : `mancano ${soldi.livello.mancanti} call`} al Livello 2
              </span>
            )}
            <span className="co-soldi-vai">vedi →</span>
          </Link>
        )}
      </main>
    </>
  );
}
