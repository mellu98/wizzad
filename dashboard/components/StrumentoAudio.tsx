"use client";

// I tre strumenti audio di ElevenLabs: pulisci l'audio, effetti sonori,
// cambia voce. Un componente solo perché il gesto è lo stesso — un
// ingresso, un bottone, un file da ascoltare e scaricare — e cambia solo
// cosa si chiede in ingresso.
//
// Sotto, gli ultimi fatti con lo stesso strumento: il file sta in libreria,
// e ricaricare la pagina non deve farlo sparire da sotto gli occhi.

import { useCallback, useEffect, useState } from "react";
import { leggiJson } from "@/lib/leggi-json";
import { caricaFile } from "@/lib/carica-file";

type Tipo = "isola" | "effetto" | "cambia_voce";
type Voce = { voice_id: string; name: string };
type Recente = { id: number; url: string; prompt: string | null; created_at: string };

// Gli effetti che un'ad e-commerce chiede più spesso: un clic li mette nel
// campo, poi si ritoccano. Una pagina vuota costringe a inventare le parole.
const SPUNTI = [
  "Pacco di cartone che si apre, nastro adesivo strappato",
  "Swoosh veloce di transizione",
  "Notifica di un nuovo ordine sul telefono",
  "Sveglia che suona al mattino",
  "Tappo di una bottiglia che si svita",
  "Folla che applaude",
];

async function post(body: unknown) {
  return leggiJson(await fetch("/api/studio/strumenti", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }));
}

export default function StrumentoAudio({ tipo }: { tipo: Tipo }) {
  const [file, setFile] = useState<File | null>(null);
  const [testo, setTesto] = useState("");
  const [durata, setDurata] = useState("");
  const [loop, setLoop] = useState(false);
  const [aderenza, setAderenza] = useState(0.3);
  const [voci, setVoci] = useState<Voce[]>([]);
  const [voce, setVoce] = useState("");
  const [togliRumore, setTogliRumore] = useState(true);
  const [fase, setFase] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [uscita, setUscita] = useState<string | null>(null);
  const [recenti, setRecenti] = useState<Recente[]>([]);

  const carica = useCallback(async () => {
    const r = await post({ azione: "recenti", tipo });
    if (r.ok) setRecenti((r.audio ?? []) as Recente[]);
  }, [tipo]);

  useEffect(() => {
    void carica();
    if (tipo === "cambia_voce") {
      void (async () => {
        const r = await leggiJson(await fetch("/api/studio/voci"));
        if (r.ok) setVoci(r.voci ?? []);
      })();
    }
  }, [carica, tipo]);

  const pronto = tipo === "effetto" ? testo.trim().length > 2 : !!file;

  async function vai() {
    setErr(null); setUscita(null);
    let url: string | undefined;
    if (tipo !== "effetto") {
      if (!file) return;
      setFase("Carico il file…");
      const up = await caricaFile(file);
      if (!up.ok) { setErr(`Caricamento non riuscito: ${up.error}`); setFase(null); return; }
      url = up.url;
    }
    setFase(tipo === "effetto" ? "Genero l'effetto…" : tipo === "isola" ? "Pulisco l'audio…" : "Cambio la voce…");
    const r = await post(tipo === "effetto"
      ? { azione: "effetto", testo, durata: durata ? Number(durata) : undefined, loop, aderenza }
      : tipo === "isola"
        ? { azione: "isola", url }
        : { azione: "cambia_voce", url, voce: voce || undefined, togli_rumore: togliRumore });
    setFase(null);
    if (!r.ok) { setErr(r.error); return; }
    setUscita(r.url);
    void carica();
  }

  const bottone = tipo === "effetto" ? "Genera l'effetto" : tipo === "isola" ? "Pulisci l'audio" : "Cambia la voce";

  return (
    <div className="stm-corpo">
      <section className="strum-card">
        {tipo === "effetto" ? (
          <>
            <label className="stm-etichetta" htmlFor="fx-testo">Che suono vuoi</label>
            <textarea id="fx-testo" rows={3} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Descrivilo come lo diresti a un fonico: cosa, dove, quanto forte." />
            <div className="stm-spunti" aria-label="Spunti">
              {SPUNTI.map((s) => <button key={s} type="button" className="stm-chip" onClick={() => setTesto(s)}>{s}</button>)}
            </div>
            <div className="stm-opzioni">
              <label>Durata
                <select className="sb-mani" value={durata} onChange={(e) => setDurata(e.target.value)}>
                  <option value="">La sceglie lui</option>
                  {[1, 2, 3, 5, 8, 10, 15, 20, 30].map((s) => <option key={s} value={s}>{s} secondi</option>)}
                </select>
              </label>
              <label className="stm-check"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> In loop (per un sottofondo)</label>
              <label>Quanto seguire la descrizione
                <input type="range" min={0} max={1} step={0.1} value={aderenza} onChange={(e) => setAderenza(Number(e.target.value))} aria-valuetext={`${Math.round(aderenza * 100)}%`} />
                <span className="pgd-nota">{aderenza < 0.35 ? "libero" : aderenza < 0.7 ? "fedele" : "alla lettera"}</span>
              </label>
            </div>
          </>
        ) : (
          <>
            <label className="stm-drop">
              <input type="file" accept="audio/*,video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <span>{file ? file.name : tipo === "isola" ? "Scegli l'audio o il video da pulire" : "Scegli la registrazione da rifare con un'altra voce"}</span>
            </label>
            <p className="pgd-nota">Audio o video, fino a 60 MB.</p>
            {tipo === "cambia_voce" && (
              <div className="stm-opzioni">
                <label>Voce di arrivo
                  <select className="sb-mani" value={voce} onChange={(e) => setVoce(e.target.value)}>
                    <option value="">Voce predefinita del brand</option>
                    {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
                  </select>
                </label>
                <label className="stm-check"><input type="checkbox" checked={togliRumore} onChange={(e) => setTogliRumore(e.target.checked)} /> Togli anche il rumore di fondo</label>
              </div>
            )}
          </>
        )}
        <div className="strum-riga">
          <button className="btn primary" type="button" disabled={!pronto || !!fase} onClick={() => void vai()}>{fase ? "Un momento…" : bottone}</button>
          {fase && <span className="pgd-nota" role="status">{fase}</span>}
        </div>
        {err && <p className="pgd-warn" role="alert">{err}</p>}
        {uscita && (
          <div className="stm-esito">
            <audio controls src={uscita} />
            <p className="pgd-nota">Fatto, ed è in libreria. <a href={uscita} target="_blank" rel="noreferrer" download>Scarica l&apos;MP3</a></p>
          </div>
        )}
      </section>

      {recenti.length > 0 && (
        <section className="strum-card">
          <h3 className="stm-sotto">Gli ultimi fatti qui</h3>
          <ul className="stm-recenti">
            {recenti.map((r) => (
              <li key={r.id}>
                <audio controls preload="none" src={r.url} />
                <span>{(r.prompt ?? "").slice(0, 90)}</span>
                <a href={r.url} target="_blank" rel="noreferrer" download>Scarica</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
