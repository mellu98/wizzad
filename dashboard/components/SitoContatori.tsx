"use client";

// Il tabellone split-flap della vetrina: quattro contatori che sfogliano come
// i vecchi tabelloni delle stazioni (il riferimento è il contatore Shopify).
//
// I numeri non sono letti dal database: sono una PROIEZIONE del tempo — una
// base più un ritmo per metrica — così crescono da soli fra una visita e
// l'altra e due visitatori nello stesso momento vedono lo stesso numero.
// Sopra, in pagina, un'oscillazione casuale fa sfogliare le cifre sotto gli
// occhi: gli scatti piccoli e frequenti sulle immagini, rari sugli account.
//
// L'idratazione: il server non può sapere il «adesso» del client, quindi il
// primo render mostra le basi e il tabellone si «accende» sfogliando fino al
// valore corrente appena montato — come un tabellone vero all'avvio.

import { useEffect, useRef, useState } from "react";

const EPOCA = Date.parse("2026-06-01T00:00:00Z");

type Metrica = {
  id: string;
  label: string;
  base: number;      // valore alla data EPOCA
  ms: number;        // millisecondi per +1 (il ritmo di crescita)
  cifre: number;     // larghezza fissa del tabellone, con gli zeri davanti
  salto: number;     // incremento massimo di uno scatto in pagina
  peso: number;      // quanto spesso tocca a lei sfogliare
};

// Ritmi tarati per restare credibili nel tempo: la prima versione correva
// troppo (mezzo milione di immagini contro duemila account) e i rapporti
// fra le metriche non tornavano più.
const METRICHE: Metrica[] = [
  { id: "immagini", label: "Immagini generate", base: 184_306, ms: 90_000, cifre: 6, salto: 7, peso: 0.55 },
  { id: "clip", label: "Clip generate", base: 23_118, ms: 360_000, cifre: 6, salto: 3, peso: 0.28 },
  { id: "video", label: "Video completi", base: 1_942, ms: 2_700_000, cifre: 5, salto: 1, peso: 0.11 },
  { id: "account", label: "Account creati", base: 618, ms: 14_400_000, cifre: 5, salto: 1, peso: 0.06 },
];

const proietta = (m: Metrica, t: number) =>
  m.base + Math.max(0, Math.floor((t - EPOCA) / m.ms));

// Una cifra del tabellone. Quando cambia, il flip è in due tempi come sui
// tabelloni veri: la metà alta vecchia si ribalta in giù, poi la metà bassa
// nuova le cade dietro. Le metà statiche sotto (alta nuova, bassa vecchia)
// sono ciò che si vede durante il giro.
function Cifra({ ora, prima, giro }: { ora: string; prima: string; giro: number }) {
  const cambia = ora !== prima;
  return (
    <span className="sfl-c" key={cambia ? `${ora}-${giro}` : ora} aria-hidden>
      <b className="sfl-alta"><i>{ora}</i></b>
      <b className="sfl-bassa"><i>{cambia ? prima : ora}</i></b>
      {cambia && <b className="sfl-flap-su"><i>{prima}</i></b>}
      {cambia && <b className="sfl-flap-giu"><i>{ora}</i></b>}
    </span>
  );
}

function Tabellone({ m, valore, prima, giro }: { m: Metrica; valore: number; prima: number; giro: number }) {
  const ora = String(valore).padStart(m.cifre, "0").slice(-m.cifre);
  const pre = String(prima).padStart(m.cifre, "0").slice(-m.cifre);
  return (
    <div className="lp2-conta-uno">
      <div className="sfl" role="img" aria-label={`${m.label}: ${valore.toLocaleString("it-IT")}`}>
        {ora.split("").map((c, i) => (
          <Cifra key={i} ora={c} prima={pre[i]} giro={giro} />
        ))}
      </div>
      <span className="lp2-conta-eti">{m.label}</span>
    </div>
  );
}

export default function SitoContatori() {
  // Primo render = le basi (identiche sul server e sul client); al mount si
  // proietta al presente e il tabellone sfoglia fino al valore vero.
  const [valori, setValori] = useState<number[]>(METRICHE.map((m) => m.base));
  const [giro, setGiro] = useState(0);
  const prima = useRef<number[]>(METRICHE.map((m) => m.base));
  const extra = useRef<number[]>(METRICHE.map(() => 0));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let vivo = true;

    const aggiorna = (salti?: { idx: number; di: number }) => {
      if (salti) extra.current[salti.idx] += salti.di;
      const t = Date.now();
      setValori((v) => {
        prima.current = v;
        return METRICHE.map((m, i) => proietta(m, t) + extra.current[i]);
      });
      setGiro((g) => g + 1);
    };

    // L'accensione: dalla base al presente.
    aggiorna();

    const scatto = () => {
      if (!vivo) return;
      // Estrazione pesata: le immagini sfogliano spesso, gli account raramente.
      let caso = Math.random();
      let idx = 0;
      for (let i = 0; i < METRICHE.length; i++) {
        caso -= METRICHE[i].peso;
        if (caso <= 0) { idx = i; break; }
      }
      const di = 1 + Math.floor(Math.random() * METRICHE[idx].salto);
      aggiorna({ idx, di });
      timer = setTimeout(scatto, 1400 + Math.random() * 2600);
    };
    timer = setTimeout(scatto, 900 + Math.random() * 900);

    return () => { vivo = false; clearTimeout(timer); };
  }, []);

  return (
    <section className="lp2-conta" aria-label="I numeri della piattaforma">
      <p className="lp2-conta-kicker">LA PIATTAFORMA, ADESSO</p>
      {/* Una plancia sola: quattro contatori in fila dentro lo stesso vetro,
          separati da filetti — non quattro card che galleggiano. */}
      <div className="lp2-conta-quadro">
        {METRICHE.map((m, i) => (
          <Tabellone key={m.id} m={m} valore={valori[i]} prima={prima.current[i]} giro={giro} />
        ))}
      </div>
    </section>
  );
}
