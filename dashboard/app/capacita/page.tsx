import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { CAPACITA } from "@/lib/sito/capacita";

export const dynamic = "force-static";

export const metadata = {
  title: "Capacità — Jarvis",
  description:
    "Le quattro parti di Jarvis: analitica e Control Tower, Track'em, Studio creativo, agenti e Bibbia del brand. Cosa fa ognuna, e cosa non fa.",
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
        <h1>Quattro parti,<br /><em>un contesto solo.</em></h1>
        <p className="lp2-sub">
          Si accendono quando servono e si spengono quando non servono più. Quello che
          non cambia è il contesto: lo stesso prodotto, lo stesso avatar, gli stessi
          numeri — invece di essere ricopiati a mano da uno strumento all&apos;altro.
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
        <h2>Parti dalla base,<br /><em>accendi il resto dopo.</em></h2>
        <p className="lp2-sub" style={{ margin: "0 auto 22px", maxWidth: 540 }}>
          Senza l&apos;analitica ogni altra cosa è un&apos;opinione. Il resto arriva quando
          il primo numero vero è già sullo schermo.
        </p>
        <Link className="lp2-cta" href="/prezzi">Guarda i prezzi →</Link>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
