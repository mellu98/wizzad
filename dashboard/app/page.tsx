import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

// La home di Jarvis, sull'impianto di Starpop — hero con prova sociale, il
// flusso in tre passi, la griglia delle capacità, il confronto «un
// abbonamento al posto di sei», il catalogo, i prezzi, la chiusura — ma nel
// nostro stile: fondo scuro della dashboard, font unico, nessuna promessa
// che il software non mantenga.
//
// Regola ferma di questa pagina: niente loghi di clienti, niente
// testimonianze, niente numeri di fatturato altrui. Al loro posto ci sono i
// numeri VERI del sistema (quanti stili, quanti flow, quali regole), che
// sono verificabili aprendo il prodotto.
//
// È la PORTA del prodotto: sta alla radice, è pubblica (esclusa dalla Basic
// Auth) e statica. Da «Entra» si va alla scelta dell'account, e da lì
// nella dashboard vera.

export const metadata = {
  title: "Jarvis — l'analitica vera per chi vende in COD, e la fabbrica delle ads",
  description:
    "Colleghi Meta e lo store: il P&L si calcola dagli ordini reali, consegnato incluso. Poi aggiungi Track'em, lo Studio creativo e gli agenti AI quando servono.",
};

export default function SitoPage() {
  return (
    <div className="lp2">
      <SitoNav />

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <header className="lp2-hero">
        <div className="lp2-hero-txt">
          <h1>
            <em>I numeri veri.</em><br />
            E le ads che<br />li fanno muovere.
          </h1>
          <p className="lp2-sub">
            Jarvis è il sistema operativo per chi vende in <b>contrassegno</b> ed e-commerce:
            colleghi Meta e lo store e il P&amp;L si calcola dagli ordini reali — consegnato,
            giacenze, resi, incassato. Dallo stesso posto costruisci le creative:
            dall&apos;ad di riferimento al montaggio, con la stessa faccia in tutte le clip.
          </p>
          <div className="lp2-ctarow">
            <Link className="lp2-cta" href="/prezzi">Parti dalla base →</Link>
            <Link className="lp2-cta ghost" href="/come-funziona">Guarda il flusso</Link>
          </div>
          <div className="lp2-proof">
            <span>P&amp;L <b>solo da view</b>, mai scritto a mano</span>
            <span>COD riconosciuto <b>alla consegna</b></span>
            <span>Budget AI <b>prenotato prima</b> di spendere</span>
          </div>
        </div>

        {/* Mockup: la domanda con la risposta — il punto d'ingresso vero */}
        <div className="lp2-hero-mock">
          <div className="lp2-mock">
            <div className="lp2-mock-bar"><span /><span /><span /></div>
            <div className="lp2-mock-tit">Le domande che conta farsi</div>
            <div className="lp2-dom male">
              <span className="lp2-dom-ic">✕</span>
              <div>
                <em>Sto guadagnando?</em>
                <b>Margine netto 20,2% — sotto il tuo obiettivo del 25%</b>
                <i>La leva è la consegna: 51% vs 65% di media</i>
              </div>
            </div>
            <div className="lp2-dom att">
              <span className="lp2-dom-ic">!</span>
              <div>
                <em>Quale inserzione stacco?</em>
                <b>1 oltre il muro: CPA reale 14,80 € vs break-even 11,74 €</b>
                <i>Verdetto: stacca · probabilità di sbagliare 13,5%</i>
              </div>
            </div>
            <div className="lp2-dom ok">
              <span className="lp2-dom-ic">✓</span>
              <div>
                <em>Quanto devo ancora incassare?</em>
                <b>2.340 € in consegna · 611 € previsti oggi</b>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── Il flusso creativo, in tre passi ─────────────────────────── */}
      <section className="lp2-sez" id="flusso">
        <p className="lp2-kicker">IL FLUSSO</p>
        <h2>Dall&apos;ad che funziona<br />alla tua, <em>senza cambiare strumento.</em></h2>
        <p className="lp2-sez-sub">
          Il contesto non si perde per strada: il riferimento diventa copione, il copione
          diventa scene, le scene diventano clip. Ogni passaggio sa cosa è successo prima.
        </p>
        <div className="lp2-passi">
          <div className="lp2-passo">
            <span className="lp2-passo-n">01</span>
            <b>Il riferimento</b>
            <p>
              Carichi l&apos;ad che vuoi battere: viene trascritta da sola, tradotta se serve,
              e i frame li marchi tu a schermo pieno. Ogni frame porta il pezzo di copy
              che copre, tagliato sui tempi veri del parlato.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">02</span>
            <b>Il copione</b>
            <p>
              Lo riscrivi, lo incolli o lo fai adattare per il tuo mercato. Poi scegli quanto
              durano le clip — 3, 5, 8, 10 secondi — e il testo si divide in scene <b>parola
              per parola</b>, con la regia scritta in sequenza.
            </p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-passo-n">03</span>
            <b>Il girato</b>
            <p>
              Ogni scena ha il suo frame, il suo personaggio, il suo stato d&apos;animo e la
              sua voce. Le clip partono dall&apos;immagine — è ciò che tiene lo stesso volto
              dall&apos;inizio alla fine — e si esce con un progetto di montaggio pronto.
            </p>
          </div>
        </div>
        <p className="lp2-nota-prezzi">
          <Link href="/come-funziona">Il percorso completo, passo per passo →</Link>
        </p>
      </section>

      {/* ── La griglia degli strumenti ───────────────────────────────── */}
      <section className="lp2-sez" id="strumenti">
        <p className="lp2-kicker">STRUMENTI</p>
        <h2>Quello che serve per decidere,<br />e quello che serve <em>per produrre.</em></h2>
        <div className="lp2-tools">
          <Link className="lp2-tool grande" href="/capacita/analitica">
            <span className="lp2-tool-ic">◴</span>
            <b>P&amp;L e Control Tower</b>
            <p>
              Il conto economico calcolato dalle view, mai scritto a mano. E la soglia che
              conta davvero: <b>CPA target</b> e <b>break-even</b> per ordine acquisito, con la
              resa della consegna dentro il numero. Cinque verdetti sulle inserzioni —
              attesa, scala, tieni, modifica, stacca — con la probabilità di sbagliare
              scritta accanto.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/trackem">
            <span className="lp2-tool-ic">◎</span>
            <b>Track&apos;em</b>
            <p>
              Tracking first-party servito dal tuo dominio: gli eventi non li mangia
              l&apos;adblock, e ogni ordine reale torna alla campagna che l&apos;ha pagato.
              Un match debole non viene mai presentato come certezza.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/studio">
            <span className="lp2-tool-ic">▶</span>
            <b>Studio</b>
            <p>
              La fabbrica creativa: avatar con foto bloccate, 25 stili di ad, composizioni
              a due mondi, clip e voce. Il volto resta lo stesso perché è un record, non
              una frase nel prompt.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/agenti">
            <span className="lp2-tool-ic">❖</span>
            <b>Bibbia del brand</b>
            <p>
              La conoscenza che alimenta ogni generazione: posizionamento, prodotto, avatar,
              angoli. Le sezioni bloccate si cambiano solo con la tua approvazione.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/agenti">
            <span className="lp2-tool-ic">◈</span>
            <b>Agenti</b>
            <p>
              Task, piani ed esecuzioni verificate: un agente dichiara «fatto» solo dopo
              aver riletto il database. Ogni run mostra tool usati, token e costo.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/guide/claude-via-mcp">
            <span className="lp2-tool-ic">⇄</span>
            <b>Il tuo Claude, dentro</b>
            <p>
              Via MCP colleghi Claude al sistema: legge i numeri e comanda lo Studio.
              Il ragionamento lo paga il tuo abbonamento, non il budget del software.
            </p>
            <span className="lp2-cap-vai">Come si collega →</span>
          </Link>
        </div>
      </section>

      {/* ── Le regole ferme (al posto delle testimonianze) ───────────── */}
      <section className="lp2-sez lp2-scura" id="regole">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>Quello che il sistema<br /><em>non farà mai.</em></h2>
        <p className="lp2-sez-sub">
          Non sono slogan: sono vincoli scritti nel codice, e si vedono aprendo il prodotto.
        </p>
        <div className="lp2-regole">
          <div><b>Non inventa un numero.</b> Dove un dato manca, la risposta è «manca questo, si abilita così». Un buco dichiarato vale più di una stima.</div>
          <div><b>Non riconosce il COD all&apos;ordine.</b> Il fatturato entra alla consegna: giacenze e resi hanno i loro costi, presi da tabella con validità nel tempo.</div>
          <div><b>Non scrive valori calcolati in tabella.</b> ROAS, CPA e accuratezza stanno nelle view: un numero salvato è un numero scaduto.</div>
          <div><b>Non spende senza dirtelo prima.</b> Ogni generazione prenota il budget; se il tetto non copre la stima, il lavoro non parte. Un errore non consuma tetto.</div>
          <div><b>Non salva un verdetto.</b> Le decisioni sulle inserzioni si ricalcolano ogni volta, con una funzione pura verificabile riga per riga.</div>
          <div><b>Non mescola i brand.</b> Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia: si cambia brand e cambia tutto.</div>
        </div>
        <p className="lp2-nota-prezzi">
          <Link href="/trasparenza">Tutte le regole, e come vengono trattati i dati →</Link>
        </p>
      </section>

      {/* ── Un abbonamento al posto di sei ───────────────────────────── */}
      <section className="lp2-sez" id="confronto">
        <p className="lp2-kicker">CONFRONTO</p>
        <h2>Un posto solo,<br /><em>al posto di sei schede aperte.</em></h2>
        <p className="lp2-sez-sub">
          Non perché faccia tutto meglio di tutti: perché il contesto resta lo stesso — lo
          stesso prodotto, lo stesso avatar, gli stessi numeri — invece di essere ricopiato
          a mano da uno strumento all&apos;altro.
        </p>
        <div className="lp2-matrice">
          {[
            ["Foglio di calcolo del P&L", "Il conto si ricalcola da solo dagli ordini, coi costi datati"],
            ["Dashboard degli ads", "Accanto al CPA dichiarato ci sono quello reale e quello consegnato"],
            ["Strumento di tracciamento", "First-party dal tuo dominio, con l'accuratezza dichiarata"],
            ["Chat AI per il copy", "Il copy nasce dentro il flow di vendita, col budget parole della clip"],
            ["Generatore di immagini", "Le foto dell'avatar e del prodotto entrano etichettate, sempre"],
            ["Generatore di video e voce", "La clip parte dal frame, la voce è la stessa in tutta l'ad"],
          ].map(([prima, dopo]) => (
            <div className="lp2-riga" key={prima}>
              <span className="lp2-prima">{prima}</span>
              <span className="lp2-freccia">→</span>
              <span className="lp2-dopo">{dopo}</span>
            </div>
          ))}
        </div>
        <p className="lp2-nota-prezzi">
          <Link href="/confronto">Dove non siamo il posto giusto, detto per intero →</Link>
        </p>
      </section>

      {/* ── Il catalogo: i numeri veri del sistema ───────────────────── */}
      <section className="lp2-sez" id="catalogo">
        <p className="lp2-kicker">CATALOGO</p>
        <h2>Non parti mai<br />da una <em>pagina bianca.</em></h2>
        <div className="lp2-numeri">
          <div><b>25</b><span>stili di ad</span><i>claymation, skeleton, carta, UGC, podcast, tipografia — ognuno con le sue regole di movimento e la tabella «se esce storto»</i></div>
          <div><b>33</b><span>flow di vendita</span><i>l&apos;ordine in cui le informazioni devono arrivare, ricavato scomponendo campagne reali</i></div>
          <div><b>72</b><span>sezioni di copione</span><i>ogni mattone dice cosa deve ottenere, come si scrive e che ripresa conviene</i></div>
          <div><b>16</b><span>stati d&apos;animo</span><i>tradotti nei sintomi che i modelli rendono davvero: palpebre pesanti, spalle crollate</i></div>
        </div>
      </section>

      {/* ── Per chi è ─────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="perchi">
        <p className="lp2-kicker">PER CHI È</p>
        <h2>Vendi in contrassegno?<br /><em>Sei nel posto giusto.</em></h2>
        <div className="lp2-perchi">
          <div>
            <b>Store COD</b>
            <p>Il modello dove il margine si decide sulla consegna, non sull&apos;ordine. Qui è la misura principale, non una nota a piè di pagina.</p>
          </div>
          <div>
            <b>E-commerce classico</b>
            <p>Carta, resi, spedizioni: stesso conto economico, stessa soglia per ordine, stessa Control Tower sulle inserzioni.</p>
          </div>
          <div>
            <b>Infobusiness e brand personali</b>
            <p>Solo la parte creativa, senza tracking né commerce: piano dedicato con Studio, Bibbia e AI.</p>
          </div>
        </div>
      </section>

      {/* ── Prezzi ────────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="prezzi">
        <p className="lp2-kicker">PREZZI</p>
        <h2>Una base. <em>Gli add-on che scegli tu.</em></h2>
        <p className="lp2-sez-sub">
          La base è l&apos;analitica: senza quella, il resto sono opinioni. Gli add-on si
          accendono quando servono davvero — e si spengono quando non servono più.
        </p>
        <div className="lp2-prezzi">
          <div className="lp2-prezzo base">
            <span className="lp2-p-tag">LA BASE</span>
            <b>79 €<i>/mese</i></b>
            <p>Analitica COD ed e-commerce: colleghi Meta e lo store, P&amp;L dalle view, consegne, soglie CPA, le Domande.</p>
            <ul>
              <li>Ordini, consegne, giacenze, resi</li>
              <li>P&amp;L e CPD per coorti</li>
              <li>CPA target e break-even</li>
              <li>Un brand, dati tuoi e basta</li>
            </ul>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+49 €<i>/mese</i></b>
            <p><b>Track&apos;em</b> — tracciamento first-party, attribuzione degli ordini reali, accuratezza dichiarata.</p>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+99 €<i>/mese</i></b>
            <p><b>Studio</b> — avatar, stili, clip, voce, montaggio. I crediti dei motori si ricaricano a parte, col tetto che decidi tu.</p>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+79 €<i>/mese</i></b>
            <p><b>Agenti AI</b> — Hermes, task e piani con esecuzione verificata, Bibbia del brand, accesso via MCP.</p>
          </div>
        </div>
        <p className="lp2-nota-prezzi">
          Più brand, più utenti o esigenze particolari: <Link href="/contatti">ne parliamo</Link>.
          Il costo dei modelli generativi resta separato e visibile — è tuo, non nostro.{" "}
          <Link href="/prezzi">Listino completo, domande incluse →</Link>
        </p>
      </section>

      {/* ── Onestà finale ─────────────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="onesta">
        <p className="lp2-kicker">QUELLO CHE ANCORA NON FA</p>
        <h2>Detto prima,<br /><em>non dopo.</em></h2>
        <div className="lp2-regole">
          <div><b>Magazzino.</b> Le quantità non ci sono: il sistema non sa quanto stock hai, e lo dice invece di stimarlo.</div>
          <div><b>P&amp;L per prodotto.</b> Gli ordini non sono spezzati per riga: il conto è per brand e per giorno, non per SKU.</div>
          <div><b>Login per utente.</b> Oggi l&apos;accesso è a livello di workspace; utenti separati e permessi arrivano con l&apos;autenticazione per-utente.</div>
        </div>
        <p className="lp2-nota-prezzi">
          <Link href="/trasparenza#limiti">L&apos;elenco completo dei limiti →</Link>
        </p>
      </section>

      {/* ── Chiusura ──────────────────────────────────────────────────── */}
      <section className="lp2-fine">
        <h2>Smetti di decidere<br />sui numeri <em>di qualcun altro.</em></h2>
        <p className="lp2-sub" style={{ margin: "0 auto 22px", maxWidth: 560 }}>
          Colleghi in un pomeriggio, e il primo numero vero lo vedi lo stesso giorno.
        </p>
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
