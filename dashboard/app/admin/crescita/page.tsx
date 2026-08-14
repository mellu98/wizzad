import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import CrescitaConsole from "@/components/CrescitaConsole";
import { leggiCrescita } from "@/lib/crescita";

export const dynamic = "force-dynamic";

export const metadata = { title: "Crescita — Superadmin" };

// Abbonamenti, affiliati e ruota in una schermata sola, perché sono la stessa
// domanda vista da tre lati: quanto entra, chi porta clienti, quanto costa il
// gioco che li porta.
//
// Il numero che governa tutto è in alto a destra: il costo atteso di un giro.
// Se supera quello che un cliente vale, la ruota sta pagando per esistere.

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });

export default async function CrescitaPage() {
  const c = await leggiCrescita();

  if (c.errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore: {c.errore}</p></div>
      </div>
    );
  }

  const inProva = c.abbonati.filter((a) => a.giorniProva !== null && a.giorniProva >= 0);
  const scadute = c.abbonati.filter((a) => a.giorniProva !== null && a.giorniProva < 0 && a.pagamento_stato !== "attivo");
  const convertiti = c.referral.filter((r) => r.stato === "convertito").length;
  const aperti = c.daConsegnare.filter((p) => p.stato === "aperto");
  const scontoInCorso = c.mrrLordo - c.mrr;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Crescita</span>
        </div>
      </div>
      <AdminNav />

      <div className="hm-hero">
        <div className="hm-greet">abbonamenti · affiliati · ruota</div>
        <h1 className="hm-titolo">Crescita</h1>
        <p className="hm-sub">
          Il ricorrente conta solo gli account attivi con la prova finita: un account in prova
          non è ricavo, è speranza. Le probabilità della ruota non sono salvate da nessuna
          parte — si calcolano dai pesi, così restano vere anche dopo che ne cambi uno.
        </p>
      </div>

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
            <div className="head"><span className="label">Ricorrente · mese</span></div>
            <div className="value">{eur.format(c.mrr)}</div>
            <div className="detail">
              {scontoInCorso > 0 ? `${eur.format(c.mrrLordo)} a listino, ${eur.format(scontoInCorso)} di sconti in corso` : "nessuno sconto in corso"}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: inProva.length ? "var(--series-3)" : "var(--series-1)" }}>
            <div className="head"><span className="label">In prova</span></div>
            <div className="value">{inProva.length}</div>
            <div className="detail">
              {scadute.length ? `${scadute.length} scadute e non ancora paganti` : "nessuna prova scaduta in sospeso"}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
            <div className="head"><span className="label">Inviti convertiti</span></div>
            <div className="value">{convertiti}</div>
            <div className="detail">{c.referral.length} inviti registrati in tutto</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: c.costoGiro > 30 ? "var(--bad)" : "var(--series-4)" }}>
            <div className="head"><span className="label">Costo atteso · un giro</span></div>
            <div className="value">{eur.format(c.costoGiro)}</div>
            <div className="detail">
              {aperti.length ? `${aperti.length} premi ancora da consegnare` : "nessun premio in sospeso"}
            </div>
          </div>
        </div>
      </section>

      <CrescitaConsole
        piani={c.piani}
        abbonati={c.abbonati}
        referral={c.referral}
        codici={c.codici}
        premi={c.premi.map((p) => ({
          id: p.id, nome: p.nome, tipo: p.tipo, valore_eur: p.valore_eur,
          peso: p.peso, stock: p.stock, attivo: p.attivo, p: p.p,
          costoAtteso: p.costoAtteso, fuori: p.fuori,
        }))}
        costoGiro={c.costoGiro}
        giri={c.giri}
        daConsegnare={c.daConsegnare}
        ticketLiberi={c.ticketLiberi}
        coupons={c.coupons}
        valute={c.valute}
      />
    </div>
  );
}
