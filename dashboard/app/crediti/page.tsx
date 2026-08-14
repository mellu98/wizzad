import Sidebar from "@/components/Sidebar";
import { brandAttivo } from "@/lib/brand";
import { modoCrediti, saldoCrediti, movimenti, listinoPacchetti } from "@/lib/crediti";
import { leggiBudget } from "@/lib/studio/budget";

export const dynamic = "force-dynamic";

export const metadata = { title: "Crediti — Jarvis" };

// Il saldo del cliente, e cosa lo consuma.
//
// Due modi, e la pagina dice quale è attivo invece di mostrare un saldo che
// per metà degli account non significa niente: chi usa la propria chiave KIE
// paga il fornitore e qui non ha nulla da vedere.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const quando = (v: string) =>
  new Date(v).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const NOME_TIPO: Record<string, string> = {
  acquisto: "Ricarica", bonus: "Regalo", premio: "Premio",
  consumo: "Generazione", rimborso: "Rimborso", correzione: "Correzione",
};

export default async function CreditiPage() {
  const BRAND = await brandAttivo();
  const [modo, saldo, righe, listino, budget] = await Promise.all([
    modoCrediti(BRAND), saldoCrediti(BRAND), movimenti(BRAND), listinoPacchetti(), leggiBudget(),
  ]);

  const giorniAlSecco = budget.speso > 0 && saldo.saldo > 0
    ? Math.floor(saldo.saldo / (budget.speso || 1))
    : null;

  return (
    <div className="shell">
      <Sidebar active="Crediti" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Crediti</span></div>
        </div>

        <div className="hero" style={{ marginBottom: 20 }}>
          <div className="greet">{modo === "jarvis" ? "crediti Jarvis" : "chiave tua"}</div>
          <h1 style={{ fontSize: 26 }}>
            {modo === "jarvis" ? eur.format(saldo.saldo) : "Paghi il fornitore direttamente"}
          </h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            {modo === "jarvis" ? (
              <>
                Il saldo è in <b>euro di generazione</b>, non in crediti di un fornitore: un
                credito che cambia valore quando il fornitore ritocca il listino è un saldo
                che non ti si può promettere. Ogni immagine e ogni clip scalano il costo
                reale, quello che vedi già nella libreria.
              </>
            ) : (
              <>
                Questo account usa la <b>propria chiave KIE</b>: le generazioni le paghi
                direttamente al fornitore e qui non c&apos;è nessun saldo da consumare. Il
                tetto giornaliero in Studio → Motori resta il tuo freno.
              </>
            )}
          </p>
        </div>

        {modo === "jarvis" && (
          <>
            <section>
              <div className="kpis">
                <div className="kpi" style={{ ["--kpi-accent" as string]: saldo.saldo > 0 ? "var(--good)" : "var(--bad)" }}>
                  <div className="head"><span className="label">Saldo</span></div>
                  <div className="value">{eur.format(saldo.saldo)}</div>
                  <div className="detail">
                    {giorniAlSecco !== null
                      ? `al ritmo di oggi durano ~${giorniAlSecco} giorni`
                      : "nessun consumo oggi"}
                  </div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
                  <div className="head"><span className="label">Ricaricato</span></div>
                  <div className="value">{eur.format(saldo.accreditato)}</div>
                  <div className="detail">da quando esiste questo account</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-3)" }}>
                  <div className="head"><span className="label">Consumato</span></div>
                  <div className="value">{eur.format(Math.abs(saldo.consumato))}</div>
                  <div className="detail">costo reale delle generazioni, non stime</div>
                </div>
                <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
                  <div className="head"><span className="label">Tetto giornaliero</span></div>
                  <div className="value">{eur.format(budget.daily_cap)}</div>
                  <div className="detail">
                    limita la velocità di spesa, il saldo limita il totale: vale il più stretto
                  </div>
                </div>
              </div>
            </section>

            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head">
                <h3>Ricarica</h3>
                <span className="tk-muted">il pagamento passa da Whop</span>
              </div>
              <div className="cred-packs">
                {listino.map((p) => (
                  <div className="cred-pack" key={p.slug}>
                    <b>{p.nome}</b>
                    <span className="cred-prezzo">{eur.format(p.prezzo)}</span>
                    <em>{eur.format(p.valore)} di generazione</em>
                    {p.bonus > 0 && <span className="cred-bonus">+{eur.format(p.bonus)} in regalo</span>}
                    {p.whop ? (
                      <a className="lp2-cta" href={`https://whop.com/checkout/${p.whop}`} target="_blank" rel="noreferrer">
                        Ricarica
                      </a>
                    ) : (
                      <span className="tk-muted cred-manca">
                        Non ancora collegato a Whop: scrivici e lo attiviamo a mano.
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="panel" style={{ marginTop: 18 }}>
              <div className="panel-head">
                <h3>Movimenti</h3>
                <span className="tk-muted">ultimi {righe.length}</span>
              </div>
              <div className="inv-lista">
                {righe.map((r) => (
                  <div className="inv-riga" key={r.id}>
                    <span>
                      <b>{NOME_TIPO[r.tipo] ?? r.tipo}</b>
                      {r.nota && <em className="tk-muted"> · {r.nota}</em>}
                    </span>
                    <em className="tk-muted">{quando(r.creato_il)}</em>
                    <span className={Number(r.importo_eur) > 0 ? "tk-good" : "tk-muted"}>
                      {Number(r.importo_eur) > 0 ? "+" : ""}{eur.format(Number(r.importo_eur))}
                    </span>
                  </div>
                ))}
                {!righe.length && <p className="tk-muted">Nessun movimento ancora.</p>}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
