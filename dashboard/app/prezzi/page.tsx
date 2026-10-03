import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Prezzi — wizzadd.ai",
  description:
    "Lo Studio è la base, 99 €/mese. Poi analitica, Track'em e agenti quando servono. Il costo dei motori generativi resta separato e visibile.",
};

// Il listino dice anche quello che NON è compreso, e in che ordine conviene
// accendere le cose. Un prezzo che nasconde il costo dei motori generativi si
// scopre a fine mese, ed è il momento sbagliato per scoprirlo.
export default function Prezzi() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">PREZZI</p>
        <h1>Lo Studio è la base.<br /><em>Gli add-on li scegli tu.</em></h1>
        <p className="lp2-sub">
          Si comincia dalla fabbrica: è quella che produce le ads. Il resto — sapere se
          stanno pagando, da dove arriva ogni ordine, delegare il lavoro ripetitivo — si
          accende quando serve e si spegne quando non serve più. Nessun contratto annuale,
          nessuna percentuale sul fatturato.
        </p>
      </header>

      <section className="lp2-sez">
        <div className="lp2-prezzi">
          <div className="lp2-prezzo base">
            <span className="lp2-p-tag">LA BASE</span>
            <b>99 €<i>/mese</i></b>
            <p>
              <b>Studio</b> — la fabbrica creativa completa: dall&apos;ad di riferimento al
              pacchetto di montaggio, con lo stesso volto in tutte le clip.
            </p>
            <ul>
              <li>Riferimento trascritto, tradotto e smontato in frame</li>
              <li>Copione dentro 33 flow di vendita e 72 sezioni</li>
              <li>Divisione in scene col budget parole per durata</li>
              <li>Avatar con foto bloccate, allegate a ogni generazione</li>
              <li>25 stili, composizioni split e in profondità, 16 stati d&apos;animo</li>
              <li>Immagini, clip, voce unica e progetto di montaggio</li>
              <li>Libreria di tutte le generazioni, con prompt e costo</li>
              <li>Tetto giornaliero sulla spesa AI, prenotato prima</li>
            </ul>
            <Link className="lp2-cta" href="/contatti">Parti da qui →</Link>
          </div>

          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+79 €<i>/mese</i></b>
            <p>
              <b>Analitica e Control Tower</b> — il P&amp;L calcolato dalle view con il
              contrassegno riconosciuto alla consegna, le soglie CPA per ordine acquisito e i
              cinque verdetti sulle inserzioni. È la risposta a «le ads che ho girato stanno
              pagando?».
            </p>
            <Link className="lp2-cap-vai" href="/capacita/analitica">Cosa fa esattamente →</Link>
          </div>

          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+49 €<i>/mese</i></b>
            <p>
              <b>Track&apos;em</b> — tracciamento first-party dal tuo dominio, attribuzione
              degli ordini reali alla campagna che li ha pagati, accuratezza dichiarata. È ciò
              che rende possibile il CPA reale accanto a quello di Meta.
            </p>
            <Link className="lp2-cap-vai" href="/capacita/trackem">Cosa fa esattamente →</Link>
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
          <div><b>I motori generativi.</b> Immagini e video si pagano a consumo sul provider. wizzadd.ai prenota la stima sul tetto giornaliero prima di partire e consolida il costo reale a fine lavoro: se il tetto non copre, il lavoro non parte.</div>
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
            <b>Prima lo Studio</b>
            <p>
              Un avatar, un&apos;ad di riferimento, un pomeriggio. Dalla seconda in poi è
              un&apos;ora: è qui che il tempo si recupera ogni settimana.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">02</span>
            <b>Poi l&apos;analitica</b>
            <p>
              Quando la domanda diventa «quali di queste ads reggono il costo di un ordine
              consegnato». Store e Meta collegati, costi compilati, e il P&amp;L vero cambia
              già le decisioni della settimana.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">03</span>
            <b>Track&apos;em quando scali</b>
            <p>
              Serve quando la domanda scende di livello: non «quanto spendo», ma «quale
              inserzione ha pagato questo ordine». Prima di quel momento è un dato che non
              useresti.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">04</span>
            <b>Gli agenti per ultimi</b>
            <p>
              Servono quando c&apos;è lavoro ripetitivo da delegare e una Bibbia da alimentare.
              Su un brand appena partito non hanno niente da leggere.
            </p>
          </div>
        </div>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">DOMANDE</p>
        <h2>Quelle che ci fanno<br /><em>prima di firmare.</em></h2>
        <div className="lp2-faq">
          <details>
            <summary>Posso prendere solo l&apos;analitica, senza lo Studio?</summary>
            <p>
              Sì, ne parliamo: è una configurazione che esiste, ma non è quella per cui il
              sistema è pensato. wizzadd.ai nasce come fabbrica creativa con i numeri attaccati;
              se ti serve solo il conto economico, dillo e vediamo se ha senso.
            </p>
          </details>
          <details>
            <summary>Quanto costano davvero le generazioni?</summary>
            <p>
              Dipende dal motore che scegli, e il sistema te lo dichiara caro <b>prima</b> di
              partire: la stima viene prenotata sul tetto giornaliero e il lavoro non parte se
              il residuo non la copre. A fine lavoro la riga passa al costo reale, e se il
              lavoro fallisce la prenotazione viene rilasciata. Il tetto lo decidi tu, e il
              predefinito è zero.
            </p>
          </details>
          <details>
            <summary>Serve saper montare video?</summary>
            <p>
              Serve saper chiudere un montaggio semplice. wizzadd.ai produce clip, voce,
              sottotitoli già cronometrati e la scaletta; il taglio finale si fa in CapCut o
              con il progetto di montaggio incluso, sul tuo computer. Il render non lo fa il
              server, ed è una scelta: occuperebbe una macchina per minuti per fare quello che
              la tua fa gratis.
            </p>
          </details>
          <details>
            <summary>Funziona anche se non vendo in contrassegno?</summary>
            <p>
              Sì. Lo Studio è indifferente al modello di vendita. Il contrassegno è il caso
              difficile per l&apos;analitica — il margine si decide sulla consegna e non
              sull&apos;ordine — quindi è misurato come misura principale; con carta e resi il
              conto è lo stesso, con meno stati da seguire.
            </p>
          </details>
          <details>
            <summary>I miei dati e le mie creative con chi finiscono?</summary>
            <p>
              Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia. Le credenziali
              restano sul server: non passano dal browser, non finiscono nei log e non entrano
              nei prompt. Le generazioni sono tue e restano scaricabili.
            </p>
          </details>
          <details>
            <summary>C&apos;è una prova gratuita?</summary>
            <p>
              Non c&apos;è un pulsante «prova gratis»: l&apos;attivazione passa da un
              onboarding in cui si crea il primo avatar e si gira la prima ad insieme. È il
              modo più rapido per capire se il risultato regge il tuo standard, invece di una
              demo con materiale di qualcun altro.
            </p>
          </details>
        </div>
      </section>

      <section className="lp2-fine">
        <h2>La prossima ad<br />la giri <em>oggi.</em></h2>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/contatti">Attiva wizzadd.ai →</Link>
          <Link className="lp2-cta ghost big" href="/accedi">Ho già un account</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
