import Link from "next/link";
import { GRUPPI, DI_SUPPORTO, delGruppo } from "@/lib/studio/casistiche";
import { COLLEGAMENTI, type Collegamento, type StatoCollegamenti } from "@/lib/studio/prontezza-conti";
import CasisticaCard from "@/components/CasisticaCard";
import Scorrimento from "@/components/Scorrimento";

// «Cosa vuoi fare?» — l'ingresso dello Studio per esito, non per funzione.
//
// Le casistiche stanno in quattro righe, una per gruppo: si legge «da cosa
// parto?» prima di «che formato?». Tredici card in una griglia sono un
// catalogo da scorrere dall'alto in basso; quattro righe da tre-quattro card
// sono quattro domande, e si risponde alla prima che somiglia alla tua.
//
// Ogni card dice PRIMA del clic se si può partire: se manca qualcosa, il
// bottone non porta al percorso, porta a sistemarlo.

const ORDINE_BARRA: Collegamento[] = ["kie", "claude", "elevenlabs", "avatar", "heygen"];

export default function CosaFare({ stato }: { stato: StatoCollegamenti }) {
  const collegati = ORDINE_BARRA.filter((c) => stato[c]).length;

  return (
    <div className="cvf">
      <header className="cvf-testa">
        <h1>Cosa vuoi fare?</h1>
        <p>Scegli il risultato. Il percorso, cosa ti serve e cosa costa li vedi prima di premere.</p>
      </header>

      <section className="cvf-barra" aria-label="Collegamenti">
        <span className="cvf-barra-conto">{collegati} di {ORDINE_BARRA.length} pronti</span>
        <ul>
          {ORDINE_BARRA.map((c) => (
            <li key={c} className={stato[c] ? "si" : "no"}>
              <span className="cvf-punto" aria-hidden="true" />
              {COLLEGAMENTI[c].nome}
              {!stato[c] && <Link href={COLLEGAMENTI[c].href}>collega</Link>}
            </li>
          ))}
        </ul>
      </section>

      {GRUPPI.map((g) => (
        <Scorrimento key={g.id} titolo={g.titolo} nota={g.nota} etichetta={g.titolo}>
          {delGruppo(g.id).map((c) => <CasisticaCard key={c.id} c={c} stato={stato} misura="piena" />)}
        </Scorrimento>
      ))}

      <section className="cvf-supporto">
        <h2 className="sth-h">Ti serve anche</h2>
        <div>
          {DI_SUPPORTO.map((d) => (
            <Link key={d.href} href={d.href} className="cvf-porta">
              <b>{d.titolo}</b><span>{d.nota}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
