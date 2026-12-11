"use client";
import { useState } from "react";
import { leggiLink, NOME_LINK, type Analisi } from "@/lib/wizzad/sorgente";
import { ORIGINI } from "@/lib/studio/riadatta";

type Esito = { testo: string; analisi: Analisi };

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

/**
 * Passo «Da dove parti»: incolla un link (o usa il file già caricato), si
 * trascrive, si vede che formato sembra. Se il parlato non è italiano si può
 * riscrivere per il nostro prodotto (stessa struttura, parole nostre).
 */
export default function Sorgente({ path, onTesto, onFormato, occupato }: {
  path: string | null;
  /** il testo pronto per il copy: `link` è l'indirizzo se la sorgente è un link */
  onTesto: (testo: string, link: string | null) => void;
  onFormato: (id: string) => void;
  occupato: boolean;
}) {
  const [link, setLink] = useState("");
  const [lavoro, setLavoro] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [origine, setOrigine] = useState("diretto");
  const [adattato, setAdattato] = useState<string | null>(null);

  const letto = link.trim() ? leggiLink(link) : null;

  async function leggi(da: { link?: string; path?: string }) {
    setErrore(null); setEsito(null); setAdattato(null); setLavoro("Trascrivo e guardo com'è fatto…");
    const r = await post("/api/wizzad/sorgente", da);
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "Non è andata."); return; }
    setEsito({ testo: r.testo, analisi: r.analisi });
    onTesto(r.testo, da.link ?? null);
  }

  async function adatta() {
    if (!esito) return;
    setErrore(null); setLavoro("Riscrivo per il nostro prodotto…");
    const r = await post("/api/studio/riadatta", { testo: esito.testo, origine, formato: "stesso" });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "La riscrittura non è andata."); return; }
    setAdattato(r.copione);
    onTesto(r.copione, link.trim() || null);
  }

  return (
    <div className="wz-caricamento">
      <b>Oppure incolla il link</b>
      <span className="wz-nota">YouTube, Instagram, TikTok. La Libreria inserzioni è una pagina: scarica il video e caricalo.</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" style={{ flex: 1, minWidth: 220 }} aria-label="Link del video" />
        <button className="wz-btn piccolo" disabled={occupato || !!lavoro || !letto || !letto.ok || !letto.trascrivibile} onClick={() => leggi({ link })}>Leggi il video</button>
        {path && <button className="wz-btn chiaro piccolo" disabled={occupato || !!lavoro} onClick={() => leggi({ path })}>Leggi il file caricato</button>}
      </div>
      {letto && !letto.ok && <span className="wz-nota">{letto.errore}</span>}
      {letto?.ok && <span className="wz-nota">{NOME_LINK[letto.tipo]}{letto.nota ? ` · ${letto.nota}` : ""}</span>}
      {lavoro && <span className="wz-nota" role="status">{lavoro}</span>}
      {errore && <span className="wz-tag" role="alert" style={{ color: "#B42318" }}>{errore}</span>}

      {esito && (
        <section aria-label="Cosa ho capito" style={{ background: "#F7F8FA", borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="wz-kicker">Cosa ho capito</span>
          <span className="wz-nota">
            {esito.analisi.lettura.parole} parole{esito.analisi.lettura.durata ? ` · ${Math.round(esito.analisi.lettura.durata)} s` : ""}
            {esito.analisi.lettura.parlanti ? ` · ${esito.analisi.lettura.parlanti} voci` : ""} · {esito.analisi.italiano ? "in italiano" : "non è in italiano"}
          </span>
          {esito.analisi.proposte.map((p, i) => (
            <div key={p.formato} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span><b>{p.nome}</b> — {p.perche}{i === 0 && !esito.analisi.sicura ? " (è una stima: correggila al passo dopo)" : ""}</span>
              <button className="wz-btn chiaro piccolo" onClick={() => onFormato(p.formato)}>{p.attivo ? "Usa questo formato" : "Scegli (il motore non lo fa ancora)"}</button>
            </div>
          ))}
          {!esito.analisi.italiano && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label className="wz-nota">Di chi è questo video?{" "}
                <select value={origine} onChange={(e) => setOrigine(e.target.value)}>{ORIGINI.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select>
              </label>
              <button className="wz-btn piccolo" disabled={!!lavoro} onClick={adatta}>Riscrivi in italiano per il nostro prodotto</button>
            </div>
          )}
          {adattato && <span className="wz-tag ok">✓ Riscritto: lo ritrovi al passo del copy. I suoi numeri e i suoi nomi non sono passati.</span>}
        </section>
      )}
    </div>
  );
}
