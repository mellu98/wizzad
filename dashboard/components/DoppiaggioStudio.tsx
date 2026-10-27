"use client";

// Traduci una creative: video in una lingua → voce, sottotitoli ed editor
// nella lingua nuova.
//
// È la parte della SOP dello swipe che si fa a macchina: si carica l'ad, si
// legge cosa dice e dove respira (i blocchi), si scompone per capire perché
// funziona, si guarda dove stanno i sottotitoli incisi; poi si traduce dentro
// il budget di parole di ogni blocco, si guarda la TENUTA prima di incidere,
// e si incide. Il caro è l'ultimo passo, e ogni passo prima mostra cosa ha
// capito.

import { useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";
import { fotogrammiDa } from "@/lib/fotogrammi";

type Blocco = { da: number; a: number; testo: string; silenzioDopo: number };
type Tenuta = { parole: number; capienza: number; sforo: number; secondiMancanti: number; rimedio: string; accelerazione: number };
type VoceT = { blocco: Blocco; tradotto: string; tenuta: Tenuta };
type Piano = { blocchi: number; parlato: number; daSistemare: number; bloccanti: number; avvisi: string[] };
type Lingua = { id: string; nome: string; bandiera: string };
type VoceEL = { voice_id: string; name: string };
type Sezione = { nome: string; blocchi: [number, number]; da: number; a: number; lavoro: string; ritmo: string | null };
type Scomposizione = { angolo: string; perche_ordine: string; sezioni: Sezione[]; avvisi: string[] };
type Modo = "fascia" | "sostituisci" | "niente";
type Lettura = { regione: { da: number; a: number }; animato: boolean; suFondo: boolean; coloreFondo: string | null; coloreTesto: string | null } | null;
type Copertura = { modo: Modo | "impossibile"; perche: string; costoFotogramma?: number };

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
const MODI: { id: Modo; label: string }[] = [
  { id: "fascia", label: "Copri con una fascia opaca e scrivi sopra" },
  { id: "sostituisci", label: "Ridisegna la pillola dell'originale" },
  { id: "niente", label: "Nessun testo da coprire: sottotitoli dove è libero" },
];

/** Gli istanti in cui guardare i sottotitoli: a metà di blocchi parlati
 *  sparsi lungo il video — è lì che il testo inciso c'è di sicuro. */
function istantiParlati(b: Blocco[], n = 4): number[] {
  if (b.length === 0) return [];
  const passo = Math.max(1, Math.floor(b.length / n));
  return b.filter((_, i) => i % passo === 0).slice(0, n).map((x) => (x.da + x.a) / 2);
}

export default function DoppiaggioStudio({ lingue, linguaBrand, voci, elevenlabs }: { lingue: Lingua[]; linguaBrand: string; voci: VoceEL[]; elevenlabs: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [durata, setDurata] = useState<number | null>(null);
  const [formato, setFormato] = useState("9:16");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [analisi, setAnalisi] = useState<{ blocchi: Blocco[]; lingua_origine: string | null; parlato: number; parole: number } | null>(null);
  const [schema, setSchema] = useState<Scomposizione | null>(null);
  const [schemaErr, setSchemaErr] = useState<string | null>(null);
  const [lettura, setLettura] = useState<{ lettura: Lettura; copertura: Copertura } | null>(null);
  const [letturaErr, setLetturaErr] = useState<string | null>(null);
  const [origine, setOrigine] = useState("");
  const [target, setTarget] = useState(linguaBrand);
  const [mercato, setMercato] = useState("");
  const [voce, setVoce] = useState("");
  const [vociT, setVociT] = useState<VoceT[] | null>(null);
  const [piano, setPiano] = useState<Piano | null>(null);
  const [modo, setModo] = useState<Modo>("niente");
  const [copriY, setCopriY] = useState(84);
  const [copriPad, setCopriPad] = useState(8);
  const [colori, setColori] = useState<{ fondo: string; testo: string }>({ fondo: "#000000", testo: "#ffffff" });
  const [creato, setCreato] = useState<{ id: number; editor: string; scene: number; voci: number; sottotitoli: number; nota: string | null; avvisi: string[] } | null>(null);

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

  /** Lo schema dell'ad: sezioni con i secondi, angolo, perché quell'ordine. */
  async function scomponi(b: Blocco[]) {
    setSchema(null); setSchemaErr(null);
    const r = await post({ azione: "scomponi", blocchi: b });
    if (!r.ok) { setSchemaErr(r.error); return; }
    setSchema(r.scomposizione);
  }

  /** Dove stanno i sottotitoli incisi: fotogrammi dal file, li guarda Claude. */
  async function doveTesto(b: Blocco[]) {
    setLettura(null); setLetturaErr(null);
    if (!file) return;
    const src = URL.createObjectURL(file);
    const foto = await fotogrammiDa(src, istantiParlati(b), false);
    URL.revokeObjectURL(src);
    if (foto.length === 0) { setLetturaErr("Il browser non è riuscito a estrarre i fotogrammi: scegli a mano come mettere i sottotitoli."); return; }
    const r = await post({ azione: "dove_testo", fotogrammi: foto, formato });
    if (!r.ok) { setLetturaErr(r.error); return; }
    setLettura({ lettura: r.lettura, copertura: r.copertura });
    const m = r.copertura?.modo as Copertura["modo"];
    // «impossibile» (testo animato senza fondo) non ha un rimedio fermo: si
    // propone la fascia, e l'avviso resta scritto accanto.
    setModo(m === "sostituisci" || m === "niente" ? m : "fascia");
    if (r.banda) { setCopriY(r.banda.y); setCopriPad(r.banda.padY); }
    if (r.lettura?.coloreFondo || r.lettura?.coloreTesto) {
      setColori({ fondo: r.lettura.coloreFondo ?? "#000000", testo: r.lettura.coloreTesto ?? "#ffffff" });
    }
  }

  async function analizza() {
    if (!file) return;
    setErr(null); setBusy("carico"); setAnalisi(null); setVociT(null); setPiano(null); setCreato(null); setSchema(null); setLettura(null);
    const up = await carica(file);
    if (!up.ok) { setErr(up.error); setBusy(null); return; }
    setUrl(up.url); setBusy("ascolto");
    const r = await post({ azione: "analizza", url: up.url });
    if (!r.ok) { setBusy(null); setErr(r.error); return; }
    setAnalisi(r); setOrigine(r.lingua_origine ?? "");
    // Le due letture costano centesimi e girano insieme: una che fallisce
    // non ferma l'altra, e nessuna delle due ferma la traduzione.
    setBusy("studio");
    await Promise.all([scomponi(r.blocchi), doveTesto(r.blocchi)]);
    setBusy(null);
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
      copri: modo, copri_y: copriY, copri_pad: copriPad, colore_fondo: colori.fondo, colore_testo: colori.testo,
    });
    setBusy(null);
    if (!r.ok) { setErr(r.error); return; }
    setCreato(r);
  }

  const nomeL = (id: string) => lingue.find((l) => l.id === id)?.nome ?? id;
  const caratteri = vociT ? vociT.reduce((n, v) => n + v.tradotto.length, 0) : 0;

  return (
    <div className="dop">
      {err && <p className="pgd-warn">{err}</p>}
      {!elevenlabs && <p className="pgd-warn">ElevenLabs non è collegato: la voce nuova la fa lui. Collegalo in Integrazioni prima di incidere.</p>}

      <section className="strum-card">
        <h3>1 · Il video</h3>
        <p className="pgd-nota">Si trascrive (Scribe, nell&apos;abbonamento ElevenLabs) e si taglia a blocchi sul silenzio vero: la voce nuova respira dove respirava quella vecchia. Poi si scompone e si cerca dove stanno i sottotitoli incisi.</p>
        <div className="strum-riga">
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {durata != null && <span className="pgd-nota">{mmss(durata)} · {formato}</span>}
          <button className="btn primary" type="button" disabled={!file || !!busy} onClick={() => void analizza()}>
            {busy === "carico" ? "Carico…" : busy === "ascolto" ? "Ascolto…" : busy === "studio" ? "Studio l'ad…" : "Leggi e scomponi"}
          </button>
        </div>
        {analisi && (
          <p className="pgd-nota">
            {analisi.parole} parole in {analisi.blocchi.length} blocchi · parlato {analisi.parlato.toFixed(1)}s ·
            lingua letta: <b>{analisi.lingua_origine ? nomeL(analisi.lingua_origine) : "non certa"}</b>
          </p>
        )}
      </section>

      {analisi && (schema || schemaErr) && (
        <section className="strum-card">
          <h3>2 · Perché funziona</h3>
          {schemaErr && <p className="pgd-warn">{schemaErr} <button className="btn ghost" type="button" disabled={!!busy} onClick={() => void scomponi(analisi.blocchi)}>Riprova</button></p>}
          {schema && (
            <>
              {schema.angolo && <p className="pgd-nota"><b>Angolo:</b> {schema.angolo}</p>}
              {schema.perche_ordine && <p className="pgd-nota"><b>Perché in quest&apos;ordine:</b> {schema.perche_ordine}</p>}
              <div className="dop-schema">
                <table>
                  <thead><tr><th>Quando</th><th>Sezione</th><th>Che lavoro fa</th><th>Ritmo</th></tr></thead>
                  <tbody>
                    {schema.sezioni.map((s, i) => (
                      <tr key={i}>
                        <td className="dop-tempo">{mmss(s.da)}–{mmss(s.a)}</td>
                        <td><b>{s.nome}</b></td>
                        <td>{s.lavoro}</td>
                        <td>{s.ritmo ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {schema.avvisi.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
            </>
          )}
        </section>
      )}

      {analisi && (
        <section className="strum-card">
          <h3>3 · La lingua nuova</h3>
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
          <h3>4 · La tenuta, blocco per blocco</h3>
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

          <h4 className="dop-sotto">I sottotitoli</h4>
          {letturaErr && <p className="pgd-nota">△ {letturaErr}</p>}
          {lettura && (
            <p className="pgd-nota">
              {lettura.lettura
                ? <>Sottotitoli incisi trovati fra il <b>{Math.round(lettura.lettura.regione.da * 100)}%</b> e il <b>{Math.round(lettura.lettura.regione.a * 100)}%</b> dell&apos;altezza. {lettura.copertura.perche}</>
                : lettura.copertura.perche}
            </p>
          )}
          {lettura?.copertura.modo === "impossibile" && (
            <p className="pgd-warn">Il testo inciso si muove e non ha un fondo: una fascia ferma lo copre solo dove sta. Guarda il risultato nell&apos;editor prima di consegnarlo.</p>
          )}
          <div className="strum-riga">
            <select className="sb-mani" value={modo} onChange={(e) => setModo(e.target.value as Modo)} title="Come mettere i sottotitoli nuovi">
              {MODI.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            {modo !== "niente" && (
              <label className="strum-campo">centro (% dall&apos;alto) <input type="number" min={2} max={98} value={copriY} onChange={(e) => setCopriY(Number(e.target.value) || 84)} style={{ width: 64 }} /></label>
            )}
            {modo === "fascia" && (
              <label className="strum-campo">altezza fascia <input type="number" min={0} max={40} value={copriPad} onChange={(e) => setCopriPad(Number(e.target.value) || 0)} style={{ width: 56 }} /></label>
            )}
            {modo === "sostituisci" && (
              <>
                <label className="strum-campo">fondo <input type="color" value={colori.fondo} onChange={(e) => setColori((c) => ({ ...c, fondo: e.target.value }))} /></label>
                <label className="strum-campo">testo <input type="color" value={colori.testo} onChange={(e) => setColori((c) => ({ ...c, testo: e.target.value }))} /></label>
              </>
            )}
          </div>
          <p className="pgd-nota">Tre parole per riga, sui tempi veri della voce nuova. Con la fascia le righe si danno il cambio senza buchi: la copertura non si spegne mai mentre sotto c&apos;è il testo di prima. Si ritocca tutto nell&apos;editor.</p>

          <div className="strum-riga">
            <select className="sb-mani" value={voce} onChange={(e) => setVoce(e.target.value)} title="La voce che legge">
              <option value="">Voce predefinita del brand</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
            <button className="btn primary" type="button" disabled={!!busy || !elevenlabs} onClick={() => void crea()}>{busy === "incido" ? "Incido le voci…" : `5 · Incidi ${vociT.length} voci e apri l'editor`}</button>
          </div>
          <p className="pgd-nota">
            ≈ {caratteri.toLocaleString("it-IT")} caratteri di voce, dall&apos;abbonamento ElevenLabs: non toccano il budget AI.
            Il lip-sync sulle labbra in primo piano si aggiunge dopo, scena per scena, a listino.
          </p>
          {creato && (
            <>
              <p className="pgd-nota">
                ✓ Progetto creato: {creato.scene} pezzi, {creato.voci} voci incise, {creato.sottotitoli} righe di sottotitoli{creato.nota ? ` · ${creato.nota}` : ""}.{" "}
                <a className="btn primary" href={creato.editor}>Apri l&apos;editor</a>{" "}
                <a className="btn ghost" href={`/studio/${creato.id}`}>Storyboard</a>
              </p>
              {creato.avvisi?.map((a, i) => <p key={i} className="pgd-nota">△ {a}</p>)}
            </>
          )}
        </section>
      )}
    </div>
  );
}
