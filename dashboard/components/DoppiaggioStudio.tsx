"use client";

// Traduci una creative: video in una lingua → voce, sottotitoli ed editor
// nella lingua nuova.
//
// Tre passi, e il caro è l'ultimo. Si carica il video, si legge cosa dice e
// dove respira (i blocchi); si traduce dentro il budget di parole di ogni
// blocco e si guarda la TENUTA prima di incidere; si incide, si costruisce
// il progetto e si apre l'editor. Ogni passo mostra cosa ha capito.

import { useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";

type Blocco = { da: number; a: number; testo: string; silenzioDopo: number };
type Tenuta = { parole: number; capienza: number; sforo: number; secondiMancanti: number; rimedio: string; accelerazione: number };
type VoceT = { blocco: Blocco; tradotto: string; tenuta: Tenuta };
type Piano = { blocchi: number; parlato: number; daSistemare: number; bloccanti: number; avvisi: string[] };
type Lingua = { id: string; nome: string; bandiera: string };
type VoceEL = { voice_id: string; name: string };

async function post(body: unknown) {
  return leggiJson(await fetch("/api/studio/doppia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}
async function carica(file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const firma = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "firma", nome: file.name }) }));
  if (!firma.ok) return { ok: false, error: firma.error ?? "caricamento non riuscito" };
  const su = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": file.type || "video/mp4" }, body: file });
  if (!su.ok) return { ok: false, error: `Storage HTTP ${su.status}` };
  const pub = await leggiJson(await fetch("/api/studio/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ azione: "url_pubblico", path: firma.path }) }));
  return pub.ok ? { ok: true, url: pub.url } : { ok: false, error: pub.error ?? "URL non disponibile" };
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const RIMEDIO: Record<string, { label: string; classe: string }> = {
  sta: { label: "ci sta", classe: "ok" }, allunga: { label: "si allunga nel silenzio", classe: "ok" },
  stringi: { label: "da stringere", classe: "warn" }, accelera: { label: "da accelerare", classe: "warn" }, spezza: { label: "non ci sta", classe: "ko" },
};

export default function DoppiaggioStudio({ lingue, linguaBrand, voci, elevenlabs }: { lingue: Lingua[]; linguaBrand: string; voci: VoceEL[]; elevenlabs: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [durata, setDurata] = useState<number | null>(null);
  const [formato, setFormato] = useState("9:16");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [analisi, setAnalisi] = useState<{ blocchi: Blocco[]; lingua_origine: string | null; parlato: number; parole: number } | null>(null);
  const [origine, setOrigine] = useState("");
  const [target, setTarget] = useState(linguaBrand);
  const [mercato, setMercato] = useState("");
  const [voce, setVoce] = useState("");
  const [vociT, setVociT] = useState<VoceT[] | null>(null);
  const [piano, setPiano] = useState<Piano | null>(null);
  const [copri, setCopri] = useState(false);
  const [copriY, setCopriY] = useState(84);
  const [creato, setCreato] = useState<{ id: number; editor: string; scene: number; voci: number; nota: string | null } | null>(null);

  useEffect(() => {
    if (!file) return;
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      setDurata(v.duration);
      const r = v.videoWidth / v.videoHeight;
      setFormato(r > 1.3 ? "16:9" : r > 0.9 ? "1:1" : r > 0.7 ? "4:5" : "9:16");
      URL.revokeObjectURL(v.src);
    };
    v.src = URL.createObjectURL(file);
  }, [file]);

  async function analizza() {
    if (!file) return;
    setErr(null); setBusy("carico"); setAnalisi(null); setVociT(null); setPiano(null); setCreato(null);
    const up = await carica(file);
    if (!up.ok) { setErr(up.error); setBusy(null); return; }
    setUrl(up.url); setBusy("ascolto");
    const r = await post({ azione: "analizza", url: up.url });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setAnalisi(r); setOrigine(r.lingua_origine ?? "");
  }

  async function traduci() {
    if (!analisi) return;
    setErr(null); setBusy("traduco"); setVociT(null); setPiano(null);
    const r = await post({ azione: "traduci", blocchi: analisi.blocchi, lingua: target, lingua_origine: origine || undefined, mercato: mercato || undefined });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setVociT(r.voci); setPiano(r.piano);
  }

  function ritraduci(i: number, testo: string) {
    setVociT((v) => v ? v.map((x, k) => (k === i ? { ...x, tradotto: testo } : x)) : v);
  }

  async function crea() {
    if (!url || !vociT) return;
    setErr(null); setBusy("incido");
    const r = await post({
      azione: "crea", url, lingua: target, lingua_origine: origine || undefined, mercato: mercato || undefined,
      blocchi: vociT.map((v) => ({ ...v.blocco, tradotto: v.tradotto })),
      nome: file?.name.replace(/\.[a-z0-9]+$/i, ""), formato, voce: voce || undefined, durata_video: durata ?? undefined,
      copri, copri_y: copriY,
    });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setCreato(r);
  }

  const nomeL = (id: string) => lingue.find((l) => l.id === id)?.nome ?? id;

  return (
    <div className="dop">
      {err && <p className="pgd-warn">{err}</p>}
      {!elevenlabs && <p className="pgd-warn">ElevenLabs non è collegato: la voce nuova la fa lui. Collegalo in Integrazioni prima di incidere.</p>}

      <section className="strum-card">
        <h3>1 · Il video</h3>
        <p className="pgd-nota">Si trascrive (Scribe, nell&apos;abbonamento ElevenLabs) e si taglia a blocchi sul silenzio vero: la voce nuova respira dove respirava quella vecchia.</p>
        <div className="strum-riga">
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {durata != null && <span className="pgd-nota">{mmss(durata)} · {formato}</span>}
          <button className="btn primary" type="button" disabled={!file || !!busy} onClick={() => void analizza()}>{busy === "carico" ? "Carico…" : busy === "ascolto" ? "Ascolto…" : "Leggi il parlato"}</button>
        </div>
        {analisi && (
          <p className="pgd-nota">
            {analisi.parole} parole in {analisi.blocchi.length} blocchi · parlato {analisi.parlato.toFixed(1)}s ·
            lingua letta: <b>{analisi.lingua_origine ? nomeL(analisi.lingua_origine) : "non certa"}</b>
          </p>
        )}
      </section>

      {analisi && (
        <section className="strum-card">
          <h3>2 · La lingua nuova</h3>
          <div className="strum-riga">
            <select className="sb-mani" value={origine} onChange={(e) => setOrigine(e.target.value)} title="Lingua di partenza">
              <option value="">Parte da: {analisi.lingua_origine ? nomeL(analisi.lingua_origine) : "?"}</option>
              {lingue.map((l) => <option key={l.id} value={l.id}>{l.bandiera} da {l.nome}</option>)}
            </select>
            <select className="sb-mani" value={target} onChange={(e) => setTarget(e.target.value)} title="Lingua di arrivo">
              {lingue.map((l) => <option key={l.id} value={l.id}>{l.bandiera} → {l.nome}</option>)}
            </select>
            <select className="sb-mani" value={mercato} onChange={(e) => setMercato(e.target.value)} title="Mercato: valuta, prezzi, riferimenti restano suoi">
              <option value="">🎯 Mercato — come la lingua</option>
              {lingue.map((l) => <option key={l.id} value={l.id}>🎯 {l.nome}</option>)}
            </select>
            <button className="btn primary" type="button" disabled={!!busy || !target} onClick={() => void traduci()}>{busy === "traduco" ? "Traduco…" : "Traduci a blocchi"}</button>
          </div>
          <p className="pgd-nota">Transcreazione dentro il budget di parole di ogni blocco: il video dura quanto dura. La tenuta si legge qui, prima di incidere.</p>
        </section>
      )}

      {vociT && piano && (
        <section className="strum-card">
          <h3>3 · La tenuta, blocco per blocco</h3>
          <p className="pgd-nota">{piano.blocchi} blocchi · {piano.daSistemare} da sistemare · {piano.bloccanti} che non ci stanno. Correggi il testo dove serve: il conto si rifà quando incidi.</p>
          {piano.avvisi.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
          <div className="dop-blocchi">
            {vociT.map((v, i) => {
              const r = RIMEDIO[v.tenuta.rimedio] ?? RIMEDIO.sta;
              return (
                <div key={i} className={`dop-blocco ${r.classe}`}>
                  <div className="dop-meta"><b>{mmss(v.blocco.da)}–{mmss(v.blocco.a)}</b> <span>{v.tenuta.parole}/{v.tenuta.capienza} parole · {r.label}</span></div>
                  <div className="dop-orig">{v.blocco.testo}</div>
                  <textarea rows={2} value={v.tradotto} onChange={(e) => ritraduci(i, e.target.value)} />
                </div>
              );
            })}
          </div>
          <div className="strum-riga">
            <select className="sb-mani" value={voce} onChange={(e) => setVoce(e.target.value)} title="La voce che legge">
              <option value="">Voce predefinita del brand</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            <label className="strum-campo"><input type="checkbox" checked={copri} onChange={(e) => setCopri(e.target.checked)} /> il video ha sottotitoli incisi: coprili con una fascia e metti i nuovi sopra</label>
            {copri && <label className="strum-campo">altezza della fascia (% dall&apos;alto) <input type="number" min={40} max={98} value={copriY} onChange={(e) => setCopriY(Number(e.target.value) || 84)} style={{ width: 70 }} /></label>}
          </div>
          <div className="strum-riga">
            <button className="btn primary" type="button" disabled={!!busy || !elevenlabs} onClick={() => void crea()}>{busy === "incido" ? "Incido le voci…" : `4 · Incidi ${vociT.length} voci e apri l'editor`}</button>
            <span className="pgd-nota">ElevenLabs è flat: non tocca il budget AI. Nell&apos;anteprima dell&apos;editor si sente l&apos;audio nativo (spento nel render): la voce nuova si sente nel video montato. Il lip-sync sulle labbra in primo piano si aggiunge dopo, scena per scena, a listino.</span>
          </div>
          {creato && (
            <p className="pgd-nota">
              ✓ Progetto creato: {creato.scene} pezzi, {creato.voci} voci incise{creato.nota ? ` · ${creato.nota}` : ""}.{" "}
              <a className="btn primary" href={creato.editor}>Apri l&apos;editor</a>{" "}
              <a className="btn ghost" href={`/studio/${creato.id}`}>Storyboard</a>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
