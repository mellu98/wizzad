"use client";

// Le regole dello stile scelto, aperte accanto a dove si genera.
//
// Erano dati morti: `moto` ed `errori` stavano in styles.ts e non li vedeva
// nessuno. Sono la parte che fa risparmiare le clip — quali movimenti questo
// stile regge davvero, e cosa fare quando esce storto — e servono nel momento
// in cui scrivi la regia, non in una pagina di documentazione.

import { useState } from "react";
import { stileById, TRANSIZIONI_PAPER, TRANSIZIONI_CLAY } from "@/lib/studio/styles";
import { useT } from "@/components/LinguaProvider";

const RESA: Record<string, { label: string; cls: string }> = {
  buona: { label: "regge", cls: "ok" },
  media: { label: "a volte", cls: "mid" },
  scarsa: { label: "quasi mai", cls: "ko" },
};

export default function StileRegole({ stileId }: { stileId: string | null }) {
  const tr = useT();
  const [aperto, setAperto] = useState(false);
  const s = stileById(stileId);

  const haRegole = (s.moto?.length ?? 0) > 0 || (s.errori?.length ?? 0) > 0 || !!s.camera;
  if (!haRegole) return null;

  return (
    <div className="sr">
      <button className="sr-toggle" type="button" onClick={() => setAperto((a) => !a)} aria-expanded={aperto}>
        {aperto ? "▾" : "▸"} {tr("Regole di")} «{s.nome}»
        <span className="sr-hint">{tr("cosa regge, cosa no, e come si rimedia")}</span>
      </button>

      {aperto && (
        <div className="sr-corpo">
          {s.camera && (
            <div className="sr-blocco">
              <b>{tr("Dove sta la camera")}</b>
              <p>{s.camera}</p>
            </div>
          )}

          {s.fisicita && (
            <div className="sr-blocco">
              <b>{tr("L’assicurazione contro la deriva")}</b>
              <p>
                {tr("Questa frase entra in testa a ogni prompt di questo stile. È il motivo per cui la quinta scena assomiglia alla prima:")} <code className="sr-code">{s.fisicita}</code>
              </p>
            </div>
          )}

          {(s.moto?.length ?? 0) > 0 && (
            <div className="sr-blocco">
              <b>{tr("I movimenti che regge")}</b>
              <p className="sr-nota">
                {tr("Chiedere un movimento «quasi mai» non è un rischio estetico: è una clip pagata e buttata.")}
              </p>
              <ul className="sr-moto">
                {s.moto!.map((m) => (
                  <li key={m.mossa}>
                    <span className={`sr-resa ${RESA[m.resa].cls}`}>{tr(RESA[m.resa].label)}</span>
                    <span className="sr-mossa">{m.mossa}</span>
                    <code className="sr-code">{m.come}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(s.errori?.length ?? 0) > 0 && (
            <div className="sr-blocco">
              <b>{tr("Quando esce storto")}</b>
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

          {(s.famiglia === "paper" || s.famiglia === "clay") && (() => {
            const transizioni = s.famiglia === "paper" ? TRANSIZIONI_PAPER : TRANSIZIONI_CLAY;
            const nota = s.famiglia === "paper"
              ? "Il cambio di scena lo porta il materiale, non un taglio secco. Da usare dove la storia cambia ambiente — incollala nella regia della scena."
              : "La plastilina è l'unico materiale dove la metamorfosi continua sembra nativa. Regola della coppia: UN oggetto àncora in entrambi i frame (di solito il prodotto), stesse reference, e il ponte è UNA azione fisica.";
            return (
              <div className="sr-blocco">
                <b>{tr("Le transizioni della famiglia")}</b>
                <p className="sr-nota">{tr(nota)}</p>
                <ul className="sr-moto">
                  {transizioni.map((t) => (
                    <li key={t.nome}>
                      <span className="sr-mossa">{t.nome}</span>
                      <code className="sr-code">{t.prompt}</code>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

        </div>
      )}
    </div>
  );
}
