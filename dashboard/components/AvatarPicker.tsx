"use client";

import { useState } from "react";
import { useAttesaRitratto } from "./useAttesaImmagine";
import { leggiJson } from "@/lib/leggi-json";

// Scegliere un volto guardandolo, non leggendo un nome.
//
// Un menu a tendina con «Marco», «Giulia», «Marco 2» chiede di ricordare a
// memoria quale faccia sta dietro quale nome — e la faccia è la cosa che
// decide l'ad. Le foto qui sono le stesse che entrano in ogni generazione:
// quello che scegli è letteralmente quello che uscirà.
//
// Un avatar senza foto di riferimento resta visibile ma non selezionabile:
// nasconderlo farebbe cercare per mezz'ora un avatar che c'è, mentre il
// problema vero — mancano le foto — non verrebbe mai detto.
//
// ── Se manca, si crea QUI ─────────────────────────────────────────────────
//
// «Nessun avatar. Se ne crea uno dalla libreria Avatar» era un vicolo cieco:
// mandava fuori dal percorso, e il percorso guidato esiste proprio per non
// uscire. Ora l'ultima casella della griglia è sempre «＋ crealo adesso»: un
// nome, una descrizione o una foto, e la faccia arriva senza cambiare pagina.
//
// Mentre il ritratto si genera, la casella diventa un riquadro che pulsa con
// il nome sopra: si vede che il motore lavora, e si vede DOVE comparirà. Un
// avatar nasce sempre con almeno un riferimento — senza, cambierebbe volto a
// ogni clip — quindi finché la foto non c'è la casella non è selezionabile.

export type AvatarScelta = {
  id: number;
  name: string;
  reference_urls?: string[] | null;
};

type Fase = "chiuso" | "form" | "creo" | "genero";

export default function AvatarPicker({
  avatars, scelto, titolo, nota, onScegli, onChiudi, onCreato,
}: {
  avatars: AvatarScelta[];
  scelto: number | null;
  titolo: string;
  nota?: string;
  onScegli: (id: number | null) => void;
  onChiudi: () => void;
  /** Il genitore ricarica la sua lista: l'avatar nuovo deve esistere anche fuori da qui. */
  onCreato?: (a: AvatarScelta) => void;
}) {
  const [fase, setFase] = useState<Fase>("chiuso");
  const [nome, setNome] = useState("");
  const [desc, setDesc] = useState("");
  const [err, setErr] = useState<string | null>(null);
  // L'avatar appena creato di cui si aspetta il ritratto.
  const [inCorso, setInCorso] = useState<{ id: number; nome: string; refsPrima: number } | null>(null);

  useAttesaRitratto({
    avatarId: fase === "genero" && inCorso ? inCorso.id : null,
    refsPrima: inCorso?.refsPrima ?? 0,
    onTrovata: (url) => {
      if (!inCorso) return;
      const nuovo: AvatarScelta = { id: inCorso.id, name: inCorso.nome, reference_urls: [url] };
      onCreato?.(nuovo);
      onScegli(nuovo.id);
      setFase("chiuso"); setInCorso(null);
      onChiudi();
    },
    onFinita: (motivo) => {
      // L'avatar esiste ma non ha la faccia: si dice, e si lascia riprovare.
      // Cancellarlo in silenzio farebbe sparire anche il nome scritto.
      setErr(`Il ritratto non è arrivato: ${motivo}`);
      setFase("form");
      if (inCorso) onCreato?.({ id: inCorso.id, name: inCorso.nome, reference_urls: [] });
    },
  });

  async function chiama(url: string, corpo: Record<string, unknown>) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    return leggiJson(r);
  }

  async function crea(con: "descrizione" | "foto", file?: File) {
    const n = nome.trim();
    if (!n) { setErr("Serve un nome per il personaggio."); return; }
    if (con === "descrizione" && !desc.trim()) { setErr("Descrivi il personaggio: età, aspetto, come si veste. Serve a generare il volto."); return; }
    setErr(null); setFase("creo");
    try {
      const c = await chiama("/api/studio/avatar", { azione: "crea", nome: n, descrizione: desc.trim() });
      if (!c.ok) throw new Error(c.error ?? "avatar non creato");
      const id = Number(c.id);

      if (con === "foto" && file) {
        const firma = await chiama("/api/studio/upload", { azione: "firma", nome: file.name });
        if (!firma.ok) throw new Error(firma.error);
        const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
        if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
        const reg = await chiama("/api/studio/upload", { azione: "registra_avatar", avatar_id: id, path: firma.path });
        if (!reg.ok) throw new Error(reg.error);
        const pub = await chiama("/api/studio/upload", { azione: "url_pubblico", path: firma.path });
        const nuovo: AvatarScelta = { id, name: n, reference_urls: pub.ok ? [pub.url] : [] };
        onCreato?.(nuovo);
        onScegli(id);
        setFase("chiuso");
        onChiudi();
        return;
      }

      // Il ritratto diventa un riferimento BLOCCATO dell'avatar: è la foto
      // che verrà allegata a ogni generazione, per sempre.
      const g = await chiama("/api/studio/avatar", { azione: "genera_ritratto", id });
      if (!g.ok) throw new Error(g.error ?? "ritratto non partito");
      setInCorso({ id, nome: n, refsPrima: 0 });
      setFase("genero");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setFase("form");
    }
  }

  const occupato = fase === "creo" || fase === "genero";

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget && !occupato) onChiudi(); }}>
      <div className="an-dlg vp-dlg">
        <div className="an-head">
          <b>👤 {titolo}</b>
          <span className="tk-muted">{nota ?? "il volto lo mettono le sue foto di riferimento"}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label="Chiudi" disabled={occupato}>✕</button>
        </div>

        {avatars.length === 0 && fase === "chiuso" && (
          <p className="tk-muted vp-vuota">
            Nessun avatar ancora. Lo crei qui sotto, senza uscire dal percorso: un nome e una descrizione, o una foto.
          </p>
        )}

        <div className="vp-grid">
          {avatars.map((a) => {
            const foto = a.reference_urls?.[0];
            return (
              <button key={a.id} type="button" disabled={!foto || occupato}
                className={`vp-item ${scelto === a.id ? "sel" : ""}`}
                onClick={() => { onScegli(a.id); onChiudi(); }}>
                {foto
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={foto} alt="" loading="lazy" />
                  : <span className="vp-vuoto">👤</span>}
                <b>{a.name}</b>
                <em>{foto ? "" : "senza foto"}</em>
              </button>
            );
          })}

          {/* La casella che manca sempre: crearlo adesso. In generazione
              diventa il riquadro che pulsa, col nome sopra — si vede che il
              motore lavora, e dove comparirà. */}
          {fase === "genero" && inCorso ? (
            <div className="vp-item vp-gen" aria-busy="true">
              <span className="vp-gen-q" />
              <b>{inCorso.nome}</b>
              <em>genero il ritratto… ≈1 min</em>
            </div>
          ) : fase === "chiuso" ? (
            <button type="button" className="vp-item vp-add" onClick={() => { setFase("form"); setErr(null); }}>
              <span className="vp-vuoto">＋</span>
              <b>Crealo adesso</b>
              <em>senza uscire da qui</em>
            </button>
          ) : (
            <div className="vp-item vp-nuovo">
              <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome del personaggio" disabled={occupato} autoFocus />
              <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} disabled={occupato}
                placeholder="Chi è: età, corporatura, capelli, come si veste, che aria ha. Lascia vuoto se carichi una foto." />
              <button className="tk-btn" type="button" disabled={occupato || !nome.trim()} onClick={() => crea("descrizione")}>
                {fase === "creo" ? "…" : "✦ Crea dalla descrizione"}
              </button>
              <label className={`pgd-carica ${occupato || !nome.trim() ? "off" : ""}`}>
                Crea da una foto
                <input type="file" accept="image/*" hidden disabled={occupato || !nome.trim()}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void crea("foto", f); e.target.value = ""; }} />
              </label>
              <button className="pgd-link" type="button" disabled={occupato} onClick={() => { setFase("chiuso"); setErr(null); }}>Annulla</button>
            </div>
          )}
        </div>

        {err && <p className="vp-err">{err}</p>}
      </div>
    </div>
  );
}
