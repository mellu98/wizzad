import Link from "next/link";
import { elencoAd } from "@/lib/wizzad/dati";
import { formato } from "@/lib/wizzad/formati";
import { euro } from "@/lib/wizzad/conto";

// Crea · cosa vuoi fare oggi. Le quattro strade dell'artefatto e le ads
// rimaste a metà, lette dal database del progetto.
const SCELTE = [
  { titolo: "Un'ad video", href: "/wizzad/ad-video", tag: "consigliato", testo: "Carichi un video che funziona o scegli un formato. Lo rifaccio per noi e controlli ogni clip.",
    meta: `4 passi · ${euro(formato("persona-che-parla").costoMisurato)} a video, il costo lo vedi prima`, forme: [[56, 98]] },
  { titolo: "Statiche in blocco", href: "/wizzad/statiche", tag: "", testo: "Scegli i ganci e come impaginarli: preparo tutte le combinazioni, tu tieni solo quelle buone.",
    meta: "arriva con le varianti", forme: [[50, 64], [50, 64], [50, 64]] },
  { titolo: "Contenuti organici", href: "/wizzad/contenuti", tag: "", testo: "Da una diretta o un link YouTube, dai formati pronti, o tutto il mese in una volta.",
    meta: "arriva con il piano del mese", forme: [[96, 54], [30, 54], [30, 54]] },
  { titolo: "Parti da un angolo", href: "/wizzad/brand", tag: "", testo: "Scegli avatar e angolo nella lavagna: ti consiglio il formato e chi mettere dove.",
    meta: "dalla lavagna degli angoli", forme: [[44, 18], [90, 18], [124, 18]] },
];

export default async function Crea() {
  const ads = (await elencoAd(8)).filter((a) => a.status !== "ready" && a.status !== "published");
  return (
    <>
      <div>
        <h1>Cosa vuoi fare oggi?</h1>
        <p className="wz-sub" style={{ margin: "6px 0 0" }}>Scegli cosa creare. Ti guido io, un passo alla volta.</p>
      </div>
      <div className="wz-scelte4">
        {SCELTE.map((c) => (
          <Link key={c.titolo} href={c.href} className="wz-scelta" style={{ textDecoration: "none" }}>
            <span className="wz-copertina" aria-hidden="true">
              {c.forme.map(([w, h], i) => <i key={i} style={{ width: w, height: h, opacity: 1 - i * 0.2 }} />)}
            </span>
            <b style={{ display: "flex", gap: 8, alignItems: "center" }}>{c.titolo}{c.tag && <em className="wz-tag ok" style={{ fontStyle: "normal" }}>{c.tag}</em>}</b>
            <span>{c.testo}</span>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 12, width: "100%", marginTop: 4 }}>
              <span>{c.meta}</span><span style={{ color: "#1D4ED8", fontWeight: 600, whiteSpace: "nowrap" }}>Inizia ›</span>
            </span>
          </Link>
        ))}
      </div>
      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
          <h2>Riprendi da dove eri</h2>
          <Link href="/wizzad/libreria" style={{ fontSize: 13 }}>Le ads finite sono in Libreria</Link>
        </div>
        {ads.length === 0 ? (
          <p className="wz-nota">Ancora nessuna ad a metà. Comincia da «Un'ad video».</p>
        ) : (
          <div className="wz-riprendi">
            {ads.map((a) => (
              <Link key={a.id} href={`/wizzad/ad/${a.id}`} className="wz-card">
                <b style={{ fontSize: 14 }}>{a.name}</b>
                <span className="wz-nota">
                  {a.scene === 0 ? "Nessuna scena" : a.pronte === a.scene ? "Tutte le scene pronte: guarda e monta" : `${a.pronte} scene pronte su ${a.scene}`}
                  {a.formato ? ` · ${formato(a.formato).nome}` : ""}
                </span>
                <span className="wz-barretta"><span style={{ width: `${a.scene ? Math.round((a.pronte / a.scene) * 100) : 0}%` }} /></span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
