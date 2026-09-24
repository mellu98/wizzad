"use client";

// La tua voce, clonata una volta e poi sempre.
//
// È il pezzo che decide se un personal brand può usare questo strumento: una
// voce sintetica che non somiglia alla persona rende il video impubblicabile,
// e non c'è copy che lo salvi. Tre cose lo rendono usabile davvero:
//
//   1. si può REGISTRARE qui, con uno script guidato. Chi carica file vecchi
//      dà al modello mille affermazioni piatte e zero domande, e poi il clone
//      legge ogni domanda come un'affermazione. Lo script copre domanda,
//      esclamazione, elenco e frase lunga: sono i quattro modi in cui la voce
//      cambia davvero;
//   2. la qualità si vede PRIMA di mandare i file. Un clone brutto non si
//      accorge di essere brutto: lo scopri dopo dieci clip. Qui la barra dice
//      quanto parlato c'è, quanto rumore, quanti picchi tagliati — e sotto la
//      soglia non parte, con scritto cosa manca;
//   3. il consenso è esplicito e datato. Clonare la voce di una persona è un
//      problema legale prima che tecnico.

import { useEffect, useRef, useState } from "react";
import { giudica, MINIMO_SEC, CONSIGLIATO_SEC, SCRIPT_GUIDATO, type Verdetto } from "@/lib/voce/qualita";
import { leggiJson } from "@/lib/leggi-json";

type Clone = {
  id: number; nome: string; status: string; errore: string | null;
  provider_voice_id: string | null; sample_duration_sec: number; consent_at: string | null;
};
type Pezzo = { nome: string; url: string; durata: number; rumoreDb: number; clipPct: number };

const STATI: Record<string, { et: string; ic: string }> = {
  in_coda: { et: "in coda", ic: "◷" },
  in_addestramento: { et: "in addestramento", ic: "◈" },
  pronto: { et: "pronta", ic: "✓" },
  fallito: { et: "non riuscita", ic: "✕" },
};

export default function VoceClone({ iniziali }: { iniziali: Clone[] }) {
  const [cloni, setCloni] = useState<Clone[]>(iniziali);
  const [pezzi, setPezzi] = useState<Pezzo[]>([]);
  const [nome, setNome] = useState("La mia voce");
  const [consenso, setConsenso] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [registra, setRegistra] = useState(false);
  const [passo, setPasso] = useState(0);
  const [inRegistrazione, setInRegistrazione] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const totale = pezzi.reduce((t, p) => t + p.durata, 0);
  const rumore = pezzi.length ? Math.max(...pezzi.map((p) => p.rumoreDb)) : -60;
  const clip = pezzi.length ? Math.max(...pezzi.map((p) => p.clipPct)) : 0;
  const verdetto: Verdetto = giudica({ durataSec: totale, rumoreDb: rumore, clippingPct: clip, file: pezzi.length });

  /** Le misure si prendono nel browser: qui i file sono già decodificati. */
  async function misura(file: Blob): Promise<{ durata: number; rumoreDb: number; clipPct: number }> {
    const ctx = new AudioContext();
    try {
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      const dati = buf.getChannelData(0);
      let sopra = 0;
      // Il rumore di fondo si misura nei momenti PIÙ SILENZIOSI, non sulla
      // media: la media di una voce forte in una stanza rumorosa sembra ottima.
      const finestra = Math.max(1, Math.floor(buf.sampleRate * 0.05));
      const energie: number[] = [];
      for (let i = 0; i + finestra < dati.length; i += finestra) {
        let somma = 0;
        for (let j = i; j < i + finestra; j++) {
          const v = Math.abs(dati[j]);
          if (v > 0.985) sopra++;
          somma += v * v;
        }
        energie.push(Math.sqrt(somma / finestra));
      }
      energie.sort((a, b) => a - b);
      const fondo = energie[Math.floor(energie.length * 0.1)] || 1e-6;
      return {
        durata: buf.duration,
        rumoreDb: Math.max(-90, 20 * Math.log10(fondo)),
        clipPct: (sopra / dati.length) * 100,
      };
    } finally { void ctx.close(); }
  }

  async function carica(f: Blob, nomeFile: string) {
    setBusy("carico"); setErr(null);
    try {
      const m = await misura(f);
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: nomeFile }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: f, headers: { "Content-Type": f.type || "audio/mpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const pub = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }));
      if (!pub.ok) throw new Error(pub.error);
      setPezzi((p) => [...p, { nome: nomeFile, url: pub.url, durata: m.durata, rumoreDb: m.rumoreDb, clipPct: m.clipPct }]);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  }

  async function avviaRegistrazione() {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false } });
      chunks.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: "audio/webm" });
        await carica(blob, `registrazione-${passo + 1}.webm`);
        setPasso((p) => Math.min(p + 1, SCRIPT_GUIDATO.length - 1));
      };
      rec.current = mr; mr.start();
      setInRegistrazione(true);
    } catch (e) {
      setErr(`Microfono non disponibile: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  function fermaRegistrazione() {
    rec.current?.stop();
    setInRegistrazione(false);
  }

  useEffect(() => () => { rec.current?.stream?.getTracks().forEach((t) => t.stop()); }, []);

  async function clona() {
    if (!verdetto.ok || !consenso || busy) return;
    setBusy("clono"); setErr(null); setMsg(null);
    try {
      const r = await leggiJson(await fetch("/api/studio/voce/clone", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, file: pezzi.map((p) => p.url), durata: Math.round(totale), consenso: true }),
      }));
      if (!r.ok) { setErr(r.error ?? "Clonazione non riuscita"); return; }
      setMsg("Voce clonata: da adesso le scene la usano in automatico.");
      setPezzi([]); setConsenso(false);
      const g = await leggiJson(await fetch("/api/studio/voce/clone"));
      if (g.ok) setCloni(g.cloni);
    } finally { setBusy(null); }
  }

  async function elimina(c: Clone) {
    if (!confirm(`Eliminare «${c.nome}»? La voce viene cancellata anche dal fornitore, e le ad che la usavano non potranno più rigenerare il parlato.`)) return;
    setBusy(`del-${c.id}`);
    const r = await leggiJson(await fetch("/api/studio/voce/clone", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id: c.id }),
    }));
    setBusy(null);
    if (r.ok) setCloni((cur) => cur.filter((x) => x.id !== c.id));
    else setErr(r.error ?? "Non eliminata");
  }

  const s = SCRIPT_GUIDATO[passo];

  return (
    <div className="vc">
      {cloni.length > 0 && (
        <div className="vc-mie">
          {cloni.map((c) => {
            const st = STATI[c.status] ?? { et: c.status, ic: "•" };
            return (
              <div key={c.id} className={`vc-clone s-${c.status}`}>
                <span className="vc-ic">{st.ic}</span>
                <b>{c.nome}</b>
                <em>{st.et}{c.sample_duration_sec ? ` · ${Math.round(c.sample_duration_sec / 60)} min di campioni` : ""}</em>
                {c.errore && <em className="vc-err">{c.errore}</em>}
                <button type="button" className="rf-del" title="Elimina la voce"
                  disabled={busy === `del-${c.id}`} onClick={() => void elimina(c)}>🗑</button>
              </div>
            );
          })}
        </div>
      )}

      <div className="vc-nuova">
        <div className="vc-modi">
          <button type="button" className={!registra ? "on" : ""} onClick={() => setRegistra(false)}>↑ Carico dei file</button>
          <button type="button" className={registra ? "on" : ""} onClick={() => setRegistra(true)}>● Registro adesso</button>
        </div>

        {registra ? (
          <div className="vc-script">
            <div className="vc-script-t">
              <b>{passo + 1}/{SCRIPT_GUIDATO.length} · {s.titolo}</b>
              <em>{s.perche}</em>
            </div>
            <p className="vc-script-testo">{s.testo}</p>
            <div className="vc-script-az">
              {!inRegistrazione ? (
                <button className="sb-all" type="button" onClick={() => void avviaRegistrazione()} disabled={!!busy}>
                  ● Registra questo pezzo
                </button>
              ) : (
                <button className="tk-btn vc-stop" type="button" onClick={fermaRegistrazione}>■ Fermo e salvo</button>
              )}
              <button className="tk-btn" type="button" disabled={inRegistrazione || passo >= SCRIPT_GUIDATO.length - 1}
                onClick={() => setPasso((p) => Math.min(p + 1, SCRIPT_GUIDATO.length - 1))}>Salta →</button>
            </div>
          </div>
        ) : (
          <div className="vc-carica">
            <input type="file" accept="audio/*" multiple hidden ref={fileRef}
              onChange={async (e) => {
                for (const f of Array.from(e.target.files ?? [])) await carica(f, f.name);
                e.target.value = "";
              }} />
            <button className="sb-all" type="button" onClick={() => fileRef.current?.click()} disabled={!!busy}>
              {busy === "carico" ? "Carico…" : "↑ Scegli i file audio"}
            </button>
            <em>mp3, wav, m4a — anche più file, fino a due ore in tutto. Vanno bene registrazioni vecchie, purché sia la tua voce da sola.</em>
          </div>
        )}

        {pezzi.length > 0 && (
          <>
            <div className="vc-pezzi">
              {pezzi.map((p, i) => (
                <span key={i} className="vc-pezzo">
                  ♪ {p.nome.slice(0, 22)} · {Math.round(p.durata)}s
                  <button type="button" onClick={() => setPezzi((x) => x.filter((_, k) => k !== i))} aria-label="Togli">✕</button>
                </span>
              ))}
            </div>

            <div className="vc-barra">
              <div className="vc-barra-t">
                <b>{verdetto.punteggio}/100</b>
                <span>
                  {Math.floor(totale / 60)}m {Math.round(totale % 60)}s di parlato
                  {totale < MINIMO_SEC ? ` · minimo ${MINIMO_SEC}s` : totale < CONSIGLIATO_SEC ? ` · ottimo da ${CONSIGLIATO_SEC / 60} min` : " · ottimo"}
                </span>
              </div>
              <div className="vc-barra-g"><i style={{ width: `${verdetto.punteggio}%` }} /></div>
              {verdetto.problemi.map((p, i) => <p key={i} className="vc-problema">⚠ {p}</p>)}
              {verdetto.consigli.map((c, i) => <p key={i} className="vc-consiglio">{c}</p>)}
            </div>

            <div className="vc-via">
              <input className="vc-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome della voce" />
              <label className="vc-consenso">
                <input type="checkbox" checked={consenso} onChange={(e) => setConsenso(e.target.checked)} />
                <span>Dichiaro che questa è la mia voce (o ho il permesso di chi parla) e autorizzo la creazione di un clone vocale. Il consenso viene registrato con data e ora, e la voce si può cancellare quando vuoi.</span>
              </label>
              <button className="sb-all" type="button" disabled={!verdetto.ok || !consenso || !!busy} onClick={() => void clona()}>
                {busy === "clono" ? "Clono la voce…" : "✦ Crea il clone"}
              </button>
            </div>
          </>
        )}

        {msg && <div className="sb-msg">{msg}</div>}
        {err && <div className="mk-errore">{err}</div>}
      </div>
    </div>
  );
}
