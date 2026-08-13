import Link from "next/link";
import SitoNav from "@/components/SitoNav";
import SitoFooter from "@/components/SitoFooter";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

// La home.
//
// Il prodotto è lo Studio: la fabbrica delle ads. Tutto il resto — analitica,
// tracciamento, agenti — è quello che accendi quando vuoi sapere se le ads che
// hai girato stanno pagando. La pagina segue quest'ordine e non un altro: chi
// arriva qui vuole produrre creative, non leggere un conto economico.
//
// Regola ferma: niente loghi di clienti, niente testimonianze, niente numeri
// di fatturato altrui. Al loro posto ci sono i numeri VERI del catalogo (25
// stili, 33 flow, 72 sezioni, 16 stati d'animo) — verificabili aprendo il
// prodotto — e le regole scritte nel codice.

export const metadata = {
  title: "Jarvis — la fabbrica delle ads, con la stessa faccia in tutte le clip",
  description:
    "Carichi l'ad da battere, la smonti, la riscrivi e la giri col tuo personaggio: copione, scene, clip, voce, montaggio. Poi accendi l'analitica e scopri quali stanno pagando.",
};

// I 25 stili sono quelli veri del catalogo: la striscia scorre, ma non è
// decorazione — è l'elenco che trovi dentro il selettore.
const STILI = [
  "UGC reale", "Unboxing", "Podcast clip", "X-Ray con organi", "Scheletro cinematografico",
  "Scheletro vestito", "Mascotte tenera", "3D educativo", "2D animato", "Oggetto parlante",
  "Claymation goffa", "Clay pulita", "Puppet di stop-motion", "Plasticine da studio",
  "Feltro e lana", "Miniatura tilt-shift", "Tipografia cinetica", "ASMR macro", "VSL b-roll",
  "Jingle cantato", "Carta a strati", "Ritaglio piatto", "Carta fatta a mano",
  "Collage editoriale", "Origami",
];

export default function Home() {
  return (
    <div className="lp2">
      <SitoNav />

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <header className="lp2-hero">
        <div className="lp2-hero-txt">
          <span className="lp2-eyebrow">◈ LA FABBRICA CREATIVA</span>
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
            <span><b>25</b> stili pronti</span>
            <span><b>33</b> flow di vendita</span>
            <span>Budget AI <b>prenotato prima</b> di spendere</span>
          </div>
        </div>

        {/* Mockup: lo storyboard, cioè la schermata in cui si passa il tempo */}
        <div className="lp2-hero-mock">
          <div className="lp2-mock sb">
            <div className="lp2-mock-bar">
              <span /><span /><span />
              <em className="sb-titolo">Ad #12 · Claymation goffa · 8s</em>
            </div>

            <div className="sb-scena">
              <div className="sb-frame f1"><span className="sb-dur">8s</span></div>
              <div className="sb-copy">
                <span className="sb-tag">01 · GANCIO</span>
                <p>«Se russi ogni notte, non è colpa della gola.»</p>
                <div className="sb-meta">
                  <span className="sb-chip">◉ Max</span>
                  <span className="sb-chip">◔ frustrato</span>
                  <span className="sb-chip ok">9/22 parole</span>
                </div>
              </div>
            </div>

            <div className="sb-scena">
              <div className="sb-frame f2"><span className="sb-dur">5s</span></div>
              <div className="sb-copy">
                <span className="sb-tag">02 · PROBLEMA</span>
                <p>«Il naso si chiude, e il corpo cerca aria dalla bocca.»</p>
                <div className="sb-meta">
                  <span className="sb-chip">◫ split</span>
                  <span className="sb-chip">✋ mani libere</span>
                  <span className="sb-chip ko">13/13 parole</span>
                </div>
              </div>
            </div>

            <div className="sb-scena">
              <div className="sb-frame f3"><span className="sb-dur">10s</span></div>
              <div className="sb-copy">
                <span className="sb-tag">03 · SOLUZIONE</span>
                <p>«Lo apri, respiri dal naso, e la notte torna silenziosa.»</p>
                <div className="sb-meta">
                  <span className="sb-chip">◉ Max</span>
                  <span className="sb-chip">▣ col prodotto</span>
                  <span className="sb-chip ok">11/35 parole</span>
                </div>
              </div>
            </div>

            <div className="sb-piede">
              <span>▶ Genera le 3 clip</span>
              <b>≈ 1,44 €</b>
            </div>
          </div>
        </div>
      </header>

      {/* ── Striscia degli stili ─────────────────────────────────────── */}
      <section className="lp2-striscia" aria-label="Gli stili del catalogo">
        <div className="lp2-marquee">
          <div className="lp2-marquee-riga">
            {[...STILI, ...STILI].map((s, i) => (
              <span key={i}>{s}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Il flusso ────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="flusso">
        <p className="lp2-kicker">IL FLUSSO</p>
        <h2>Dall&apos;ad che funziona<br />alla tua, <em>senza cambiare strumento.</em></h2>
        <p className="lp2-sez-sub">
          Il contesto non si perde per strada: il riferimento diventa copione, il copione
          diventa scene, le scene diventano clip. Ogni passaggio sa cosa è successo prima —
          ed è il motivo per cui non finisci a ridigitare l&apos;avatar in cinque chat diverse.
        </p>

        <ol className="lp2-rail">
          <li>
            <span className="lp2-rail-n">01</span>
            <div>
              <b>Il riferimento diventa materiale</b>
              <p>
                Carichi l&apos;ad da battere: si trascrive da sola, si traduce fedelmente se è
                in un&apos;altra lingua, e i frame li marchi tu a schermo pieno. Ogni frame
                porta il pezzo di copy che copre, tagliato sui tempi veri del parlato — e si
                ripulisce da sottotitoli, watermark o dal presentatore incollato in un angolo.
              </p>
            </div>
          </li>
          <li>
            <span className="lp2-rail-n">02</span>
            <div>
              <b>Il copione nasce dentro un flow di vendita</b>
              <p>
                Non «scrivi la scena 4», ma il compito preciso di quella posizione nella
                vendita: gancio, problema, prova, obiezione, chiusura. 33 flow ricavati
                scomponendo campagne reali, 72 sezioni che dicono cosa devono ottenere.
              </p>
            </div>
          </li>
          <li>
            <span className="lp2-rail-n">03</span>
            <div>
              <b>Il testo si divide in scene, parola per parola</b>
              <p>
                Scegli quanto durano le clip — 3, 5, 8, 10 secondi — e il copy si spezza sui
                confini di frase. Ogni durata regge un numero preciso di parole: sforare non
                allunga la clip, accelera il parlato. Il contatore te lo dice prima di pagare.
              </p>
            </div>
          </li>
          <li>
            <span className="lp2-rail-n">04</span>
            <div>
              <b>Ogni scena ha le sue scelte</b>
              <p>
                Chi c&apos;è, con che stato d&apos;animo fra 16, con quale voce, mani libere o
                col prodotto, parlata o muta. E la composizione avanzata quando serve: due
                mondi affiancati o due piani in profondità, col divisorio e i personaggi che
                trascini dove vuoi.
              </p>
            </div>
          </li>
          <li>
            <span className="lp2-rail-n">05</span>
            <div>
              <b>Si esce col montaggio pronto</b>
              <p>
                La clip parte sempre dall&apos;immagine della scena — è ciò che tiene la
                coerenza. Una voce unica fissa i tempi veri, e il pacchetto esce con clip,
                sottotitoli già cronometrati e scaletta. Il render lo fa il tuo computer,
                gratis.
              </p>
            </div>
          </li>
        </ol>

        <p className="lp2-inline">
          <Link href="/guide/prima-ad">La guida completa, passo per passo →</Link>
        </p>
      </section>

      {/* ── Il differenziale ─────────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura" id="coerenza">
        <p className="lp2-kicker">PERCHÉ LA FACCIA NON CAMBIA</p>
        <h2>Tre vincoli tecnici,<br /><em>non tre promesse.</em></h2>
        <div className="lp2-tre">
          <div>
            <b>L&apos;avatar è un record</b>
            <p>
              Non una descrizione: immagini di riferimento bloccate, allegate e{" "}
              <b>etichettate</b> a ogni generazione. Con più immagini attaccate senza dire
              quale è cosa, il modello le fonde — qui non succede.
            </p>
          </div>
          <div>
            <b>Il video parte dal frame</b>
            <p>
              Image-to-video, sempre. Generare una clip senza l&apos;immagine iniziale viene
              <b> rifiutato</b>: è il passaggio che tiene insieme dieci clip girate a ore
              diverse da modelli diversi.
            </p>
          </div>
          <div>
            <b>Il motore sbagliato viene fermato</b>
            <p>
              Se il modello scelto non accetta immagini di riferimento e c&apos;è un avatar, la
              generazione <b>non parte</b>. Un modello senza riferimenti non tiene il volto, e
              il danno si scopre dopo aver pagato tutte le clip.
            </p>
          </div>
        </div>
      </section>

      {/* ── Gli add-on ───────────────────────────────────────────────── */}
      <section className="lp2-sez" id="addon">
        <p className="lp2-kicker">GLI ADD-ON</p>
        <h2>Le ads le giri comunque.<br /><em>Il resto dice se stanno pagando.</em></h2>
        <p className="lp2-sez-sub">
          Si accendono quando servono e si spengono quando non servono più. Quello che non
          cambia è il contesto: stesso prodotto, stesso avatar, stessi numeri.
        </p>
        <div className="lp2-tools">
          <Link className="lp2-tool grande" href="/capacita/analitica">
            <span className="lp2-tool-ic">◴</span>
            <b>Analitica e Control Tower <i className="lp2-tool-p">+79 €</i></b>
            <p>
              Il conto economico calcolato dalle view, mai scritto a mano, con il contrassegno
              riconosciuto <b>alla consegna</b>. E la soglia che conta davvero: CPA target e
              break-even per ordine acquisito, con la resa della consegna dentro il numero.
              Cinque verdetti sulle inserzioni — attesa, scala, tieni, modifica, stacca — con
              la probabilità di sbagliare scritta accanto, non nascosta.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/trackem">
            <span className="lp2-tool-ic">◎</span>
            <b>Track&apos;em <i className="lp2-tool-p">+49 €</i></b>
            <p>
              Tracking first-party servito dal tuo dominio: gli eventi non li mangia
              l&apos;adblock, e ogni ordine reale torna alla campagna che l&apos;ha pagato.
              Un match debole non viene mai presentato come certezza.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
          <Link className="lp2-tool" href="/capacita/agenti">
            <span className="lp2-tool-ic">◈</span>
            <b>Agenti e Bibbia <i className="lp2-tool-p">+79 €</i></b>
            <p>
              La conoscenza che alimenta ogni generazione — posizionamento, prodotto, avatar,
              angoli — e agenti che dichiarano «fatto» solo dopo aver riletto il database.
              Da qui passa anche il tuo Claude, via MCP.
            </p>
            <span className="lp2-cap-vai">Apri la pagina →</span>
          </Link>
        </div>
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

      {/* ── Le regole ferme (al posto delle testimonianze) ───────────── */}
      <section className="lp2-sez lp2-scura" id="regole">
        <p className="lp2-kicker">REGOLE FERME</p>
        <h2>Quello che il sistema<br /><em>non farà mai.</em></h2>
        <p className="lp2-sez-sub">
          Non sono slogan: sono vincoli scritti nel codice, e si vedono aprendo il prodotto.
        </p>
        <div className="lp2-regole">
          <div><b>Non spende senza dirtelo prima.</b> Ogni generazione prenota il budget sul tetto giornaliero; se il residuo non copre la stima, il lavoro non parte. Un errore rilascia la prenotazione: sbagliare non consuma tetto.</div>
          <div><b>Non inventa un numero.</b> Dove un dato manca, la risposta è «manca questo, si abilita così». Un buco dichiarato vale più di una stima.</div>
          <div><b>Non riconosce il COD all&apos;ordine.</b> Il fatturato entra alla consegna: giacenze e resi hanno i loro costi, presi da tabella con validità nel tempo.</div>
          <div><b>Non scrive valori calcolati in tabella.</b> ROAS, CPA e accuratezza stanno nelle view: un numero salvato è un numero scaduto.</div>
          <div><b>Non salva un verdetto.</b> Le decisioni sulle inserzioni si ricalcolano ogni volta, con una funzione pura verificabile riga per riga.</div>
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
            <b>Store COD</b>
            <p>Volume di creative alto e margine deciso sulla consegna. Lo Studio produce, l&apos;analitica dice quali ads reggono davvero il costo di un ordine consegnato.</p>
          </div>
          <div>
            <b>E-commerce classico</b>
            <p>Stessa fabbrica, stesso conto economico. Carta, resi e spedizioni cambiano gli stati da seguire, non il modo di produrre.</p>
          </div>
          <div>
            <b>Infobusiness e brand personali</b>
            <p>Solo la fabbrica: Studio, Bibbia e AI, senza tracking né commerce. È il caso in cui l&apos;avatar sei tu, e deve restare identico in ogni clip.</p>
          </div>
        </div>
      </section>

      {/* ── Prezzi ────────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="prezzi">
        <p className="lp2-kicker">PREZZI</p>
        <h2>Lo Studio è la base.<br /><em>Il resto lo scegli tu.</em></h2>
        <p className="lp2-sez-sub">
          Nessun contratto annuale, nessuna percentuale sul fatturato. Il costo dei motori
          generativi resta separato e visibile — è tuo, non nostro.
        </p>
        <div className="lp2-prezzi">
          <div className="lp2-prezzo base">
            <span className="lp2-p-tag">LA BASE</span>
            <b>99 €<i>/mese</i></b>
            <p>
              <b>Studio</b> — la fabbrica creativa completa: avatar con foto bloccate, 25
              stili, 33 flow, composizioni a due mondi, clip, voce e pacchetto di montaggio.
            </p>
            <ul>
              <li>Riferimento trascritto, tradotto e smontato in frame</li>
              <li>Copione diviso in scene col budget parole</li>
              <li>Immagini e clip con l&apos;avatar allegato</li>
              <li>Composizioni split e in profondità, 16 stati d&apos;animo</li>
              <li>Voce unica e progetto di montaggio</li>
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
          <div><b>Magazzino.</b> Le quantità non ci sono: il sistema non sa quanto stock hai, e lo dice invece di stimarlo.</div>
          <div><b>P&amp;L per prodotto.</b> Gli ordini non sono spezzati per riga: il conto è per brand e per giorno, non per SKU.</div>
          <div><b>Login per utente.</b> Oggi l&apos;accesso è a livello di workspace; utenti separati e permessi arrivano con l&apos;autenticazione per-utente.</div>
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
