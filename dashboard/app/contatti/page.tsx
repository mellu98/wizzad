import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Contatti — wizzadd.ai",
  description:
    "L'attivazione passa da un onboarding in cui si crea il primo avatar e si gira la prima ad insieme: scrivici del tuo brand e ti diciamo cosa vedresti dal primo giorno.",
};

// Nessun modulo con dieci campi: una casella di posta vera e la lista di cosa
// scrivere dentro. Un modulo che finisce in un foglio è un giro più lungo per
// arrivare alla stessa email.
export default function Contatti() {
  const oggetto = encodeURIComponent("Voglio wizzadd.ai per il mio brand");

  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">CONTATTI</p>
        <h1>Parliamo del tuo brand,<br /><em>non del software.</em></h1>
        <p className="lp2-sub">
          L&apos;attivazione non è un pulsante: si crea il primo avatar e si gira la prima
          ad insieme, nello stesso pomeriggio. Scrivici e ti diciamo cosa vedresti dal primo
          giorno — anche se la risposta è che oggi non siamo il posto giusto.
        </p>
        <div className="lp2-ctarow">
          <a className="lp2-cta" href={`mailto:ciao@jarvis-os.it?subject=${oggetto}`}>
            ✉ ciao@jarvis-os.it
          </a>
          <Link className="lp2-cta ghost" href="/accedi">Ho già un account</Link>
        </div>
      </header>

      <section className="lp2-sez">
        <div className="lp2-due">
          <div className="lp2-col">
            <p className="lp2-kicker">COSA SCRIVERE</p>
            <h3 className="lp2-h3">Bastano quattro righe</h3>
            <ul className="lp2-usp">
              <li>Cosa vendi, e chi è il personaggio delle tue ads (o se non ce l&apos;hai)</li>
              <li>Quante creative giri al mese, e chi te le fa oggi</li>
              <li>Quanto spendi in ads, e se lavori in <b>contrassegno</b></li>
              <li>Un&apos;ad che vorresti battere — bastano il link o il video</li>
            </ul>
          </div>
          <div className="lp2-col">
            <p className="lp2-kicker">COSA SUCCEDE DOPO</p>
            <h3 className="lp2-h3">Nell&apos;ordine</h3>
            <ol className="lp2-steps compatto">
              <li>
                <span className="lp2-step-n">1</span>
                <div><b>Rispondiamo con un parere onesto</b><p>Se il tuo caso è fuori da quello che il sistema fa oggi, te lo diciamo subito e ti indichiamo cosa manca.</p></div>
              </li>
              <li>
                <span className="lp2-step-n">2</span>
                <div><b>Onboarding in chiamata</b><p>Avatar, Bibbia e prima ad di riferimento. Un pomeriggio, senza sviluppatori.</p></div>
              </li>
              <li>
                <span className="lp2-step-n">3</span>
                <div><b>La prima ad girata</b><p>Le clip, la voce e il pacchetto di montaggio. Poi, se serve, colleghiamo store e Meta per vedere se sta pagando.</p></div>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">PRIMA DI SCRIVERE</p>
        <h2>Forse la risposta<br /><em>è già in queste pagine.</em></h2>
        <div className="lp2-capgrid">
          <Link className="lp2-capcard" href="/prezzi">
            <span className="lp2-cap-ic">€</span>
            <b>Prezzi</b>
            <p>Base, add-on, e cosa resta fuori dall&apos;abbonamento perché lo paghi a qualcun altro.</p>
            <span className="lp2-cap-vai">Apri →</span>
          </Link>
          <Link className="lp2-capcard" href="/guide">
            <span className="lp2-cap-ic">☰</span>
            <b>Guide</b>
            <p>I passi veri di ogni collegamento, con la verifica e gli intoppi ricorrenti.</p>
            <span className="lp2-cap-vai">Apri →</span>
          </Link>
          <Link className="lp2-capcard" href="/trasparenza">
            <span className="lp2-cap-ic">◇</span>
            <b>Trasparenza</b>
            <p>Le regole ferme, il trattamento dei dati e l&apos;elenco di quello che ancora non fa.</p>
            <span className="lp2-cap-vai">Apri →</span>
          </Link>
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Scrivi com&apos;è<br />il tuo brand <em>davvero.</em></h2>
        <a className="lp2-cta" href={`mailto:ciao@jarvis-os.it?subject=${oggetto}`}>✉ ciao@jarvis-os.it</a>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
