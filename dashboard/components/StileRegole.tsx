"use client";

// Le regole dello stile scelto, aperte accanto a dove si genera.
//
// Erano dati morti: `moto` ed `errori` stavano in styles.ts e non li vedeva
// nessuno. Sono la parte che fa risparmiare le clip — quali movimenti questo
// stile regge davvero, e cosa fare quando esce storto — e servono nel momento
// in cui scrivi la regia, non in una pagina di documentazione.

import { useState } from "react";
import { stileById, TRANSIZIONI_PAPER } from "@/lib/studio/styles";

const RESA: Record<string, { label: string; cls: string }> = {
  buona: { label: "regge", cls: "ok" },
  media: { label: "a volte", cls: "mid" },
  scarsa: { label: "quasi mai", cls: "ko" },
};

export default function StileRegole({ stileId }: { stileId: string | null }) {
  const [aperto, setAperto] = useState(false);
  const s = stileById(stileId);

  const haRegole = (s.moto?.length ?? 0) > 0 || (s.errori?.length ?? 0) > 0 || !!s.camera;
  if (!haRegole) return null;

  return (
    <div className="sr">
      <button className="sr-toggle" type="button" onClick={() => setAperto((a) => !a)} aria-expanded={aperto}>
        {aperto ? "▾" : "▸"} Regole di «{s.nome}»
        <span className="sr-hint">cosa regge, cosa no, e come si rimedia</span>
      </button>

      {aperto && (
        <div className="sr-corpo">
          {s.camera && (
            <div className="sr-blocco">
              <b>Dove sta la camera</b>
              <p>{s.camera}</p>
            </div>
          )}

          {s.fisicita && (
            <div className="sr-blocco">
              <b>L&apos;assicurazione contro la deriva</b>
              <p>
                Questa frase entra <b>in testa</b> a ogni prompt di questo stile. È il motivo per cui
                la quinta scena assomiglia alla prima: <code className="sr-code">{s.fisicita}</code>
              </p>
            </div>
          )}

          {(s.moto?.length ?? 0) > 0 && (
            <div className="sr-blocco">
              <b>I movimenti che regge</b>
              <p className="sr-nota">
                Chiedere un movimento «quasi mai» non è un rischio estetico: è una clip pagata e buttata.
              </p>
              <ul className="sr-moto">
                {s.moto!.map((m) => (
                  <li key={m.mossa}>
                    <span className={`sr-resa ${RESA[m.resa].cls}`}>{RESA[m.resa].label}</span>
                    <span className="sr-mossa">{m.mossa}</span>
                    <code className="sr-code">{m.come}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(s.errori?.length ?? 0) > 0 && (
            <div className="sr-blocco">
              <b>Quando esce storto</b>
              <ul className="sr-err">
                {s.errori!.map((e) => (
                  <li key={e.sintomo}>
                    <span className="sr-sint">{e.sintomo}</span>
                    <span className="sr-rim">{e.rimedio}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {s.famiglia === "paper" && (
            <div className="sr-blocco">
              <b>Le transizioni della carta</b>
              <p className="sr-nota">
                Il vantaggio di questa famiglia: il cambio di scena lo porta il materiale, non un taglio
                secco. Da usare dove la storia cambia ambiente — incollala nella regia della scena.
              </p>
              <ul className="sr-moto">
                {TRANSIZIONI_PAPER.map((t) => (
                  <li key={t.nome}>
                    <span className="sr-mossa">{t.nome}</span>
                    <code className="sr-code">{t.prompt}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
