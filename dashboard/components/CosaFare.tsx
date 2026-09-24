import Link from "next/link";
import { CASISTICHE, DI_SUPPORTO } from "@/lib/studio/casistiche";
import { COLLEGAMENTI, prontezza, type Collegamento, type StatoCollegamenti } from "@/lib/studio/prontezza-conti";

// «Cosa vuoi fare?» — l'ingresso dello Studio per esito, non per funzione.
//
// Componente server, senza JavaScript: è una pagina di scelta, e una scelta
// non deve aspettare che si carichi un bundle. Ogni card risponde alle
// domande che una persona si fa davanti a un'ad da fare — cosa mi serve,
// cosa ottengo, quanto ci vuole — e dice PRIMA del clic se si può partire.
// Se manca qualcosa, il bottone non porta al percorso: porta a sistemarlo.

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

      <ol className="cvf-griglia">
        {CASISTICHE.map((c) => {
          const p = prontezza(c.serve, c.meglio, stato);
          const primo = p.blocchi[0];
          return (
            <li key={c.id} className={`cvf-card ${p.livello}`}>
              <div className="cvf-card-testa">
                <span className="cvf-icona" aria-hidden="true">{c.icona}</span>
                <span className={`cvf-stato ${p.livello}`}>
                  {p.livello === "fermo" ? `Manca: ${COLLEGAMENTI[primo.id].nome}` : "Pronto"}
                </span>
              </div>
              <h2>{c.titolo}</h2>
              <p className="cvf-quando">{c.quando}</p>
              <dl className="cvf-io">
                <div><dt>Porti</dt><dd>{c.porti}</dd></div>
                <div><dt>Esce</dt><dd>{c.esce}</dd></div>
              </dl>
              <details className="cvf-passi">
                <summary>Come funziona · {c.passi.length} passi</summary>
                <ol>{c.passi.map((s) => <li key={s}>{s}</li>)}</ol>
              </details>
              {p.avvisi.length > 0 && p.livello !== "fermo" && (
                <p className="cvf-meglio">Meglio con: {p.avvisi.map((a) => COLLEGAMENTI[a.id].nome).join(", ")}</p>
              )}
              <div className="cvf-piede">
                <span className="cvf-meta">{c.tempo} · {c.costo}</span>
                {p.livello === "fermo"
                  ? <Link className="btn" href={primo.href}>{primo.azione} →</Link>
                  : <Link className="btn primary" href={c.href}>Inizia →</Link>}
              </div>
            </li>
          );
        })}
      </ol>

      <section className="cvf-supporto">
        <h2>Ti serve anche</h2>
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
