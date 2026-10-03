import Link from "next/link";
import { notFound } from "next/navigation";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { GUIDE, guidaBySlug } from "@/lib/sito/guide";

export const dynamic = "force-static";

export function generateStaticParams() {
  return GUIDE.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = guidaBySlug(slug);
  if (!g) return { title: "Guide — wizzadd.ai" };
  return { title: `${g.titolo} — wizzadd.ai`, description: g.sottotitolo };
}

// Una guida ha quattro parti e nessuna è decorativa: cosa serve prima, i
// passi, la verifica, gli intoppi. La verifica è la più importante — senza,
// non si sa se il collegamento ha funzionato finché non manca un numero.
export default async function GuidaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = guidaBySlug(slug);
  if (!g) notFound();

  const i = GUIDE.findIndex((x) => x.slug === g.slug);
  const dopo = GUIDE[i + 1] ?? null;

  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <Link className="lp2-torna" href="/guide">← Tutte le guide</Link>
        <p className="lp2-kicker">GUIDA {String(i + 1).padStart(2, "0")} · {g.durata.toUpperCase()}</p>
        <h1>{g.titolo}</h1>
        <p className="lp2-sub">{g.sottotitolo}</p>
        <div className="lp2-badges">
          <span className="lp2-badge">{g.piano}</span>
          <span className="lp2-badge">{g.passi.length} passi</span>
          <span className="lp2-badge">{g.durata}</span>
        </div>
      </header>

      <section className="lp2-sez">
        <div className="lp2-prereq">
          <b>Prima di iniziare</b>
          <ul className="lp2-usp">
            {g.prima.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>

        <ol className="lp2-steps">
          {g.passi.map((p, n) => (
            <li key={p.titolo}>
              <span className="lp2-step-n">{n + 1}</span>
              <div>
                <b>{p.titolo}</b>
                <p>{p.testo}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="lp2-verifica">
          <span className="lp2-verifica-ic">✓</span>
          <div>
            <b>Come sai che ha funzionato</b>
            <p>{g.verifica}</p>
          </div>
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker lp2-kicker-att">SE VA STORTA</p>
        <h2>I modi in cui<br /><em>si inceppa davvero.</em></h2>
        <div className="lp2-intoppi">
          {g.intoppi.map((it) => (
            <div key={it.sintomo}>
              <b>{it.sintomo}</b>
              <p>{it.causa}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp2-fine">
        {dopo ? (
          <>
            <h2>Passo dopo:<br /><em>{dopo.titolo.toLowerCase()}</em></h2>
            <Link className="lp2-cta" href={`/guide/${dopo.slug}`}>Continua →</Link>
          </>
        ) : (
          <>
            <h2>Hai finito il percorso.<br /><em>Ora si lavora.</em></h2>
            <Link className="lp2-cta" href="/accedi">Entra in wizzadd.ai →</Link>
          </>
        )}
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
