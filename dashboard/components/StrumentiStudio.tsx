"use client";

// Due strumenti singoli: la voce da testo e il ridoppio di una clip.
//
// Stavano in schede dentro una pagina sola, insieme alla trascrizione. Ora
// ogni strumento ha la sua pagina (/studio/strumenti/<id>) e questo
// componente disegna solo quello che la pagina gli chiede: una scheda che si
// deve trovare aprendo un'altra scheda è una funzione nascosta.

import { useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";
import { caricaFile } from "@/lib/carica-file";

type Voce = { voice_id: string; name: string };
const eur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;

async function post(url: string, body: unknown) {
  return leggiJson(await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}

export default function StrumentiStudio({ solo }: { solo: "voce" | "lipsync" }) {
  const [voci, setVoci] = useState<Voce[]>([]);
  const [stima, setStima] = useState<{ stima: number | null; modello: string | null; elevenlabs: boolean } | null>(null);

  useEffect(() => {
    void (async () => {
      try { const r = await leggiJson(await fetch("/api/studio/voci")); if (r.ok) setVoci(r.voci ?? []); } catch { /* senza voci si usa la predefinita */ }
      if (solo === "lipsync") {
        try { const r = await post("/api/studio/strumenti", { azione: "stima" }); if (r.ok) setStima(r); } catch { /* la stima è un'informazione, non un blocco */ }
      }
    })();
  }, [solo]);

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
    const v = await caricaFile(lsVideo);
    if (!v.ok) { setLsErr(v.error); setLsBusy(false); return; }
    let audioUrl: string | undefined;
    if (lsAudio) { const a = await caricaFile(lsAudio); if (!a.ok) { setLsErr(a.error); setLsBusy(false); return; } audioUrl = a.url; }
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

  if (solo === "voce") {
    return (
      <section className="strum-card">
        <label className="stm-etichetta" htmlFor="v-testo">Cosa deve dire</label>
        <textarea id="v-testo" rows={5} value={vTesto} onChange={(e) => setVTesto(e.target.value)} placeholder="La battuta, parola per parola…" />
        <div className="strum-riga">
          <select className="sb-mani" value={vVoce} onChange={(e) => setVVoce(e.target.value)} aria-label="Voce">
            <option value="">Voce predefinita del brand</option>
            {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
          </select>
          <select className="sb-mani" value={vPreset} onChange={(e) => setVPreset(e.target.value)} aria-label="Tono">
            <option value="energico">⚡ Energico</option><option value="conversazionale">💬 Conversazionale</option>
            <option value="autorevole">◈ Autorevole</option><option value="confidenziale">🤫 Confidenziale</option>
          </select>
          <button className="btn primary" type="button" disabled={!vTesto.trim() || vBusy} onClick={() => void voce()}>{vBusy ? "Genero…" : "Genera la voce"}</button>
        </div>
        <p className="pgd-nota">La stessa frase con la stessa voce non si ripaga: è in cache.</p>
        {vErr && <p className="pgd-warn">{vErr}</p>}
        {vOut && (<div className="stm-esito"><audio controls src={vOut.url} /><p className="pgd-nota">{vOut.riusato ? "Riusata dalla cache: non è costata niente." : "Generata adesso."} <a href={vOut.url} target="_blank" rel="noreferrer" download>Scarica l&apos;MP3</a></p></div>)}
      </section>
    );
  }

  return (
    <section className="strum-card">
      <p className="pgd-nota">
        La voce la fa ElevenLabs, le labbra le rifà il lip-sync.
        {stima?.stima != null ? ` Costa ≈ ${eur(stima.stima)} a clip (${stima.modello}), a listino.` : ""}
        {stima && !stima.elevenlabs ? " ElevenLabs non è collegato: puoi usare solo un audio caricato." : ""}
      </p>
      <label className="strum-campo">La clip <input type="file" accept="video/*" onChange={(e) => setLsVideo(e.target.files?.[0] ?? null)} /></label>
      <label className="stm-etichetta" htmlFor="ls-testo">La battuta nuova</label>
      <textarea id="ls-testo" rows={3} value={lsTesto} onChange={(e) => setLsTesto(e.target.value)} placeholder="Parola per parola…" />
      <div className="strum-riga">
        <select className="sb-mani" value={lsVoce} onChange={(e) => setLsVoce(e.target.value)} aria-label="Voce">
          <option value="">Voce predefinita del brand</option>
          {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
        </select>
        <label className="strum-campo">oppure un audio già pronto <input type="file" accept="audio/*" onChange={(e) => setLsAudio(e.target.files?.[0] ?? null)} /></label>
        <button className="btn primary" type="button" disabled={!lsVideo || (!lsTesto.trim() && !lsAudio) || lsBusy} onClick={() => void lipsync()}>{lsBusy ? "Avvio…" : "Ridoppia"}</button>
      </div>
      {lsErr && <p className="pgd-warn">{lsErr}</p>}
      {lsJob && !lsJob.url && lsJob.status !== "error" && <p className="pgd-nota">In lavorazione (job #{lsJob.id}) — di solito 2–3 minuti. Puoi restare qui.</p>}
      {lsJob?.url && (<div className="stm-esito"><video controls src={lsJob.url} style={{ maxWidth: 360 }} /><p className="pgd-nota">Fatta{lsJob.costo != null ? ` · ${eur(lsJob.costo)}` : ""}. <a href={lsJob.url} target="_blank" rel="noreferrer" download>Scarica</a></p></div>)}
    </section>
  );
}
