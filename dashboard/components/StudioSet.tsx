"use client";

// Il set standard: una foto, e tutte le clip la seguono.
//
// In un'ad girata «nello stesso posto» — un podcast, un'intervista, una serie
// di risposte a camera — se il maglione cambia colore fra la clip 2 e la 3
// l'ad è da rifare, e te ne accorgi in montaggio: cioè dopo aver pagato tutte
// le clip. Il punto è che ogni generazione è a sé: il modello non ricorda
// com'era vestito prima, quindi «lo stesso di prima» non significa nulla.
// L'unica cosa che tiene è ri-allegare LA STESSA immagine ogni volta.
//
// Le foto dell'avatar tengono il volto, il luogo tiene la stanza. Questo tiene
// tutto il resto: vestiti, capelli, luce, posizione della camera.

import { useRef, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";

export default function StudioSet({
  progettoId, setUrl, setNota, frames, onAggiorna,
}: {
  progettoId: number;
  setUrl: string | null;
  setNota: string | null;
  /** i fotogrammi già presenti nel progetto: il set si sceglie anche da lì */
  frames: { id: number; url: string }[];
  onAggiorna: () => void;
}) {
  const [url, setUrlLocale] = useState<string | null>(setUrl);
  const [nota, setNotaLocale] = useState(setNota ?? "");
  const [busy, setBusy] = useState(false);
  const [scegli, setScegli] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function salva(nuovo: string | null, notaNuova = nota) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "set", id: progettoId, url: nuovo, nota: notaNuova }),
      }).then(leggiJson);
      if (!r.ok) { setMsg(r.error ?? "Non salvato"); return; }
      setUrlLocale(nuovo); setScegli(false);
      setMsg(nuovo ? "Set impostato: da adesso entra in ogni immagine di questa ad." : "Set tolto.");
      onAggiorna();
    } finally { setBusy(false); }
  }

  async function carica(file: File) {
    setBusy(true); setMsg(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const pub = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }));
      if (!pub.ok) throw new Error(pub.error);
      await salva(pub.url);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  return (
    <div className={`sset ${url ? "on" : ""}`}>
      <div className="sset-t">
        <b>{url ? "◉ Set bloccato" : "◎ Il set standard"}</b>
        <span>
          {url
            ? "Questa foto entra come riferimento in ogni immagine dell'ad: vestiti, capelli, ambiente e luce restano questi."
            : "Una foto sola per tenere uguali vestiti, capelli, luogo e luce in tutte le clip. Senza, ogni generazione riparte da capo e il maglione cambia colore fra una clip e l'altra."}
        </span>
      </div>

      <div className="sset-corpo">
        {url && (
          <figure className="sset-foto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Set dell'ad" />
            <button className="rf-del" type="button" title="Togli il set"
              disabled={busy} onClick={() => void salva(null)}>🗑</button>
          </figure>
        )}

        <div className="sset-azioni">
          <input type="file" accept="image/*" hidden ref={fileRef}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void carica(f); e.target.value = ""; }} />
          <button className="tk-btn" type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? "…" : url ? "↑ Cambia foto" : "↑ Carica una foto"}
          </button>
          {frames.length > 0 && (
            <button className="tk-btn" type="button" disabled={busy} onClick={() => setScegli((v) => !v)}>
              ▦ {scegli ? "Chiudi" : "Scegli da questa ad"}
            </button>
          )}
          <input className="sset-nota" value={nota} disabled={busy}
            onChange={(e) => setNotaLocale(e.target.value)}
            onBlur={() => { if ((setNota ?? "") !== nota) void salva(url, nota); }}
            placeholder="Com'è il set, a parole: «maglione blu, studio con pannelli in legno, luce calda da destra»" />
        </div>
      </div>

      {scegli && (
        <div className="sset-griglia">
          {frames.slice(0, 24).map((f) => (
            <button key={f.id} type="button" disabled={busy} onClick={() => void salva(f.url)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {msg && <p className="sset-msg">{msg}</p>}
    </div>
  );
}
