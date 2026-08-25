import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";
import SitoReveal from "@/components/SitoReveal";
import VideoSito from "@/components/VideoSito";
import SitoContatori from "@/components/SitoContatori";

export const dynamic = "force-static";

// La home pubblica — architettura da piattaforma creativa (studiata su
// promptwise.com), contenuti nostri e verticali: ads per ecommerce e
// infobusiness, e video organici, con l'AI.
//
// L'ordine è quello di una piattaforma: cosa sei (hero) → la prova visiva
// (striscia) → i motori (i migliori modelli in un posto solo) → gli strumenti
// dedicati → per chi è (i tre verticali) → il metodo (flow) → perché la
// faccia non cambia → prezzi a tre piani con la prova → onestà → FAQ.
//
// Regola ferma che NON si copia da nessun sito: niente loghi di clienti,
// niente testimonianze, niente fatturati altrui. Al loro posto i numeri veri
// del catalogo e i vincoli scritti nel codice, verificabili aprendo il
// prodotto.

export const metadata = {
  title: "Jarvis — ads e video organici con l'AI, per ecommerce e infobusiness",
  description:
    "La piattaforma creativa AI verticale su ads e organici: i migliori modelli video e voce in un posto solo, il copione col metodo di vendita, il personaggio che non cambia faccia, il montaggio in uscita. 14 giorni di prova.",
};

// La striscia degli stili non è un elenco: è LA PROVA. Lo stesso avatar
// (Lorenzo, generato nello Studio) in venti stili — stessa faccia, mondi
// diversi. Immagini statiche: gli URL dei provider scadono.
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

// I motori: quello che c'è davvero nel catalogo, non una parete di loghi.
// Il catalogo vive in tabella (ai_models): un modello nuovo si aggiunge
// senza deploy, e ogni riga dichiara come vuole l'input.
const MOTORI: { nome: string; cosa: string }[] = [
  { nome: "Kling 3.0", cosa: "clip con dialogo nativo e lip-sync" },
  { nome: "Nano Banana 2", cosa: "frame e scene con riferimenti del volto" },
  { nome: "ElevenLabs", cosa: "voci, cloni e doppiaggio" },
  { nome: "InfiniTalk", cosa: "il personaggio parla sulla TUA traccia audio" },
  { nome: "Volcengine", cosa: "ridoppio: labbra rifatte sull'audio nuovo" },
  { nome: "Sora 2", cosa: "image-to-video alternativo, a catalogo" },
  { nome: "Higgsfield", cosa: "il tuo account, collegato come motore" },
  { nome: "Whisper / Scribe", cosa: "trascrizioni coi tempi delle parole" },
];

// Il segnaposto dei media: un riquadro che DICE cosa ci va dentro — così la
// pagina si legge già completa e chi produce i materiali sa esattamente cosa
// girare o esportare. Quando il file esiste, si sostituisce il segnaposto.
function Segnaposto({ tipo, cosa, ratio = "16 / 9" }: { tipo: "video" | "foto"; cosa: string; ratio?: string }) {
  return (
    <div className="lp2-ph" style={{ aspectRatio: ratio }} role="img" aria-label={cosa}>
      <span className="lp2-ph-ic" aria-hidden>{tipo === "video" ? "🎬" : "🖼"}</span>
      <b>{tipo === "video" ? "Video da inserire" : "Immagine da inserire"}</b>
      <p>{cosa}</p>
    </div>
  );
}

export default function Home() {
  return (
    <div className="lp2">
      <SitoNav />

      {/* ── Hero: la piattaforma, verticale ─────────────────────────── */}
      <header className="lp2-hero">
        <div className="lp2-hero-txt">
          <span className="lp2-eyebrow">◈ LA PIATTAFORMA CREATIVA AI · ADS E ORGANICI</span>
          <h1>
            Le ads e gli organici<br />
            del tuo brand, <em>fatti con l&apos;AI.</em>
          </h1>
          <p className="lp2-sub">
            I migliori modelli video, immagine e voce in un posto solo — ma dentro un
            <b> metodo</b>, non un playground: il copione costruito sui flow di vendita,
            il personaggio che non cambia faccia da una clip all&apos;altra, il montaggio
            pronto in uscita. Verticale su <b>ecommerce</b>, <b>infobusiness</b> e
            <b> video organici</b>.
          </p>
          <div className="lp2-ctarow">
            <Link className="lp2-cta big" href="/contatti">Prova 14 giorni →</Link>
            <Link className="lp2-cta ghost big" href="/capacita/studio">Guarda lo Studio</Link>
          </div>
          <p className="lp2-hero-prezzo">
            <b>14 giorni di prova</b> senza carta · piani da <b>79,90 €/mese</b> con la
            generazione inclusa ogni settimana
          </p>
          <div className="lp2-proof">
            <span><b>26</b> stili pronti</span>
            <span><b>33</b> flow di vendita</span>
            <span>Budget AI <b>prenotato prima</b> di spendere</span>
          </div>
        </div>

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

      {/* ── Il ticker dei motori: scorre, come sulle piattaforme vere ── */}
      <div className="lp2-ticker" aria-label="I motori con cui si lavora">
        <div className="lp2-ticker-riga">
          {[0, 1].map((giro) => (
            <span key={giro} aria-hidden={giro === 1}>
              {["Kling 3.0", "Nano Banana 2", "Nano Banana Pro", "ElevenLabs", "InfiniTalk", "Volcengine Lip-Sync", "Sora 2", "Higgsfield Soul", "Scribe", "Claude"].map((m) => (
                <i key={m}><b>{m}</b><em>·</em></i>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ── Il tabellone: i numeri della piattaforma che sfogliano ──── */}
      <SitoContatori />

      {/* ── La striscia: la prova visiva ────────────────────────────── */}
      <section className="lp2-striscia" aria-label="Lo stesso avatar in venti stili">
        <p className="lp2-striscia-eti">Lo stesso avatar. Venti stili. Generato qui dentro.</p>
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

      {/* ── I motori: i migliori modelli, in un posto solo ──────────── */}
      <section className="lp2-sez" id="modelli">
        <p className="lp2-kicker" data-reveal>I MOTORI</p>
        <h2 data-reveal>I migliori modelli.<br /><em>In un posto solo, con un metodo.</em></h2>
        <p className="lp2-sez-sub" data-reveal>
          Ogni modello vuole l&apos;input a modo suo, gli ID cambiano nei market, e il prompt
          giusto non si intuisce: qui il catalogo vive in tabella, il prompt lo monta il
          sistema, e ogni generazione resta in libreria col suo costo scritto.
        </p>
        <div className="lp2-motori" data-reveal>
          {MOTORI.map((m) => (
            <div className="lp2-motore" key={m.nome}>
              <b>{m.nome}</b>
              <span>{m.cosa}</span>
            </div>
          ))}
        </div>
        <p className="lp2-cfr-nota" data-reveal>
          Le chiavi dei provider restano tue e il loro costo resta visibile — oppure compri
          i crediti da noi e giri sul nostro conto. Le due strade convivono.
        </p>
        <div className="lp2-ph-riga" data-reveal>
          <Segnaposto tipo="video" ratio="21 / 9"
            cosa="Screen recording muto (25-30s, loop): lo Studio che genera una scena — il copione a sinistra, il frame che appare, la clip che parte, la coda che avanza. Nessuna voce: parla l'interfaccia." />
        </div>
      </section>

      {/* ── Gli strumenti dedicati ──────────────────────────────────── */}
      <section className="lp2-sez" id="strumenti">
        <p className="lp2-kicker">STRUMENTI DEDICATI</p>
        <h2>Non una chat.<br /><em>Stanze costruite per un lavoro.</em></h2>
        <div className="lp2-stanze">
          <Link className="lp2-stanza grande" href="/capacita/studio">
            <Segnaposto tipo="foto" ratio="16 / 9"
              cosa="Screenshot reale dello Storyboard: sei scene con copy, regia e frame visibili — l'ad del pelato o il tribunale." />
            <b>Studio — la fabbrica di ads</b>
            <p>Dal riferimento al montaggio senza cambiare strumento: copione sui flow di vendita, scene con regia e budget parole, clip col tuo personaggio, voce unica e sottotitoli sui tempi veri.</p>
          </Link>
          <Link className="lp2-stanza grande" href="/capacita/studio">
            <Segnaposto tipo="video" ratio="16 / 9"
              cosa="Screen recording (10-15s, loop): la timeline dell'editor — si accorcia una clip col trim, si trascina un sottotitolo con le guide, play con la barra spaziatrice." />
            <b>Editor di montaggio</b>
            <p>Timeline con le tracce, tagli, sottotitoli trascinabili, musica col ducking sul parlato, e il montatore AI che propone — mai applica. Il render esce come progetto pronto.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-av"><i /><i /></div>
            <b>Avatar</b>
            <p>Il personaggio è un record con foto bloccate, non una frase nel prompt.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/clipping">
            <div className="lp2-st-fig lp2-fig-luo"><i /><i /></div>
            <b>Clipping — gli organici</b>
            <p>Un long-form diventa dieci verticali coi sottotitoli al fotogramma.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-pres"><i /></div>
            <b>Traduci e ridoppia</b>
            <p>L&apos;ad passa di lingua tenendo le clip: si rifanno solo voce e labbra.</p>
          </Link>
          <Link className="lp2-stanza" href="/capacita/studio">
            <div className="lp2-st-fig lp2-fig-sta"><i /><i /><i /><i /></div>
            <b>Statiche in blocco</b>
            <p>Riferimenti × lingue × varianti, col costo dichiarato prima.</p>
          </Link>
        </div>
      </section>

      {/* ── Come nasce un'ad: i cinque passi ────────────────────────── */}
      <section className="lp2-sez" id="flusso">
        <p className="lp2-kicker">COME NASCE UN&apos;AD</p>
        <h2>Dall&apos;idea alla consegna,<br /><em>senza cambiare strumento.</em></h2>
        <p className="lp2-sez-sub">
          Cinque passi dentro la stessa schermata. Nessun rimbalzo fra sei tool, nessun
          file che passa di mano, nessun prompt da inventare.
        </p>
        <div className="lp2-flusso">
          <div className="lp2-fl">
            <span className="lp2-fl-n">01</span>
            <div className="lp2-fl-fig lp2-fl-1"><i /><i /><i /></div>
            <b>Porta dentro il riferimento</b>
            <p>Un&apos;ad che gira già, o un copione scritto fuori: timestamp, direzioni ON SCREEN e battute diventano le scene da soli.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">02</span>
            <div className="lp2-fl-fig lp2-fl-2"><i /><i /><i /><i /></div>
            <b>Il copione, col metodo</b>
            <p>33 flow di vendita, il budget parole di ogni clip, e la scelta parlato/b-roll fatta da chi scrive: gli inserti sono il respiro dell&apos;ad.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">03</span>
            <div className="lp2-fl-fig lp2-fl-3"><i /><i /></div>
            <b>La regia, da rileggere</b>
            <p>Ogni scena ha la sua regia scritta in chiaro: si corregge il testo prima di pagare i frame — è l&apos;unico passo che costa zero.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">04</span>
            <div className="lp2-fl-fig lp2-fl-4"><i /><i /></div>
            <b>Gira col tuo personaggio</b>
            <p>Frame e clip con le foto dell&apos;avatar allegate a ogni generazione, la voce per personaggio, il lip-sync sulle parole esatte.</p>
          </div>
          <div className="lp2-fl">
            <span className="lp2-fl-n">05</span>
            <div className="lp2-fl-fig lp2-fl-5"><i /><i /><i /></div>
            <b>Monta e consegna</b>
            <p>Editor con le tracce, sottotitoli sui tempi veri, musica col ducking — e l&apos;ad esce pronta, anche tradotta e ridoppiata in un&apos;altra lingua.</p>
          </div>
        </div>
      </section>

      {/* ── Dove finiscono i risultati ───────────────────────────────── */}
      <section className="lp2-sez" id="usi">
        <p className="lp2-kicker">DOVE LI USI</p>
        <h2>Quello che esce da qui<br /><em>ha già un posto dove andare.</em></h2>
        <p className="lp2-sez-sub">
          Ogni formato nasce per la sua destinazione: verticale col montaggio pronto,
          statiche col testo dentro, copione tagliato sulla durata che la piattaforma regge.
        </p>
        <div className="lp2-usi">
          <div className="lp2-uso grande">
            <Segnaposto tipo="video" ratio="16 / 10"
              cosa="Un'ad claymation 9:16 che gira col telefono in mano: hook, sottotitoli grossi, CTA — 20s in loop, presa da una campagna vera." />
            <b>Ads per Meta e TikTok</b>
            <p>9:16 pronte dal montaggio: hook che ferma il pollice, sottotitoli sui tempi veri, varianti senza ripagare le clip.</p>
          </div>
          <div className="lp2-uso grande">
            <Segnaposto tipo="video" ratio="16 / 10"
              cosa="Il tribunale del pelato: 15s della VSL con i b-roll che entrano sul parlato — si vede che copione lungo e inserti convivono." />
            <b>VSL e lezioni</b>
            <p>Il copione lungo col metodo: voce unica per tutta l&apos;ad, b-roll dove l&apos;argomento si dimostra, import del copione scritto fuori.</p>
          </div>
          <div className="lp2-uso">
            <Segnaposto tipo="foto" ratio="16 / 10"
              cosa="Griglia 3×3 di statiche: stesso riferimento in tre lingue e tre varianti, col testo dentro l'immagine." />
            <b>Statiche per il feed</b>
            <p>Riferimenti × lingue × varianti, col testo dentro l&apos;immagine e il costo dichiarato prima di partire.</p>
          </div>
          <div className="lp2-uso">
            <Segnaposto tipo="foto" ratio="16 / 10"
              cosa="La stessa ad in due lingue affiancate: stesso girato, labiale rifatto — il fotogramma che racconta il ridoppio." />
            <b>Mercati e lingue diverse</b>
            <p>L&apos;ad che funziona passa di lingua tenendo le clip: transcreazione del copione e ridoppio, un decimo del costo di rigirare.</p>
          </div>
        </div>
      </section>

      {/* ── Il tuo Claude, dentro: l'MCP ─────────────────────────────── */}
      <section className="lp2-sez" id="claude">
        <p className="lp2-kicker">IL TUO CLAUDE, DENTRO</p>
        <h2>Collegalo a Claude:<br /><em>un messaggio, e fa tutto da solo.</em></h2>
        <p className="lp2-sez-sub">
          Jarvis espone un server MCP: dal tuo Claude scrivi «fammi un&apos;ad sul processo
          ai tre modelli» e lui legge la Bibbia del brand, crea il progetto, scrive il
          copione, avvia frame e clip — con gli strumenti veri di Jarvis, non a parole.
          Il ragionamento lo paga il tuo abbonamento Claude, non i tuoi crediti.
        </p>
        <div className="lp2-tre">
          <div className="lp2-t">
            <span className="lp2-t-ic">💬</span>
            <b>Parli, non clicchi</b>
            <p>
              Un messaggio in chat diventa progetto, copione, regie e generazioni in coda.
              Claude usa gli stessi tool dell&apos;interfaccia: quello che fa lui lo vedi
              apparire nello Studio, in tempo reale.
            </p>
          </div>
          <div className="lp2-t">
            <span className="lp2-t-ic">🛡</span>
            <b>La spesa resta governata</b>
            <p>
              Ogni generazione che Claude avvia viene prenotata sul tuo tetto giornaliero
              prima di partire, e il risultato entra in libreria con prompt e costo
              scritti. L&apos;AI non ha più autorità del bottone.
            </p>
          </div>
          <div className="lp2-t">
            <span className="lp2-t-ic">⚡</span>
            <b>Si collega in tre passi</b>
            <p>
              Generi la chiave (si vede una volta sola), copi la configurazione già
              pronta, verifichi. Da lì il tuo Claude vede il business, la Bibbia e lo
              Studio del tuo brand — e solo del tuo.
            </p>
          </div>
        </div>
        <div className="lp2-ph-riga">
          <Segnaposto tipo="video" ratio="21 / 9"
            cosa="Screen recording (30s, split): a sinistra Claude Desktop con il messaggio «crea un'ad in stile tribunale per la lezione gratuita», a destra lo Studio dove il progetto appare, il copione si scrive e le prime generazioni partono da sole." />
        </div>
        <p className="lp2-inline">
          <Link href="/capacita/agenti">Come funziona il collegamento MCP →</Link>
        </p>
      </section>

      {/* ── Per chi è: sei profili, numerati ─────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="perchi">
        <p className="lp2-kicker">PER CHI È</p>
        <h2>Sei mestieri,<br /><em>una piattaforma verticale.</em></h2>
        <div className="lp2-chi">
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">01</span>
            <b>Ecommerce e DTC</b>
            <p>Ads di prodotto che spiegano il meccanismo: parti dall&apos;ad che vuoi battere, riscritta per il tuo mercato e rigirata col tuo prodotto. Varianti senza ripagare le clip.</p>
          </div>
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">02</span>
            <b>Infobusiness e personal brand</b>
            <p>L&apos;avatar sei tu: foto bloccate, la tua voce, lip-sync sulle parole esatte. VSL, lezioni e podcast clip — anche quando non giri tu.</p>
          </div>
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">03</span>
            <b>Chi fa creative per altri</b>
            <p>Ogni cliente è un brand a sé: dati, avatar, stili e Bibbia separati per costruzione. Si cambia brand e cambia tutto — un servizio vero per clienti veri.</p>
          </div>
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">04</span>
            <b>Marketer e founder</b>
            <p>Creative ad alto volume senza team video: il copione col metodo, il costo prenotato prima di spendere, e ogni generazione in libreria col suo prezzo scritto.</p>
          </div>
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">05</span>
            <b>Contenuto quotidiano</b>
            <p>Formati che fermano il pollice — claymation, carta, scheletro — e la rotazione degli stili prima che il feed li impari: il sistema conta gli ultimi otto progetti e te lo dice.</p>
          </div>
          <div className="lp2-chi-c">
            <span className="lp2-chi-n">06</span>
            <b>Chi parte da zero</b>
            <p>Niente prompt da imparare: il prompt lo monta il sistema. Un percorso guidato, la prima clip in regalo, e la prima ad completa in un pomeriggio.</p>
          </div>
        </div>
      </section>

      {/* ── Il metodo: i flow ───────────────────────────────────────── */}
      <section className="lp2-sez" id="metodo">
        <p className="lp2-kicker">IL METODO</p>
        <h2>Il copy non si improvvisa:<br /><em>si monta sui flow di vendita.</em></h2>
        <p className="lp2-sez-sub">
          Un&apos;ad non è una sequenza di scene: è l&apos;ordine in cui le informazioni devono
          arrivare perché qualcuno compri. Il catalogo viene da 31 campagne reali scomposte
          sezione per sezione — l&apos;AI non riceve «scrivi la scena 4», riceve il compito
          preciso di quella posizione nella vendita.
        </p>
        <div className="lp2-ph-riga">
          <Segnaposto tipo="foto" ratio="21 / 9"
            cosa="Screenshot della Lavagna: la stessa sezione con due varianti di copy a confronto, i contatori delle parole verdi, e il costo in millesimi in evidenza." />
        </div>
        <div className="lp2-numeri">
          <div><b>33</b><span>flow di vendita</span><i>dal «monologo del cattivo» al processo alle soluzioni fallite: ogni flow dice quando funziona</i></div>
          <div><b>72</b><span>sezioni di copione</span><i>ogni mattone dichiara obiettivo, regola di scrittura e che ripresa conviene</i></div>
          <div><b>26</b><span>stili di ad</span><i>ognuno con le regole di movimento e la tabella «se esce storto → rimedio»</i></div>
          <div><b>16</b><span>stati d&apos;animo</span><i>tradotti nei sintomi che i modelli rendono davvero: palpebre pesanti, spalle crollate</i></div>
        </div>
      </section>

      {/* ── Il differenziale tecnico ────────────────────────────────── */}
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
              Ha le sue foto di riferimento bloccate, e vengono allegate a{" "}
              <b>ogni generazione</b> insieme alla descrizione riscritta. «Lo stesso
              personaggio di prima» non significa niente per un modello che non ricorda
              nulla fra due chiamate.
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
              Una voce per personaggio, coerente in ogni clip — e quando l&apos;ad cambia
              lingua non si rigira: si ridoppia, tenendo la recitazione già pagata.
            </p>
          </div>
        </div>
      </section>

      {/* ── Le regole ferme (al posto delle testimonianze) ──────────── */}
      <section className="lp2-sez" id="regole">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>Quello che il sistema<br /><em>non farà mai.</em></h2>
        <p className="lp2-sez-sub">
          Non sono slogan: sono vincoli scritti nel codice, e si vedono aprendo il prodotto.
        </p>
        <div className="lp2-regole">
          <div><b>Non spende senza dirtelo prima.</b> Ogni generazione prenota il budget sul tetto giornaliero; se il residuo non copre la stima, il lavoro non parte. Un errore rilascia la prenotazione: sbagliare non consuma tetto.</div>
          <div><b>Non ti fa pagare due volte lo stesso lavoro.</b> La battuta identica riusa la clip — audio compreso. Il ritocco ridoppia a un terzo del prezzo. Si rigenera solo ciò che è cambiato davvero.</div>
          <div><b>Non finge di aver fatto.</b> Un risultato è «eseguito» solo con una prova verificata: altrimenti dice «contenuto prodotto» o «fallito», col motivo tecnico vero.</div>
          <div><b>Non inventa un numero.</b> Dove un dato manca, la risposta è «manca questo, si abilita così». Un buco dichiarato vale più di una stima.</div>
          <div><b>Non cambia stile da solo.</b> Uno stile che si auto-migliora sono venti clip diverse dal solito, scoperte dopo averle pagate: il sistema propone, non applica.</div>
          <div><b>Non mescola i brand.</b> Ogni account ha i suoi dati, le sue integrazioni e la sua Bibbia: si cambia brand e cambia tutto.</div>
        </div>
        <p className="lp2-inline">
          <Link href="/trasparenza">Tutte le regole, e come vengono trattati i dati →</Link>
        </p>
      </section>

      {/* ── Prezzi: tre piani, una prova ────────────────────────────── */}
      <section className="lp2-sez" id="prezzi">
        <p className="lp2-kicker">PREZZI</p>
        <h2>Tre piani.<br /><em>Quattordici giorni per provarli.</em></h2>
        <p className="lp2-sez-sub">
          Ogni piano eroga <b>euro di generazione</b> ogni settimana — non crediti misteriosi:
          la prima settimana è la più grossa, quello che non usi scade, e il costo resta
          prevedibile. Nessun contratto annuale, nessuna percentuale sul fatturato.
        </p>
        <div className="lp2-prezzi3">
          <div className="lp2-p3">
            <span className="lp2-p-tag">PIANO A</span>
            <b>79,90 €<i>/mese</i></b>
            <p className="lp2-p3-sub">Per partire: lo Studio completo col rubinetto piccolo.</p>
            <ul>
              <li><b>30 €</b> di generazione ogni 28 giorni (15+5+5+5)</li>
              <li>Fino a 15 organici e 5 ads al mese</li>
              <li>Avatar, 26 stili, 33 flow, editor e clipping</li>
              <li>Traduci e ridoppia le ads fra lingue</li>
            </ul>
            <Link className="lp2-cta ghost" href="/contatti">Prova 14 giorni →</Link>
          </div>
          <div className="lp2-p3 forte">
            <span className="lp2-p-tag pop">IL PIÙ SCELTO</span>
            <b>119,90 €<i>/mese</i></b>
            <p className="lp2-p3-sub">Piano B — per chi pubblica ogni settimana.</p>
            <ul>
              <li><b>60 €</b> di generazione ogni 28 giorni (30+10+10+10)</li>
              <li>Fino a 30 organici e 15 ads al mese</li>
              <li><b>Autoediting</b>: dal montaggio all&apos;MP4 in coda di render</li>
              <li>Tutto il Piano A, con il doppio del rubinetto</li>
            </ul>
            <Link className="lp2-cta" href="/contatti">Prova 14 giorni →</Link>
          </div>
          <div className="lp2-p3">
            <span className="lp2-p-tag">PIANO C</span>
            <b>379,90 €<i>/mese</i></b>
            <p className="lp2-p3-sub">Tutto acceso, con le persone dietro.</p>
            <ul>
              <li><b>200 €</b> di generazione ogni 28 giorni (100+33+33+33)</li>
              <li>Fino a 100 organici e 50 ads al mese</li>
              <li>Onboarding, call col founder, WhatsApp diretto</li>
              <li>Corsia preferenziale nella coda di generazione</li>
            </ul>
            <Link className="lp2-cta ghost" href="/contatti">Prova 14 giorni →</Link>
          </div>
        </div>
        <p className="lp2-cfr-nota">
          Preferisci pagare i motori direttamente? Colleghi le <b>tue</b> chiavi (KIE,
          Higgsfield, ElevenLabs) e il loro costo resta tuo e visibile.{" "}
          <Link href="/prezzi">Listino completo, domande incluse →</Link>
        </p>
      </section>

      {/* ── Onestà finale ───────────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="onesta">
        <p className="lp2-kicker lp2-kicker-att">QUELLO CHE ANCORA NON FA</p>
        <h2>Detto prima,<br /><em>non dopo.</em></h2>
        <div className="lp2-regole">
          <div><b>Il render finale sul server è in coda di lavoro.</b> Oggi il montaggio esce come progetto pronto (Remotion o CapCut); l&apos;autoediting fino all&apos;MP4 è del Piano B in su.</div>
          <div><b>Il modello non guarda il video.</b> Legge il parlato cronometrato: è il modo onesto di farlo a questo costo, e va saputo prima.</div>
          <div><b>Niente scraping dei profili altrui.</b> I numeri di un account che segui si inseriscono a mano o via CSV: inventarli sarebbe peggio che non averli.</div>
          <div><b>L&apos;italiano nativo dei modelli video è acerbo.</b> Per questo esiste il ridoppio: si gira dove i modelli rendono, si doppia con la voce giusta.</div>
        </div>
        <p className="lp2-inline">
          <Link href="/trasparenza#limiti">L&apos;elenco completo dei limiti →</Link>
        </p>
      </section>

      {/* ── FAQ ─────────────────────────────────────────────────────── */}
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
            <p>Il copy costa millesimi, un frame centesimi, una clip meno di un euro: un&apos;ad completa da 12 scene sta intorno ai 10 €. Il costo è prenotato prima di partire sul tuo tetto giornaliero, e ogni generazione resta in libreria col suo costo scritto.</p>
          </details>
          <details>
            <summary>Cosa sono gli «euro di generazione» dei piani?</summary>
            <p>Il carburante delle generazioni, erogato ogni settimana: la prima quota è la più grossa, quello che non usi scade — è ciò che rende il costo prevedibile e il prezzo sostenibile. Se ti serve di più, ricarichi a parte o colleghi la tua chiave.</p>
          </details>
          <details>
            <summary>Posso usare la mia faccia?</summary>
            <p>Sì: l&apos;avatar nasce dalle tue foto di riferimento, e sono quelle a entrare in ogni generazione. È il caso dell&apos;infobusiness: il personaggio sei tu, anche quando non giri tu.</p>
          </details>
          <details>
            <summary>Posso comandarlo dal mio Claude?</summary>
            <p>Sì: Jarvis espone un server MCP. Colleghi Claude in tre passi (chiave, configurazione, verifica) e da lì un messaggio in chat crea progetti, scrive copioni e avvia generazioni con gli strumenti veri di Jarvis. Il ragionamento lo paga il tuo abbonamento Claude; la spesa generativa resta prenotata sul tuo tetto, come sempre.</p>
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

      {/* ── Il riassunto in tre righe, per chi scorre fino in fondo ─── */}
      <section className="lp2-sez lp2-sunto" aria-label="Cos'è Jarvis in breve">
        <p>
          Jarvis è la piattaforma creativa AI verticale su ads e video organici per
          ecommerce e infobusiness: i migliori modelli video, immagine e voce dietro un
          metodo — copione sui flow di vendita, personaggio che non cambia faccia,
          traduzione col ridoppio, montaggio in uscita. Con la spesa prenotata prima di
          partire e ogni generazione in libreria col suo costo scritto.
        </p>
      </section>

      {/* ── Chiusura ────────────────────────────────────────────────── */}
      <section className="lp2-fine">
        <h2>La prossima ad<br />la giri <em>oggi.</em></h2>
        <p className="lp2-sub" style={{ margin: "0 auto 26px", maxWidth: 560 }}>
          Un avatar, un&apos;ad di riferimento, un pomeriggio. Dalla seconda in poi è un&apos;ora.
          Quattordici giorni per provarlo, senza carta.
        </p>
        <div className="lp2-ctarow" style={{ justifyContent: "center" }}>
          <Link className="lp2-cta big" href="/contatti">Prova 14 giorni →</Link>
          <Link className="lp2-cta ghost big" href="/accedi">Ho già un account</Link>
        </div>
      </section>

      <SitoFooter />
      <SitoChat />
      <SitoReveal />
    </div>
  );
}
