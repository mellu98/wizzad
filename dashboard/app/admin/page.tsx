import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import NuovoAccount from "@/components/NuovoAccount";
import { leggiPlancia, NOME_PROBLEMA } from "@/lib/superadmin";

export const dynamic = "force-dynamic";

export const metadata = { title: "Superadmin — Jarvis" };

// La plancia: tutti i tenant in una schermata.
//
// Ogni riga è un account: piano, stato del pagamento, quanto sta consumando,
// quanto lavora, e se ha qualcosa di rotto. I numeri vengono dalle stesse
// view dei tenant — nessun calcolo parallelo da tenere allineato.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const quando = (v: string | null) =>
  v ? new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "mai";

const STATO: Record<string, string> = { active: "attivo", suspended: "sospeso", trial: "in prova" };
const PAGAMENTO: Record<string, string> = { attivo: "attivo", insoluto: "insoluto", disdetto: "disdetto", nessuno: "non impostato" };

export default async function AdminPage() {
  const { accounts, problemi, registro, errore } = await leggiPlancia();

  const attivi = accounts.filter((a) => a.status === "active");
  const mrr = attivi.reduce((t, a) => t + Number(a.monthly_price ?? 0), 0);
  const aiTot = accounts.reduce((t, a) => t + Number(a.ai_30g ?? 0), 0);
  const insoluti = accounts.filter((a) => a.pagamento_stato === "insoluto");
  const graviOra = problemi.filter((p) => p.gravita >= 3);

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><span className="cur">Superadmin</span></div>
      </div>
      <AdminNav problemi={problemi.length} />

      {errore && (
        <div className="panel"><p className="sim-note">Errore leggendo la plancia: {errore}</p></div>
      )}

      <div className="hm-hero">
        <div className="hm-greet">Tutta la piattaforma, una schermata</div>
        <h1 className="hm-titolo">Plancia</h1>
        <p className="hm-sub">
          {accounts.length} account · {attivi.length} attivi · {registro.length > 0
            ? `ultima attività ${quando(registro[0].creato_il)}`
            : "nessuna attività registrata"}.
          {problemi.length > 0 && ` ${problemi.length} cose da guardare, ${graviOra.length} gravi.`}
        </p>
      </div>

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Ricavo ricorrente</span></div>
            <div className="value">{eur.format(mrr)}</div>
            <div className="detail">{attivi.length} account attivi{insoluti.length ? ` · ${insoluti.length} insoluti` : ""}</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
            <div className="head"><span className="label">Costo AI · 30g</span></div>
            <div className="value">{eur2.format(aiTot)}</div>
            <div className="detail">
              {mrr > 0 ? `${Math.round((aiTot / mrr) * 100)}% del ricorrente` : "nessun ricavo a copertura"}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: graviOra.length ? "var(--bad)" : "var(--good)" }}>
            <div className="head"><span className="label">Problemi aperti</span></div>
            <div className="value">{problemi.length}</div>
            <div className="detail">{graviOra.length} gravi · <Link className="day-link" href="/admin/problemi">guarda →</Link></div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Lavoro · 30g</span></div>
            <div className="value">{accounts.reduce((t, a) => t + Number(a.job_30g ?? 0), 0)}</div>
            <div className="detail">generazioni avviate su tutti i tenant</div>
          </div>
        </div>
      </section>

      <section style={{ marginTop: 18 }}>
        <NuovoAccount />
        <div className="panel">
          <div className="panel-head">
            <h3>Tenant</h3>
            <span className="tk-muted">clicca una riga per gestire l&apos;account</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Account</th><th>Piano</th><th>Stato</th><th>Pagamento</th>
                  <th style={{ textAlign: "right" }}>Canone</th>
                  <th style={{ textAlign: "right" }}>AI 30g</th>
                  <th style={{ textAlign: "right" }}>Tetto</th>
                  <th style={{ textAlign: "right" }}>Utenti</th>
                  <th style={{ textAlign: "right" }}>Lavoro</th>
                  <th>Ultima attività</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const margine = Number(a.monthly_price ?? 0) - Number(a.ai_30g ?? 0);
                  return (
                    <tr key={a.id}>
                      <td>
                        <Link className="day-link" href={`/admin/account/${a.brand}`}><b>{a.name}</b></Link>
                        <span className="tk-muted"> · {a.brand}</span>
                        {a.errori_7g > 0 && <span className="adm-pill bad">{a.errori_7g} errori</span>}
                      </td>
                      <td><span className="adm-plan">{a.plan}</span></td>
                      <td className={a.status === "active" ? "tk-good" : "tk-bad"}>{STATO[a.status] ?? a.status}</td>
                      <td className={a.pagamento_stato === "insoluto" ? "tk-bad" : "tk-muted"}>
                        {PAGAMENTO[a.pagamento_stato] ?? a.pagamento_stato}
                      </td>
                      <td style={{ textAlign: "right" }}>{eur.format(Number(a.monthly_price ?? 0))}</td>
                      <td style={{ textAlign: "right" }} className={margine < 0 ? "num-bad" : ""}>
                        {eur2.format(Number(a.ai_30g ?? 0))}
                      </td>
                      <td style={{ textAlign: "right" }} className={Number(a.tetto_ai ?? 0) === 0 ? "tk-bad" : ""}>
                        {a.tetto_ai === null ? "—" : eur.format(Number(a.tetto_ai))}
                      </td>
                      <td style={{ textAlign: "right" }}>{a.utenti}/{a.max_utenti}</td>
                      <td style={{ textAlign: "right" }}>{a.job_30g} job · {a.progetti} prog.</td>
                      <td className="tk-muted">{quando(a.ultima_azione)}</td>
                      <td><Link className="day-link" href={`/admin/account/${a.brand}`}>gestisci →</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="sim-note">
            «AI 30g» è la spesa generativa consolidata dell&apos;ultimo mese: confrontata col
            canone dice se quel cliente ti sta costando più di quanto rende. «Tetto» a zero
            significa che quel tenant non può generare niente.
          </p>
        </div>
      </section>

      {problemi.length > 0 && (
        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head">
              <h3>Cosa guardare adesso</h3>
              <Link className="day-link" href="/admin/problemi">tutti i problemi →</Link>
            </div>
            <div className="adm-problemi">
              {problemi.slice(0, 6).map((p, i) => (
                <div className={`adm-problema g${p.gravita}`} key={`${p.tipo}-${i}`}>
                  <b>{NOME_PROBLEMA[p.tipo] ?? p.tipo}</b>
                  <span className="adm-brand">{p.brand ?? "piattaforma"}</span>
                  <p>{p.descrizione}</p>
                  <em>{quando(p.quando)}</em>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
