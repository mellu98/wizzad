import type { ReactNode } from "react";

/**
 * La testata di una pagina: il titolo, e basta.
 *
 * Prima ogni pagina si apriva con un riquadro alto — occhiello, titolo e un
 * paragrafo che spiegava la funzione. Quella spiegazione serve UNA VOLTA, la
 * prima; dalla seconda in poi è un blocco da scavalcare ogni volta che entri,
 * su ogni pagina. Lo spazio sopra la piega è quello che costa di più.
 *
 * Quindi la spiegazione non sparisce, si sposta: sta dietro il «?» accanto al
 * titolo e compare quando la cerchi. Chi entra per la prima volta la trova
 * esattamente dove la cercherebbe; chi ci lavora tutti i giorni non la vede.
 *
 * Niente JavaScript: apre in hover, in focus da tastiera e al tocco, perché è
 * un <button> vero. Un pannello d'aiuto che non si apre col tab è un pannello
 * che metà delle persone non apre.
 */
export default function Testata({ titolo, aiuto }: { titolo: ReactNode; aiuto?: ReactNode }) {
  return (
    <div className="pgt">
      <h1 className="pgt-titolo">{titolo}</h1>
      {aiuto ? (
        <span className="pgt-aiuto">
          <button type="button" className="pgt-q" aria-label="Come funziona">?</button>
          <span role="tooltip" className="pgt-bolla">{aiuto}</span>
        </span>
      ) : null}
    </div>
  );
}
