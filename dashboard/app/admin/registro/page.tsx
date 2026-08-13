import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import { leggiPlancia, NOME_AZIONE } from "@/lib/superadmin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registro — Superadmin" };

// Chi ha fatto cosa, su tutta la piattaforma.
//
// Il registro non prova a essere completo su ogni singola scrittura: registra
// i fatti che contano quando qualcosa va storto — chi entra, chi viene
// rifiutato, chi cambia brand, chi tocca un account. Meglio poche righe vere
// che un rumore in cui non si trova niente.

const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default async function RegistroPage() {
  const { registro, problemi, errore } = await leggiPlancia();
  const negati = registro.filter((r) => r.esito !== "ok");
  const persone = [...new Set(registro.map((r) => r.attore).filter(Boolean))];

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Registro</span></div>
      </div>
      <AdminNav problemi={problemi.length} />

      <div className="hm-hero">
        <div className="hm-greet">Chi ha fatto cosa</div>
        <h1 className="hm-titolo">Registro</h1>
        <p className="hm-sub">
          Ultime {registro.length} azioni · {persone.length} persone
          {negati.length > 0 && ` · ${negati.length} tentativi rifiutati`}.
          Nel dettaglio non finiscono mai password, token o chiavi.
        </p>
      </div>

      {errore && <div className="panel"><p className="sim-note">Errore: {errore}</p></div>}

      {negati.length > 0 && (
        <section>
          <div className="panel">
            <div className="panel-head"><h3>Rifiutati</h3><span className="tk-muted">accessi mancati e confini forzati</span></div>
            <div className="adm-registro">
              {negati.map((r) => (
                <div className="adm-riga-reg negato" key={r.id}>
                  <span className="adm-reg-quando">{quando(r.creato_il)}</span>
                  <span className="adm-reg-chi">{r.attore ?? "ignoto"}</span>
                  <span className="adm-reg-cosa">{NOME_AZIONE[r.azione] ?? r.azione}{r.oggetto && <em> · {r.oggetto}</em>}</span>
                  <span className="tk-muted">{r.ip ?? ""}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-head"><h3>Tutto</h3></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Quando</th><th>Chi</th><th>Cosa</th><th>Tenant</th><th>Esito</th><th>IP</th></tr></thead>
              <tbody>
                {registro.map((r) => (
                  <tr key={r.id}>
                    <td className="tk-muted">{quando(r.creato_il)}</td>
                    <td>{r.attore ?? "sistema"} {r.ruolo && <span className="adm-pill">{r.ruolo}</span>}</td>
                    <td>{NOME_AZIONE[r.azione] ?? r.azione}{r.oggetto && <span className="tk-muted"> · {r.oggetto}</span>}</td>
                    <td>
                      {r.brand
                        ? <Link className="day-link" href={`/admin/account/${r.brand}`}>{r.brand}</Link>
                        : <span className="tk-muted">—</span>}
                    </td>
                    <td className={r.esito === "ok" ? "tk-good" : "tk-bad"}>{r.esito}</td>
                    <td className="tk-muted">{r.ip ?? "—"}</td>
                  </tr>
                ))}
                {!registro.length && (
                  <tr><td colSpan={6} className="tk-muted">
                    Il registro parte da adesso: la prima riga sarà il tuo prossimo accesso.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
