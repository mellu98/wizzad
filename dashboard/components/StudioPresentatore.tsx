"use client";

import { useEffect, useRef, useState } from "react";
import type { AssetLite } from "@/components/AssetDialog";
import { STILI_AD } from "@/lib/studio/styles";
import { EMOZIONI } from "@/lib/studio/emozioni";
import { leggiJson } from "@/lib/leggi-json";

type VoceEleven = { voice_id: string; name: string; labels?: Record<string, string>; preview_url?: string | null };

// Il presentatore: la figura autorità che ripete il copy per tutta l'ad, su
// fondo bianco, da sovrapporre in montaggio — il «personaggino» delle ads di
// riferimento, ma nostro.
//
// Tre passi in fila, perché ogni clip costa: base (un'immagine), preview di
// 5 secondi (una clip: si giudica), tutta l'ad (una clip per scena, ognuna
// col suo pezzo di copione, voce nativa in lip-sync). Le clip NON toccano le
// scene: arrivano qui e nel materiale sciolto del Finale.

type Scena = { id: number; idx: number; speech: string | null; duration_s: number; mood?: string | null };
type Avatar = { id: number; name: string; conFoto: boolean };
type Asset = AssetLite & { created_at?: string };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function StudioPresentatore({
  progettoId, avatars, avatarId, stileId, scene, assets, stimaImmagine, stimaVideo, onGenerazione,
}: {
  progettoId: number;
  avatars: Avatar[];
  avatarId: number | null;
  stileId: string | null;
  scene: Scena[];
  assets: Asset[];
  stimaImmagine: number;
  stimaVideo: number;
  onGenerazione: () => void;
}) {
  const [avatarSel, setAvatarSel] = useState<string>(avatarId ? String(avatarId) : "");
  const [stileSel, setStileSel] = useState<string>(stileId ?? "ugc");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  // La partitura della presa lunga: un blocco per scena con copy. Tono ed
  // energia si decidono QUI, pezzo per pezzo — piatto dove serve piatto,
  // emotivo dove serve emozione. Il tono parte dall'emozione della scena.
  const [partitura, setPartitura] = useState<Record<number, { tono: string; energia: string }>>({});
  const [apriPartitura, setApriPartitura] = useState(false);
  // Lo sfondo della base: bianco da scontornare, green, un ambiente caricato,
  // o un prompt che il sistema monta in regia. Vive nella base: tutte le clip
  // partono da lì e se lo portano dietro.
  const [sfondoTipo, setSfondoTipo] = useState<"bianco" | "green" | "immagine" | "prompt">("bianco");
  const [sfondoUrl, setSfondoUrl] = useState("");
  const [sfondoPrompt, setSfondoPrompt] = useState("");
  const [caricandoSfondo, setCaricandoSfondo] = useState(false);
  // L'ambiente generato su misura: si descrive il posto, escono tavole VUOTE
  // (spazio libero al centro per il presentatore) e se ne sceglie una.
  const [ambApri, setAmbApri] = useState(false);
  const [ambPrompt, setAmbPrompt] = useState("");
  // La voce della preview e della presa unica. Vuoto = catena di coerenza
  // (avatar → progetto). In italiano la qualità la fa la VOCE: qui si sceglie
  // con le orecchie, dal provino, prima di pagare la clip.
  const [voci, setVoci] = useState<VoceEleven[]>([]);
  const [voceSel, setVoceSel] = useState("");
  const provinoRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/studio/voci").then(leggiJson)
      .then((j) => { if (vivo && j.ok) setVoci((j.voci ?? []) as VoceEleven[]); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);
  const provino = () => {
    const v = voci.find((x) => x.voice_id === voceSel);
    if (!v?.preview_url) return;
    provinoRef.current?.pause();
    provinoRef.current = new Audio(v.preview_url);
    void provinoRef.current.play().catch(() => {});
  };
  async function caricaSfondo(file: File) {
    setCaricandoSfondo(true); setMsg(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name, content_type: file.type }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "image/jpeg" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const pub = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
      }));
      if (!pub.ok) throw new Error(pub.error);
      setSfondoUrl(String(pub.url));
    } catch (e) {
      setMsg("Sfondo non caricato: " + (e instanceof Error ? e.message : String(e)));
    } finally { setCaricandoSfondo(false); }
  }
  const bloccoDi = (s: Scena) => partitura[s.id] ?? { tono: s.mood ?? "", energia: "naturale" };
  const toccaBlocco = (id: number, patch: Partial<{ tono: string; energia: string }>) =>
    setPartitura((cur) => {
      const s = scene.find((x) => x.id === id);
      const base = cur[id] ?? { tono: s?.mood ?? "", energia: "naturale" };
      return { ...cur, [id]: { ...base, ...patch } };
    });

  const base = assets.find((a) => a.op === "presentatore_base" && a.kind !== "video") ?? null;
  const ambienti = assets.filter((a) => a.op === "presentatore_ambiente" && a.kind !== "video");
  const prova = assets.find((a) => a.op === "presentatore_prova" && a.kind === "video") ?? null;
  const lunghi = assets.filter((a) => a.op === "presentatore_lungo" && a.kind === "video");
  const clips = assets.filter((a) => a.op === "presentatore" && a.kind === "video");
  const conCopy = scene.filter((s) => (s.speech ?? "").trim());
  // Il tempo stimato della presa unica: il copione alla velocità del parlato.
  const paroleTot = conCopy.reduce((n, s) => n + (s.speech ?? "").trim().split(/\s+/).length, 0);
  const secondiStimati = Math.max(10, Math.round(paroleTot / 2.6));

  async function chiama(azione: string, fatto: (j: Record<string, unknown>) => string) {
    if (busy) return;
    setBusy(azione); setMsg(null);
    try {
      const r = await fetch("/api/studio/presentatore", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          progetto_id: progettoId, azione,
          ...(avatarSel ? { avatar_id: Number(avatarSel) } : {}),
          stile: stileSel,
          ...(azione === "base" ? {
            sfondo: {
              tipo: sfondoTipo,
              ...(sfondoTipo === "immagine" ? { url: sfondoUrl } : {}),
              ...(sfondoTipo === "prompt" ? { prompt: sfondoPrompt.trim() } : {}),
            },
          } : {}),
          // L'ambiente su misura: solo la descrizione, il personaggio NON c'è.
          ...(azione === "ambiente" ? { sfondo: { prompt: ambPrompt.trim() } } : {}),
          // La voce scelta a mano scavalca la catena avatar → progetto.
          ...(voceSel && (azione === "preview" || azione === "lungo") ? { voice_id: voceSel } : {}),
          // La partitura entra solo nella presa lunga: blocchi in ordine di
          // scena, ognuno col suo testo, tono ed energia.
          ...(azione === "lungo" ? {
            partitura: conCopy.map((s) => {
              const b = bloccoDi(s);
              return { testo: (s.speech ?? "").trim(), tono: b.tono || null, energia: b.energia };
            }),
          } : {}),
        }),
      });
      const j = await leggiJson(r).catch(() => ({ ok: false, error: "Risposta non valida" }));
      setMsg(j.ok ? fatto(j) : `Non parte: ${j.error}`);
      if (j.ok) onGenerazione();
    } finally { setBusy(null); }
  }

  const generaBase = () => chiama("base", (j) => `Base in generazione (${eur(Number(j.stima))}): compare qui sotto appena pronta.`);
  const generaAmbiente = () => chiama("ambiente", (j) => `Ambiente in generazione (${eur(Number(j.stima))}): compare qui sotto, poi lo scegli come sfondo. Puoi farne più d'uno.`);
  const generaPreview = () => chiama("preview", (j) => `Preview avviata (${eur(Number(j.stima))}) con la voce vera${j.voce ? ` (${j.voce})` : ""}: giudica volto, stile E voce prima di lanciare la presa unica.`);
  const generaLungo = () => {
    if (!confirm(`Genero la PRESA UNICA: la voce dice tutto il copione (~${secondiStimati}s) e il presentatore lo recita in un video solo, su bianco. Solo bocca e braccia si muovono. Può impiegare parecchi minuti. Procedo?`)) return;
    void chiama("lungo", (j) => `Presa unica avviata: ~${j.durata}s di video (${eur(Number(j.stima))} prenotati, il reale dai crediti). È il job più lento dello Studio: lascialo lavorare, compare qui da solo.`);
  };
  const generaTutte = () => {
    if (!confirm(`Genero ${conCopy.length} clip del presentatore (~${eur(conCopy.length * stimaVideo)}), una per scena, ognuna col suo pezzo di copione. Procedo?`)) return;
    void chiama("tutte", (j) => `${j.avviate}/${j.totali} clip avviate: arrivano qui e nel materiale del Finale.${j.errori ? ` Non partite: ${(j.errori as string[])[0]}` : ""}`);
  };

  return (
    <div className="pres">
      <div className="panel-head">
        <h3>Il presentatore — figura autorità</h3>
        <span className="tk-muted">
          l&apos;avatar ripete il copione su fondo bianco, con la sua voce in lip-sync: un livello da sovrapporre in montaggio
        </span>
      </div>

      <div className="pres-riga">
        <select className="sb-voice" value={avatarSel} onChange={(e) => setAvatarSel(e.target.value)} title="Chi presenta">
          <option value="">Scegli l&apos;avatar…</option>
          {avatars.map((a) => (
            <option key={a.id} value={a.id} disabled={!a.conFoto}>{a.name}{a.conFoto ? "" : " — senza foto"}</option>
          ))}
        </select>
        <select className="sb-voice" value={stileSel} onChange={(e) => setStileSel(e.target.value)} title="In quale stile">
          {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
        </select>

        <button className="tk-btn" type="button"
          disabled={!!busy || !avatarSel || (sfondoTipo === "immagine" && !sfondoUrl) || (sfondoTipo === "prompt" && !sfondoPrompt.trim())}
          onClick={generaBase}
          title="L'immagine del presentatore sullo sfondo scelto: è lo start di ogni clip, ed è ciò che tiene volto e inquadratura identici">
          {busy === "base" ? "…" : `1 · Base · ${eur(stimaImmagine)}`}
        </button>
        <button className="tk-btn" type="button" disabled={!!busy || !base} onClick={generaPreview}
          title={base ? "Una clip di ~5 secondi con l'inizio del copione, la VOCE VERA (ElevenLabs) e lo stesso motore della presa unica: quello che senti qui è quello che avrai" : "Prima serve la base"}>
          {busy === "preview" ? "…" : `2 · Preview 5s · ~${eur(0.30)}`}
        </button>
        <button className="sb-all" type="button" disabled={!!busy || !base || conCopy.length === 0} onClick={generaLungo}
          title={conCopy.length === 0 ? "Nessuna scena con copy" : "La voce dice tutto il copione e InfiniteTalk anima la base per l'intera durata: un video solo, solo bocca e braccia in movimento"}>
          {busy === "lungo" ? "Avvio…" : `3 · 🎬 Presa unica · ~${secondiStimati}s · ~${eur(Math.max(1, Math.ceil(secondiStimati / 10)) * 0.30)}`}
        </button>
        <button className="tk-btn" type="button" disabled={!!busy || !base || conCopy.length === 0} onClick={generaTutte}
          title={conCopy.length === 0 ? "Nessuna scena con copy" : "In alternativa: una clip per scena, col suo pezzo di copione (voce nativa del modello video)"}>
          {busy === "tutte" ? "Avvio…" : `oppure ${conCopy.length} clip · ~${eur(conCopy.length * stimaVideo)}`}
        </button>
      </div>

      {/* ── La voce ──────────────────────────────────────────────────────────
          Preview e presa unica parlano con ElevenLabs: la qualità — in
          italiano più che altrove — la fa la VOCE scelta, non il motore.
          Si ascolta il provino PRIMA di pagare la clip. Vuoto = la voce
          dell'avatar, o del progetto. */}
      {voci.length > 0 && (
        <div className="an-scelte pres-voce">
          <label className="sb-scelta">
            <span className="sb-scelta-l">Voce (preview e presa unica)</span>
            <select className="sb-voice" value={voceSel} onChange={(e) => setVoceSel(e.target.value)}>
              <option value="">— quella dell&apos;avatar / progetto —</option>
              {voci.map((v) => (
                <option key={v.voice_id} value={v.voice_id}>
                  {v.name}{v.labels?.language ? ` · ${v.labels.language}` : ""}{v.labels?.accent ? ` · ${v.labels.accent}` : ""}
                </option>
              ))}
            </select>
          </label>
          <button className="tk-btn" type="button" style={{ alignSelf: "flex-end" }}
            disabled={!voci.find((v) => v.voice_id === voceSel)?.preview_url}
            onClick={provino}
            title="Il provino ufficiale della voce: una voce si sceglie con le orecchie, non dal nome">
            ▶ Provino
          </button>
          <span className="lav-passo-nota" style={{ alignSelf: "flex-end", maxWidth: 380 }}>
            Se l&apos;italiano suona male, il colpevole è quasi sempre una voce non nativa:
            provane una italiana dal provino e scavalca qui la voce dell&apos;avatar.
          </span>
        </div>
      )}

      {/* ── Lo sfondo della base ────────────────────────────────────────────
          Si sceglie PRIMA di generare la base, perché ci vive dentro: bianco
          o green da scontornare, un ambiente caricato, o un prompt che il
          sistema monta in regia (profondità, fuoco, luce coerente). */}
      <div className="prt pres-sfondo">
        <div className="an-scelte">
          <label className="sb-scelta">
            <span className="sb-scelta-l">Sfondo della base</span>
            <select className="sb-mani" value={sfondoTipo} onChange={(e) => setSfondoTipo(e.target.value as typeof sfondoTipo)}>
              <option value="bianco">⬜ bianco — si scontorna in montaggio</option>
              <option value="green">🟩 greenscreen — chroma key</option>
              <option value="immagine">🖼 immagine ambiente — la carichi tu</option>
              <option value="prompt">✍ prompt — lo descrivi, diventa regia</option>
            </select>
          </label>
          {sfondoTipo === "immagine" && (
            <label className="tk-btn" style={{ alignSelf: "flex-end" }}>
              {caricandoSfondo ? "Carico…" : sfondoUrl ? "↻ Cambia immagine" : "📤 Carica l'ambiente"}
              <input type="file" accept="image/*" hidden
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaSfondo(f); e.currentTarget.value = ""; }} />
            </label>
          )}
          {sfondoTipo === "immagine" && (
            <button className="tk-btn" type="button" style={{ alignSelf: "flex-end" }}
              onClick={() => setAmbApri((a) => !a)}
              title="Non hai una foto dell'ambiente? Descrivilo e generane quante versioni vuoi: sono tavole VUOTE, con lo spazio al centro per il presentatore">
              {ambApri ? "▾" : "✨"} Crea l&apos;ambiente
            </button>
          )}
          {sfondoTipo === "immagine" && sfondoUrl && (
            <span className="av-peek-item" style={{ alignSelf: "flex-end" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sfondoUrl} alt="ambiente" />
            </span>
          )}
        </div>

        {/* Il flow per crearsi l'ambiente: descrizione → tavole vuote → si
            sceglie quella giusta come sfondo della base. Ogni generazione è
            un'immagine normale (centesimi): se ne fanno finché non convince. */}
        {sfondoTipo === "immagine" && ambApri && (
          <div className="an-campo" style={{ marginTop: 8 }}>
            <textarea value={ambPrompt} onChange={(e) => setAmbPrompt(e.target.value)}
              placeholder="Com'è il posto: es. studio medico moderno, scrivania in legno, luce calda dalla finestra, poster anatomici sfocati dietro" />
            <div className="an-scelte" style={{ marginTop: 6 }}>
              <button className="tk-btn" type="button" disabled={!!busy || !ambPrompt.trim()} onClick={generaAmbiente}>
                {busy === "ambiente" ? "…" : `✨ Genera l'ambiente · ${eur(stimaImmagine)}`}
              </button>
              <span className="lav-passo-nota" style={{ alignSelf: "center" }}>
                Esce una tavola SENZA persone, composta per lasciare il centro al presentatore.
                Generane più versioni e scegli sotto quella giusta.
              </span>
            </div>
          </div>
        )}
        {sfondoTipo === "immagine" && ambienti.length > 0 && (
          <div className="pres-amb">
            {ambienti.map((a) => (
              <button key={a.id} type="button"
                className={`pres-amb-item${sfondoUrl === a.url ? " sel" : ""}`}
                onClick={() => setSfondoUrl(sfondoUrl === a.url ? "" : a.url)}
                title={sfondoUrl === a.url ? "È lo sfondo scelto — clicca per toglierlo" : "Usa questo ambiente come sfondo della base"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt="" loading="lazy" />
                {sfondoUrl === a.url && <span className="pres-amb-sel">✓ sfondo</span>}
              </button>
            ))}
          </div>
        )}
        {sfondoTipo === "prompt" && (
          <div className="an-campo" style={{ marginTop: 8 }}>
            <textarea value={sfondoPrompt} onChange={(e) => setSfondoPrompt(e.target.value)}
              placeholder="Com'è l'ambiente: es. studio medico moderno, luce calda dalla finestra, scaffale sfocato dietro" />
            <span className="lav-passo-nota" style={{ marginTop: 4 }}>
              Il sistema lo monta in regia: profondità fotografica, ambiente sfocato dietro il soggetto,
              luce coerente sul presentatore, niente testo. Tu descrivi il posto, la regia la fa lui.
            </span>
          </div>
        )}
      </div>

      {/* ── La partitura ─────────────────────────────────────────────────────
          Un blocco per pezzo di copione: dove enfatizzare e dove no si decide
          QUI, prima di pagare la presa. «Piatto» è una scelta come le altre —
          non un difetto del modello, non un default nascosto. */}
      {conCopy.length > 0 && (
        <div className="prt">
          <button className="lav-cop-toggle prt-toggle" type="button" onClick={() => setApriPartitura((a) => !a)}>
            {apriPartitura ? "▾" : "▸"} Partitura della presa unica
            <span className="lav-cop-hint">tono ed energia dei gesti, blocco per blocco — cosa enfatizzare, cosa tenere piatto</span>
          </button>
          {apriPartitura && (
            <div className="prt-blocchi">
              {(() => {
                const totParole = conCopy.reduce((n, s) => n + (s.speech ?? "").trim().split(/\s+/).length, 0) || 1;
                let cursore = 0;
                const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
                return conCopy.map((s) => {
                  const b = bloccoDi(s);
                  const parole = (s.speech ?? "").trim().split(/\s+/).length;
                  const da = cursore;
                  cursore += (parole / totParole) * secondiStimati;
                  return (
                    <div className="prt-blocco" key={s.id}>
                      <span className="prt-tempo">{mmss(da)}–{mmss(cursore)}</span>
                      <p className="prt-testo" title={s.speech ?? ""}>{(s.speech ?? "").trim()}</p>
                      <label className="sb-scelta">
                        <span className="sb-scelta-l">Tono</span>
                        <select className="sb-mani" value={b.tono} onChange={(e) => toccaBlocco(s.id, { tono: e.target.value })}>
                          <option value="">🎯 neutro naturale</option>
                          <option value="piatto">🧊 piatto, volutamente</option>
                          <optgroup label="Il problema addosso">
                            {EMOZIONI.filter((e) => e.gruppo === "negativa").map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                          </optgroup>
                          <optgroup label="La soluzione addosso">
                            {EMOZIONI.filter((e) => e.gruppo === "positiva").map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                          </optgroup>
                        </select>
                      </label>
                      <label className="sb-scelta">
                        <span className="sb-scelta-l">Gesti</span>
                        <select className="sb-mani" value={b.energia} onChange={(e) => toccaBlocco(s.id, { energia: e.target.value })}>
                          <option value="fermo">🧊 fermo</option>
                          <option value="naturale">🙂 naturale</option>
                          <option value="energico">⚡ energico</option>
                        </select>
                      </label>
                    </div>
                  );
                });
              })()}
              <p className="mt-nota">
                I tempi sono stimati sulle parole e si riallineano sulla durata vera dell&apos;audio. Il tono parte
                dall&apos;emozione della scena, se c&apos;era: qui lo rifinisci per la recita del presentatore.
              </p>
            </div>
          )}
        </div>
      )}

      {msg && <p className="sb-msg" style={{ marginTop: 8 }}>{msg}</p>}

      {(base || prova || lunghi.length > 0 || clips.length > 0) && (
        <div className="pres-galleria">
          {lunghi.map((c) => (
            <figure className="sb-lib-item" key={c.id}>
              <video src={c.url} controls preload="metadata" />
              <figcaption><b>🎬 Presa unica</b> · tutto il copione, voce vera · scaricala finché l&apos;URL è vivo</figcaption>
            </figure>
          ))}
          {base && (
            <figure className="sb-lib-item">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={base.url} alt="Base del presentatore" loading="lazy" />
              <figcaption><b>Base</b> · lo start di ogni clip</figcaption>
            </figure>
          )}
          {prova && (
            <figure className="sb-lib-item">
              <video src={prova.url} controls preload="metadata" />
              <figcaption><b>Preview 5s</b> · giudica qui, poi lancia il resto</figcaption>
            </figure>
          )}
          {clips.map((c, i) => (
            <figure className="sb-lib-item" key={c.id}>
              <video src={c.url} controls preload="metadata" />
              <figcaption><b>Clip {clips.length - i}</b>{c.prompt ? ` · ${c.prompt.slice(0, 60)}…` : ""}</figcaption>
            </figure>
          ))}
        </div>
      )}

      <p className="mt-nota" style={{ marginTop: 8 }}>
        Lo <b>sfondo vive nella base</b>: bianco o green si scontornano in montaggio e il presentatore
        si appoggia sopra l&apos;ad nell&apos;angolo che vuoi; un ambiente (caricato o generato qui) resta
        nella clip così com&apos;è. La <b>preview parla con la voce vera</b> (ElevenLabs + InfiniteTalk,
        gli stessi della presa unica): se lì la voce non convince, cambiala dal selettore prima di
        pagare la corsa intera. La <b>presa unica</b> è la strada giusta per il video lungo: prima
        si sintetizza la voce intera (ElevenLabs, con la voce dell&apos;avatar o del progetto), poi
        InfiniteTalk anima l&apos;immagine base per tutta la durata dell&apos;audio — camera ferma, un
        file solo lungo quanto il copione, recitato secondo la partitura. Le clip per scena restano
        l&apos;alternativa quando vuoi spezzare in montaggio.
      </p>
    </div>
  );
}
