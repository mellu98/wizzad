"use client";

// L'idea creativa che entra nella regia.
//
// Il campo «Direttive clip» attacca il tuo testo in coda al prompt così com'è:
// il modello lo legge insieme al resto e fa quello che gli pare. Qui invece
// l'idea viene **tradotta nel linguaggio visivo della scena** e il risultato è
// la regia riscritta — testo che rileggi, correggi, e solo dopo paghi un frame.
//
// È la differenza fra dirigere e sperare, e vale una chiamata da millesimi:
// una clip sbagliata costa cinquanta volte tanto.
//
// La regia attuale non si perde di vista: sta nel popup, sopra il campo. Si
// scrive un'idea guardando cosa c'è già, non a memoria.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { leggiJson } from "@/lib/leggi-json";

const ESEMPI = [
  "il pelato resta impassibile mentre intorno esplodono coriandoli di festa",
  "la camera scivola dentro il monitor e continua nel mondo dello schermo",
  "l'oggetto entra in campo rotolando e si ferma esattamente in centro",
  "tutto rallenta tranne lui, che continua a muoversi a velocità normale",
];

export default function RegiaIdea({
  progettoId, scenaId, scena, regia,
}: {
  progettoId: number;
  scenaId: number;
  /** il numero della scena, per dire di quale si sta parlando */
  scena: number;
  regia: string;
}) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function riadatta() {
    const testo = idea.trim();
    if (!testo || busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/studio/adatta", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          progetto_id: progettoId, azione: "regie", scena_id: scenaId,
          forza: true, idea: testo,
        }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErr(j.error ?? "Non riuscito"); return; }
      if (!j.n) { setErr("Il modello non ha riscritto la regia: riprova, o riformula l'idea."); return; }
      setAperto(false); setIdea("");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  return (
    <>
      <button className="sb-adatta sb-idea-apri" type="button" onClick={() => setAperto(true)}
        title="Aggiungi un'idea creativa: l'AI la integra nella regia che c'è già, e la rileggi prima di generare">
        ✦ idea creativa
      </button>

      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg sb-idea-dlg">
            <div className="fp-head">
              <h3>Idea creativa · scena {scena}</h3>
              <span className="fp-hint">entra nella regia che c&apos;è già, non la sostituisce</span>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>

            <div className="snp-dlg-body sb-idea">
              <div className="sb-idea-ora">
                <span className="sb-idea-eti">La regia adesso</span>
                <p>{regia.trim() || "Questa scena non ha ancora una regia: scrivila prima, poi torna qui per aggiungerci un'idea."}</p>
              </div>

              <label className="sb-idea-campo">
                <span className="sb-idea-eti">La tua idea</span>
                <textarea value={idea} rows={4} autoFocus
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="Cosa vuoi che si veda in più, o diversamente. In italiano: alla traduzione ci pensa l'AI." />
              </label>

              <div className="sb-idea-esempi">
                <span className="sb-idea-eti">Se non sai da dove partire</span>
                {ESEMPI.map((e) => (
                  <button key={e} type="button" className="sb-idea-esempio" onClick={() => setIdea(e)}>{e}</button>
                ))}
              </div>

              <p className="sb-idea-nota">
                Ambiente, luce, palette, inquadratura e personaggi <b>restano quelli</b>: cambia solo
                ciò che serve per realizzare l&apos;idea. Se l&apos;idea contraddice la battuta della
                scena, <b>vince la battuta</b> — l&apos;idea si realizza nel modo che non la smentisce.
              </p>
              <p className="sb-idea-nota">
                Non viene generato niente: esce solo la regia riscritta, da rileggere. Se ti piace,
                da lì fai il frame. È l&apos;unico passo in cui cambiare idea costa zero.
              </p>

              {err && <div className="mk-errore">{err}</div>}
            </div>

            <div className="snp-actions">
              <button className="tk-btn" type="button" onClick={() => setAperto(false)}>Annulla</button>
              <button className="sb-all" type="button" disabled={busy || !idea.trim()} onClick={riadatta}>
                {busy ? "Riscrivo la regia…" : "Riadatta la regia"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
