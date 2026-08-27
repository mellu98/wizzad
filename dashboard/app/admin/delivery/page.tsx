import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { plancia } from "@/lib/delivery";
import { daRegistrare } from "@/lib/delivery-conti";
import { argomentiLetti } from "@/lib/delivery-lettura";
import DeliveryNuovo from "@/components/DeliveryNuovo";
import TappaProcedura from "@/components/TappaProcedura";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Delivery — Jarvis" };

// La plancia del delivery.
//
// L'ordine non è per tema: è per gravità. In cima chi va richiamato oggi,
// perché un percorso si perde in silenzio — non con un abbandono, con una
// call non fissata. Sotto lo stato di tutti, e in fondo la salute del
// manuale: dove è coperto da call vere e dove è ricostruito da accenni.

const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "—";

export default async function DeliveryPage() {
  // Il delivery è la macchina di chi consegna il servizio, non una funzione
  // del prodotto: sta nella plancia e non esce da lì.
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const { studenti, allarmi: avvisi, coach, copertura, daLeggere, proposte } = await plancia();
  const lezioni = daRegistrare(await argomentiLetti());

  // Le pagine a cui una tappa si può agganciare: sono le procedure scritte,
  // e l'aggancio si sceglie a mano perché un titolo simile non è lo stesso
  // titolo — e una tappa agganciata alla procedura sbagliata fa leggere una
  // call contro il testo di un'altra call.
  const brand = await brandAttivo();
  const { data: pg } = await getServerSupabase()
    .from("kb_pagine").select("id, titolo, kb_spazi(nome)")
    .eq("brand", brand).eq("pubblicata", true).order("ordine").limit(300);
  const pagine = ((pg as { id: number; titolo: string; kb_spazi: { nome: string } | { nome: string }[] | null }[]) ?? [])
    .map((x) => ({
      id: x.id, titolo: x.titolo,
      spazio: (Array.isArray(x.kb_spazi) ? x.kb_spazi[0]?.nome : x.kb_spazi?.nome) ?? "",
    }));

  const attivi = studenti.filter((s) => s.stato === "attivo");
  const senzaMappa = copertura.length === 0;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Delivery</span></div>
      </div>
      <AdminNav />

      <div>
        <div className="tc-head">
          <div className="tc-kicker">DELIVERY</div>
          <h1 className="tc-title">Chi sta seguendo chi, e a che punto è.</h1>
          <p className="tc-sub">
            Il percorso è undici procedure, tre fasi, due gate. Qui si vede dove sta ogni
            studente lungo quel percorso, cosa matura in compenso per ogni coach, e cosa le
            call vere dicono che il manuale non dice ancora.
          </p>
        </div>

        {senzaMappa ? (
          <div className="kb-vuoto">
            La mappa del percorso non è ancora stata seminata: senza, una call non si può
            agganciare a nessuna procedura. <DeliveryNuovo cosa="semina" />
          </div>
        ) : (
          <>
            {/* 1. Chi va richiamato oggi ─────────────────────────────── */}
            <section className="del-blocco">
              <h2>Da fare oggi</h2>
              {avvisi.length === 0 ? (
                <p className="kb-vuoto">
                  Nessuno è fermo: ogni percorso attivo ha la sua prossima call in calendario.
                </p>
              ) : (
                <ul className="del-allarmi">
                  {avvisi.map((a, i) => (
                    <li key={i} className={`del-al ${a.gravita}`}>
                      <Link href={`/admin/delivery/studente/${a.studente_id}`} className="del-al-chi">{a.nome}</Link>
                      <span className="del-al-cosa">{a.cosa}</span>
                      <span className="del-al-fare">{a.fare}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 2. Gli studenti ────────────────────────────────────────── */}
            <section className="del-blocco">
              <h2>Studenti <span className="tk-muted">{attivi.length} attivi su {studenti.length}</span></h2>
              {studenti.length === 0 ? (
                <p className="kb-vuoto">Nessuno studente ancora.</p>
              ) : (
                <div className="del-tab">
                  <table>
                    <thead>
                      <tr>
                        <th>nome</th><th>coach</th><th>dove sta</th>
                        <th className="n">call</th><th className="n">rimaste</th><th className="n">ritardo</th>
                        <th>prossima</th><th>stato</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studenti.map((s) => (
                        <tr key={s.studente_id}>
                          <td><Link className="day-link" href={`/admin/delivery/studente/${s.studente_id}`}>{s.nome}</Link></td>
                          <td>{s.coach ?? <span className="tk-muted">senza coach</span>}</td>
                          <td>{s.ultima_tappa ? `${s.ultima_tappa} · ${s.ultima_tappa_nome}` : <span className="tk-muted">non partito</span>}</td>
                          <td className="n">{s.call_fatte}</td>
                          <td className="n">
                            {/* Illimitate resta «illimitate»: un numero
                                grande al suo posto è una promessa che
                                nessuno ha fatto. */}
                            {s.consulenze_acquistate == null
                              ? <span className="tk-muted">∞</span>
                              : <b className={Math.max(0, s.consulenze_acquistate - s.call_fatte) === 0 ? "del-male" : ""}>
                                  {Math.max(0, s.consulenze_acquistate - s.call_fatte)}
                                </b>}
                          </td>
                          <td className="n">
                            {/* Il ritardo è `null` quando non c'è una tappa da
                                cui misurarlo: «zero» direbbe un'altra cosa. */}
                            {s.ritardo_settimane == null ? <span className="tk-muted">—</span>
                              : s.ritardo_settimane > 0 ? <b className="del-male">+{s.ritardo_settimane}</b>
                              : <span className="del-bene">in pari</span>}
                          </td>
                          <td>{giorno(s.prossima_call)}</td>
                          <td><span className={`kb-tag ${s.stato === "attivo" ? "redattore" : ""}`}>{s.stato}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <DeliveryNuovo cosa="studente" coach={coach} />
            </section>

            {/* 3. I coach ─────────────────────────────────────────────── */}
            <section className="del-blocco">
              <h2>Coach</h2>
              {coach.length === 0 ? (
                <p className="kb-vuoto">Nessun coach ancora.</p>
              ) : (
                <div className="del-coach">
                  {coach.map((c) => {
                    const suoi = studenti.filter((s) => s.coach_id === c.id && s.stato === "attivo");
                    return (
                      <Link key={c.id} className="del-c" href={`/admin/delivery/coach/${c.id}`}>
                        <b>{c.nome}</b>
                        <span className="kb-tag">{c.livello}</span>
                        <span className="tk-muted">
                          {suoi.length} {suoi.length === 1 ? "studente" : "studenti"}
                        </span>
                        {/* Se può entrare o no è la prima cosa da sapere su
                            una persona che segue dei clienti. */}
                        <span className={`co-spia ${c.accesso ? "on" : ""}`}>
                          {c.accesso ? "entra" : "spento"}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
              <DeliveryNuovo cosa="coach" />
            </section>

            {/* 4. La salute del manuale ───────────────────────────────── */}
            <section className="del-blocco">
              <h2>
                Il manuale
                <span className="tk-muted">
                  {daLeggere > 0 && `${daLeggere} trascrizioni da leggere`}
                  {daLeggere > 0 && proposte > 0 && " · "}
                  {proposte > 0 && `${proposte} proposte in attesa`}
                </span>
                <Link className="tk-btn" href="/admin/delivery/trascrizioni">
                  {daLeggere + proposte > 0 ? "guarda →" : "carica una call →"}
                </Link>
              </h2>

              {/* Quello che il coach rispiega a voce ogni volta e andrebbe
                  registrato: è il numero che tiene basso il costo del delivery. */}
              {lezioni.length > 0 && (
                <div className="del-lezioni">
                  <b>Da registrare come lezione</b>
                  <ul>
                    {lezioni.map((l) => (
                      <li key={l.tema}>
                        <span className="del-lez-t">{l.tema}</span>
                        <span className="tk-muted">{l.motivo}</span>
                        {l.tappe.length > 0 && <span className="kb-tag">tappe {l.tappe.join(", ")}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="del-tab">
                <table>
                  <thead>
                    <tr>
                      <th>tappa</th><th>fase</th><th>tipo</th><th>procedura</th>
                      <th className="n">call</th><th className="n">trascrizioni</th><th className="n">template</th>
                    </tr>
                  </thead>
                  <tbody>
                    {copertura.map((t) => (
                      <tr key={t.tappa_id}>
                        <td><b>{t.codice}</b> {t.nome}</td>
                        <td>{t.fase}</td>
                        <td>{t.tipo}{t.maturita !== "consolidata" && <> · <i>{t.maturita}</i></>}</td>
                        <td>
                          <TappaProcedura tappaId={t.tappa_id} paginaId={t.pagina_id} pagine={pagine} />
                        </td>
                        <td className="n">{t.call_registrate}</td>
                        <td className="n">{t.trascrizioni}</td>
                        <td className="n">{t.template}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
