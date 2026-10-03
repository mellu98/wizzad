import Link from "next/link";
import { notFound } from "next/navigation";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { CAPACITA, capacitaBySlug } from "@/lib/sito/capacita";

export const dynamic = "force-static";

export function generateStaticParams() {
  return CAPACITA.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = capacitaBySlug(slug);
  if (!c) return { title: "Capacità — wizzadd.ai" };
  return { title: `${c.nome} — wizzadd.ai`, description: c.tagline };
}

// Una pagina di prodotto ha sempre la stessa forma: che problema risolve, come
// funziona, cosa serve per usarla, cosa NON fa. L'ultima sezione è quella che
// di solito manca, ed è quella che fa risparmiare la telefonata di reso.
export default async function CapacitaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = capacitaBySlug(slug);
  if (!c) notFound();

  const altre = CAPACITA.filter((x) => x.slug !== c.slug);

  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">{c.icona} {c.nome.toUpperCase()}</p>
        <h1>
          {c.titolo.split("\n").map((riga, i) => (
            <span key={i}>{i > 0 && <br />}{riga}</span>
          ))}
        </h1>
        <p className="lp2-sub">{c.sottotitolo}</p>
        <div className="lp2-ctarow">
          <Link className="lp2-cta" href="/accedi">Entra in wizzadd.ai →</Link>
          <Link className="lp2-cta ghost" href="/prezzi">{c.piano}</Link>
        </div>
      </header>

      <section className="lp2-sez">
        <p className="lp2-kicker">COME FUNZIONA</p>
        <h2>Il meccanismo,<br /><em>non la promessa.</em></h2>
        <div className="lp2-passi">
          {c.passi.map((p, i) => (
            <div className="lp2-passo" key={p.titolo}>
              <span className="lp2-passo-n">{String(i + 1).padStart(2, "0")}</span>
              <b>{p.titolo}</b>
              <p>{p.testo}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>I vincoli scritti<br /><em>nel codice.</em></h2>
        <div className="lp2-regole">
          {c.regole.map((r) => <div key={r}>{r}</div>)}
        </div>
      </section>

      <section className="lp2-sez">
        <div className="lp2-due">
          <div className="lp2-col">
            <p className="lp2-kicker">COSA SERVE</p>
            <h3 className="lp2-h3">Per usarla davvero</h3>
            <ul className="lp2-usp">
              {c.serve.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </div>
          <div className="lp2-col">
            <p className="lp2-kicker lp2-kicker-att">QUELLO CHE ANCORA NON FA</p>
            <h3 className="lp2-h3">Detto prima, non dopo</h3>
            <ul className="lp2-manca">
              {c.limiti.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">LE ALTRE PARTI</p>
        <h2>Funziona meglio<br /><em>con il resto acceso.</em></h2>
        <div className="lp2-capgrid">
          {altre.map((a) => (
            <Link className="lp2-capcard" key={a.slug} href={`/capacita/${a.slug}`}>
              <span className="lp2-cap-ic">{a.icona}</span>
              <b>{a.nome}</b>
              <p>{a.tagline}</p>
              <span className="lp2-cap-piano">{a.piano}</span>
              <span className="lp2-cap-vai">Apri →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="lp2-fine">
        <h2>
          {c.chiusura.split("\n").map((riga, i) => (
            <span key={i}>{i > 0 ? <br /> : null}{i > 0 ? <em>{riga}</em> : riga}</span>
          ))}
        </h2>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/contatti">Attiva wizzadd.ai →</Link>
          <Link className="lp2-cta ghost big" href="/prezzi">{c.piano}</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
