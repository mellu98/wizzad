import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import { leggiPlancia, NOME_PROBLEMA } from "@/lib/superadmin";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";
export const metadata = { title: "Problemi — Superadmin" };

// Cosa è rotto adesso, su tutti i tenant, in ordine di gravità.
//
// Niente allarmi inventati: ogni riga viene da un fatto registrato — una run
// finita in errore, una generazione fallita, una prenotazione di budget mai
// chiusa, un tetto a zero che blocca il lavoro, un pagamento insoluto.

const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const SPIEGA: Record<string, string> = {
  run_errore: "Un agente si è fermato con un errore. Il motivo è quello scritto: se si ripete, è configurazione, non sfortuna.",
  run_appesa: "Una run è «in corso» da più di un'ora: o il provider non ha mai risposto, o nessuno l'ha chiusa.",
  job_fallito: "Una generazione non è arrivata in fondo. La prenotazione di budget viene rilasciata, ma il cliente non ha il suo file.",
  prenotazione_appesa: "Budget prenotato e mai consolidato: sta occupando il tetto giornaliero di quel tenant senza motivo.",
  tetto_ai_zero: "Con il tetto a zero nessuna generazione può partire. Per un account attivo di solito è una dimenticanza.",
  tetto_fuori_piano: "Il tetto AI non corrisponde a quello del piano sottoscritto: o il piano è cambiato e il tetto no, o è stato toccato senza dichiararlo. Si riallinea dalla scheda account; un override voluto si dichiara impostandolo a mano (origine manuale) e la spia tace.",
  pagamento_insoluto: "Il pagamento risulta insoluto: decidi se sospendere o dare tempo.",
  margine_eroso: "La generazione di questo cliente si sta mangiando il suo canone. Non e' un errore tecnico: e' un prezzo sbagliato o un uso fuori scala, e si risolve alzando il piano o abbassando il tetto.",
  rubinetto_chiuso: "Il cliente paga un piano che eroga crediti ogni settimana e non ne ha mai ricevuto uno: manca la data di inizio ciclo. Si avvia dalla Crescita, con «avvia prova» o mettendo la data a mano.",
  coda_appesa: "Generazioni ferme in volo da oltre venti minuti. Spesso si chiudono da sole al giro di riconciliazione successivo; se restano, il budget prenotato resta occupato e la scena gira per sempre in pagina.",
};

export default async function ProblemiPage() {
  const { problemi, errore } = await leggiPlancia();
  const perTipo = [...new Set(problemi.map((p) => p.tipo))];

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Problemi</span></div>
      </div>
      <AdminNav problemi={problemi.length} />

      <Testata titolo={<>Cosa non va</>} aiuto={<><b>Fatti registrati, non allarmi</b>{" — "}{problemi.length === 0
            ? "Niente di aperto. Le run girano, le generazioni arrivano in fondo, i tetti sono impostati."
            : `${problemi.length} cose aperte su ${perTipo.length} tipi diversi, in ordine di gravità.`}</>} />

      {errore && <div className="panel"><p className="sim-note">Errore: {errore}</p></div>}

      {perTipo.map((tipo) => {
        const righe = problemi.filter((p) => p.tipo === tipo);
        return (
          <section style={{ marginTop: 18 }} key={tipo}>
            <div className="panel">
              <div className="panel-head">
                <h3>{NOME_PROBLEMA[tipo] ?? tipo}</h3>
                <span className="tk-muted">{righe.length}</span>
              </div>
              {SPIEGA[tipo] && <p className="sim-note" style={{ marginTop: 0 }}>{SPIEGA[tipo]}</p>}
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Tenant</th><th>Cosa</th><th>Quando</th></tr></thead>
                  <tbody>
                    {righe.map((p, i) => (
                      <tr key={i}>
                        <td>
                          {p.brand
                            ? <Link className="day-link" href={`/admin/account/${p.brand}`}>{p.brand}</Link>
                            : <span className="tk-muted">piattaforma</span>}
                        </td>
                        <td>{p.descrizione}</td>
                        <td className="tk-muted">{quando(p.quando)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
