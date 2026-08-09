import Link from "next/link";
import SitoChat from "@/components/SitoChat";

export const dynamic = "force-static";

// La vetrina di Jarvis — scuola Starpop/Subyect: fondo chiaro, serif enorme,
// nav a pillola, il software MOSTRATO (mockup disegnati in CSS, con i numeri
// veri del sistema) e il modello commerciale a base + add-on.
//
// Pubblica (esclusa dalla Basic Auth), statica, senza dati: qui non c'è
// niente da proteggere e niente da calcolare.

export const metadata = {
  title: "Jarvis — l'analitica vera per chi vende in COD",
  description: "Colleghi Meta e lo store, e vedi i numeri veri: P&L, consegne, CPA. Poi aggiungi Track'em, Studio e gli agenti AI quando servono.",
};

export default function SitoPage() {
  return (
    <div className="lp2">
      {/* ── Nav a pillola, flottante ─────────────────────────────────── */}
      <div className="lp2-navwrap">
        <nav className="lp2-nav">
          <span className="lp2-logo">◈ Jarvis</span>
          <div className="lp2-links">
            <a href="#come">Come funziona</a>
            <a href="#base">La base</a>
            <a href="#addon">Add-on</a>
            <a href="#prezzi">Prezzi</a>
          </div>
          <Link className="lp2-cta-nav" href="/scegli">Entra →</Link>
        </nav>
      </div>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <header className="lp2-hero">
        <div className="lp2-hero-txt">
          <h1>
            <em>Vedi i numeri veri.</em><br />
            Poi decidi<br />da quelli.
          </h1>
          <p className="lp2-sub">
            Jarvis è l&apos;analitica per chi vende in <b>contrassegno</b> ed e-commerce:
            colleghi Meta e lo store, e il P&L si calcola dagli ordini reali — consegnato,
            giacenze, resi, incassato. Mai una stima: dove un dato manca, il sistema
            dice «manca» e come abilitarlo.
          </p>
          <div className="lp2-ctarow">
            <a className="lp2-cta" href="#prezzi">Parti dalla base →</a>
            <a className="lp2-cta ghost" href="#come">Guarda come funziona</a>
          </div>
          <div className="lp2-proof">
            <span>P&L <b>solo da view</b>, mai scritto a mano</span>
            <span>Il COD <b>riconosciuto alla consegna</b>, non all&apos;ordine</span>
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
                <b>1 inserzione oltre il muro: CPA reale 14,80 € vs break-even 11,74 €</b>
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

      {/* ── Come funziona: tre passi, col software in vista ──────────── */}
      <section className="lp2-sez" id="come">
        <p className="lp2-kicker">COME FUNZIONA</p>
        <h2>Colleghi. Vedi. <em>Decidi.</em></h2>
        <div className="lp2-passi">
          <div className="lp2-passo">
            <span className="lp2-n">1</span>
            <b>Colleghi Meta e lo store</b>
            <p>Shopify o WooCommerce, l&apos;account pubblicitario, il corriere COD. Guidato, senza sviluppatori: lo script di tracking è una riga nel tema.</p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-n">2</span>
            <b>I numeri arrivano da soli</b>
            <p>Ordini, spesa, esiti di consegna si sincronizzano e il P&L si calcola da lì. Ogni numero è tracciabile fino all&apos;ordine che l&apos;ha prodotto.</p>
          </div>
          <div className="lp2-passo">
            <span className="lp2-n">3</span>
            <b>Ogni risposta porta a un&apos;azione</b>
            <p>Niente dashboard da interpretare: domande con la risposta accanto, in ordine di quanto ti stanno costando adesso — e il bottone che porta dove si agisce.</p>
          </div>
        </div>
      </section>

      {/* ── La base ──────────────────────────────────────────────────── */}
      <section className="lp2-sez" id="base">
        <p className="lp2-kicker">LA BASE · ANALITICA COD & E-COMMERCE</p>
        <h2>Il contrassegno non è un ripiego.<br />È un modello — <em>se lo misuri giusto.</em></h2>
        <div className="lp2-split">
          <div className="lp2-split-txt">
            <ul className="lp2-usp">
              <li><b>Il fatturato COD si riconosce alla consegna.</b> Un ordine non è un incasso: pending, spedito, consegnato, giacenza e reso hanno ciascuno la sua economia — e le giacenze hanno un costo, non solo un mancato ricavo.</li>
              <li><b>P&L giorno per giorno, mai stimato.</b> Ricavi, spesa ads, spedizioni, fee, costi: tutto calcolato dagli ordini reali. La proiezione a fine mese parte dall&apos;incassato vero.</li>
              <li><b>Il simulatore cassa & stock.</b> Alzi la spesa e vedi dove finisci: il giorno in cui resti senza pezzi e quello in cui resti senza cassa, col punto di riordino.</li>
              <li><b>Fino a quanto puoi pagare un ordine.</b> CPA target e break-even normalizzati per ordine acquisito: la resa della consegna sta dentro il numero, non a piè di pagina.</li>
            </ul>
          </div>
          {/* Mockup P&L */}
          <div className="lp2-mock">
            <div className="lp2-mock-bar"><span /><span /><span /></div>
            <div className="lp2-mock-tit">P&L · agosto</div>
            <div className="lp2-kpirow">
              <div><em>Fatturato consegnato</em><b>18.240 €</b></div>
              <div><em>Spesa ads</em><b>6.980 €</b></div>
              <div><em>Netto</em><b className="lp2-good">+3.412 €</b></div>
            </div>
            <div className="lp2-mock-row"><span>Consegnati</span><i>67 / 176</i><b>38%</b></div>
            <div className="lp2-mock-row"><span>In giacenza</span><i>18 ordini</i><b className="lp2-bad">− 1,32 € /ordine</b></div>
            <div className="lp2-mock-row"><span>CPA break-even</span><i>il muro</i><b>11,74 €</b></div>
            <div className="lp2-mock-row"><span>CPA target</span><i>margine 25%</i><b className="lp2-good">7,21 €</b></div>
          </div>
        </div>
      </section>

      {/* ── Gli add-on ───────────────────────────────────────────────── */}
      <section className="lp2-sez" id="addon">
        <p className="lp2-kicker">ADD-ON · SI AGGIUNGONO QUANDO SERVONO</p>
        <h2>La base misura.<br />Gli add-on <em>muovono.</em></h2>

        <div className="lp2-addon">
          <div className="lp2-addon-txt">
            <span className="lp2-tag">ADD-ON · TRACK&apos;EM</span>
            <h3>Il CPA vero di ogni inserzione. E il verdetto.</h3>
            <p>
              Tracking first-party sul tuo dominio — gli adblock non lo vedono — con ogni evento
              inoltrato a Meta senza doppi conteggi. Gli ordini si agganciano alla campagna che li
              ha pagati: per click, per id ordine, e per <b>telefono</b> (impronta hashata, mai in
              chiaro) — l&apos;appiglio naturale del COD. Poi i tre CPA a confronto: quello che dice
              Meta, quello reale, quello <b>consegnato</b>. E per ogni inserzione un verdetto:
              scala, tieni, modifica, stacca — con la probabilità di sbagliare scritta accanto.
            </p>
          </div>
          <div className="lp2-mock">
            <div className="lp2-mock-bar"><span /><span /><span /></div>
            <div className="lp2-mock-tit">Verdetti inserzioni</div>
            <div className="lp2-mock-row"><span>UGC — partner sveglio</span><i>CPA reale 6,10 €</i><b className="lp2-pill ok">scala</b></div>
            <div className="lp2-mock-row"><span>Skeleton — via aerea</span><i>CPA reale 9,90 €</i><b className="lp2-pill mid">tieni</b></div>
            <div className="lp2-mock-row"><span>Podcast — esperto</span><i>CTR basso → creatività</i><b className="lp2-pill warn">modifica</b></div>
            <div className="lp2-mock-row"><span>Unboxing v2</span><i>14,80 € oltre il muro</i><b className="lp2-pill ko">stacca</b></div>
          </div>
        </div>

        <div className="lp2-addon inv">
          <div className="lp2-addon-txt">
            <span className="lp2-tag">ADD-ON · STUDIO</span>
            <h3>Le creative, dall&apos;angolo alla clip montata.</h3>
            <p>
              31 flow di vendita scomposti da campagne vincenti: l&apos;AI scrive ogni sezione sapendo
              cosa deve ottenere in quel punto. L&apos;avatar tiene <b>lo stesso volto</b> in tutte le
              clip, il prodotto è <b>il tuo</b> dalle foto vere, 16 stili di animazione con le loro
              regole, una presa di voce unica coi sottotitoli al fotogramma. Ogni generazione
              prenota il budget <b>prima</b> di spendere, e ogni ad chiude col suo costo di
              sviluppo — da confrontare con quanto fattura.
            </p>
          </div>
          <div className="lp2-mock">
            <div className="lp2-mock-bar"><span /><span /><span /></div>
            <div className="lp2-mock-tit">Storyboard · Scena 3 — dimostrazione</div>
            <p className="lp2-mock-speech">«Lo metto la sera, e mio marito dorme. Tutto qui.»</p>
            <div className="lp2-mock-row"><span>Parole</span><i>11 / 13 per 5s</i><b className="lp2-good">ok</b></div>
            <div className="lp2-mock-row"><span>Mani</span><i>prodotto in mano</i><b>dichiarate</b></div>
            <div className="lp2-mock-btns">
              <span className="lp2-mock-btn">🖼 Genera frame · 0,05 €</span>
              <span className="lp2-mock-btn pri">▶ Genera clip · 0,50 €</span>
            </div>
          </div>
        </div>

        <div className="lp2-addon">
          <div className="lp2-addon-txt">
            <span className="lp2-tag">ADD-ON · JARVIS AI</span>
            <h3>Un team di agenti che lavora con prove.</h3>
            <p>
              Hermes prende obiettivi, non prompt: legge lo stato reale, sceglie l&apos;agente,
              esegue con tool veri e <b>verifica ogni scrittura rileggendo il database</b>. Ogni
              run resta tracciata — chi, cosa, quanto è costato, dove ha fallito, con l&apos;errore
              vero. E i tool operativi: script call COD, recupero giacenze, diagnosi margine,
              ricerca angle col web. «Fatto» esiste solo con la prova.
            </p>
          </div>
          <div className="lp2-mock">
            <div className="lp2-mock-bar"><span /><span /><span /></div>
            <div className="lp2-mock-tit">Hermes · run #214</div>
            <div className="lp2-mock-row"><span>Obiettivo</span><i>angle nuovi dai competitor</i><b>3 task</b></div>
            <div className="lp2-mock-row"><span>marketing-manager → angle-hunter</span><i>web + Bibbia</i><b className="lp2-good">eseguito</b></div>
            <div className="lp2-mock-row"><span>Proposta in Bibbia</span><i>sezione bloccata</i><b className="lp2-pill mid">attende il tuo sì</b></div>
            <div className="lp2-mock-row"><span>Costo</span><i>18.204 token</i><b>0,11 €</b></div>
          </div>
        </div>
      </section>

      {/* ── Perché Jarvis ────────────────────────────────────────────── */}
      <section className="lp2-sez lp2-scura">
        <p className="lp2-kicker">PERCHÉ JARVIS</p>
        <h2>Regole ferme, <em>non promesse.</em></h2>
        <div className="lp2-grid4">
          <div className="lp2-regola"><b>Mai una stima spacciata per dato</b><p>Dove il dato manca, c&apos;è scritto «manca» e come abilitarlo. Un buco dichiarato vale più di un numero inventato.</p></div>
          <div className="lp2-regola"><b>Un match debole non è una certezza</b><p>L&apos;attribuzione dice COME ha agganciato ogni ordine: click, id, telefono, o solo un indizio. Gli ordini non attribuiti restano scritti.</p></div>
          <div className="lp2-regola"><b>La spesa si prenota prima</b><p>Nessuna generazione AI parte senza capienza sul tetto giornaliero. Un errore rilascia la prenotazione: non consuma.</p></div>
          <div className="lp2-regola"><b>I dati sono tuoi</b><p>PII hashata server-side, mai in chiaro. Le credenziali restano sul server. E il tuo Claude può entrare via MCP: il ragionamento lo paga il tuo abbonamento, non il nostro contatore.</p></div>
        </div>
      </section>

      {/* ── Prezzi: base + add-on ────────────────────────────────────── */}
      <section className="lp2-sez" id="prezzi">
        <p className="lp2-kicker">PREZZI</p>
        <h2>Una base. <em>Gli add-on che scegli tu.</em></h2>
        <div className="lp2-prezzi">
          <div className="lp2-price base">
            <span className="lp2-price-nome">LA BASE</span>
            <b>79€<i>/mese</i></b>
            <em>Analitica COD & e-commerce</em>
            <ul>
              <li>P&L reale giorno per giorno, per brand</li>
              <li>Consegne COD: esiti, giacenze, incassato</li>
              <li>Collega Meta, Shopify e il corriere</li>
              <li>Soglie CPA e simulatore cassa & stock</li>
              <li>Le Domande: risposte, non dashboard</li>
            </ul>
            <a className="lp2-cta lpc-btn" href="mailto:ciao@jarvis-os.it?subject=Jarvis%20Base">Parti da qui →</a>
          </div>
          <div className="lp2-price-addons">
            <div className="lp2-price-add">
              <div><b>+ Track&apos;em</b><em>tracking first-party, attribuzione, verdetti</em></div>
              <span>49€<i>/mese</i></span>
            </div>
            <div className="lp2-price-add">
              <div><b>+ Studio</b><em>creative AI: avatar, stili, voce unica, montaggio</em></div>
              <span>99€<i>/mese</i></span>
            </div>
            <div className="lp2-price-add">
              <div><b>+ Jarvis AI</b><em>Hermes, agenti, tools operativi, MCP</em></div>
              <span>79€<i>/mese</i></span>
            </div>
            <div className="lp2-price-add ent">
              <div><b>Enterprise</b><em>multi-brand, sotto-account, onboarding dedicato</em></div>
              <span>su misura</span>
            </div>
            <p className="lp2-nota">
              Le generazioni AI (immagini e clip) sono a consumo, con tetto giornaliero che imposti
              tu — e la spesa si prenota <b>prima</b> di partire. Le stime sono sul bottone, non in
              fattura.
            </p>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────── */}
      <section className="lp2-sez">
        <p className="lp2-kicker">DOMANDE VERE</p>
        <div className="lp2-faq">
          <details><summary>Perché il fatturato COD «alla consegna» e non all&apos;ordine?</summary><p>Perché un ordine COD non è un incasso: in Italia una parte non viene mai ritirata. Contare all&apos;ordine gonfia il fatturato e nasconde il costo delle giacenze. Jarvis riconosce il ricavo quando il corriere consegna — ed è per questo che il suo CPA «consegnato» è l&apos;unico che dice la verità sulla campagna.</p></details>
          <details><summary>Devo saper programmare per installarlo?</summary><p>No. I collegamenti sono guidati (chiavi API incollate in una pagina, verifica a un click) e lo script di tracking è una riga nel tema del negozio, servita dal tuo stesso dominio.</p></details>
          <details><summary>Le creative AI sembrano AI?</summary><p>Dipende da come le fai. Lo Studio lavora con foto di riferimento bloccate per il volto, le foto vere del tuo prodotto, e 16 stili con le loro regole scritte — inclusi gli stili dove l&apos;AI è il punto (carta, claymation, X-ray). E il copy viene da flow di vendita veri, non da «scrivi una pubblicità».</p></details>
          <details><summary>Che fine fanno i dati dei miei clienti?</summary><p>Email e telefoni vengono hashati sul server prima di qualsiasi invio alle piattaforme e non vengono mai salvati in chiaro per il tracking. Le credenziali dei tuoi account restano server-side.</p></details>
        </div>
      </section>

      {/* ── CTA finale ───────────────────────────────────────────────── */}
      <section className="lp2-fine">
        <h2>Smetti di decidere<br />sui numeri <em>di Meta.</em></h2>
        <a className="lp2-cta big" href="mailto:ciao@jarvis-os.it?subject=Voglio%20Jarvis">Attiva Jarvis per il tuo brand →</a>
      </section>

      <footer className="lp2-foot">
        <span className="lp2-logo">◈ Jarvis</span>
        <span>e-commerce OS · fatto per chi vende in COD e vuole i numeri veri</span>
        <Link href="/">Accedi</Link>
      </footer>

      <SitoChat />
    </div>
  );
}
