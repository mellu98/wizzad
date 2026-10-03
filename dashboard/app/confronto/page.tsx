import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

export const metadata = {
  title: "Confronto — wizzadd.ai",
  description:
    "Non perché faccia tutto meglio di tutti: perché il contesto resta lo stesso invece di essere ricopiato a mano da uno strumento all'altro.",
};

// Nessun nome di concorrente: si confrontano le categorie di strumenti, che è
// quello che il lettore ha davvero aperto in sei schede. Attaccare un
// prodotto per nome invecchia male e non aiuta a decidere.
const RIGHE: [string, string][] = [
  ["Chat AI per il copy", "Il copy nasce dentro il flow di vendita, col budget parole della clip già calcolato sulla durata."],
  ["Generatore di immagini", "Le foto dell'avatar e del prodotto entrano etichettate a ogni generazione, non descritte a parole."],
  ["Generatore di video e voce", "La clip parte dal frame della scena, la voce è la stessa in tutta l'ad e fissa i tempi del montaggio."],
  ["Cartella di frame e riferimenti", "Il riferimento si trascrive, si traduce e si smonta da solo: ogni frame porta il copy che copre."],
  ["Foglio di calcolo del P&L", "Il conto si ricalcola da solo dagli ordini, coi costi datati: correggi un costo di marzo e marzo si riallinea."],
  ["Dashboard degli ads", "Accanto al CPA dichiarato ci sono quello reale e quello consegnato — e il divario fra i tre dice dove intervenire."],
  ["Strumento di tracciamento", "First-party dal tuo dominio, con l'accuratezza dichiarata: sai quanti ordini sono agganciati e con che prova."],
];

export default function Confronto() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">CONFRONTO</p>
        <h1>Un posto solo,<br /><em>al posto di sei schede aperte.</em></h1>
        <p className="lp2-sub">
          Non perché faccia tutto meglio di tutti — su singole funzioni ci sono strumenti
          più profondi. Perché per fare <b>un&apos;ad</b> ne servono almeno quattro, e il
          contesto va ricopiato a mano ogni volta: lo stesso avatar, lo stesso prodotto, lo
          stesso angolo, riscritti a ogni passaggio e invecchiati in sei posti diversi.
        </p>
      </header>

      <section className="lp2-sez">
        <div className="lp2-matrice">
          {RIGHE.map(([prima, dopo]) => (
            <div className="lp2-riga" key={prima}>
              <span className="lp2-prima">{prima}</span>
              <span className="lp2-freccia">→</span>
              <span className="lp2-dopo">{dopo}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">DOVE SI PERDE IL TEMPO</p>
        <h2>Il costo vero non è<br />l&apos;abbonamento: <em>è il travaso.</em></h2>
        <div className="lp2-regole">
          <div><b>Il dato ricopiato invecchia.</b> Il costo prodotto aggiornato nel foglio e non nel gestionale è un margine sbagliato per settimane, e nessuno se ne accorge finché non manca la cassa.</div>
          <div><b>Il contesto ridigitato si accorcia.</b> Alla terza volta che descrivi l&apos;avatar a una chat, la descrizione è più corta — e la creativa lo mostra.</div>
          <div><b>La decisione arriva dopo il danno.</b> Se il CPA reale sta in un altro strumento, l&apos;inserzione che perde soldi la stacchi due giorni dopo. Due giorni di spesa sono il conto di un mese di abbonamento.</div>
          <div><b>La prova sparisce.</b> Quando il lavoro lo fa un&apos;AI in una chat, del lavoro resta un messaggio. Qui resta una riga: chi ha fatto cosa, con quali strumenti, quanto è costata, e cosa è cambiato nel database.</div>
        </div>
      </section>

      <section className="lp2-sez">
        <p className="lp2-kicker">DOVE NON SIAMO IL POSTO GIUSTO</p>
        <h2>Meglio dirlo qui<br /><em>che scoprirlo al terzo mese.</em></h2>
        <div className="lp2-perchi">
          <div>
            <b>Se ti serve il magazzino</b>
            <p>Le quantità non ci sono: il sistema non sa quanto stock hai e non lo stima. Se la tua domanda principale è «quando finisco le scorte», oggi ti serve altro.</p>
          </div>
          <div>
            <b>Se vendi centinaia di SKU</b>
            <p>Il conto è per brand e per giorno, non per singolo prodotto: gli ordini non sono spezzati per riga. Con un catalogo largo il P&amp;L per prodotto è la domanda vera, e non è ancora nostra.</p>
          </div>
          <div>
            <b>Se hai un team con permessi diversi</b>
            <p>Oggi l&apos;accesso è a livello di workspace. Utenti separati con ruoli e permessi arrivano con l&apos;autenticazione per-utente, non prima.</p>
          </div>
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Il confronto vero<br />lo fai <em>sulla tua prossima ad.</em></h2>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/contatti">Giriamola insieme →</Link>
          <Link className="lp2-cta ghost big" href="/prezzi">Prezzi</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
