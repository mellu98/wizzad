// La motion graphic del ciclo: un anello percorso da una cometa. Andata in
// alto — le sei stazioni della produzione: riferimento, copione, regia,
// clip, montaggio, pubblichi — e ritorno in basso, dove il giro si chiude:
// i verdetti decidono, la variante riusa le clip, il ridoppio cambia lingua.
//
// Tutto in SVG + CSS: la cometa viaggia con animateMotion (SMIL, niente JS),
// le stazioni si accendono al suo passaggio con delay calcolati sulla
// lunghezza del percorso, la didascalia sotto racconta le tre fasi. Con
// prefers-reduced-motion la cometa sparisce e le stazioni restano accese.

const ANELLO = "M 80 70 H 920 A 60 60 0 0 1 920 190 H 80 A 60 60 0 0 1 80 70 Z";

const STAZIONI = [
  { x: 140, ic: "◉", nome: "Riferimento" },
  { x: 290, ic: "✍", nome: "Copione" },
  { x: 440, ic: "🎬", nome: "Regia" },
  { x: 590, ic: "▶", nome: "Clip" },
  { x: 740, ic: "🎞", nome: "Montaggio" },
  { x: 890, ic: "🚀", nome: "Pubblichi" },
];

const RITORNO = [
  { x: 740, nome: "Verdetti sulle ads" },
  { x: 500, nome: "Variante: clip riusate" },
  { x: 260, nome: "Ridoppio: altra lingua" },
];

export default function SitoCiclo() {
  return (
    <section className="lp2-ciclo" aria-label="Il ciclo di produzione: dal riferimento alla pubblicazione, e il giro che riparte">
      <div className="lp2-ciclo-scorri">
        <svg className="lp2-ciclo-svg" viewBox="0 0 1000 300" aria-hidden>
          {/* il binario */}
          <path className="cic-binario" d={ANELLO} />
          {/* il verso del ritorno */}
          <polygon className="cic-freccia" points="510,183 524,190 510,197" />
          <polygon className="cic-freccia" points="290,183 304,190 290,197" />

          {/* le stazioni dell'andata */}
          {STAZIONI.map((s, i) => (
            <g key={s.nome} className="cic-st" style={{ animationDelay: `${(0.3 + i * 1.02).toFixed(2)}s` }}>
              <circle cx={s.x} cy={70} r={10} className="cic-pallino" />
              <text x={s.x} y={38} textAnchor="middle" className="cic-ic">{s.ic}</text>
              <text x={s.x} y={110} textAnchor="middle" className="cic-nome">{s.nome}</text>
            </g>
          ))}

          {/* il ritorno: dove il giro si chiude */}
          {RITORNO.map((r, i) => (
            <g key={r.nome} className="cic-st ritorno" style={{ animationDelay: `${(8.2 + i * 1.4).toFixed(2)}s` }}>
              <circle cx={r.x} cy={190} r={7} className="cic-pallino" />
              <text x={r.x} y={226} textAnchor="middle" className="cic-nome">{r.nome}</text>
            </g>
          ))}

          {/* la cometa: scia + testa, sullo stesso anello */}
          <circle className="cic-scia" r={11}>
            <animateMotion dur="14s" repeatCount="indefinite" path={ANELLO} begin="-0.12s" />
          </circle>
          <circle className="cic-cometa" r={6.5}>
            <animateMotion dur="14s" repeatCount="indefinite" path={ANELLO} />
          </circle>
        </svg>
      </div>

      {/* le tre fasi, raccontate in sincrono col giro */}
      <div className="lp2-ciclo-fasi" aria-hidden>
        <p className="cic-fase f1">All&apos;inizio: il riferimento diventa copione, il copione diventa scene con la loro regia.</p>
        <p className="cic-fase f2">Poi: frame e clip col tuo avatar, montaggio con i sottotitoli sui tempi veri — e pubblichi.</p>
        <p className="cic-fase f3">E il giro si chiude: i verdetti decidono, la variante riusa le clip, il ridoppio cambia lingua. Si riparte.</p>
      </div>
    </section>
  );
}
