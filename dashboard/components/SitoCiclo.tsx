// La motion graphic del ciclo: un anello percorso da una cometa.
//
// Andata (sopra) — le sei stazioni della produzione; ritorno (sotto) — dove
// il giro si chiude e riparte senza ripagare le clip. Le stazioni si
// accendono al passaggio della cometa: i delay non sono a occhio, sono la
// distanza di ogni stazione lungo il percorso divisa per la sua lunghezza
// totale, quindi luce e cometa restano in fase su qualunque schermo.
//
// Due regole imparate a spese di una versione precedente:
// 1. niente color-mix() dentro fill/stroke di SVG animati — sono attributi
//    di presentazione e l'interpolazione dà colori che nessuno ha scritto
//    (i pallini uscivano verdi). Qui i colori sono espliciti;
// 2. niente emoji come icone: sono un font di sistema, cambiano faccia da
//    un computer all'altro. Le icone sono path, come tutto il resto.

import type { ReactNode } from "react";

const X0 = 70, X1 = 930, SU = 62, GIU = 188, R = 63;
const ANELLO = `M ${X0} ${SU} H ${X1} A ${R} ${R} 0 0 1 ${X1} ${GIU} H ${X0} A ${R} ${R} 0 0 1 ${X0} ${SU} Z`;

// Lunghezza del percorso: due tratti dritti più due semicerchi.
const LUNGHEZZA = (X1 - X0) * 2 + Math.PI * R * 2;
const GIRO = 14; // secondi
const quando = (d: number) => (GIRO * d) / LUNGHEZZA;

// Le icone: disegnate in un riquadro da -9 a 9, così stanno dentro il
// pallino qualunque sia la sua misura.
const ICONE: Record<string, ReactNode> = {
  riferimento: <><rect x="-8" y="-6.5" width="16" height="13" rx="2.5" /><path d="M-1.6 -2.6 L3 0 L-1.6 2.6 Z" fill="currentColor" stroke="none" /></>,
  copione: <path d="M-7 -5 H7 M-7 0 H4 M-7 5 H6" />,
  regia: <><rect x="-8" y="-3" width="16" height="9.5" rx="1.6" /><path d="M-8 -3 l3 -4 h4 l-3 4 M0 -3 l3 -4 h4 l-3 4" /></>,
  clip: <><circle r="7.5" /><path d="M-2.2 -3.6 L4 0 L-2.2 3.6 Z" fill="currentColor" stroke="none" /></>,
  montaggio: <path d="M-8 -4 H1 M-8 4 H6 M-3.5 -7.5 V7.5" />,
  pubblichi: <path d="M-5.5 5.5 L5.5 -5.5 M0 -5.5 H5.5 V0" />,
};

const STAZIONI = [
  { x: 140, ic: "riferimento", nome: "Riferimento" },
  { x: 284, ic: "copione", nome: "Copione" },
  { x: 428, ic: "regia", nome: "Regia" },
  { x: 572, ic: "clip", nome: "Clip" },
  { x: 716, ic: "montaggio", nome: "Montaggio" },
  { x: 860, ic: "pubblichi", nome: "Pubblichi" },
];

// Il ritorno si legge da destra a sinistra, come il moto.
const RITORNO = [
  { x: 745, nome: "I verdetti decidono" },
  { x: 500, nome: "La variante riusa le clip" },
  { x: 255, nome: "Il ridoppio cambia lingua" },
];

const FASI = [
  { r1: "Il riferimento diventa copione,", r2: "e il copione diventa scene con la loro regia." },
  { r1: "Frame e clip col tuo personaggio,", r2: "montaggio coi sottotitoli sui tempi veri." },
  { r1: "Poi il giro riparte da quello che hai già pagato:", r2: "stessa ad, altro pubblico, altra lingua." },
];

export default function SitoCiclo() {
  return (
    <section className="lp2-ciclo" aria-label="Il ciclo di produzione: dal riferimento alla pubblicazione, e il giro che riparte">
      <div className="lp2-ciclo-scorri">
        <svg className="lp2-ciclo-svg" viewBox="0 0 1000 250" aria-hidden>
          <defs>
            <linearGradient id="cic-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#6d5ae6" /><stop offset="1" stopColor="#d84fa4" />
            </linearGradient>
          </defs>

          <path className="cic-binario" d={ANELLO} />
          {/* Il verso del ritorno: sotto si torna verso sinistra. */}
          {[620, 380].map((x) => (
            <polygon key={x} className="cic-freccia" points={`${x - 13},${GIU} ${x},${GIU - 6.5} ${x},${GIU + 6.5}`} />
          ))}

          {STAZIONI.map((s) => (
            <g key={s.nome} className="cic-st" style={{ animationDelay: `${quando(s.x - X0).toFixed(2)}s` }}>
              <text x={s.x} y={SU - 28} textAnchor="middle" className="cic-nome">{s.nome}</text>
              <circle cx={s.x} cy={SU} r={17} className="cic-pallino" />
              <g className="cic-ic" transform={`translate(${s.x} ${SU})`}>{ICONE[s.ic]}</g>
            </g>
          ))}

          {RITORNO.map((r) => (
            <g key={r.nome} className="cic-st ritorno" style={{ animationDelay: `${quando(LUNGHEZZA / 2 + (X1 - r.x)).toFixed(2)}s` }}>
              <circle cx={r.x} cy={GIU} r={6} className="cic-pallino" />
              <text x={r.x} y={GIU + 30} textAnchor="middle" className="cic-nome">{r.nome}</text>
            </g>
          ))}

          {/* La didascalia vive dentro l'anello: il vuoto al centro era
              spazio sprecato, e il testo lì dentro lega parola e disegno. */}
          {FASI.map((f, i) => (
            <g key={i} className={`cic-fase f${i + 1}`}>
              <text x={500} y={116} textAnchor="middle" className="cic-fase-r1">{f.r1}</text>
              <text x={500} y={142} textAnchor="middle" className="cic-fase-r2">{f.r2}</text>
            </g>
          ))}
          <text x={500} y={172} textAnchor="middle" className="cic-eti">IL GIRO RIPARTE — SENZA RIPAGARE LE CLIP</text>

          <circle className="cic-scia" r={12}>
            <animateMotion dur={`${GIRO}s`} repeatCount="indefinite" path={ANELLO} begin="-0.14s" />
          </circle>
          <circle className="cic-cometa" r={6.5}>
            <animateMotion dur={`${GIRO}s`} repeatCount="indefinite" path={ANELLO} />
          </circle>
        </svg>
      </div>
    </section>
  );
}
