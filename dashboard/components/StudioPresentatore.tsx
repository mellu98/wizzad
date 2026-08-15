"use client";

import { useState } from "react";
import type { AssetLite } from "@/components/AssetDialog";
import { STILI_AD } from "@/lib/studio/styles";
import { EMOZIONI } from "@/lib/studio/emozioni";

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
  const bloccoDi = (s: Scena) => partitura[s.id] ?? { tono: s.mood ?? "", energia: "naturale" };
  const toccaBlocco = (id: number, patch: Partial<{ tono: string; energia: string }>) =>
    setPartitura((cur) => {
      const s = scene.find((x) => x.id === id);
      const base = cur[id] ?? { tono: s?.mood ?? "", energia: "naturale" };
      return { ...cur, [id]: { ...base, ...patch } };
    });

  const base = assets.find((a) => a.op === "presentatore_base" && a.kind !== "video") ?? null;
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
      const j = await r.json().catch(() => ({ ok: false, error: "Risposta non valida" }));
      setMsg(j.ok ? fatto(j) : `Non parte: ${j.error}`);
      if (j.ok) onGenerazione();
    } finally { setBusy(null); }
  }

  const generaBase = () => chiama("base", (j) => `Base in generazione (${eur(Number(j.stima))}): compare qui sotto appena pronta.`);
  const generaPreview = () => chiama("preview", (j) => `Preview di 5s avviata (${eur(Number(j.stima))}): giudica volto, stile e resa prima di lanciare la presa unica.`);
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

        <button className="tk-btn" type="button" disabled={!!busy || !avatarSel} onClick={generaBase}
          title="L'immagine del presentatore su bianco: è lo start di ogni clip, ed è ciò che tiene volto e inquadratura identici">
          {busy === "base" ? "…" : `1 · Base · ${eur(stimaImmagine)}`}
        </button>
        <button className="tk-btn" type="button" disabled={!!busy || !base} onClick={generaPreview}
          title={base ? "Una clip di 5 secondi con l'inizio del copione: si giudica prima di pagare tutta la corsa" : "Prima serve la base"}>
          {busy === "preview" ? "…" : `2 · Preview 5s · ~${eur(stimaVideo)}`}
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
        Il fondo resta <b>bianco puro</b> apposta: in montaggio si scontorna e il presentatore si
        appoggia sopra l&apos;ad, nell&apos;angolo che vuoi. La <b>presa unica</b> è la strada giusta
        per il video lungo: prima si sintetizza la voce intera (ElevenLabs, con la voce del
        progetto), poi InfiniteTalk anima l&apos;immagine base per tutta la durata dell&apos;audio —
        solo bocca e braccia si muovono, camera ferma, un file solo lungo quanto il copione.
        Le clip per scena restano l&apos;alternativa quando vuoi spezzare in montaggio.
      </p>
    </div>
  );
}
