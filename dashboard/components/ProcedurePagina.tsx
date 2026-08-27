"use client";

// Una procedura: si legge, e se puoi si scrive.
//
// Due modi nella stessa pagina e non due schermate, perché correggere una
// procedura mentre la si legge è il momento in cui si correggono davvero:
// se bisogna aprire un editor da un'altra parte, la correzione non si fa e
// la procedura resta sbagliata.
//
// «Segnata come letta» è un'azione della PERSONA, non un contatore di visite.
// Marcarla da sola all'apertura direbbe che chiunque ha aperto un link ha
// letto — che è esattamente il numero che non serve a nessuno.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { blocchi, indiceInterno, minutiDiLettura, senzaTitoloDoppio } from "@/lib/kb-conti";
import ProcedureTesto from "@/components/ProcedureTesto";

type P = {
  id: number; titolo: string; corpo: string; pubblicata: boolean; aggiornato_il: string;
};

export default function ProcedurePagina({ spazio, pagina, puoScrivere, giaLetta }: {
  spazio: string; pagina: P; puoScrivere: boolean; giaLetta: boolean;
}) {
  const router = useRouter();
  const [modifica, setModifica] = useState(false);
  const [titolo, setTitolo] = useState(pagina.titolo);
  const [corpo, setCorpo] = useState(pagina.corpo);
  const [pubblicata, setPubblicata] = useState(pagina.pubblicata);
  const [letta, setLetta] = useState(giaLetta);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [anteprima, setAnteprima] = useState(false);

  const sporco = titolo !== pagina.titolo || corpo !== pagina.corpo || pubblicata !== pagina.pubblicata;
  const bl = useMemo(
    // Il titolo del documento è già in cima alla pagina: l'export di Notion
    // lo ripete come primo H1, e leggerlo due volte fa sembrare rotta una
    // pagina che non lo è.
    () => senzaTitoloDoppio(blocchi(modifica && anteprima ? corpo : pagina.corpo), pagina.titolo),
    [modifica, anteprima, corpo, pagina.corpo, pagina.titolo],
  );
  const indice = useMemo(() => indiceInterno(bl), [bl]);

  async function post(payload: Record<string, unknown>) {
    setBusy(true); setErrore(null);
    try {
      const r = await fetch("/api/kb", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spazio, pagina_id: pagina.id, ...payload }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Non riuscito"); return false; }
      return true;
    } catch (e) { setErrore((e as Error).message); return false; }
    finally { setBusy(false); }
  }

  async function salva() {
    if (await post({ azione: "pagina_salva", titolo, corpo, pubblicata })) {
      setModifica(false); setAnteprima(false); router.refresh();
    }
  }

  async function elimina() {
    if (!confirm(`Eliminare «${pagina.titolo}»? Le sottopagine se ne vanno con lei.`)) return;
    if (await post({ azione: "pagina_elimina" })) {
      router.push(`/procedure/${spazio}`); router.refresh();
    }
  }

  async function segna() {
    setLetta(true);
    await post({ azione: "letta" });
    router.refresh();
  }

  if (modifica) {
    return (
      <div className="kb-edit">
        <input className="kb-edit-titolo" value={titolo} onChange={(e) => setTitolo(e.target.value)} />

        <div className="kb-edit-barra">
          <button className={`kb-tab ${!anteprima ? "on" : ""}`} type="button" onClick={() => setAnteprima(false)}>scrivi</button>
          <button className={`kb-tab ${anteprima ? "on" : ""}`} type="button" onClick={() => setAnteprima(true)}>anteprima</button>
          <label className="kb-pub">
            <input type="checkbox" checked={pubblicata} onChange={(e) => setPubblicata(e.target.checked)} />
            pubblicata
          </label>
          <span className="kb-edit-aiuto"># titolo · **grassetto** · - elenco · - [ ] spunta · &gt; nota</span>
        </div>

        {anteprima
          ? <ProcedureTesto blocchi={bl} />
          : <textarea className="kb-edit-corpo" value={corpo} onChange={(e) => setCorpo(e.target.value)}
                       placeholder="Scrivi la procedura come la spiegheresti a voce a chi entra domani." />}

        {errore && <div className="mk-errore">{errore}</div>}

        <div className="kb-edit-azioni">
          <button className="tk-btn" type="button" onClick={salva} disabled={busy || !sporco}>
            {busy ? "salvo…" : sporco ? "salva" : "salvato"}
          </button>
          <button className="kb-link" type="button" onClick={() => {
            setTitolo(pagina.titolo); setCorpo(pagina.corpo); setPubblicata(pagina.pubblicata);
            setModifica(false); setAnteprima(false);
          }}>annulla</button>
          <button className="kb-link rosso" type="button" onClick={elimina} disabled={busy}>elimina</button>
        </div>
      </div>
    );
  }

  return (
    <article>
      <div className="kb-p-testa">
        <h1 className="tc-title">{pagina.titolo}</h1>
        <span className="kb-p-meta">
          {minutiDiLettura(pagina.corpo)} min di lettura
          {!pagina.pubblicata && <> · <b className="kb-bozza">bozza</b></>}
        </span>
        {puoScrivere && (
          <button className="kb-link" type="button" onClick={() => setModifica(true)}>modifica</button>
        )}
      </div>

      {/* L'indice della pagina. Una procedura è quindici minuti di lettura, e
          chi la apre dieci minuti prima di una call non la legge: cerca la
          sezione che gli serve. Sotto le quattro sezioni non serve — è più
          lungo l'indice del documento. */}
      {indice.length >= 4 && (
        <nav className="kb-toc">
          <span className="kb-toc-t">in questa pagina</span>
          <ol>
            {indice.filter((v) => v.livello <= 2).map((v) => (
              <li key={v.ancora}><a href={`#${v.ancora}`}>{v.testo}</a></li>
            ))}
          </ol>
        </nav>
      )}

      {pagina.corpo.trim()
        ? <ProcedureTesto blocchi={bl} />
        : <p className="kb-vuoto">Questa pagina è ancora vuota.</p>}

      {errore && <div className="mk-errore">{errore}</div>}

      <div className="kb-letta">
        {letta
          ? <span className="kb-fatto">✓ l&apos;hai letta</span>
          : <button className="tk-btn" type="button" onClick={segna} disabled={busy}>l&apos;ho letta</button>}
      </div>
    </article>
  );
}
