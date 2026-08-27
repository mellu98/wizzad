import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { apriCoach } from "@/lib/delivery";
import CoachCompensi from "@/components/CoachCompensi";
import CoachAccesso from "@/components/CoachAccesso";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await apriCoach(Number(id));
  return { title: c ? `${c.coach.nome} — Delivery` : "Coach" };
}

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default async function CoachPage({ params }: { params: Promise<{ id: string }> }) {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const { id } = await params;
  const dati = await apriCoach(Number(id));
  if (!dati) notFound();
  const { coach, contratti, studenti, compensi, residuo, livello } = dati;

  // Il contratto in vigore è quello aperto: gli altri sono storia, e la
  // storia serve — è quello che rende ricalcolabile un mese di sei mesi fa.
  const vigente = contratti.find((c) => !c.valid_to) ?? null;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link>
          <Link href="/admin/delivery">Delivery</Link><span className="cur">coach</span>
        </div>
      </div>
      <AdminNav />
      <div>
        <Link className="kb-back" href="/admin/delivery/coach">← coach</Link>

        <div className="del-testa">
          <div>
            <h1 className="tc-title">{coach.nome}</h1>
            <p className="tc-sub">
              {coach.email}
              {coach.telefono && <> · {coach.telefono}</>}
              {coach.iniziato_il && <> · dal {giorno(coach.iniziato_il)}</>}
            </p>
          </div>
          <span className="kb-tag redattore">{coach.livello}</span>
          {coach.stato !== "attivo" && <span className="kb-tag">{coach.stato}</span>}
        </div>

        {/* Il numero che si guarda a fine mese, in cima e da solo. */}
        <div className="del-somma">
          <span className="del-somma-n">{eur.format(residuo)}</span>
          <span className="del-somma-l">
            {residuo > 0 ? "ancora da pagare" : residuo < 0 ? "pagato in più" : "in pari"}
          </span>
          {!vigente && (
            <span className="del-male">
              nessun contratto in vigore: il dovuto non è zero, è ignoto
            </span>
          )}
        </div>

        {/* L'interruttore sta in cima e non in fondo: «può entrare o no» è la
            prima domanda su una persona, non l'ultima. */}
        <CoachAccesso id={coach.id} acceso={coach.accesso} email={coach.email} />

        <CoachCompensi
          coachId={coach.id}
          compensi={compensi}
          contratti={contratti}
          vigenteId={vigente?.id ?? null}
          livello={livello}
        />

        <section className="del-blocco">
          <h2>Studenti seguiti <span className="tk-muted">{studenti.filter((s) => s.stato === "attivo").length} attivi</span></h2>
          {studenti.length === 0 ? (
            <p className="kb-vuoto">Nessuno studente assegnato.</p>
          ) : (
            <div className="del-tab">
              <table>
                <thead>
                  <tr><th>nome</th><th>dove sta</th><th className="n">call</th><th className="n">ritardo</th><th>stato</th></tr>
                </thead>
                <tbody>
                  {studenti.map((s) => (
                    <tr key={s.studente_id}>
                      <td><Link className="day-link" href={`/admin/delivery/studente/${s.studente_id}`}>{s.nome}</Link></td>
                      <td>{s.ultima_tappa_nome ?? <span className="tk-muted">non partito</span>}</td>
                      <td className="n">{s.call_fatte}</td>
                      <td className="n">
                        {s.ritardo_settimane == null ? <span className="tk-muted">—</span>
                          : s.ritardo_settimane > 0 ? <b className="del-male">+{s.ritardo_settimane}</b>
                          : <span className="del-bene">in pari</span>}
                      </td>
                      <td>{s.stato}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
