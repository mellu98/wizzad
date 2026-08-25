// La motion graphic del ciclo: un anello percorso da una cometa, con quello
// che entra da fuori e quello che ne esce.
//
// Andata (sopra) — le sei stazioni della produzione, ognuna con la sua card:
// titolo e obiettivo, cioè cosa hai in mano quando quella stazione è finita.
// Ritorno (sotto) — dove il giro si chiude: i verdetti decidono, la variante
// si moltiplica in più ads, il ridoppio in più lingue. Le diramazioni verso
// il basso sono quella moltiplicazione, disegnata.
// Da fuori entrano le ads e i contenuti dei competitor (il riferimento non
// nasce dal nulla) e Claude via MCP, che comanda la fabbrica dall'esterno.
//
// Una regola imparata a spese di una versione precedente: niente
// color-mix() dentro fill/stroke di SVG animati — sono attributi di
// presentazione e l'interpolazione dà colori che nessuno ha scritto (i
// pallini uscivano verdi). Qui i colori sono espliciti su ogni keyframe.

// Attenzione alla geometria: l'arco laterale sporge di R oltre il tratto
// dritto, quindi X0 e X1 devono lasciargli quel margine dentro il viewBox.
// Con X0=70 e R=90 l'anello arrivava a -20 e il bordo lo tranciava.
const X0 = 96, X1 = 904, SU = 150, GIU = 330, R = 90;
const ANELLO = `M ${X0} ${SU} H ${X1} A ${R} ${R} 0 0 1 ${X1} ${GIU} H ${X0} A ${R} ${R} 0 0 1 ${X0} ${SU} Z`;

// Lunghezza del percorso: due tratti dritti più due semicerchi. I delay
// dell'accensione non sono a occhio — sono la distanza di ogni stazione
// lungo questo percorso, quindi luce e cometa restano in fase ovunque.
const LUNGHEZZA = (X1 - X0) * 2 + Math.PI * R * 2;
const GIRO = 16; // secondi
const quando = (d: number) => (GIRO * d) / LUNGHEZZA;
const ALTEZZA = 470;

// L'obiettivo, non la funzione: cosa hai in mano quando lo step è finito.
const STAZIONI = [
  { x: 140, ic: "🎯", nome: "Riferimento", cosa: "L'ad che vuoi battere entra e si smonta in scene." },
  { x: 284, ic: "✍️", nome: "Copione", cosa: "Scritto sui flow di vendita, col budget parole di ogni clip." },
  { x: 428, ic: "🎬", nome: "Regia", cosa: "Ogni scena diventa immagine sulla carta, prima di pagare i frame." },
  { x: 572, ic: "🎥", nome: "Clip", cosa: "Il tuo personaggio recita: stessa faccia, la sua voce." },
  { x: 716, ic: "🎞️", nome: "Montaggio", cosa: "Tracce, sottotitoli sui tempi veri, musica col ducking." },
  { x: 860, ic: "🚀", nome: "Pubblichi", cosa: "Esce pronta per Meta e TikTok, nel formato giusto." },
];

// Il ritorno si legge da destra a sinistra, come il moto della cometa.
const RITORNO = [
  { x: 745, nome: "I verdetti decidono" },
  { x: 500, nome: "La variante riusa le clip", rami: ["", "", ""] },
  { x: 255, nome: "Il ridoppio cambia lingua", rami: ["EN", "ES", "DE"] },
];

// Quello che entra da fuori: il riferimento non nasce dal nulla, e Claude
// comanda la fabbrica da un'altra finestra.
const INGRESSI = [
  { x: 118, w: 148, testo: "Ads dei competitor", verso: [140] },
  { x: 320, w: 196, testo: "Contenuti dei competitor", verso: [140] },
  { x: 620, w: 150, testo: "✳ Claude via MCP", mcp: true, verso: [284, 572, 716] },
];

export default function SitoCiclo() {
  return (
    <section className="lp2-ciclo" aria-label="Il ciclo di produzione: cosa entra, le sei stazioni, e il giro che riparte">
      <div className="lp2-ciclo-scorri">
        <div className="lp2-ciclo-tela">
          <svg className="lp2-ciclo-svg" viewBox={`0 0 1000 ${ALTEZZA}`} aria-hidden>
            <path className="cic-binario" d={ANELLO} />
            {[620, 380].map((x) => (
              <polygon key={x} className="cic-freccia" points={`${x - 13},${GIU} ${x},${GIU - 6.5} ${x},${GIU + 6.5}`} />
            ))}

            {/* Da fuori: le curve entrano nelle stazioni con un flusso che
                scorre — il tratteggio in movimento dice «da qui arriva». */}
            {INGRESSI.map((g) => (
              <g key={g.testo} className={`cic-in ${g.mcp ? "mcp" : ""}`}>
                <rect x={g.x - g.w / 2} y={14} width={g.w} height={30} rx={15} className="cic-chip" />
                <text x={g.x} y={33.5} textAnchor="middle" className="cic-chip-t">{g.testo}</text>
                {g.verso.map((v) => (
                  <path key={v} className="cic-flusso"
                    d={`M ${g.x} 46 C ${g.x} ${90 + Math.abs(v - g.x) / 12}, ${v} ${86 + Math.abs(v - g.x) / 14}, ${v} ${SU - 19}`} />
                ))}
              </g>
            ))}

            {STAZIONI.map((s) => (
              <g key={s.nome} className="cic-st" style={{ animationDelay: `${quando(s.x - X0).toFixed(2)}s` }}>
                <circle cx={s.x} cy={SU} r={20} className="cic-pallino" />
                <text x={s.x} y={SU + 7.5} textAnchor="middle" className="cic-ic">{s.ic}</text>
              </g>
            ))}

            <text x={500} y={446} textAnchor="middle" className="cic-eti">IL GIRO RIPARTE — SENZA RIPAGARE LE CLIP</text>

            {RITORNO.map((r) => (
              <g key={r.nome} className="cic-st ritorno" style={{ animationDelay: `${quando(LUNGHEZZA / 2 + (X1 - r.x)).toFixed(2)}s` }}>
                <text x={r.x} y={312} textAnchor="middle" className="cic-nome">{r.nome}</text>
                <circle cx={r.x} cy={GIU} r={7} className="cic-pallino" />
                {/* Le diramazioni: da qui una diventa tre. */}
                {r.rami?.map((eti, i) => {
                  const dx = (i - 1) * 62;
                  return (
                    <g key={i}>
                      <path className="cic-ramo" d={`M ${r.x} ${GIU + 7} C ${r.x} ${GIU + 34}, ${r.x + dx} ${GIU + 38}, ${r.x + dx} ${GIU + 62}`} />
                      {eti
                        ? <><rect x={r.x + dx - 15} y={GIU + 62} width={30} height={17} rx={8.5} className="cic-esito" />
                          <text x={r.x + dx} y={GIU + 74.5} textAnchor="middle" className="cic-esito-t">{eti}</text></>
                        : <rect x={r.x + dx - 11} y={GIU + 62} width={22} height={17} rx={3.5} className="cic-esito" />}
                    </g>
                  );
                })}
              </g>
            ))}

            <circle className="cic-scia" r={12}>
              <animateMotion dur={`${GIRO}s`} repeatCount="indefinite" path={ANELLO} begin="-0.14s" />
            </circle>
            <circle className="cic-cometa" r={6.5}>
              <animateMotion dur={`${GIRO}s`} repeatCount="indefinite" path={ANELLO} />
            </circle>
          </svg>

          {/* Le card vivono in HTML — il paragrafo va a capo da solo e resta
              la tipografia del sito. La misura è in cqw, quindi scalano con
              la tela invece di sfondare quando lo schermo si stringe. */}
          {STAZIONI.map((s) => (
            <div className="cic-card" key={s.nome}
              style={{ left: `${s.x / 10}%`, animationDelay: `${quando(s.x - X0).toFixed(2)}s` }}>
              <b>{s.nome}</b>
              <span>{s.cosa}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
