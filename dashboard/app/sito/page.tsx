import Link from "next/link";

export const dynamic = "force-static";

// La vetrina di Jarvis: la pagina che vende l'abbonamento.
//
// Pubblica (esclusa dalla Basic Auth nel middleware), statica, senza dati:
// qui non c'è niente da proteggere e niente da calcolare. Lo stile segue la
// scuola Starpop/Subyect — fondo nero, tipografia enorme, una promessa sola
// per schermata — con i contenuti veri di Jarvis, non frasi da template.

export const metadata = {
  title: "Jarvis — il sistema operativo per store DTC",
  description: "P&L reale, creative AI, tracking first-party e un orchestratore che lavora da solo. Per store in contrassegno e carta.",
};

export default function SitoPage() {
  return (
    <div className="lp">
      <nav className="lp-nav">
        <span className="lp-logo">◈ Jarvis</span>
        <div className="lp-nav-links">
          <a href="#studio">Studio</a>
          <a href="#numeri">Numeri</a>
          <a href="#hermes">Hermes</a>
          <a href="#prezzi">Prezzi</a>
        </div>
        <Link className="lp-cta-s" href="/">Entra →</Link>
      </nav>

      <header className="lp-hero">
        <p className="lp-kicker">IL SISTEMA OPERATIVO PER STORE DTC · COD E CARTA</p>
        <h1>Lo store che si<br />gestisce dai <em>numeri veri</em>.</h1>
        <p className="lp-sub">
          P&L calcolato dagli ordini reali, creative fatte con l&apos;AI, tracking first-party che
          gli adblock non vedono, e un orchestratore che lavora mentre dormi. Il contrassegno
          non è un ripiego: è il modello — e Jarvis è costruito per farlo rendere.
        </p>
        <div className="lp-cta-row">
          <Link className="lp-cta" href="#prezzi">Inizia ora</Link>
          <a className="lp-cta ghost" href="#studio">Guarda cosa fa ↓</a>
        </div>
        <div className="lp-proof">
          <span><b>3 CPA</b> a confronto: Meta, reale, consegnato</span>
          <span><b>63 sezioni</b> di flow da campagne vincenti</span>
          <span><b>1 presa</b> di voce per tutta l&apos;ad</span>
        </div>
      </header>

      <section className="lp-sez" id="studio">
        <p className="lp-kicker">STUDIO · LA FABBRICA CREATIVA</p>
        <h2>Dall&apos;angolo alla clip montata.<br />Senza troupe, senza attori.</h2>
        <div className="lp-grid">
          <div className="lp-card">
            <b>Flow di vendita, non scene a caso</b>
            <p>31 flow scomposti da campagne reali: ogni sezione sa cosa deve ottenere in quel punto della vendita. L&apos;AI scrive il copy sapendo il compito, tu scegli fra varianti.</p>
          </div>
          <div className="lp-card">
            <b>Lo stesso volto in tutte le clip</b>
            <p>L&apos;avatar non è una descrizione: è un personaggio con foto di riferimento bloccate, allegate a ogni generazione. E il prodotto nelle scene è il tuo, dalle foto vere.</p>
          </div>
          <div className="lp-card">
            <b>16 stili di animazione</b>
            <p>UGC, scheletro/X-ray, carta in cinque corsie, claymation, feltro, tipografia. Ogni stile con le sue regole: i movimenti che regge, gli errori tipici, i rimedi.</p>
          </div>
          <div className="lp-card">
            <b>Una voce, tempi al fotogramma</b>
            <p>Una presa unica per tutta l&apos;ad: le durate delle scene sono fatti, non stime, e i sottotitoli escono cronometrati. Il montaggio arriva come progetto pronto.</p>
          </div>
        </div>
      </section>

      <section className="lp-sez" id="numeri">
        <p className="lp-kicker">TRACK&apos;EM · CONTROL TOWER</p>
        <h2>Fino a quanto puoi pagare<br />un ordine. <em>Al centesimo.</em></h2>
        <div className="lp-grid">
          <div className="lp-card">
            <b>Tracking first-party</b>
            <p>Lo script gira sul tuo dominio: gli adblock non lo rimuovono. Ogni evento va a Meta con lo stesso id, browser e server si uniscono invece di contarsi due volte.</p>
          </div>
          <div className="lp-card">
            <b>Il COD attribuito davvero</b>
            <p>L&apos;ordine in contrassegno si aggancia per telefono — impronta hashata, mai in chiaro — anche quando la thank-you page non parte. Un match debole non si traveste da certezza.</p>
          </div>
          <div className="lp-card">
            <b>Verdetti, non dashboard</b>
            <p>Scala, tieni, modifica, stacca: per ogni inserzione, con la probabilità di sbagliare scritta accanto e la leva diagnostica — creatività, landing, pubblico o qualità del lead.</p>
          </div>
          <div className="lp-card">
            <b>La soglia con la consegna dentro</b>
            <p>CPA target e break-even normalizzati per ordine acquisito: la resa della consegna COD sta nel numero, non a piè di pagina. Muovi il margine, tutto si ricalcola.</p>
          </div>
        </div>
      </section>

      <section className="lp-sez" id="hermes">
        <p className="lp-kicker">HERMES · L&apos;ORCHESTRATORE</p>
        <h2>Un team di agenti che<br />lavora <em>con prove</em>.</h2>
        <div className="lp-grid tre">
          <div className="lp-card">
            <b>Obiettivi, non prompt</b>
            <p>Gli dai un obiettivo: legge lo stato reale, sceglie l&apos;agente, esegue con tool veri e verifica ogni scrittura rileggendo il database.</p>
          </div>
          <div className="lp-card">
            <b>Ogni run è tracciata</b>
            <p>Chi ha lavorato, cosa ha toccato, quanto è costato, dove ha fallito — con l&apos;errore vero. «Fatto» esiste solo con la prova.</p>
          </div>
          <div className="lp-card">
            <b>La Bibbia del brand</b>
            <p>Prodotto, avatar, angle, art direction: la fonte di verità che ogni agente legge prima di scrivere. Le sezioni bloccate cambiano solo col tuo sì.</p>
          </div>
        </div>
      </section>

      <section className="lp-sez" id="prezzi">
        <p className="lp-kicker">PREZZI</p>
        <h2>Un abbonamento.<br />Tutto il sistema.</h2>
        <div className="lp-grid tre">
          <div className="lp-price">
            <span className="lp-price-nome">Starter</span>
            <b>99€<i>/mese</i></b>
            <ul>
              <li>1 brand · P&L completo</li>
              <li>Track&apos;em e soglie CPA</li>
              <li>Tools AI e Bibbia</li>
              <li>Budget AI a consumo</li>
            </ul>
            <Link className="lp-cta ghost" href="/">Parti da qui</Link>
          </div>
          <div className="lp-price hot">
            <span className="lp-price-nome">Pro</span>
            <b>249€<i>/mese</i></b>
            <ul>
              <li>Tutto di Starter</li>
              <li>Studio completo: avatar, stili, voce unica, montaggio</li>
              <li>Verdetti inserzioni e Control Tower</li>
              <li>Hermes con agenti autonomi</li>
              <li>Il tuo Claude dentro Jarvis via MCP</li>
            </ul>
            <Link className="lp-cta" href="/">Il piano giusto</Link>
          </div>
          <div className="lp-price">
            <span className="lp-price-nome">Enterprise</span>
            <b>su misura</b>
            <ul>
              <li>Multi-brand e sotto-account</li>
              <li>Onboarding dedicato</li>
              <li>Limiti su misura</li>
            </ul>
            <Link className="lp-cta ghost" href="/">Parliamone</Link>
          </div>
        </div>
        <p className="lp-nota">
          I numeri dentro Jarvis sono calcolati dagli ordini reali, mai stimati: dove un dato manca,
          il sistema dice «manca» e come abilitarlo. È una regola, non una feature.
        </p>
      </section>

      <footer className="lp-foot">
        <span>◈ Jarvis — e-commerce OS</span>
        <span className="lp-foot-mut">Fatto per chi vende in COD e vuole i numeri veri.</span>
      </footer>
    </div>
  );
}
