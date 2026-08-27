import Link from "next/link";
import { mieTask, mieiCompensi, mieiStudenti } from "@/lib/coach";
import CoachTask from "@/components/CoachTask";
import CoachBarra from "@/components/CoachBarra";

export const dynamic = "force-dynamic";
export const metadata = { title: "I miei studenti" };

// La casa del coach.
//
// Una domanda sola in cima — «chi devo richiamare oggi» — e sotto i suoi
// studenti con le tre cose che decidono la giornata: a che punto è, quante
// consulenze restano, quando lo risente.
//
// Niente altro: questa persona non ha accesso al resto del software, e una
// pagina che accenna a stanze chiuse è una pagina che genera domande.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—";

export default async function CoachPage() {
  const [dati, soldi, task] = await Promise.all([mieiStudenti(), mieiCompensi(), mieTask()]);

  if (!dati) {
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

  return (
    <>
      <CoachBarra nome={io.nome} />
      <main className="main co-solo">
        <div className="tc-head">
          <div className="tc-kicker">I MIEI STUDENTI</div>
          <h1 className="tc-title">Ciao {io.nome.split(" ")[0]}.</h1>
          <p className="tc-sub">
            {attivi.length === 0
              ? "Non hai studenti attivi in questo momento."
              : `${attivi.length} ${attivi.length === 1 ? "percorso attivo" : "percorsi attivi"}. In cima c'è quello che va fatto oggi.`}
          </p>
        </div>

        {/* Quanto deve ancora entrare: una riga, non una tabella. Il dettaglio
            sta nella sua pagina — qui serve solo a non doverla aprire per
            sapere se c'è qualcosa in sospeso. */}
        {soldi && soldi.daIncassare > 0 && (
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

        {/* Le cose da fare vengono prima degli studenti: sono quelle con una
            scadenza, e sono la specie che si dimentica. Gli studenti stanno
            lì e non scappano. */}
        {task.length > 0 && (
          <section className="del-blocco">
            <h2>Da fare <span className="tk-muted">{task.length}</span></h2>
            <CoachTask task={task} compatto />
          </section>
        )}

        {/* Chi va richiamato: la stessa regola della plancia, ristretta ai
            suoi. Una call non fissata è rosso, perché è così che i percorsi
            si perdono — non con un abbandono. */}
        {avvisi.length > 0 && (
          <section className="del-blocco">
            <h2>Da fare oggi</h2>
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

        {studenti.length === 0 ? (
          <p className="kb-vuoto">
            Nessuno studente assegnato. Li assegna chi gestisce il delivery.
          </p>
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
      </main>
    </>
  );
}
