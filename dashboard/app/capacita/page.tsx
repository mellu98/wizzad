import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { CAPACITA } from "@/lib/sito/capacita";

export const dynamic = "force-static";

export const metadata = {
  title: "Capacità — wizzadd.ai",
  description:
    "Le quattro parti di wizzadd.ai: analitica e Control Tower, Track'em, Studio creativo, agenti e Bibbia del brand. Cosa fa ognuna, e cosa non fa.",
};

// L'indice delle capacità: la stessa pagina che sta dietro il menu, per chi
// ci arriva da un link o dal motore di ricerca. Ogni riquadro dice il piano,
// perché «quanto costa» è la seconda domanda che si fa chiunque.
export default function CapacitaIndex() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">CAPACITÀ</p>
        <h1>Una fabbrica,<br /><em>e tre add-on.</em></h1>
        <p className="lp2-sub">
          Lo Studio è il prodotto: produce le ads. Gli altri tre si accendono quando servono
          e si spengono quando non servono più. Quello che non cambia è il contesto — lo
          stesso prodotto, lo stesso avatar, gli stessi numeri — invece di essere ricopiato a
          mano da uno strumento all&apos;altro.
        </p>
      </header>

      <section className="lp2-sez">
        <div className="lp2-capgrid">
          {CAPACITA.map((c) => (
            <Link className="lp2-capcard" key={c.slug} href={`/capacita/${c.slug}`}>
              <span className="lp2-cap-ic">{c.icona}</span>
              <b>{c.nome}</b>
              <p>{c.tagline}</p>
              <span className="lp2-cap-piano">{c.piano}</span>
              <span className="lp2-cap-vai">Apri →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Parti dalla fabbrica,<br /><em>accendi il resto dopo.</em></h2>
        <p className="lp2-sub" style={{ margin: "0 auto 26px", maxWidth: 540 }}>
          Prima si producono le ads, poi si scopre quali stanno pagando. Nell&apos;ordine
          inverso si misura il nulla con grande precisione.
        </p>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/prezzi">Guarda i prezzi →</Link>
          <Link className="lp2-cta ghost big" href="/capacita/studio">Apri lo Studio</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
