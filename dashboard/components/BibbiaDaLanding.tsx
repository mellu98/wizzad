"use client";

// La Bibbia dalla landing: incolli l'URL, il resto lo fa il sistema.
//
// La compilazione è ADDITIVA e onesta: quello che c'era resta (con backup),
// il nuovo arriva timbrato con data e fonte, e le sezioni per cui la pagina
// non dà materiale restano vuote — dichiarate, non riempite di plausibile.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Esito = {
  scritte: string[]; proposte: string[]; senza_materiale: string[];
  caratteri_pagina: number;
};

export default function BibbiaDaLanding() {
  const router = useRouter();
  const t = useT();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);

  async function compila() {
    if (busy || !url.trim()) return;
    setBusy(true); setErrore(null); setEsito(null);
    try {
      const r = await fetch("/api/bibbia/compila", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const j = await r.json();
      if (!j.ok) { setErrore(j.error ?? "Compilazione non riuscita"); return; }
      setEsito(j as Esito);
      router.refresh();
    } catch (e) { setErrore((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="bl panel">
      <div className="panel-head">
        <h3>{t("Compila dalla landing")}</h3>
        <span className="tk-muted">{t("l'URL del prodotto basta: la pagina che vende sa già tutto")}</span>
      </div>
      <p className="tk-muted bl-nota">
        {t("Il sistema legge la pagina e ne ricava brand core, caratteristiche, benefici, avatar, pain points, gap emotivo, angle e struttura della landing. Scrive solo ciò che la pagina sostiene: le sezioni senza materiale restano vuote, e ciò che c'era già non si perde — backup e aggiunta in coda, con data e fonte.")}
      </p>
      <div className="bl-riga">
        <input value={url} onChange={(e) => setUrl(e.target.value)}
          placeholder="https://il-tuo-negozio.com/prodotto"
          onKeyDown={(e) => { if (e.key === "Enter") void compila(); }} />
        <button className="sb-all" type="button" disabled={busy || !url.trim()} onClick={() => void compila()}>
          {busy ? t("Leggo la pagina…") : `✨ ${t("Compila la Bibbia")}`}
        </button>
      </div>

      {errore && <div className="mk-errore">{errore}</div>}

      {esito && (
        <div className="bl-esito">
          {esito.scritte.length > 0 && (
            <p><b>✓ {esito.scritte.length} {t("sezioni compilate")}:</b> {esito.scritte.join(", ")}</p>
          )}
          {esito.proposte.length > 0 && (
            <p><b>◪ {esito.proposte.length} {t("proposte depositate (sezioni bloccate)")}:</b> {esito.proposte.join(", ")}</p>
          )}
          {esito.senza_materiale.length > 0 && (
            <p className="tk-muted">— {t("senza materiale nella pagina")}: {esito.senza_materiale.join(", ")}</p>
          )}
          <p className="tk-muted bl-fine">{t("Rileggi le sezioni: la pagina sa vendere, ma la Bibbia la correggi tu.")}</p>
        </div>
      )}
    </div>
  );
}
