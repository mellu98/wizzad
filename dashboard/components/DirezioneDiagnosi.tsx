"use client";

// La diagnosi della Direzione: cosa manca perché l'ad sia coerente, e un
// gesto per riempirlo.
//
// Il motore allega già volto, set, guardaroba e luogo a ogni generazione. Il
// problema misurato sui progetti veri è che quei campi restano VUOTI: su
// un'intervista da 28 scene solo 2 avevano il volto assegnato, e le altre 26
// avrebbero preso l'avatar del progetto — la faccia dell'ospite anche nelle
// domande. Nessun errore, nessun avviso: solo un'ad da rifare.
//
// Qui si vede il buco prima di pagarlo, e si chiude con un clic. Il
// completamento non sovrascrive mai una scelta fatta: riempie solo i vuoti,
// e dice riga per riga cosa ha messo — controllo e automatismo insieme.

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import type { BloccanteAzione } from "@/lib/studio/completa-direzione";
import { leggiJson } from "@/lib/leggi-json";

type Diagnosi = {
  totale: number; senzaVolto: number; senzaLuogo: number; senzaMani: number;
  senzaVoce: number; senzaFrame: number; dueVoci: boolean;
  patch: { id: number; campi: Record<string, unknown>; perche: string[] }[];
  bloccanti: string[];
  /** stessi indici di `bloccanti`: vedi lib/studio/completa-direzione.ts */
  bloccantiAzioni?: (BloccanteAzione | null)[];
};

export default function DirezioneDiagnosi({ progettoId, onFatto, onNavigaBloccante }: {
  progettoId: number;
  onFatto?: () => void;
  /**
   * TODO(StudioBoard.tsx — non toccato da questo lavoro): oggi nessuno passa
   * questa prop, quindi il click su un bloccante ricade sul fallback DOM qui
   * sotto (cerca `id="dir-<azione>"` e ci scorre sopra) — che è un no-op
   * finché quegli id non esistono. Per farlo funzionare davvero, StudioBoard
   * dovrebbe passare qui una funzione che: per "avatar" apre/mette a fuoco la
   * tendina avatar di `StudioModelli` (o le dà `id="dir-avatar"`, visto che
   * vive nella STESSA tab "direzione"); per "luogo" scorre al select
   * `Ambiente della serie…` (già nella tab "direzione", riga ~1041 — basta
   * dargli `id="dir-luogo"`); per "set" chiama `setTab("riferimento")`,
   * perché `StudioSet` vive in un'ALTRA tab e non è nemmeno montato quando
   * si è su "direzione" — nessuno scrollIntoView può raggiungerlo, serve il
   * cambio di tab.
   */
  onNavigaBloccante?: (azione: BloccanteAzione) => void;
}) {
  const t = useT();
  const [d, setD] = useState<Diagnosi | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const carica = useCallback(async () => {
    const j = await fetch(`/api/studio/direzione?progetto=${progettoId}`).then(leggiJson).catch(() => null);
    if (j?.ok) setD(j as Diagnosi);
  }, [progettoId]);
  useEffect(() => { void carica(); }, [carica]);

  async function completa() {
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/direzione", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "completa", progetto_id: progettoId }),
      }).then(leggiJson);
      setMsg(j.ok
        ? `${j.scritte} ${t("scene completate")}${j.resta ? ` · ${j.resta} ${t("restano da decidere a mano")}` : ""}.`
        : (j.error ?? t("Non completato")));
      await carica();
      onFatto?.();
    } finally { setBusy(false); }
  }

  // Il gesto che risolve un bloccante: se chi monta il componente ha dato un
  // callback, usa quello (è l'unico modo per "set", che vive in un'altra tab
  // e nessuno scrollIntoView può raggiungere). Senza, il ripiego cerca un
  // elemento con un id concordato nella STESSA tab — vedi il TODO sulla prop.
  const vaiA = useCallback((azione: BloccanteAzione) => {
    if (onNavigaBloccante) { onNavigaBloccante(azione); return; }
    const el = document.getElementById(`dir-${azione}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.focus({ preventScroll: true });
  }, [onNavigaBloccante]);

  if (!d || d.totale === 0) return null;
  const buchi = d.senzaVolto + d.senzaLuogo + d.senzaMani;
  const pronte = d.patch.length === 0;

  return (
    <div className={`dgn ${pronte ? "ok" : ""}`}>
      <div className="dgn-riga">
        <b>{pronte ? `✓ ${t("Direzione completa")}` : t("Cosa manca per la coerenza")}</b>
        <span className="dgn-conta">
          {d.totale} {t("scene")}
          {d.dueVoci && ` · ${t("dialogo a due voci")}`}
        </span>
        {!pronte && (
          <button className="sb-all" type="button" disabled={busy} onClick={completa}>
            {busy ? t("Completo…") : `✦ ${t("Completa")} (${d.patch.length})`}
          </button>
        )}
      </div>

      {!pronte && (
        <div className="dgn-buchi">
          {d.senzaVolto > 0 && (
            <span title={t("Una scena senza volto prende l'avatar del progetto: in un'intervista significa la faccia dell'ospite anche nelle domande")}>
              <b>{d.senzaVolto}</b> {t("senza volto")}
            </span>
          )}
          {d.senzaLuogo > 0 && (
            <span title={t("Senza luogo ogni scena inventa la sua stanza: è lo stacco che si vede in montaggio")}>
              <b>{d.senzaLuogo}</b> {t("senza luogo")}
            </span>
          )}
          {d.senzaMani > 0 && (
            <span title={t("Senza dichiarare le mani il modello ci mette un oggetto a caso, spesso un prodotto che non è il nostro")}>
              <b>{d.senzaMani}</b> {t("senza mani")}
            </span>
          )}
          {d.senzaVoce > 0 && (
            <span title={t("La voce segue il volto: senza, parlano tutti con quella del progetto")}>
              <b>{d.senzaVoce}</b> {t("senza voce")}
            </span>
          )}
          {buchi === 0 && <span>{t("solo dettagli")}</span>}
        </div>
      )}

      {/* Quello che il completamento NON può decidere da solo: si dice, non
          si indovina. Un automatismo che sceglie al posto tuo su queste è il
          modo di ritrovarsi un'ad che non è la tua.
          Quando il bloccante ha una destinazione dichiarata (avatar, luogo o
          set), diventa un gesto invece di solo testo — prima era una frase
          senza nessun modo di agire su di essa. */}
      {d.bloccanti.map((b, i) => {
        const azione = d.bloccantiAzioni?.[i] ?? null;
        if (!azione) return <p className="dgn-blocca" key={i}>⚠ {b}</p>;
        return (
          <button key={i} type="button" className="dgn-blocca" onClick={() => vaiA(azione)}
            title={t("Vai al controllo che lo risolve")}
            style={{ background: "none", border: "none", padding: 0, display: "block", width: "100%", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer" }}>
            ⚠ {b} <span aria-hidden style={{ textDecoration: "underline" }}>{t("Vai")} →</span>
          </button>
        );
      })}
      {msg && <p className="dgn-msg">{msg}</p>}
    </div>
  );
}
