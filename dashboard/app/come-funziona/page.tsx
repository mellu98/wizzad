import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Come funziona — wizzadd.ai",
  description:
    "Dall'ad di riferimento al montaggio, e dal collegamento al primo numero vero: il percorso completo, passo per passo, senza cambiare strumento.",
};

// La pagina del flusso: la home lo racconta in cinque passi, qui c'è per
// intero. Due percorsi distinti, perché sono due giornate diverse — il giorno
// in cui produci e il giorno in cui colleghi. Prima quello creativo: è il
// prodotto, e l'altro serve a sapere se ha funzionato.
export default function ComeFunziona() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">COME FUNZIONA</p>
        <h1>Due percorsi.<br /><em>Nessun copia-incolla in mezzo.</em></h1>
        <p className="lp2-sub">
          Il primo è quello delle creative: dall&apos;ad che vuoi battere fino al montaggio.
          Il secondo è quello dei numeri: colleghi store e Meta, e il conto si fa da solo.
          Si incontrano nel punto che conta — le decisioni sulle inserzioni.
        </p>
      </header>

      <section className="lp2-sez" id="creative">
        <p className="lp2-kicker">PERCORSO 1 · LE CREATIVE</p>
        <h2>Dall&apos;ad che funziona<br />alla tua, <em>senza cambiare strumento.</em></h2>
        <div className="lp2-passi">
          <div className="lp2-passo">
            <span className="lp2-passo-n">01</span>
            <b>Il riferimento</b>
            <p>
              Carichi l&apos;ad da battere: si trascrive da sola, si traduce fedelmente se
              serve, e i frame li marchi tu a schermo pieno. Ogni frame porta il pezzo di
              copy che copre, tagliato sui tempi veri del parlato.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">02</span>
            <b>Il copione</b>
            <p>
              Lo riscrivi, lo incolli già fatto o lo fai adattare al tuo mercato. Il copy
              nasce dentro un flow di vendita — l&apos;ordine in cui le informazioni devono
              arrivare — non come testo generico da riempire.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">03</span>
            <b>Le scene</b>
            <p>
              Scegli quanto durano le clip e il testo si divide parola per parola, sui
              confini di frase. Ogni durata regge un numero preciso di parole: sforare non
              allunga la clip, accelera il parlato — e il contatore te lo dice prima.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">04</span>
            <b>Il girato</b>
            <p>
              Ogni scena ha il suo frame, il suo personaggio, il suo stato d&apos;animo e la
              sua voce. La clip parte sempre dall&apos;immagine: è ciò che tiene lo stesso
              volto dall&apos;inizio alla fine.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">05</span>
            <b>Il montaggio</b>
            <p>
              Esce un progetto pronto: clip, sottotitoli già cronometrati, scaletta. Il
              render lo fa il tuo computer, gratis, invece di occupare un server per minuti
              a fare quello che una macchina locale fa da sola.
            </p>
          </div>
        </div>
      </section>

      <section className="lp2-sez" id="numeri">
        <p className="lp2-kicker">PERCORSO 2 · I NUMERI</p>
        <h2>Colleghi una volta,<br /><em>il conto si ricalcola sempre.</em></h2>
        <div className="lp2-passi">
          <div className="lp2-passo">
            <span className="lp2-passo-n">01</span>
            <b>Store e Meta</b>
            <p>
              Gli ordini arrivano con i loro stati di consegna, la spesa arriva per singola
              inserzione. Entrambe le ingestioni sono idempotenti: reingerire un giorno lo
              aggiorna, non lo somma.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">02</span>
            <b>I costi, con una data</b>
            <p>
              Prodotto, spedizione, commissioni, giacenza, reso. Ogni costo vale da una
              data in poi: cambi fornitore ad aprile e marzo resta calcolato com&apos;era.
              Nessun costo è scritto nel codice.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">03</span>
            <b>Il P&amp;L, dalle view</b>
            <p>
              Nessun valore calcolato finisce in tabella: ricavi, margine, ROAS e CPA si
              calcolano ogni volta. Se correggi un costo di due mesi fa, la storia si
              riallinea invece di restare incoerente.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">04</span>
            <b>Le Domande</b>
            <p>
              Il punto d&apos;ingresso non è una dashboard: è «sto guadagnando», «quanto
              posso ancora spendere oggi», «quale inserzione stacco». In ordine di gravità,
              e ogni risposta porta dove si agisce.
            </p>
          </div>
        </div>
      </section>

      <section className="lp2-sez lp2-scura" id="decisioni">
        <p className="lp2-kicker">IL PUNTO D&apos;INCONTRO</p>
        <h2>La soglia oltre cui<br /><em>un&apos;inserzione perde soldi.</em></h2>
        <p className="lp2-sez-sub">
          Tutto è normalizzato per ordine acquisito: è l&apos;unità che un&apos;inserzione
          può comprare, e la resa della consegna sta dentro il numero.
        </p>
        <div className="lp2-tre">
          <div>
            <b>CPA Meta</b>
            <p>Spesa diviso acquisti dichiarati dalla piattaforma. È il più ottimista dei tre.</p>
          </div>
          <div>
            <b>CPA reale</b>
            <p>Spesa diviso ordini attribuiti da Track&apos;em. Il divario col primo è un problema di tracciamento.</p>
          </div>
          <div>
            <b>CPA consegnato</b>
            <p>Spesa diviso ordini davvero pagati. Il divario col secondo è logistica o qualità del lead.</p>
          </div>
        </div>
        <p className="lp2-nota-prezzi">
          Vanno letti insieme, sempre. Sopra ci stanno due soglie diverse — il break-even è
          il muro, il target è l&apos;obiettivo col margine che decidi tu — e cinque verdetti:
          attesa, scala, tieni, modifica, stacca.
        </p>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">QUELLO CHE TIENE INSIEME TUTTO</p>
        <h2>La Bibbia del brand,<br /><em>e il budget che si prenota.</em></h2>
        <div className="lp2-due">
          <div className="lp2-col">
            <h3 className="lp2-h3">Il contesto non si ridigita</h3>
            <p className="lp2-testo">
              Posizionamento, prodotto, avatar, angoli, art direction: da qui arriva il
              contesto di ogni copy e di ogni generazione. Le sezioni bloccate si cambiano
              solo con la tua approvazione, e prima di sovrascrivere c&apos;è un backup. È
              la differenza fra un&apos;AI che sa di cosa parli e una che ricomincia ogni
              volta da capo.
            </p>
          </div>
          <div className="lp2-col">
            <h3 className="lp2-h3">La spesa si prenota prima</h3>
            <p className="lp2-testo">
              Ogni generazione scrive la stima sul tetto giornaliero prima di partire. Se il
              residuo non copre la stima, il lavoro non parte. A fine lavoro la riga passa al
              costo reale, e se il lavoro fallisce la prenotazione viene rilasciata: un errore
              non consuma tetto. Il tetto predefinito è zero — si accende scegliendolo.
            </p>
          </div>
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Un pomeriggio la prima volta.<br /><em>Un&apos;ora dalla seconda.</em></h2>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/guide/prima-ad">Guarda la guida →</Link>
          <Link className="lp2-cta ghost big" href="/prezzi">Prezzi</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
