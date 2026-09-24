import Link from "next/link";
import type { Casistica } from "@/lib/studio/casistiche";
import { COLLEGAMENTI, prontezza, type StatoCollegamenti } from "@/lib/studio/prontezza-conti";

// Una casistica come card, in due misure: `breve` nella home (si sceglie
// scorrendo: copertina, titolo, cosa esce, se si può partire) e `piena` in
// «Cosa vuoi fare» (in più cosa porti, i passi e cosa la rende migliore).
//
// La regola è la stessa nelle due misure: se manca un collegamento, la card
// non porta al percorso — porta a sistemarlo, e lo dice sulla copertina.
// Scoprirlo al passo due è lo stesso errore detto nel momento peggiore.
//
// La copertina è disegnata, non fotografata: un'immagine di stock direbbe
// «questo è quello che uscirà», e non è vero. Il colore dice il gruppo, il
// segno dice la casistica.

export default function CasisticaCard({ c, stato, misura }: {
  c: Casistica; stato: StatoCollegamenti; misura: "breve" | "piena";
}) {
  const p = prontezza(c.serve, c.meglio, stato);
  const primo = p.blocchi[0];
  const fermo = p.livello === "fermo";

  if (misura === "breve") {
    return (
      <Link role="listitem" href={fermo ? primo.href : c.href} className={`sth-card g-${c.gruppo} ${fermo ? "fermo" : ""}`}>
        <span className="sth-card-cop" aria-hidden="true">
          <span className="sth-card-segno">{c.icona}</span>
          <span className="sth-card-tempo">{c.tempo}</span>
        </span>
        <b className="sth-card-t">{c.titolo}</b>
        <span className="sth-card-esce">{c.esce}</span>
        <span className={`sth-card-stato ${p.livello}`}>
          {fermo ? `Manca ${COLLEGAMENTI[primo.id].nome.toLowerCase()} · collega →` : "Inizia →"}
        </span>
      </Link>
    );
  }

  return (
    <article role="listitem" className={`cvf-card sth-piena ${p.livello}`}>
      <div className="cvf-card-testa">
        <span className={`cvf-icona g-${c.gruppo}`} aria-hidden="true">{c.icona}</span>
        <span className={`cvf-stato ${p.livello}`}>
          {fermo ? `Manca: ${COLLEGAMENTI[primo.id].nome}` : "Pronto"}
        </span>
      </div>
      <h3>{c.titolo}</h3>
      <p className="cvf-quando">{c.quando}</p>
      <dl className="cvf-io">
        <div><dt>Porti</dt><dd>{c.porti}</dd></div>
        <div><dt>Esce</dt><dd>{c.esce}</dd></div>
      </dl>
      <details className="cvf-passi">
        <summary>Come funziona · {c.passi.length} passi</summary>
        <ol>{c.passi.map((s) => <li key={s}>{s}</li>)}</ol>
      </details>
      {p.avvisi.length > 0 && !fermo && (
        <p className="cvf-meglio">Meglio con: {p.avvisi.map((a) => COLLEGAMENTI[a.id].nome).join(", ")}</p>
      )}
      <div className="cvf-piede">
        <span className="cvf-meta">{c.tempo} · {c.costo}</span>
        {fermo
          ? <Link className="btn" href={primo.href}>{primo.azione} →</Link>
          : <Link className="btn primary" href={c.href}>Inizia →</Link>}
      </div>
    </article>
  );
}
