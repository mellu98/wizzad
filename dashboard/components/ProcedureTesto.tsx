// Il testo di una procedura, disegnato.
//
// Riceve blocchi TIPIZZATI da `blocchi()` e li traduce in elementi React.
// Nessun `dangerouslySetInnerHTML`: il testo lo scrivono altre persone, e
// quello che il parser non prevede non arriva in pagina invece di arrivarci
// come HTML di qualcun altro.

import { ancore, type Blocco, type Inline } from "@/lib/kb-conti";

function Pezzi({ p }: { p: Inline[] }) {
  return (
    <>
      {p.map((x, i) => {
        if (x.t === "forte") return <b key={i}>{x.v}</b>;
        if (x.t === "codice") return <code key={i}>{x.v}</code>;
        if (x.t === "link") return (
          <a key={i} href={x.href} target={x.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{x.v}</a>
        );
        return <span key={i}>{x.v}</span>;
      })}
    </>
  );
}

export default function ProcedureTesto({ blocchi: bl }: { blocchi: Blocco[] }) {
  // Le ancore si calcolano con la stessa regola dell'indice: due render
  // devono produrre gli stessi link, o un indirizzo copiato non porta più
  // da nessuna parte.
  const anc = ancore(bl);
  return (
    <div className="kb-testo">
      {bl.map((b, i) => {
        switch (b.b) {
          case "titolo": {
            const H = (["h2", "h3", "h4"] as const)[b.livello - 1];
            return <H key={i} id={anc[i] || undefined}><Pezzi p={b.testo} /></H>;
          }
          case "para":
            return <p key={i}><Pezzi p={b.testo} /></p>;
          case "elenco":
            return b.ordinato
              ? <ol key={i}>{b.voci.map((v, j) => <li key={j}><Pezzi p={v} /></li>)}</ol>
              : <ul key={i}>{b.voci.map((v, j) => <li key={j}><Pezzi p={v} /></li>)}</ul>;
          case "spunta":
            return (
              <ul className="kb-spunte" key={i}>
                {b.voci.map((v, j) => (
                  <li key={j} className={v.fatta ? "fatta" : ""}>
                    <span className="kb-box">{v.fatta ? "✓" : ""}</span>
                    <Pezzi p={v.testo} />
                  </li>
                ))}
              </ul>
            );
          case "citazione":
            return <blockquote key={i}><Pezzi p={b.testo} /></blockquote>;
          case "codice":
            return <pre key={i}><code>{b.testo}</code></pre>;
          case "tabella":
            // La tabella scorre dentro il suo contenitore: una procedura con
            // sei colonne non deve far scorrere la pagina di lato.
            return (
              <div className="kb-tab" key={i}>
                <table>
                  <thead>
                    <tr>{b.intestazioni.map((c, j) => <th key={j}><Pezzi p={c} /></th>)}</tr>
                  </thead>
                  <tbody>
                    {b.righe.map((r, j) => (
                      <tr key={j}>{r.map((c, k) => <td key={k}><Pezzi p={c} /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "riga":
            return <hr key={i} />;
        }
      })}
    </div>
  );
}
