import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { GUIDE } from "@/lib/sito/guide";

export const dynamic = "force-static";

export const metadata = {
  title: "Guide — wizzadd.ai",
  description:
    "I passi veri, nell'ordine in cui vanno fatti: collegare lo store, collegare Meta, installare Track'em, leggere le soglie, produrre la prima ad, collegare Claude.",
};

// Le guide, in ordine di dipendenza e non di importanza: la prima abilita la
// seconda. Ogni riquadro dichiara quanto ci vuole davvero — un numero onesto
// vale più di un «in pochi minuti».
export default function GuideIndex() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">GUIDE</p>
        <h1>Nell&apos;ordine giusto,<br /><em>senza sorprese a metà.</em></h1>
        <p className="lp2-sub">
          Ogni guida dice cosa ti serve prima, i passi veri, come capire che ha
          funzionato e i due o tre modi in cui va storta. Nessuno di questi passi
          richiede uno sviluppatore.
        </p>
      </header>

      <section className="lp2-sez">
        <div className="lp2-guide">
          {GUIDE.map((g, i) => (
            <Link className="lp2-guida" key={g.slug} href={`/guide/${g.slug}`}>
              <span className="lp2-guida-n">{String(i + 1).padStart(2, "0")}</span>
              <div className="lp2-guida-copy">
                <b>{g.titolo}</b>
                <p>{g.sottotitolo}</p>
                <span className="lp2-guida-meta">
                  <em>{g.durata}</em> · {g.piano} · {g.passi.length} passi
                </span>
              </div>
              <span className="lp2-cap-vai">→</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">SE TI BLOCCHI</p>
        <h2>Non resti fermo<br /><em>su un collegamento.</em></h2>
        <p className="lp2-sez-sub">
          L&apos;onboarding si fa insieme: si collegano store e Meta in chiamata, e il
          primo P&amp;L lo guardiamo nello stesso pomeriggio.
        </p>
        <Link className="lp2-cta" href="/contatti">Scrivici →</Link>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
