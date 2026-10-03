import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import ContoAzioni from "@/components/ContoAzioni";
import Abbonamento from "@/components/Abbonamento";
import LinguaBrand from "@/components/LinguaBrand";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { leggiConto } from "@/lib/account";
import { getServerSupabase } from "@/lib/supabase";
import { linguaUI, tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";

export const metadata = { title: "Impostazioni — wizzadd.ai" };

// L'account visto da chi lo possiede.
//
// Una pagina sola per le tre cose che un cliente cambia davvero: come si
// chiama, chi ci lavora, quanti brand tiene. Il canone sta in cima e si
// aggiorna con loro, perché è la conseguenza di quelle scelte — e vederla dopo
// averle fatte è come scoprire il prezzo alla cassa.

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const giorno = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "—";

export default async function ImpostazioniPage() {
  const BRAND = await brandAttivo();
  const [io, conto, linguaInterfaccia, pianiRes, valuteRes] = await Promise.all([
    utenteCorrente(), leggiConto(BRAND), linguaUI(),
    getServerSupabase().from("billing_plans")
      .select("slug, nome, descrizione, prezzo_mese, max_brand, max_utenti")
      .eq("attivo", true).eq("pubblico", true).order("sort"),
    getServerSupabase().from("billing_valute")
      .select("codice, nome").eq("attiva", true).order("sort"),
  ]);
  const piani = ((pianiRes.data as { slug: string; nome: string; descrizione: string | null; prezzo_mese: number; max_brand: number; max_utenti: number }[]) ?? []);
  const t = await tradutt();
  const valute = ((valuteRes.data as { codice: string; nome: string }[]) ?? []);

  if (conto.errore) {
    return (
      <div className="shell">
        <Sidebar active="Impostazioni" />
        <main className="main"><div className="panel"><p className="sim-note">Errore: {conto.errore}</p></div></main>
      </div>
    );
  }

  const inProva = conto.giorniProva !== null && conto.giorniProva >= 0;
  const proprietario = io?.ruolo === "owner" || io?.ruolo === "superadmin";

  return (
    <div className="shell">
      <Sidebar active="Impostazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Impostazioni</span></div>
        </div>

        <div className="hero" style={{ marginBottom: 20 }}>
          <div className="greet">{conto.piano?.nome ?? conto.plan} · {t(conto.quadro.titolo).toLowerCase()}</div>
          <h1 style={{ fontSize: 26 }}>{conto.name}</h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>{t(conto.quadro.spiegazione)}</p>
        </div>

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">{t("Canone")}</span></div>
              <div className="value">{eur.format(conto.canone.base)}</div>
              <div className="detail">{conto.piano?.nome ?? conto.plan} · al mese</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: conto.canone.oltre ? "var(--series-3)" : "var(--series-4)" }}>
              <div className="head"><span className="label">Brand</span></div>
              <div className="value">{conto.posizioni.length}</div>
              <div className="detail">
                {conto.canone.oltre
                  ? `${conto.piano?.max_brand ?? 1} inclusi, ${conto.canone.oltre} in più: ${eur.format(conto.canone.extra)}`
                  : `${conto.piano?.max_brand ?? 1} inclusi nel piano`}
              </div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-2)" }}>
              <div className="head"><span className="label">Persone</span></div>
              <div className="value">{conto.membri.length}</div>
              <div className="detail">su {conto.piano?.max_utenti ?? 3} del piano</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: conto.scontoAttivo ? "var(--good)" : "var(--series-1)" }}>
              <div className="head"><span className="label">{t("Prossimo addebito")}</span></div>
              <div className="value">{eur.format(inProva ? 0 : conto.prossimo)}</div>
              <div className="detail">
                {inProva
                  ? `poi ${eur.format(conto.canone.totale)}`
                  : conto.scontoAttivo
                    ? `−${conto.scontoAttivo}% su ${eur.format(conto.canone.totale)}${conto.couponInCoda > 1 ? ` · ${conto.couponInCoda - 1} sconti in coda` : ""}`
                    : "nessuno sconto in corso"}
              </div>
            </div>
          </div>
        </section>

        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>{t("Abbonamento")}</h3>
            <span className="tk-muted">tutto quello che succede, detto prima che succeda</span>
          </div>
          <Abbonamento
            quadro={conto.quadro}
            piano={conto.piano ? { ...conto.piano, descrizione: null } : null}
            piani={piani}
            pianoProssimo={conto.pianoProssimo}
            canoneTotale={conto.canone.totale}
            prossimo={conto.prossimo}
            scontoAttivo={conto.scontoAttivo}
            fineSeDisdici={conto.fineSeDisdici}
            proprietario={proprietario}
            posizioni={conto.posizioni.length}
            valuta={conto.valuta}
            tasso={conto.tasso}
            valute={valute}
          />
        </div>

        <ContoAzioni
          brand={conto.brand}
          nome={conto.name}
          proprietario={proprietario}
          posizioni={conto.posizioni}
          membri={conto.membri}
          prezzoPosizione={conto.piano?.prezzo_brand_extra ?? 5.9}
          incluse={conto.piano?.max_brand ?? 1}
          maxUtenti={conto.piano?.max_utenti ?? 3}
          mioIndirizzo={io?.email ?? ""}
        />

        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>{t("Lingua")}</h3>
            <span className="tk-muted">il pannello che usi tu, e quello che legge il pubblico</span>
          </div>
          <LinguaBrand interfaccia={linguaInterfaccia} contenuti={conto.lingua} nomeBrand={conto.name} />
        </div>

        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head"><h3>{t("Dove sta il resto")}</h3></div>
          <div className="imp-link">
            <Link className="day-link" href="/integrazioni">Integrazioni e chiavi</Link>
            <Link className="day-link" href="/crediti">Crediti e ricariche</Link>
            <Link className="day-link" href="/invita">Programma inviti</Link>
            <Link className="day-link" href="/studio/motori">Motori e budget AI</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
