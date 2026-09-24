import Link from "next/link";
import { STRUMENTI, hrefStrumento } from "@/lib/studio/strumenti";
import { COLLEGAMENTI, prontezza, type StatoCollegamenti } from "@/lib/studio/prontezza-conti";

// L'indice degli strumenti singoli: una funzione per card, con la stessa
// grammatica di «Cosa vuoi fare» — cosa porti, cosa esce, cosa costa, se si
// può usare adesso. Server component: niente da caricare per scegliere.
export default function StrumentiIndice({ stato, progetti }: {
  stato: StatoCollegamenti;
  progetti: { id: number; name: string }[];
}) {
  return (
    <div className="cvf">
      <header className="cvf-testa">
        <h1>Strumenti</h1>
        <p>Una funzione alla volta, senza aprire un progetto. Il risultato resta in libreria.</p>
      </header>

      <ul className="cvf-griglia stretta">
        {STRUMENTI.map((s) => {
          const p = prontezza(s.serve, s.meglio, stato);
          const primo = p.blocchi[0];
          return (
            <li key={s.id} className={`cvf-card ${p.livello}`}>
              <div className="cvf-card-testa">
                <span className="cvf-icona" aria-hidden="true">{s.icona}</span>
                <span className={`cvf-stato ${p.livello}`}>
                  {p.livello === "fermo" ? `Manca: ${COLLEGAMENTI[primo.id].nome}` : "Pronto"}
                </span>
              </div>
              <h2>{s.titolo}</h2>
              <dl className="cvf-io">
                <div><dt>Porti</dt><dd>{s.porti}</dd></div>
                <div><dt>Esce</dt><dd>{s.esce}</dd></div>
              </dl>
              <div className="cvf-piede">
                <span className="cvf-meta">{s.costo}</span>
                {p.livello === "fermo"
                  ? <Link className="btn" href={primo.href}>{primo.azione} →</Link>
                  : <Link className="btn primary" href={hrefStrumento(s.id)}>Apri →</Link>}
              </div>
            </li>
          );
        })}
      </ul>

      <section className="cvf-supporto">
        <h2>Le funzioni che lavorano dentro un&apos;ad</h2>
        <p className="cvf-nota">Queste usano il materiale di un progetto, e si aprono da lì.</p>
        <div>
          <span className="cvf-porta"><b>Crea variante</b><span>Nuova apertura o nuovo pubblico, tenendo le clip pagate. Nella barra del progetto.</span></span>
          <span className="cvf-porta"><b>Anima un&apos;immagine</b><span>Un frame diventa una clip. Dalla Libreria, su ogni immagine.</span></span>
          <span className="cvf-porta"><b>Pulisci un&apos;immagine</b><span>Via sottotitoli, via personaggio, o su greenscreen. Dalla Libreria.</span></span>
        </div>
        {progetti.length > 0 && (
          <div className="cvf-recenti">
            <span>Apri un&apos;ad:</span>
            {progetti.slice(0, 8).map((p) => <Link key={p.id} className="btn ghost" href={`/studio/${p.id}`}>{p.name}</Link>)}
          </div>
        )}
      </section>
    </div>
  );
}
