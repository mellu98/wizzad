import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Prezzi — Jarvis",
  description:
    "Una base a 79 €/mese e tre add-on: Track'em, Studio, Agenti AI. Il costo dei modelli generativi resta separato e visibile.",
};

// La pagina dei prezzi dice anche quello che NON è compreso, e in che ordine
// conviene accendere le cose. Un listino che nasconde il costo dei motori
// generativi è un listino che si scopre a fine mese.
export default function Prezzi() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">PREZZI</p>
        <h1>Una base.<br /><em>Gli add-on che scegli tu.</em></h1>
        <p className="lp2-sub">
          La base è l&apos;analitica: senza quella, il resto sono opinioni. Gli add-on si
          accendono quando servono davvero — e si spengono quando non servono più.
          Nessun contratto annuale, nessuna percentuale sul fatturato.
        </p>
      </header>

      <section className="lp2-sez">
        <div className="lp2-prezzi">
          <div className="lp2-prezzo base">
            <span className="lp2-p-tag">LA BASE</span>
            <b>79 €<i>/mese</i></b>
            <p>
              Analitica COD ed e-commerce: colleghi Meta e lo store, il P&amp;L si calcola
              dalle view, e sopra ci sta la Control Tower con le soglie e i verdetti.
            </p>
            <ul>
              <li>Ordini, consegne, giacenze, resi</li>
              <li>P&amp;L per giorno e CPD per coorti</li>
              <li>CPA target e break-even per ordine acquisito</li>
              <li>Verdetti sulle inserzioni, ricalcolati</li>
              <li>Le Domande: cosa sta costando soldi adesso</li>
              <li>Un brand, dati tuoi e basta</li>
            </ul>
            <Link className="lp2-cta" href="/contatti" style={{ marginTop: 6, textAlign: "center" }}>
              Parti da qui →
            </Link>
          </div>

          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+49 €<i>/mese</i></b>
            <p>
              <b>Track&apos;em</b> — tracciamento first-party dal tuo dominio, attribuzione
              degli ordini reali alla campagna che li ha pagati, accuratezza dichiarata.
              È ciò che rende possibile il CPA reale accanto a quello di Meta.
            </p>
            <Link className="lp2-cap-vai" href="/capacita/trackem">Cosa fa esattamente →</Link>
          </div>

          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+99 €<i>/mese</i></b>
            <p>
              <b>Studio</b> — avatar con foto bloccate, 25 stili, composizioni a due mondi,
              clip, voce e pacchetto di montaggio. I crediti dei motori generativi si
              ricaricano a parte, col tetto giornaliero che decidi tu.
            </p>
            <Link className="lp2-cap-vai" href="/capacita/studio">Cosa fa esattamente →</Link>
          </div>

          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+79 €<i>/mese</i></b>
            <p>
              <b>Agenti AI</b> — Hermes, task e piani con esecuzione verificata, Bibbia del
              brand con centro approvazioni, accesso da Claude via MCP.
            </p>
            <Link className="lp2-cap-vai" href="/capacita/agenti">Cosa fa esattamente →</Link>
          </div>
        </div>

        <p className="lp2-nota-prezzi">
          Prezzi IVA esclusa. Più brand, più utenti o esigenze particolari:{" "}
          <Link href="/contatti">ne parliamo</Link>.
        </p>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker lp2-kicker-att">NON COMPRESO</p>
        <h2>Quello che paghi<br /><em>a qualcun altro.</em></h2>
        <p className="lp2-sez-sub">
          Detto qui, non nella riga in fondo alla fattura. Sono costi tuoi, su account tuoi,
          e restano visibili dentro il sistema mentre li spendi.
        </p>
        <div className="lp2-regole">
          <div><b>I motori generativi.</b> Immagini e video si pagano a consumo sul provider. Jarvis prenota la stima sul tetto giornaliero prima di partire e consolida il costo reale a fine lavoro: se il tetto non copre, il lavoro non parte.</div>
          <div><b>La voce.</b> Il servizio di sintesi vocale è un abbonamento flat separato, e non tocca il tetto giornaliero dell&apos;AI.</div>
          <div><b>Il ragionamento da Claude.</b> Se colleghi il tuo Claude via MCP, quel ragionamento lo paga il tuo abbonamento — non il budget del software.</div>
          <div><b>La spesa pubblicitaria.</b> Ovviamente. Il tetto dell&apos;AI è un conto separato da quello delle ads, e i due non si toccano mai.</div>
        </div>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">IN CHE ORDINE</p>
        <h2>Accendere tutto subito<br /><em>è il modo più caro di iniziare.</em></h2>
        <div className="lp2-passi">
          <div className="lp2-passo">
            <span className="lp2-passo-n">01</span>
            <b>Prima la base</b>
            <p>
              Store e Meta collegati, costi compilati. Il primo P&amp;L vero cambia già le
              decisioni della settimana, e costa 79 €.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">02</span>
            <b>Poi Track&apos;em</b>
            <p>
              Quando la domanda diventa «quale inserzione ha pagato questo ordine». Prima di
              quel momento è un dato che non useresti.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">03</span>
            <b>Lo Studio quando produci</b>
            <p>
              Ha senso se stai girando creative ogni settimana. Se ne fai una al mese, il
              conto non torna — ed è giusto dirlo prima.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">04</span>
            <b>Gli agenti per ultimi</b>
            <p>
              Servono quando c&apos;è lavoro ripetitivo da delegare e una Bibbia da
              alimentare. Su un brand appena partito non hanno niente da leggere.
            </p>
          </div>
        </div>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">DOMANDE</p>
        <h2>Quelle che ci fanno<br /><em>prima di firmare.</em></h2>
        <div className="lp2-faq">
          <details>
            <summary>Funziona anche se non vendo in contrassegno?</summary>
            <p>
              Sì. Il contrassegno è il caso difficile — il margine si decide sulla consegna e
              non sull&apos;ordine — quindi è misurato come misura principale. Con carta e
              resi il conto economico è lo stesso, con meno stati da seguire.
            </p>
          </details>
          <details>
            <summary>Posso usare solo la parte creativa?</summary>
            <p>
              Sì: esiste un piano dedicato per infobusiness e brand personali, con Studio,
              Bibbia e AI e senza tracking né commerce. Le sezioni che non fanno parte del
              piano spariscono dalla navigazione invece di restare vuote.
            </p>
          </details>
          <details>
            <summary>Quanto ci vuole a partire?</summary>
            <p>
              Un pomeriggio per store, Meta e costi. Track&apos;em richiede di toccare il
              tema del negozio e i parametri sugli URL delle ads: mezz&apos;ora, ma va fatta
              bene, perché è quello che lega la spesa al fatturato.
            </p>
          </details>
          <details>
            <summary>I miei dati con chi finiscono?</summary>
            <p>
              Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia. Le credenziali
              restano sul server: non passano dal browser, non finiscono nei log e non entrano
              nei prompt. I dati identificativi inviati alle piattaforme ads sono cifrati lato
              server e non vengono mai salvati in chiaro.
            </p>
          </details>
          <details>
            <summary>Cosa succede se disdico?</summary>
            <p>
              Gli add-on si spengono quando vuoi e la base resta. I dati restano tuoi ed
              esportabili: gli ordini, i costi e le esecuzioni sono righe di database, non
              qualcosa che vive solo dentro un&apos;interfaccia.
            </p>
          </details>
          <details>
            <summary>C&apos;è una prova gratuita?</summary>
            <p>
              Non c&apos;è un pulsante «prova gratis»: l&apos;attivazione passa da un
              onboarding in cui si collegano store e Meta insieme. È il modo più rapido per
              vedere i tuoi numeri veri invece di una demo con dati finti.
            </p>
          </details>
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Smetti di decidere<br />sui numeri <em>di qualcun altro.</em></h2>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta" href="/contatti">Attiva Jarvis →</Link>
          <Link className="lp2-cta ghost" href="/scegli">Ho già un account</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
