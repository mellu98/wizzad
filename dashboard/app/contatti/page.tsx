import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Contatti — Jarvis",
  description:
    "L'attivazione passa da un onboarding in cui si collegano store e Meta insieme: scrivici del tuo brand e ti diciamo cosa vedresti dal primo giorno.",
};

// Nessun modulo con dieci campi: una casella di posta vera e la lista di cosa
// scrivere dentro. Un modulo che finisce in un foglio è un giro più lungo per
// arrivare alla stessa email.
export default function Contatti() {
  const oggetto = encodeURIComponent("Voglio Jarvis per il mio brand");

  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">CONTATTI</p>
        <h1>Parliamo del tuo brand,<br /><em>non del software.</em></h1>
        <p className="lp2-sub">
          L&apos;attivazione non è un pulsante: si collegano store e Meta insieme, si
          compilano i costi veri e si guarda il primo P&amp;L nello stesso pomeriggio.
          Scrivici e ti diciamo cosa vedresti dal primo giorno — anche se la risposta è
          che oggi non siamo il posto giusto.
        </p>
        <div className="lp2-ctarow">
          <a className="lp2-cta" href={`mailto:ciao@jarvis-os.it?subject=${oggetto}`}>
            ✉ ciao@jarvis-os.it
          </a>
          <Link className="lp2-cta ghost" href="/scegli">Ho già un account</Link>
        </div>
      </header>

      <section className="lp2-sez">
        <div className="lp2-due">
          <div className="lp2-col">
            <p className="lp2-kicker">COSA SCRIVERE</p>
            <h3 className="lp2-h3">Bastano quattro righe</h3>
            <ul className="lp2-usp">
              <li>Cosa vendi e su quale piattaforma sta lo store</li>
              <li>Se lavori in <b>contrassegno</b>, e più o meno quanto consegna</li>
              <li>Quanto spendi in ads al mese, e su quali piattaforme</li>
              <li>Qual è la domanda a cui oggi <b>non</b> sai rispondere</li>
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
                <div><b>Onboarding in chiamata</b><p>Store, Meta e costi. Un pomeriggio, senza sviluppatori.</p></div>
              </li>
              <li>
                <span className="lp2-step-n">3</span>
                <div><b>Il primo numero vero</b><p>Il P&amp;L calcolato dai tuoi ordini, con dichiarato ciò che manca ancora per essere completo.</p></div>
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
