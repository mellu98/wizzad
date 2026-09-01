"use client";

import { useState } from "react";

// Le prove generate: si vedono nascere, e da ognuna si agisce.
//
// Prima la galleria era una fila di miniature che cambiavano il look scelto
// al clic, e basta. Due cose mancavano, e tutte e due le si scopriva
// aspettando:
//
//   1. **mentre si genera non si vedeva niente.** Il bottone diceva «genero…»
//      ma la galleria restava com'era, e per un minuto sembrava che non
//      succedesse nulla. Ora compare SUBITO il riquadro che pulsa, nel posto
//      in cui la prova arriverà;
//   2. **una prova finita era solo selezionabile.** Se era quasi giusta non
//      c'era modo di dire «così, ma con la giacca», né di chiederne un'altra
//      uguale, né di toglierla di mezzo. Ora un clic apre le quattro cose che
//      si fanno davvero con una prova: usala, correggila, un'altra copia,
//      toglila.
//
// «Togli» la toglie da QUESTA ad, non dalla libreria: è un'immagine pagata,
// e cancellarla è un gesto della libreria, non del percorso guidato.

export default function ProveGenerate({
  prove, scelta, generando, costo, onScegli, onModifica, onAncora, onTogli, etichetta,
}: {
  prove: string[];
  scelta: string | null;
  /** Vero mentre una prova nuova sta arrivando: mostra il riquadro che pulsa. */
  generando: boolean;
  /** Quanto costa una prova in più, per dirlo sul bottone che la chiede. */
  costo?: string;
  onScegli: (url: string) => void;
  /** Rigenera con una correzione scritta, partendo da questa prova. */
  onModifica: (url: string, correzione: string) => void;
  /** Un'altra prova con le stesse impostazioni. */
  onAncora: () => void;
  onTogli: (url: string) => void;
  /** Cosa sono queste prove: «look», «set», «posa». Va nei testi del menu. */
  etichetta?: string;
}) {
  const [aperta, setAperta] = useState<string | null>(null);
  const [correzione, setCorrezione] = useState("");
  const cosa = etichetta ?? "prova";

  if (!generando && prove.length === 0) return null;

  return (
    <div className="pgd-prove-w">
      <div className="pgd-prove">
        {generando && (
          <div className="pgd-prova pgd-prova-gen" aria-busy="true" title="sta arrivando">
            <span className="pgd-prova-q" />
          </div>
        )}
        {prove.map((u) => {
          const on = scelta === u;
          return (
            <button key={u} type="button" className={`pgd-prova ${on ? "on" : ""} ${aperta === u ? "aperta" : ""}`}
              onClick={() => { setAperta(aperta === u ? null : u); setCorrezione(""); }}
              title={on ? `È il ${cosa} scelto` : `Apri le azioni su questo ${cosa}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="" />
              {on && <i className="pgd-prova-ok">✓</i>}
            </button>
          );
        })}
      </div>

      {aperta && prove.includes(aperta) && (
        <div className="pgd-prova-menu">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={aperta} alt="" />
          <div className="pgd-prova-az">
            <button className="sb-all" type="button" disabled={scelta === aperta}
              onClick={() => { onScegli(aperta); setAperta(null); }}>
              {scelta === aperta ? `✓ È il ${cosa} scelto` : `Usa questo ${cosa}`}
            </button>

            <label className="pgd-prova-mod">
              <span>Cosa cambio in questa versione</span>
              <input value={correzione} onChange={(e) => setCorrezione(e.target.value)}
                placeholder="es. «con la giacca blu», «più luce», «senza occhiali»" disabled={generando} />
            </label>
            <button className="tk-btn" type="button" disabled={generando || !correzione.trim()}
              onClick={() => { onModifica(aperta, correzione.trim()); setAperta(null); setCorrezione(""); }}>
              ✦ Rigenera così{costo && <i className="pgd-prezzo">{costo}</i>}
            </button>

            <button className="tk-btn" type="button" disabled={generando} onClick={() => { onAncora(); setAperta(null); }}>
              ＋ Un&apos;altra copia{costo && <i className="pgd-prezzo">{costo}</i>}
            </button>

            <button className="pgd-link pgd-prova-via" type="button"
              onClick={() => { onTogli(aperta); setAperta(null); }}
              title="La toglie da questa ad. Resta nella libreria: è già stata pagata.">
              Togli da questa ad
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
