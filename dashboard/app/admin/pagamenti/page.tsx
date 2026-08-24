import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import PagamentiConsole from "@/components/PagamentiConsole";
import AbbonamentiWhop from "@/components/AbbonamentiWhop";
import CreditiPlancia from "@/components/CreditiPlancia";
import { leggiPagamenti } from "@/lib/pagamenti";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

export const metadata = { title: "Pagamenti — Superadmin" };

// Whop, il pool dei crediti e il margine.
//
// I due numeri in alto sono quelli che decidono: **quanto ti costa un euro di
// generazione** e **quanto lo fai pagare**. Il resto della pagina serve a
// muovere quei due.

const eur = new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" });
const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(1).replace(".", ",")}%`);

export default async function PagamentiPage() {
  const p = await leggiPagamenti();

  if (p.errore) {
    return (
      <div className="adm">
        <AdminNav />
        <div className="panel"><p className="sim-note">Errore: {p.errore}</p></div>
      </div>
    );
  }

  const daAbbinare = p.eventi.filter((e) => e.esito === "da_abbinare" || e.esito === "errore");
  const suJarvis = p.conti.filter((c) => c.modo === "jarvis");
  const costo = p.pool?.costoUnitario ?? null;
  const residuo = p.pool?.residuo ?? 0;
  // Il pool serve a coprire il valore già venduto e non ancora consumato: se il
  // residuo è sotto, hai promesso più generazione di quanta ne hai comprata.
  const impegnato = suJarvis.reduce((s, c) => s + Math.max(c.saldo, 0), 0);
  const scoperto = impegnato - residuo;

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Pagamenti</span>
        </div>
      </div>
      <AdminNav />

      <Testata titolo={<>Pagamenti</>} aiuto={<><b>Whop · pool crediti · margine</b>{" — "}Due leve separate, perché si muovono per ragioni diverse: lo <b>sconto in
          acquisto</b> lo alzi comprando più grosso, il <b>ricarico in vendita</b> cambiando
          il listino. Un unico numero «margine» nasconderebbe quale delle due sta reggendo.
          {" "}Qui si decide il prezzo; quanto viene davvero consumato a quel prezzo sta in{" "}
          <Link className="day-link" href="/admin/utilizzo">Utilizzo</Link>.</>} />

      <section>
        <div className="kpis">
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
            <div className="head"><span className="label">Ti costa un euro di generazione</span></div>
            <div className="value">{costo === null ? "—" : eur.format(costo)}</div>
            <div className="detail">
              {costo === null
                ? "nessuna ricarica del pool registrata"
                : `sconto in acquisto ${pct(p.margine?.scontoAcquisto ?? null)}`}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--good)" }}>
            <div className="head"><span className="label">Lo fai pagare</span></div>
            <div className="value">{p.margine?.ricarico ? eur.format(p.margine.ricarico) : "—"}</div>
            <div className="detail">
              {p.margine?.valoreVenduto
                ? `${eur.format(p.margine.incassato)} incassati su ${eur.format(p.margine.valoreVenduto)} di valore`
                : "nessun pacchetto venduto"}
            </div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: (p.margine?.margineTeorico ?? 0) >= 0 ? "var(--good)" : "var(--bad)" }}>
            <div className="head"><span className="label">Margine sul venduto</span></div>
            <div className="value">{p.margine?.margineTeorico === null || p.margine === null ? "—" : eur.format(p.margine.margineTeorico)}</div>
            <div className="detail">incassato meno il costo di quel valore al prezzo medio del pool</div>
          </div>
          <div className="kpi" style={{ ["--kpi-accent" as string]: scoperto > 0 ? "var(--bad)" : "var(--series-4)" }}>
            <div className="head"><span className="label">Pool residuo</span></div>
            <div className="value">{eur.format(residuo)}</div>
            <div className="detail">
              {scoperto > 0
                ? `scoperto di ${eur.format(scoperto)}: hai venduto più generazione di quanta ne hai comprata`
                : `copre i ${eur.format(impegnato)} già venduti e non consumati`}
            </div>
          </div>
        </div>
      </section>

      {!p.whopConfigurato && (
        <div className="panel" style={{ marginTop: 18, borderColor: "var(--bad)" }}>
          <p className="sim-note" style={{ margin: 0 }}>
            <b>Whop non è collegato.</b> Manca <code>WHOP_WEBHOOK_SECRET</code> fra le variabili
            d&apos;ambiente: finché non c&apos;è, la rotta <code>/api/webhooks/whop</code> rifiuta
            ogni chiamata invece di fidarsi. Impostala su Vercel, poi in Whop punta il webhook
            a quell&apos;indirizzo e mappa qui sotto i prodotti.
          </p>
        </div>
      )}

      {daAbbinare.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head">
            <h3>Eventi senza padrone</h3>
            <span className="tk-muted">pagamenti arrivati per un&apos;email che non conosciamo</span>
          </div>
          <p className="tk-muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
            Nulla è andato perso: l&apos;evento è salvato per intero. Abbinalo a un account, poi
            applica la conseguenza (crediti o attivazione) dalle azioni qui sotto — resta
            esplicito cosa hai deciso invece di rigiocare un pagamento alla cieca.
          </p>
        </div>
      )}

      <AbbonamentiWhop piani={p.pianiWhop} />

      <CreditiPlancia imbuto={p.imbuto} richieste={p.richieste} />

      <PagamentiConsole
        pool={p.pool}
        ricariche={p.ricariche}
        pacchetti={p.pacchetti}
        ordini={p.ordini}
        conti={p.conti}
        eventi={p.eventi}
        prodotti={p.prodotti}
        piani={p.piani}
      />
    </div>
  );
}
