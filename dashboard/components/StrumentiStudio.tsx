"use client";

// Gli strumenti singoli: una funzione, un ingresso, un'uscita.
//
// Trascrivere un'ad, fare una voce, ridoppiare una clip: cose che lo Studio
// sapeva fare solo dentro un progetto. Qui ognuna ha la sua porta, il costo
// dichiarato prima di premere, e il risultato scaricabile.

import { useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";

type Voce = { voice_id: string; name: string };
const eur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;

async function carica(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const firma = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) }));
  if (!firma.ok) return { ok: false, error: firma.error ?? "caricamento non riuscito" };
  const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
  if (!su.ok) return { ok: false, error: `Storage HTTP ${su.status}` };
  const pub = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "url_pubblico", path: firma.path }) }));
  if (!pub.ok) return { ok: false, error: pub.error ?? "URL non disponibile" };
  return { ok: true, url: pub.url };
}

async function post(url: string, body: unknown) {
  return leggiJson(await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}

export default function StrumentiStudio({ progetti }: { progetti: { id: number; name: string }[] }) {
  const [tab, setTab] = useState<"trascrivi" | "voce" | "lipsync" | "altri">("trascrivi");
  const [voci, setVoci] = useState<Voce[]>([]);
  const [stima, setStima] = useState<{ stima: number | null; modello: string | null; elevenlabs: boolean } | null>(null);

  useEffect(() => {
    void (async () => {
      try { const r = await leggiJson(await fetch("/api/studio/voci")); if (r.ok) setVoci(r.voci ?? []); } catch { /* senza voci si usa la predefinita */ }
      try { const r = await post("/api/studio/strumenti", { azione: "stima" }); if (r.ok) setStima(r); } catch { /* la stima è un'informazione, non un blocco */ }
    })();
  }, []);

  // ── Trascrivi ──────────────────────────────────────────────────────────
  const [trFile, setTrFile] = useState<File | null>(null);
  const [trBusy, setTrBusy] = useState(false);
  const [trOut, setTrOut] = useState<{ testo: string; parole: number } | null>(null);
  const [trErr, setTrErr] = useState<string | null>(null);
  async function trascrivi() {
    if (!trFile) return;
    setTrBusy(true); setTrErr(null); setTrOut(null);
    const up = await carica(trFile);
    if (!up.ok) { setTrErr(up.error); setTrBusy(false); return; }
    const r = await post("/api/studio/strumenti", { azione: "trascrivi", url: up.url });
    if (!r.ok) setTrErr(r.error); else setTrOut({ testo: r.testo, parole: (r.parole ?? []).length });
    setTrBusy(false);
  }

  // ── Voce ───────────────────────────────────────────────────────────────
  const [vTesto, setVTesto] = useState("");
  const [vVoce, setVVoce] = useState("");
  const [vPreset, setVPreset] = useState("conversazionale");
  const [vBusy, setVBusy] = useState(false);
  const [vOut, setVOut] = useState<{ url: string; riusato: boolean } | null>(null);
  const [vErr, setVErr] = useState<string | null>(null);
  async function voce() {
    if (!vTesto.trim()) return;
    setVBusy(true); setVErr(null); setVOut(null);
    const r = await post("/api/studio/voce/parla", { testo: vTesto, voce: vVoce || undefined, preset: vPreset, anteprima: true });
    if (!r.ok) setVErr(r.error); else setVOut({ url: r.url, riusato: !!r.riusato });
    setVBusy(false);
  }

  // ── Lip-sync ───────────────────────────────────────────────────────────
  const [lsVideo, setLsVideo] = useState<File | null>(null);
  const [lsAudio, setLsAudio] = useState<File | null>(null);
  const [lsTesto, setLsTesto] = useState("");
  const [lsVoce, setLsVoce] = useState("");
  const [lsBusy, setLsBusy] = useState(false);
  const [lsJob, setLsJob] = useState<{ id: number; status: string; url: string | null; costo: number | null } | null>(null);
  const [lsErr, setLsErr] = useState<string | null>(null);
  async function lipsync() {
    if (!lsVideo) return;
    setLsBusy(true); setLsErr(null); setLsJob(null);
    const v = await carica(lsVideo);
    if (!v.ok) { setLsErr(v.error); setLsBusy(false); return; }
    let audioUrl: string | undefined;
    if (lsAudio) { const a = await carica(lsAudio); if (!a.ok) { setLsErr(a.error); setLsBusy(false); return; } audioUrl = a.url; }
    const r = await post("/api/studio/strumenti", { azione: "lipsync", video_url: v.url, audio_url: audioUrl, testo: lsTesto, voce: lsVoce || undefined });
    if (!r.ok) { setLsErr(r.error); setLsBusy(false); return; }
    setLsJob({ id: r.job_id, status: "running", url: null, costo: r.stima ?? null });
    setLsBusy(false);
  }
  useEffect(() => {
    if (!lsJob || lsJob.url || lsJob.status === "error") return;
    const t = setInterval(async () => {
      const r = await post("/api/studio/strumenti", { azione: "stato", job_id: lsJob.id });
      if (!r.ok) return;
      setLsJob((j) => j ? { ...j, status: r.status, url: r.url, costo: r.costo ?? j.costo } : j);
      if (r.status === "error") setLsErr(r.error ?? "Il lip-sync è fallito.");
    }, 8000);
    return () => clearInterval(t);
  }, [lsJob]);

  return (
    <div className="strum">
      <nav className="strum-tabs">
        {([["trascrivi", "🎧 Trascrivi un'ad"], ["voce", "🎤 Voce da testo"], ["lipsync", "👄 Ridoppia una clip"], ["altri", "🧰 Gli altri strumenti"]] as const).map(([id, l]) => (
          <button key={id} type="button" className={`btn ${tab === id ? "primary" : "ghost"}`} onClick={() => setTab(id)}>{l}</button>
        ))}
      </nav>

      {tab === "trascrivi" && (
        <section className="strum-card">
          <h3>Trascrivi un&apos;ad</h3>
          <p className="pgd-nota">Un video o un audio → il testo, con i tempi parola per parola (Scribe, nell&apos;abbonamento ElevenLabs: non tocca il budget AI). Serve a leggere un&apos;ad altrui, a rifare i sottotitoli, o a partire da un copione parlato.</p>
          <input type="file" accept="video/*,audio/*" onChange={(e) => setTrFile(e.target.files?.[0] ?? null)} />
          <button className="btn primary" type="button" disabled={!trFile || trBusy} onClick={() => void trascrivi()}>{trBusy ? "Trascrivo…" : "Trascrivi"}</button>
          {trErr && <p className="pgd-warn">{trErr}</p>}
          {trOut && (
            <>
              <p className="pgd-nota">{trOut.parole} parole con i tempi.</p>
              <textarea rows={10} readOnly value={trOut.testo} />
              <button className="btn ghost" type="button" onClick={() => void navigator.clipboard.writeText(trOut.testo)}>Copia il testo</button>
            </>
          )}
        </section>
      )}

      {tab === "voce" && (
        <section className="strum-card">
          <h3>Voce da testo</h3>
          <p className="pgd-nota">ElevenLabs legge il testo con la voce che scegli. La stessa frase con la stessa voce non si ripaga: è in cache.</p>
          <textarea rows={4} value={vTesto} onChange={(e) => setVTesto(e.target.value)} placeholder="La battuta da far dire…" />
          <div className="strum-riga">
            <select className="sb-mani" value={vVoce} onChange={(e) => setVVoce(e.target.value)}>
              <option value="">Voce predefinita</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            <select className="sb-mani" value={vPreset} onChange={(e) => setVPreset(e.target.value)}>
              <option value="energico">⚡ Energico</option><option value="conversazionale">💬 Conversazionale</option>
              <option value="autorevole">◈ Autorevole</option><option value="confidenziale">🤫 Confidenziale</option>
            </select>
            <button className="btn primary" type="button" disabled={!vTesto.trim() || vBusy} onClick={() => void voce()}>{vBusy ? "Genero…" : "Genera la voce"}</button>
          </div>
          {vErr && <p className="pgd-warn">{vErr}</p>}
          {vOut && (<><audio controls src={vOut.url} /><p className="pgd-nota">{vOut.riusato ? "Riusata dalla cache: non è costata niente." : "Generata adesso."} <a href={vOut.url} target="_blank" rel="noreferrer">Scarica</a></p></>)}
        </section>
      )}

      {tab === "lipsync" && (
        <section className="strum-card">
          <h3>Ridoppia una clip</h3>
          <p className="pgd-nota">
            Carichi una clip e la battuta nuova (o un audio già pronto): la voce la fa ElevenLabs, le labbra le rifà il lip-sync.
            {stima?.stima != null ? ` Costa ≈ ${eur(stima.stima)} a clip (${stima.modello}), a listino.` : ""}
            {stima && !stima.elevenlabs ? " ElevenLabs non è collegato: puoi usare solo un audio caricato." : ""}
          </p>
          <label className="strum-campo">La clip <input type="file" accept="video/*" onChange={(e) => setLsVideo(e.target.files?.[0] ?? null)} /></label>
          <textarea rows={3} value={lsTesto} onChange={(e) => setLsTesto(e.target.value)} placeholder="La battuta nuova, parola per parola…" />
          <div className="strum-riga">
            <select className="sb-mani" value={lsVoce} onChange={(e) => setLsVoce(e.target.value)}>
              <option value="">Voce predefinita</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            <label className="strum-campo">oppure un audio <input type="file" accept="audio/*" onChange={(e) => setLsAudio(e.target.files?.[0] ?? null)} /></label>
            <button className="btn primary" type="button" disabled={!lsVideo || (!lsTesto.trim() && !lsAudio) || lsBusy} onClick={() => void lipsync()}>{lsBusy ? "Avvio…" : "Ridoppia"}</button>
          </div>
          {lsErr && <p className="pgd-warn">{lsErr}</p>}
          {lsJob && !lsJob.url && lsJob.status !== "error" && <p className="pgd-nota">In lavorazione (job #{lsJob.id}) — di solito 2–3 minuti. Puoi restare qui.</p>}
          {lsJob?.url && (<><video controls src={lsJob.url} style={{ maxWidth: 360 }} /><p className="pgd-nota">Fatta{lsJob.costo != null ? ` · ${eur(lsJob.costo)}` : ""}. <a href={lsJob.url} target="_blank" rel="noreferrer">Scarica</a></p></>)}
        </section>
      )}

      {tab === "altri" && (
        <section className="strum-card">
          <h3>Gli strumenti con una pagina loro</h3>
          <div className="strum-porte">
            <a className="strum-porta" href="/studio/doppia"><b>🌍 Traduci una creative</b><span>Un video che esiste già: voce e sottotitoli nella lingua nuova, poi l&apos;editor. ElevenLabs flat, lip-sync a parte.</span></a>
            <a className="strum-porta" href="/studio/native"><b>🧬 Native</b><span>Clona una native che gira, scrivila da un concetto, o scrivi il copy di una statica. Il testo vende, la foto ferma.</span></a>
            <a className="strum-porta" href="/studio/assistente"><b>💬 Assistente</b><span>Una chat che fa: crea, scrive, genera con gli strumenti veri del brand, e mostra ogni azione.</span></a>
            <a className="strum-porta" href="/studio/statiche"><b>🖼 Statiche in blocco</b><span>Riferimenti × lingue × varianti, con la revisione tenuta/scartata.</span></a>
          </div>
          <h3>Le funzioni che vivono dentro un&apos;ad</h3>
          <p className="pgd-nota">Queste lavorano sul materiale di un progetto, e si aprono da lì.</p>
          <ul className="strum-lista">
            <li><b>Crea variante</b> — cambi l&apos;apertura o riscrivi per un altro pubblico tenendo le clip pagate. Nella barra del progetto.</li>
            <li><b>Traduci l&apos;ad</b> — stessa recitazione, voce e labbra nella lingua nuova (~0,10 € a clip). Nella barra del progetto.</li>
            <li><b>Anima un&apos;immagine</b> — un frame diventa una clip con battuta e durata. Dalla Libreria, su ogni immagine.</li>
            <li><b>Pulisci un&apos;immagine</b> — via sottotitoli, via personaggio, o soggetto isolato su greenscreen. Dalla Libreria.</li>
            <li><b>Statiche in blocco</b> — riferimenti × lingue × varianti. <a href="/studio/statiche">Apri</a>.</li>
          </ul>
          {progetti.length > 0 && (
            <div className="strum-riga">
              <span>Apri un&apos;ad:</span>
              {progetti.slice(0, 8).map((p) => <a key={p.id} className="btn ghost" href={`/studio/${p.id}`}>{p.name}</a>)}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
