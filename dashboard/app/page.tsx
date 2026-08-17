import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

// La home pubblica.
//
// Parla di UNA cosa: girare ads con l'IA tenendo lo stesso personaggio in
// tutte le clip. Analitica, tracciamento, agenti e clipping esistono e si
// accendono, ma stanno in una fascia sola in fondo — perché chi arriva qui
// non sta cercando un conto economico: sta cercando di produrre creative
// senza rigirarle ogni volta da capo.
//
// Regola ferma: niente loghi di clienti, niente testimonianze, niente
// fatturati altrui. Al loro posto ci sono i numeri VERI del catalogo (25
// stili, 33 flow, 72 sezioni, 16 stati d'animo), verificabili aprendo il
// prodotto, e i vincoli scritti nel codice.

export const metadata = {
  title: "Jarvis — ads con l'IA, la stessa faccia in tutte le clip",
  description:
    "La fabbrica di ads con l'intelligenza artificiale: carichi l'ad da battere, la riscrivi per il tuo mercato e la giri col tuo personaggio. Copione, scene, clip, voce, montaggio — senza cambiare strumento.",
};

const STILI = [
  "UGC reale", "Unboxing", "Podcast clip", "X-Ray con organi", "Scheletro cinematografico",
  "Scheletro vestito", "Mascotte tenera", "3D educativo", "2D animato", "Oggetto parlante",
  "Claymation goffa", "Clay pulita", "Puppet di stop-motion", "Plasticine da studio",
  "Feltro e lana", "Miniatura tilt-shift", "Tipografia cinetica", "ASMR macro", "VSL b-roll",
  "Jingle cantato", "Carta a strati", "Ritaglio piatto", "Carta fatta a mano",
  "Collage editoriale", "Origami", "Lavagnetta",
];

export default function Home() {
  return (
    <div className="lp2">
      <SitoNav />

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <header className="lp2-hero">
        <div className="lp2-hero-txt">
          <span className="lp2-eyebrow">◈ ADS CON L&apos;INTELLIGENZA ARTIFICIALE</span>
          <h1>
            Un&apos;ad al giorno.<br />
            <em>La stessa faccia</em><br />in tutte le clip.
          </h1>
          <p className="lp2-sub">
            Carichi l&apos;ad che vuoi battere: Jarvis la trascrive, la riscrive per il tuo
            mercato, la spezza in scene e la gira con il <b>tuo</b> personaggio. Il volto non
            cambia da una clip all&apos;altra, perché non è una frase nel prompt — è un record
            con le sue foto, allegate a ogni generazione.
          </p>
          <div className="lp2-ctarow">
            <Link className="lp2-cta big" href="/capacita/studio">Guarda lo Studio →</Link>
            <Link className="lp2-cta ghost big" href="/prezzi">Prezzi — da 99 €/mese</Link>
          </div>
          <div className="lp2-proof">
            <span><b>26</b> stili pronti</span>
            <span><b>33</b> flow di vendita</span>
            <span>Budget AI <b>prenotato prima</b> di spendere</span>
          </div>
        </div>

        {/* Il mockup: lo storyboard, cioè la schermata in cui si passa il
            tempo. Disegnato in CSS — nessuna immagine da caricare, e resta
            nitido a ogni densità di schermo. */}
        <div className="lp2-hero-mock">
          <div className="lp2-mock sb">
            <div className="lp2-mock-bar">
              <span className="lp2-mock-dot" /><span className="lp2-mock-dot" /><span className="lp2-mock-dot" />
              <b>Anti-russamento · UGC reale</b>
            </div>
            <div className="lp2-mock-body">
              <div className="lp2-mock-scena">
                <div className="lp2-mock-frame f1"><span className="lp2-mock-dur">8s</span></div>
                <div className="lp2-mock-copy">
                  <span className="lp2-mock-tag">HOOK</span>
                  <p>«Se russi, non è il naso. È la mandibola che scivola indietro.»</p>
                  <div className="lp2-mock-chips"><i /><i /><i /></div>
                </div>
              </div>
              <div className="lp2-mock-scena">
                <div className="lp2-mock-frame f2"><span className="lp2-mock-dur">5s</span></div>
                <div className="lp2-mock-copy">
                  <span className="lp2-mock-tag">PROBLEMA</span>
                  <p>«Le fascette non tengono la bocca chiusa: tengono il naso aperto.»</p>
                  <div className="lp2-mock-chips"><i /><i /></div>
                </div>
              </div>
              <div className="lp2-mock-scena">
                <div className="lp2-mock-frame f3"><span className="lp2-mock-dur">10s</span></div>
                <div className="lp2-mock-copy">
                  <span className="lp2-mock-tag">DIMOSTRAZIONE</span>
                  <p>«Il bite tiene la mandibola avanti. Le vie aeree restano aperte.»</p>
                  <div className="lp2-mock-chips"><i /><i /><i /></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── La striscia degli stili: è il catalogo vero ───────────────── */}
      <section className="lp2-striscia" aria-label="Gli stili del catalogo">
        <div className="lp2-marquee">
          <div className="lp2-marquee-riga">
            {[...STILI, ...STILI].map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Come nasce un'ad ─────────────────────────────────────────── */}
      <section className="lp2-sez" id="flusso">
        <p className="lp2-kicker">COME NASCE UN&apos;AD</p>
        <h2>Dall&apos;ad che funziona<br />alla tua, <em>senza cambiare strumento.</em></h2>
        <p className="lp2-sez-sub">
          Cinque passi, tutti dentro la stessa schermata. Nessun rimbalzo fra sei strumenti,
          nessun file che passa di mano.
        </p>
        <div className="lp2-flusso">
          <div className="lp2-fl">
            <span className="lp2-fl-n">01</span>
            <div className="lp2-fl-fig lp2-fl-1"><i /><i /><i /></div>
            <b>Porta dentro il riferimento</b>
            <p>Un&apos;ad che gira già. Viene trascritta parola per parola e i suoi frame diventano riferimenti su cui lavorare.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">02</span>
            <div className="lp2-fl-fig lp2-fl-2"><i /><i /><i /><i /></div>
            <b>Riscrivi per il tuo mercato</b>
            <p>Non una traduzione: stessi beat che funzionano, riscritti come parla il tuo pubblico. Oppure parti da uno dei 33 flow di vendita.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">03</span>
            <div className="lp2-fl-fig lp2-fl-3"><i /><i /></div>
            <b>Spezza in scene</b>
            <p>Ogni scena ha il suo copy, la sua regia e il budget parole della sua durata: sforare non allunga la clip, la fa accelerare.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">04</span>
            <div className="lp2-fl-fig lp2-fl-4"><i /><i /></div>
            <b>Gira col tuo personaggio</b>
            <p>Frame e clip con le foto dell&apos;avatar allegate a ogni generazione, la sua voce, e il lip-sync sulle parole esatte.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">05</span>
            <div className="lp2-fl-fig lp2-fl-5"><i /><i /><i /></div>
            <b>Esci col montaggio</b>
            <p>Voce unica per tutta l&apos;ad, sottotitoli cronometrati sulle parole vere e un progetto pronto da renderizzare.</p>
          </div>
        </div>
      </section>

      {/* ── Il vero differenziale ────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="coerenza">
        <p className="lp2-kicker">PERCHÉ LA FACCIA NON CAMBIA</p>
        <h2>Tre vincoli tecnici,<br /><em>non tre promesse.</em></h2>
        <p className="lp2-sez-sub">
          È il problema che fa buttare le ads generate con l&apos;IA: alla terza clip il
          personaggio è un&apos;altra persona. Qui è risolto per costruzione.
        </p>
        <div className="lp2-tre">
          <div className="lp2-t">
            <span className="lp2-t-ic">◉</span>
            <b>L&apos;avatar è un record, non un prompt</b>
            <p>
              Ha le sue foto di riferimento bloccate, e vengono allegate a <b>ogni</b>
              generazione insieme alla descrizione riscritta. «Lo stesso personaggio di prima»
              non significa niente per un modello che non ricorda nulla fra due chiamate.
            </p>
          </div>
          <div className="lp2-t">
            <span className="lp2-t-ic">▶</span>
            <b>La clip parte sempre da un frame</b>
            <p>
              Prima l&apos;immagine, poi il video da quell&apos;immagine. Generare una clip
              senza frame iniziale viene rifiutato: è il passaggio che tiene volto,
              inquadratura e luce da una scena all&apos;altra.
            </p>
          </div>
          <div className="lp2-t">
            <span className="lp2-t-ic">♪</span>
            <b>La voce è identità quanto il volto</b>
            <p>
              Una voce per avatar, coerente in ogni clip, e una presa unica per l&apos;ad
              intera: generando la voce scena per scena il timbro cambia e in montaggio si
              sentono i tagli.
            </p>
          </div>
        </div>
      </section>

      {/* ── Il catalogo: i numeri veri ───────────────────────────────── */}
      <section className="lp2-sez" id="catalogo">
        <p className="lp2-kicker">CATALOGO</p>
        <h2>Non parti mai<br />da una <em>pagina bianca.</em></h2>
        <div className="lp2-numeri">
          <div><b>26</b><span>stili di ad</span><i>claymation, skeleton, carta, UGC, podcast, lavagnetta — ognuno con le sue regole di movimento e la tabella «se esce storto»</i></div>
          <div><b>33</b><span>flow di vendita</span><i>l&apos;ordine in cui le informazioni devono arrivare, ricavato scomponendo campagne reali</i></div>
          <div><b>72</b><span>sezioni di copione</span><i>ogni mattone dice cosa deve ottenere, come si scrive e che ripresa conviene</i></div>
          <div><b>16</b><span>stati d&apos;animo</span><i>tradotti nei sintomi che i modelli rendono davvero: palpebre pesanti, spalle crollate</i></div>
        </div>
      </section>

      {/* ── Dentro lo Studio: le stanze ──────────────────────────────── */}
      <section className="lp2-sez" id="dentro">
        <p className="lp2-kicker">DENTRO LO STUDIO</p>
        <h2>Sei stanze,<br /><em>un mestiere solo.</em></h2>
        <div className="lp2-stanze">
          <Link className="lp2-stanza grande" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-lav"><i /><i /><i /><i /></div>
            <b>La Lavagna</b>
            <p>Il copy si scrive qui, sezione per sezione: ogni posizione dice cosa deve ottenere, non «scrivi la scena 4». Le varianti costano millesimi, una clip cinquanta centesimi — si gioca prima.</p>
          </Link>
          <Link className="lp2-stanza grande" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-story"><i /><i /><i /></div>
            <b>Lo Storyboard</b>
            <p>Scene con copy, regia, volto, luogo, emozione e secondi. Il contatore delle parole ti ferma prima che il modello acceleri il parlato.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-av"><i /><i /></div>
            <b>Avatar</b>
            <p>Personaggi ricorrenti con foto bloccate e voce propria.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-luo"><i /><i /></div>
            <b>Luoghi</b>
            <p>Il ristorante 1 resta il ristorante 1, in ogni scena.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-pres"><i /></div>
            <b>Presentatore</b>
            <p>La figura autorità che recita tutto il copione in una presa sola.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-sta"><i /><i /><i /><i /></div>
            <b>Statiche in blocco</b>
            <p>Riferimenti × lingue × varianti, col costo dichiarato prima.</p>
          </Link>
        </div>
      </section>

      {/* ── Gli add-on: esistono, e stanno qui ───────────────────────── */}
      <section className="lp2-sez lp2-scura" id="addon">
        <p className="lp2-kicker">SE POI TI SERVE ALTRO</p>
        <h2>Le ads le giri comunque.<br /><em>Il resto si accende quando serve.</em></h2>
        <p className="lp2-sez-sub">
          Non sono moduli chiusi a chiave dentro il prodotto: chi non li prende non li vede
          nemmeno. Si aggiungono il giorno in cui la domanda cambia da «cosa giro adesso» a
          «quale di queste sta pagando».
        </p>
        <div className="lp2-addon">
          <Link className="lp2-ad" href="/capacita/clipping">
            <span className="lp2-ad-ic">✂</span>
            <div>
              <b>Clipping</b>
              <p>Un long-form diventa dieci verticali coi sottotitoli cronometrati sulle parole vere.</p>
            </div>
            <i className="lp2-ad-p">incluso</i>
          </Link>
          <Link className="lp2-ad" href="/capacita/analitica">
            <span className="lp2-ad-ic">◴</span>
            <div>
              <b>Analitica e Control Tower</b>
              <p>P&amp;L dalle view, contrassegno riconosciuto alla consegna, soglie CPA e verdetti sulle inserzioni.</p>
            </div>
            <i className="lp2-ad-p">+79 €</i>
          </Link>
          <Link className="lp2-ad" href="/capacita/trackem">
            <span className="lp2-ad-ic">◎</span>
            <div>
              <b>Track&apos;em</b>
              <p>Tracciamento first-party: lega gli ordini veri alla campagna che li ha pagati, e dichiara l&apos;accuratezza.</p>
            </div>
            <i className="lp2-ad-p">+49 €</i>
          </Link>
          <Link className="lp2-ad" href="/capacita/agenti">
            <span className="lp2-ad-ic">◈</span>
            <div>
              <b>Agenti e Bibbia</b>
              <p>Task con esecuzione verificata, conoscenza del brand scritta una volta, accesso dal tuo Claude via MCP.</p>
            </div>
            <i className="lp2-ad-p">+79 €</i>
          </Link>
        </div>
      </section>

      {/* ── Le regole ferme (al posto delle testimonianze) ───────────── */}
      <section className="lp2-sez" id="regole">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>Quello che il sistema<br /><em>non farà mai.</em></h2>
        <p className="lp2-sez-sub">
          Non sono slogan: sono vincoli scritti nel codice, e si vedono aprendo il prodotto.
        </p>
        <div className="lp2-regole">
          <div><b>Non spende senza dirtelo prima.</b> Ogni generazione prenota il budget sul tetto giornaliero; se il residuo non copre la stima, il lavoro non parte. Un errore rilascia la prenotazione: sbagliare non consuma tetto.</div>
          <div><b>Non ti fa pagare due volte lo stesso lavoro.</b> Prima di eseguire, il sistema cerca un lavoro già fatto con lo stesso contenuto e ne restituisce l&apos;esito.</div>
          <div><b>Non finge di aver fatto.</b> Un risultato è «eseguito» solo con una prova verificata: altrimenti dice «contenuto prodotto» o «fallito», col motivo tecnico vero.</div>
          <div><b>Non inventa un numero.</b> Dove un dato manca, la risposta è «manca questo, si abilita così». Un buco dichiarato vale più di una stima.</div>
          <div><b>Non cambia stile da solo.</b> Uno stile che si auto-migliora sono venti clip diverse dal solito, scoperte dopo averle pagate: il sistema propone, non applica.</div>
          <div><b>Non mescola i brand.</b> Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia: si cambia brand e cambia tutto.</div>
        </div>
        <p className="lp2-inline">
          <Link href="/trasparenza">Tutte le regole, e come vengono trattati i dati →</Link>
        </p>
      </section>

      {/* ── Per chi è ─────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="perchi">
        <p className="lp2-kicker">PER CHI È</p>
        <h2>Se giri creative<br /><em>ogni settimana.</em></h2>
        <div className="lp2-perchi">
          <div>
            <b>Chi vende un prodotto</b>
            <p>Volume di creative alto e un&apos;offerta da spiegare: lo Studio produce le varianti, e il personaggio resta lo stesso in tutte.</p>
          </div>
          <div>
            <b>Infobusiness e brand personali</b>
            <p>Il caso in cui l&apos;avatar sei tu, e deve restare identico in ogni clip — anche quando non sei tu a girarla.</p>
          </div>
          <div>
            <b>Chi fa creative per altri</b>
            <p>Ogni cliente è un brand a sé: dati, avatar, stili e Bibbia separati. Si cambia brand e cambia tutto.</p>
          </div>
        </div>
      </section>

      {/* ── Prezzi ────────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="prezzi">
        <p className="lp2-kicker">PREZZI</p>
        <h2>La fabbrica è la base.<br /><em>Il resto lo scegli tu.</em></h2>
        <p className="lp2-sez-sub">
          Nessun contratto annuale, nessuna percentuale sul fatturato. Il costo dei motori
          generativi resta separato e visibile — è tuo, non nostro.
        </p>
        <div className="lp2-prezzi">
          <div className="lp2-prezzo base">
            <span className="lp2-p-tag">LA BASE</span>
            <b>99 €<i>/mese</i></b>
            <p>
              <b>Studio</b> — la fabbrica di ads completa: avatar con foto bloccate, 26 stili,
              33 flow, luoghi ricorrenti, clip, voce e pacchetto di montaggio. Con il
              <b> Clipping</b> incluso.
            </p>
            <ul>
              <li>Riferimento trascritto, tradotto e smontato in frame</li>
              <li>Copione diviso in scene col budget parole</li>
              <li>Immagini e clip con l&apos;avatar allegato</li>
              <li>Luoghi ricorrenti e composizioni a due mondi</li>
              <li>Voce unica e sottotitoli sui tempi veri</li>
              <li>Libreria di tutte le generazioni, con prompt e costo</li>
              <li>Tetto giornaliero sulla spesa AI, prenotato prima</li>
            </ul>
            <Link className="lp2-cta" href="/contatti">Parti da qui →</Link>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+79 €<i>/mese</i></b>
            <p><b>Analitica e Control Tower</b> — P&amp;L dalle view, contrassegno alla consegna, soglie CPA e verdetti sulle inserzioni.</p>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+49 €<i>/mese</i></b>
            <p><b>Track&apos;em</b> — tracciamento first-party, attribuzione degli ordini reali, accuratezza dichiarata.</p>
          </div>
          <div className="lp2-prezzo">
            <span className="lp2-p-tag">ADD-ON</span>
            <b>+79 €<i>/mese</i></b>
            <p><b>Agenti AI</b> — Hermes, task con esecuzione verificata, Bibbia del brand, accesso via MCP.</p>
          </div>
        </div>
        <p className="lp2-inline">
          <Link href="/prezzi">Listino completo, domande incluse →</Link>
        </p>
      </section>

      {/* ── Onestà finale ─────────────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="onesta">
        <p className="lp2-kicker lp2-kicker-att">QUELLO CHE ANCORA NON FA</p>
        <h2>Detto prima,<br /><em>non dopo.</em></h2>
        <div className="lp2-regole">
          <div><b>Il render finale.</b> Il montaggio non lo chiude il server: esce come progetto pronto, da finire sul tuo computer o in CapCut.</div>
          <div><b>Il modello non guarda il video.</b> Legge il parlato cronometrato: è il modo onesto di farlo a questo costo, e va saputo prima.</div>
          <div><b>Niente scraping dei profili altrui.</b> I numeri di un account che segui si inseriscono a mano o via CSV: inventarli sarebbe peggio che non averli.</div>
          <div><b>P&amp;L per prodotto.</b> Con l&apos;analitica accesa, il conto è per brand e per giorno, non per singolo SKU.</div>
        </div>
        <p className="lp2-inline">
          <Link href="/trasparenza#limiti">L&apos;elenco completo dei limiti →</Link>
        </p>
      </section>

      {/* ── Chiusura ──────────────────────────────────────────────────── */}
      <section className="lp2-fine">
        <h2>La prossima ad<br />la giri <em>oggi.</em></h2>
        <p className="lp2-sub" style={{ margin: "0 auto 26px", maxWidth: 560 }}>
          Un avatar, un&apos;ad di riferimento, un pomeriggio. Dalla seconda in poi è un&apos;ora.
        </p>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/contatti">Attiva Jarvis →</Link>
          <Link className="lp2-cta ghost big" href="/accedi">Ho già un account</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
    </div>
  );
}
