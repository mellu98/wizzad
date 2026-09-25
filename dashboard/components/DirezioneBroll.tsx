"use client";

// I b-roll di quest'ad: quanti, dove, e se hanno senso.
//
// La regola che vale la pena ricordare: un inserto serve dove c'è qualcosa da
// FAR VEDERE — un oggetto, un numero, un gesto, un prima/dopo. Dove la battuta
// è un'opinione o una domanda, l'inserto toglie la faccia di chi parla, che in
// un'ad è la cosa che vende. Meglio nessun b-roll che un b-roll ovunque, e per
// questo l'AI ne propone POCHI e dice perché ha scartato gli altri.
//
// Nascono come scene figlie della battuta che illustrano: restano attaccate a
// lei nello Storyboard, non entrano nel conto del copione, e si buttano senza
// toccare il parlato. In montaggio possono andare sopra la voce, in mezzo
// schermo, o non andare affatto — sono clip separate, non la continuazione
// della clip che le precede.

import { useCallback, useEffect, useState } from "react";
import { STILI_BROLL } from "@/lib/studio/stili-broll";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

export default function DirezioneBroll({ progettoId, onAggiorna }: {
  progettoId: number; onAggiorna?: () => void;
}) {
  const t = useT();
  const [quanti, setQuanti] = useState(4);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Lo stile degli inserti, separato da quello di chi parla: è la scelta che
  // rende usabile un'ad divulgativa — il presentatore in clay e l'anatomia in
  // 3D. Una sezione anatomica in plastilina non dimostra niente.
  const [stile, setStile] = useState("");

  const carica = useCallback(async () => {
    const j = await fetch(`/api/studio/cast?progetto=${progettoId}`).then(leggiJson).catch(() => null);
    if (j?.ok) setStile(j.stileBroll ?? "");
  }, [progettoId]);
  useEffect(() => { void carica(); }, [carica]);

  async function salvaStile(id: string) {
    setStile(id); setBusy(true);
    try {
      await fetch("/api/studio/cast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "stile_broll", progetto_id: progettoId, stile: id }),
      });
      onAggiorna?.();
    } finally { setBusy(false); }
  }

  async function proponi() {
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/broll", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "proponi", progetto_id: progettoId, quanti }),
      }).then(leggiJson);
      setMsg(j.ok
        ? j.creati > 0
          ? `${j.creati} ${t("inserti aggiunti sotto le loro battute, nello Storyboard.")}${j.libreria ? ` ${j.libreria}` : ""}${j.nota ? ` ${j.nota}` : ""}`
          : (j.nota ?? t("Nessun inserto: in quest'ad il parlato regge da solo."))
        : (j.error ?? t("Non riuscito")));
      onAggiorna?.();
    } finally { setBusy(false); }
  }

  // Gli inserti già nell'ad e ancora senza clip, cercati nel girato che hai:
  // quello che c'è non si ripaga.
  async function dallaLibreria() {
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/broll", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "libreria", progetto_id: progettoId }),
      }).then(leggiJson);
      setMsg(j.ok ? String(j.libreria ?? "") : (j.error ?? t("Non riuscito")));
      onAggiorna?.();
    } finally { setBusy(false); }
  }

  return (
    <div className="cst">
      <div className="cst-testa">
        <b>{t("B-roll aggiuntivi")}</b>
        <span>{t("clip separate, mute, appese alla battuta che illustrano — in montaggio vanno sopra il parlato o in mezzo schermo")}</span>
      </div>
      <label className="cst-campo">
        <span>{t("Mondo visivo degli inserti")}</span>
        <select value={stile} disabled={busy} onChange={(e) => salvaStile(e.target.value)}>
          <option value="">{t("— come il resto dell'ad")}</option>
          {STILI_BROLL.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      </label>
      {stile && <p className="cst-nota">{STILI_BROLL.find((x) => x.id === stile)?.quando}</p>}

      <div className="pgd-azioni">
        <div className="apf-quante">
          <button type="button" onClick={() => setQuanti((q) => Math.max(1, q - 1))}>−</button>
          <span>{t("al massimo")} {quanti}</span>
          <button type="button" onClick={() => setQuanti((q) => Math.min(10, q + 1))}>＋</button>
        </div>
        <button className="tk-btn" type="button" disabled={busy} onClick={proponi}>
          {busy ? t("Cerco dove servono…") : `✦ ${t("Proponi gli inserti")}`}
        </button>
        <button className="tk-btn" type="button" disabled={busy} onClick={dallaLibreria}
          title={t("Gli inserti senza clip prendono il girato che hai già in libreria, dove c'è qualcosa di abbastanza vicino: gratis")}>
          {t("↺ Prendili dalla libreria")}
        </button>
        <span className="cst-nota">{t("L'AI ne propone solo dove c'è qualcosa da far vedere, e dice perché ha scartato gli altri: un inserto su una battuta emotiva toglie la faccia di chi parla.")}</span>
      </div>
      {msg && <p className="dgn-msg">{msg}</p>}
    </div>
  );
}
