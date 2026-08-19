import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import SitoReveal from "@/components/SitoReveal";
import VideoSito from "@/components/VideoSito";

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

// La striscia degli stili non è un elenco: è LA PROVA. Lo stesso avatar
// (Lorenzo, generato nello Studio) in quindici stili diversi — stessa faccia,
// mondi diversi. Le immagini sono statiche in public/sito/marquee: gli URL
// dei provider scadono, e una vetrina con i buchi è peggio di una vetrina
// senza immagini.
const STRISCIA: { file: string; label: string }[] = [
  { file: "ugc", label: "UGC reale" },
  { file: "podcast", label: "Podcast clip" },
  { file: "clay-puppet", label: "Claymation" },
  { file: "skeleton-cinema", label: "Scheletro cinematografico" },
  { file: "paper-collage", label: "Collage editoriale" },
  { file: "miniatura", label: "Miniatura tilt-shift" },
  { file: "animation2d", label: "2D animato" },
  { file: "feltro", label: "Feltro e lana" },
  { file: "unboxing", label: "Unboxing" },
  { file: "skeleton-vestito", label: "Scheletro vestito" },
  { file: "clay-pulita", label: "Clay pulita" },
  { file: "paper-origami", label: "Origami" },
  { file: "asmr", label: "ASMR macro" },
  { file: "paper-cutout", label: "Ritaglio piatto" },
  { file: "talking-object", label: "Oggetto parlante" },
  { file: "skeleton-mascotte", label: "Mascotte tenera" },
  { file: "singing", label: "Jingle cantato" },
  { file: "tipografia", label: "Tipografia cinetica" },
  { file: "paper-stopmotion", label: "Stop-motion di carta" },
  { file: "clay-premium", label: "Plasticine da studio" },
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

        {/* Il video demo quando c'è (public/sito/hero.mp4); finché non c'è,
            il mockup dello storyboard disegnato in CSS — la schermata in cui
            si passa il tempo, nitida a ogni densità. */}
        <div className="lp2-hero-mock">
          <VideoSito nome="hero.mp4" ratio="4 / 5" label="La demo dello Studio">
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
          </VideoSito>
        </div>
      </header>

      {/* ── La striscia degli stili: la PROVA, non l'elenco ─────────────
          Lo stesso avatar in quindici stili: è il claim del prodotto reso
          visibile. Ogni card ondeggia leggera dentro il nastro che scorre —
          l'animazione si ferma al passaggio del mouse e sparisce per chi
          chiede il movimento ridotto. */}
      <section className="lp2-striscia" aria-label="Lo stesso avatar in quindici stili">
        <p className="lp2-striscia-eti">Lo stesso avatar. Quindici stili. Generato qui dentro.</p>
        <div className="lp2-marquee">
          <div className="lp2-marquee-riga film">
            {[...STRISCIA, ...STRISCIA].map((x, i) => (
              /* eslint-disable-next-line @next/next/no-img-element */
              <figure className="lp2-film" key={i} style={{ animationDelay: `${(i % 5) * -1.3}s` }}>
                <img src={`/sito/marquee/${x.file}.webp`} alt={`Avatar Lorenzo in stile ${x.label}`} loading="lazy" width={158} height={280} />
                <figcaption>{x.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ── La trasformazione: da un'ad che funziona alla tua ─────────── */}
      <section className="lp2-sez" id="trasformazione">
        <p className="lp2-kicker" data-reveal>DALLA LORO ALLA TUA</p>
        <h2 data-reveal>Un&apos;ad che funziona già.<br /><em>Rigirata col tuo prodotto.</em></h2>
        <p className="lp2-sez-sub" data-reveal>
          Il punto di partenza non è la pagina bianca: è un&apos;ad che spende da settimane.
          La struttura resta, le parole e il volto diventano tuoi.
        </p>
        <div className="lp2-trasf" data-reveal>
          <div className="lp2-trasf-col">
            <VideoSito nome="riferimento.mp4" ratio="9 / 16" label="L'ad di riferimento" />
            <b>1 · Il riferimento</b>
            <p>Un&apos;ad che gira: trascritta parola per parola, tradotta e smontata in frame.</p>
          </div>
          <span className="lp2-trasf-freccia" aria-hidden>→</span>
          <div className="lp2-trasf-col">
            <div className="lp2-trasf-copione">
              <span className="lp2-mock-tag">HOOK · 8s · 22 parole</span>
              <p>«Se russi, non è il naso. È la mandibola che scivola indietro.»</p>
              <span className="lp2-mock-tag">PROBLEMA · 5s · 13 parole</span>
              <p>«Le fascette non tengono la bocca chiusa: tengono il naso aperto.»</p>
              <span className="lp2-mock-tag">DIMOSTRAZIONE · 10s</span>
              <p>«Il bite tiene la mandibola avanti. Le vie aeree restano aperte.»</p>
            </div>
            <b>2 · Riscritta, non tradotta</b>
            <p>Stessi beat, parole del tuo mercato. Ogni scena col budget parole della sua durata.</p>
          </div>
          <span className="lp2-trasf-freccia" aria-hidden>→</span>
          <div className="lp2-trasf-col">
            <VideoSito nome="risultato.mp4" ratio="9 / 16" label="La tua ad, girata" />
            <b>3 · Girata col tuo avatar</b>
            <p>Stesso volto in ogni clip, voce unica, lip-sync sulle parole esatte. Pronta dal montaggio.</p>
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

      {/* ── Confronto coi tool che il lettore ha già aperto ──────────── */}
      <section className="lp2-sez" id="confronto">
        <p className="lp2-kicker" data-reveal>CONFRONTO</p>
        <h2 data-reveal>Higgsfield genera clip.<br /><em>Jarvis produce l&apos;ad.</em></h2>
        <p className="lp2-sez-sub" data-reveal>
          I generatori sono ottimi a fare clip — e infatti Jarvis li usa come motori. La
          differenza sta prima e dopo la clip: il metodo di vendita del copione, il
          personaggio che non cambia faccia, la variante che non ripaga le clip già pagate.
        </p>
        <div className="lp2-cfr-wrap" data-reveal>
          <table className="lp2-cfr">
            <thead>
              <tr>
                <th scope="col"></th>
                <th scope="col" className="io">Jarvis</th>
                <th scope="col">Higgsfield</th>
                <th scope="col">Arcads / HeyGen</th>
                <th scope="col">A mano (5+ tool)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Il copy è un metodo di vendita</th>
                <td className="io">✓ 33 flow, 72 sezioni: ogni scena sa cosa deve ottenere</td>
                <td>prompt libero</td>
                <td>script tuo o template</td>
                <td>docs + chat AI a parte</td>
              </tr>
              <tr>
                <th scope="row">Stesso volto in tutte le clip</th>
                <td className="io">✓ per costruzione: foto bloccate allegate a ogni generazione</td>
                <td>~ riferimenti da riallegare a mano</td>
                <td>✓ sui loro attori</td>
                <td>✕ da rifare a ogni tool</td>
              </tr>
              <tr>
                <th scope="row">Parte da un&apos;ad che funziona</th>
                <td className="io">✓ trascritta, tradotta, smontata in frame e riscritta</td>
                <td>✕</td>
                <td>~ script da incollare</td>
                <td>a mano</td>
              </tr>
              <tr>
                <th scope="row">Variante senza ripagare le clip</th>
                <td className="io">✓ la battuta identica riusa la clip, il ritocco ridoppia a 1/6</td>
                <td>✕ si rigenera</td>
                <td>✕ si rigenera</td>
                <td>✕</td>
              </tr>
              <tr>
                <th scope="row">Spesa dichiarata prima</th>
                <td className="io">✓ prenotata sul tetto giornaliero: senza capienza non parte</td>
                <td>crediti a consumo</td>
                <td>abbonamento a scatti</td>
                <td>5 fatture separate</td>
              </tr>
              <tr>
                <th scope="row">Montaggio in uscita</th>
                <td className="io">✓ progetto pronto: voce unica, sottotitoli sui tempi veri</td>
                <td>✕ scarichi le clip</td>
                <td>~ video singolo</td>
                <td>CapCut a mano</td>
              </tr>
              <tr>
                <th scope="row">Più brand separati</th>
                <td className="io">✓ dati, avatar, Bibbia e budget per brand</td>
                <td>✕</td>
                <td>~ workspace</td>
                <td>cartelle e disciplina</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="lp2-cfr-nota" data-reveal>
          Confronto sulle funzioni pubbliche dei rispettivi prodotti — verificalo aprendoli.
          Su singole funzioni esistono strumenti più profondi:{" "}
          <Link href="/confronto">il punto non è fare tutto meglio, è non ricopiare il contesto sei volte →</Link>
        </p>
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

      {/* ── Domande vere, risposte corte ─────────────────────────────── */}
      <section className="lp2-sez" id="faq">
        <p className="lp2-kicker" data-reveal>DOMANDE</p>
        <h2 data-reveal>Quello che chiedono<br /><em>prima di entrare.</em></h2>
        <div className="lp2-faq" data-reveal>
          <details>
            <summary>Serve saper scrivere prompt?</summary>
            <p>No. Il prompt lo monta il sistema: tu scegli lo stile, scrivi (o approvi) il copione, e la regia si rilegge in italiano prima di pagare un frame. L&apos;unico posto col prompt libero è la pagina Genera, ed è una scelta.</p>
          </details>
          <details>
            <summary>Quanto costa generare un&apos;ad?</summary>
            <p>Il copy costa millesimi, un frame centesimi, una clip circa cinquanta centesimi: un&apos;ad da 15 scene sta sotto i 10 €. Il costo è prenotato prima di partire sul tuo tetto giornaliero, e ogni generazione resta in libreria col suo costo scritto.</p>
          </details>
          <details>
            <summary>Posso usare la mia faccia?</summary>
            <p>Sì: l&apos;avatar nasce dalle tue foto di riferimento, e sono quelle a entrare in ogni generazione. È il caso dell&apos;infobusiness: il personaggio sei tu, anche quando non giri tu.</p>
          </details>
          <details>
            <summary>E se ho già Higgsfield o un altro generatore?</summary>
            <p>Jarvis non li sostituisce come motori: li usa. La chiave del provider resta tua e il suo costo resta visibile. Quello che aggiunge è il metodo prima (flow, copione, budget parole) e il montaggio dopo.</p>
          </details>
          <details>
            <summary>I miei dati restano miei?</summary>
            <p>Ogni brand ha i suoi dati, i suoi avatar e la sua Bibbia, separati per costruzione. Le regole complete e i limiti dichiarati stanno nella pagina <Link href="/trasparenza">Trasparenza</Link>.</p>
          </details>
        </div>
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
      <SitoReveal />
    </div>
  );
}
