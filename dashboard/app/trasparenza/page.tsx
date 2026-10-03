import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import { CAPACITA } from "@/lib/sito/capacita";

export const dynamic = "force-static";

export const metadata = {
  title: "Trasparenza — wizzadd.ai",
  description:
    "Le regole ferme scritte nel codice, cosa il sistema ancora non fa, e come vengono trattati dati e credenziali.",
};

// La pagina che di solito non esiste. Sta in piedi solo se dice cose
// verificabili: ogni riga qui corrisponde a un vincolo reale del sistema, e
// la sezione dei limiti raccoglie quelli dichiarati da ogni capacità.
export default function Trasparenza() {
  return (
    <div className="lp2">
      <SitoNav />

      <header className="lp2-pagehero">
        <p className="lp2-kicker">TRASPARENZA</p>
        <h1>Le regole ferme,<br />e <em>quello che ancora non fa.</em></h1>
        <p className="lp2-sub">
          Non sono slogan: sono vincoli scritti nel codice, e si vedono aprendo il
          prodotto. Sotto, senza girarci intorno, c&apos;è l&apos;elenco delle cose che
          wizzadd.ai oggi non sa fare.
        </p>
      </header>

      <section className="lp2-sez">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>Quello che il sistema<br /><em>non farà mai.</em></h2>
        <div className="lp2-regole">
          <div><b>Non inventa un numero.</b> Dove un dato manca, la risposta è «manca questo, si abilita così». Un buco dichiarato vale più di una stima.</div>
          <div><b>Non riconosce il COD all&apos;ordine.</b> Il fatturato entra alla consegna: giacenze e resi hanno i loro costi, presi da tabella con validità nel tempo.</div>
          <div><b>Non scrive valori calcolati in tabella.</b> ROAS, CPA e accuratezza stanno nelle view: un numero salvato è un numero scaduto.</div>
          <div><b>Non hardcoda un costo.</b> Ogni costo sta in tabella con una data di inizio validità, così la storia resta coerente quando cambia.</div>
          <div><b>Non spende senza dirtelo prima.</b> Ogni generazione prenota il budget; se il tetto non copre la stima il lavoro non parte, e un errore rilascia la prenotazione.</div>
          <div><b>Non salva un verdetto.</b> Le decisioni sulle inserzioni si ricalcolano ogni volta, con una funzione pura verificabile riga per riga.</div>
          <div><b>Non presenta un indizio come una prova.</b> L&apos;attribuzione dice sempre come un ordine è stato agganciato, e gli ordini non attribuiti restano scritti per calcolare l&apos;accuratezza onestamente.</div>
          <div><b>Non dichiara «fatto» senza prova.</b> Un agente completa un task solo dopo aver riletto il database: «predisposto» o «simulato» non contano come completato.</div>
          <div><b>Non mescola i brand.</b> Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia: si cambia brand e cambia tutto.</div>
        </div>
      </section>

      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">DATI E CREDENZIALI</p>
        <h2>Dove stanno le chiavi,<br /><em>e dove non arrivano.</em></h2>
        <div className="lp2-regole">
          <div><b>Le credenziali restano sul server.</b> Non passano dal browser, non finiscono nei log, non entrano nei prompt e non vengono committate.</div>
          <div><b>I dati identificativi vengono cifrati.</b> Email, telefono, nome, città e CAP sono trasformati lato server prima di partire verso le piattaforme ads, e non vengono mai salvati in chiaro.</div>
          <div><b>Il tracciamento è ancorato ai tuoi domini.</b> Solo i domini registrati possono scrivere sui tuoi dati: un altro sito non può inquinarli.</div>
          <div><b>Le chiavi di accesso hanno un ambito.</b> Una chiave in sola lettura non vede nemmeno gli strumenti di scrittura, e le chiamate per nome vengono rifiutate.</div>
          <div><b>Gli agenti non toccano i fatti.</b> Ordini, spesa ads, esiti di consegna e P&amp;L sono in sola lettura: nessun agente può riscriverli.</div>
          <div><b>Il modello non scrive SQL libero.</b> Le scritture passano da un esecutore con tabelle, operazioni e colonne consentite, e ogni scrittura viene riletta per confermare che sia avvenuta.</div>
        </div>
      </section>

      <section className="lp2-sez" id="limiti">
        <p className="lp2-kicker lp2-kicker-att">QUELLO CHE ANCORA NON FA</p>
        <h2>Detto prima,<br /><em>non dopo.</em></h2>
        <p className="lp2-sez-sub">
          Sono limiti dichiarati anche dentro il prodotto, nel punto in cui li incontreresti.
          Nessuno di questi viene aggirato con una stima.
        </p>
        <div className="lp2-regole">
          <div><b>Magazzino.</b> Le quantità non ci sono: il sistema non sa quanto stock hai, e lo dice invece di stimarlo.</div>
          <div><b>P&amp;L per prodotto.</b> Gli ordini non sono spezzati per riga: il conto è per brand e per giorno, non per SKU.</div>
          <div><b>Login per utente.</b> Oggi l&apos;accesso è a livello di workspace; utenti separati e permessi arrivano con l&apos;autenticazione per-utente.</div>
          <div><b>Render del video.</b> Il montaggio finale non lo fa il server: esce come progetto pronto, da chiudere sul tuo computer o in CapCut.</div>
          <div><b>Piattaforme ads oltre Meta.</b> L&apos;ingestione della spesa oggi copre Meta. Le altre passano dall&apos;importazione da file.</div>
        </div>

        <div className="lp2-limiti-cap">
          {CAPACITA.map((c) => (
            <div key={c.slug}>
              <b>{c.icona} {c.nome}</b>
              <ul className="lp2-manca">
                {c.limiti.map((l) => <li key={l}>{l}</li>)}
              </ul>
              <Link className="lp2-cap-vai" href={`/capacita/${c.slug}`}>Apri la pagina →</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="lp2-fine">
        <h2>Se manca qualcosa che ti serve,<br /><em>dillo prima di firmare.</em></h2>
        <Link className="lp2-cta" href="/contatti">Scrivici →</Link>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
