"use client";

// Il tavolo di lavoro di una sorgente: trascrivi → analizza → approva → monta.
//
// L'anteprima di un momento non renderizza niente: riproduce la sorgente
// dal secondo giusto e si ferma alla fine della finestra. È il modo onesto di
// far giudicare un taglio prima di pagarne il montaggio — quello che vedi è
// esattamente ciò che finirà nella clip.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { TEMPLATE_CLIP, templateById } from "@/lib/clipping/template";
import { mmss } from "@/lib/clipping/sottotitoli";

type Momento = {
  id: number; idx: number; da: number; a: number;
  titolo: string | null; hook: string | null; perche: string | null;
  punteggio: number | null; stato: string; template: string | null;
};
type Progetto = {
  id: number; name: string; source_url: string | null; durata_s: number | null;
  status: string; transcript: string | null; parole: { testo: string; da: number; a: number }[];
};

export default function ClipProgetto({ progetto, momenti: iniziali }: { progetto: Progetto; momenti: Momento[] }) {
  const router = useRouter();
  const t = useT();
  const [momenti, setMomenti] = useState<Momento[]>(iniziali);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [quanti, setQuanti] = useState(5);
  const [sottotitoli, setSottotitoli] = useState<Record<number, { testo: string; righe: { testo: string }[] }>>({});
  const video = useRef<HTMLVideoElement | null>(null);
  const stopA = useRef<number | null>(null);

  const haParole = (progetto.parole ?? []).length > 0;
  const approvati = momenti.filter((m) => m.stato === "approvato");

  async function post(body: unknown, rotta = "/api/clip/momenti") {
    const r = await fetch(rotta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await r.json(); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // L'anteprima: si salta al secondo del momento e ci si ferma alla fine.
  const guarda = useCallback((m: Momento) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = Number(m.da);
    stopA.current = Number(m.a);
    void v.play().catch(() => {});
    v.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const tick = () => { if (stopA.current != null && v.currentTime >= stopA.current) { v.pause(); stopA.current = null; } };
    v.addEventListener("timeupdate", tick);
    return () => v.removeEventListener("timeupdate", tick);
  }, []);

  async function trascrivi() {
    if (busy) return;
    setBusy("trascrivi"); setMsg(t("Trascrivo la sorgente parola per parola: su un video lungo ci vuole qualche minuto."));
    const j = await post({ azione: "trascrivi", id: progetto.id }, "/api/clip/progetto");
    setMsg(j.ok ? `${t("Trascritta:")} ${j.parole} ${t("parole")}, ${mmss(j.durata)}.` : `${t("Non trascritta:")} ${j.error}`);
    setBusy(null);
    if (j.ok) router.refresh();
  }

  async function analizza() {
    if (busy) return;
    setBusy("analizza"); setMsg(t("Cerco i momenti che reggono da soli…"));
    const j = await post({ azione: "analizza", progetto_id: progetto.id, quanti });
    setMsg(j.ok ? `${j.n} ${t("momenti proposti: guardali e approva quelli buoni.")}` : `${t("Analisi fallita:")} ${j.error}`);
    setBusy(null);
    if (j.ok) router.refresh();
  }

  async function stato(m: Momento, nuovo: string) {
    setMomenti((cur) => cur.map((x) => (x.id === m.id ? { ...x, stato: nuovo } : x)));
    const j = await post({ azione: "stato", id: m.id, stato: nuovo });
    if (!j.ok) { setMsg(j.error); router.refresh(); }
  }
  async function salvaCampo(m: Momento, patch: Record<string, unknown>) {
    setMomenti((cur) => cur.map((x) => (x.id === m.id ? { ...x, ...patch } : x)));
    const j = await post({ azione: "salva", id: m.id, ...patch });
    if (!j.ok) setMsg(j.error);
  }
  async function elimina(m: Momento) {
    setMomenti((cur) => cur.filter((x) => x.id !== m.id));
    await post({ azione: "elimina", id: m.id });
  }

  async function vediSottotitoli(m: Momento) {
    if (sottotitoli[m.id]) { setSottotitoli((c) => { const n = { ...c }; delete n[m.id]; return n; }); return; }
    const r = await fetch(`/api/clip/momenti?id=${m.id}`);
    const j = await r.json();
    if (j.ok) setSottotitoli((c) => ({ ...c, [m.id]: { testo: j.testo, righe: j.righe } }));
    else setMsg(j.error);
  }

  async function tagliaQui() {
    const v = video.current;
    if (!v) return;
    const da = v.currentTime;
    const a = Math.min(da + 30, Number(progetto.durata_s ?? da + 30));
    const j = await post({ azione: "manuale", progetto_id: progetto.id, da, a });
    setMsg(j.ok ? t("Taglio aggiunto da qui: aggiusta i secondi sulla card.") : `${t("Non aggiunto:")} ${j.error}`);
    if (j.ok) router.refresh();
  }

  async function esporta() {
    if (busy) return;
    setBusy("export"); setMsg(null);
    const j = await post({ progetto_id: progetto.id }, "/api/clip/export");
    if (!j.ok) { setMsg(`${t("Export non riuscito:")} ${j.error}`); setBusy(null); return; }
    // Il pacchetto è una mappa di file: si scarica come un archivio di testo
    // leggibile, un file per riga di percorso — lo stesso schema dello Studio.
    const files = j.files as Record<string, string>;
    const blob = new Blob(
      [Object.entries(files).map(([p, c]) => `\n===== ${p} =====\n${c}`).join("\n")],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pacchetto-clip-${progetto.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`${j.clip} ${t("clip nel pacchetto")} (${j.durata}s).${(j.avvisi as string[])?.length ? ` ${(j.avvisi as string[])[0]}` : ""}`);
    setBusy(null);
  }

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">
          {mmss(Number(progetto.durata_s ?? 0))} · {haParole ? `${progetto.parole.length} ${t("parole")}` : t("non ancora trascritta")}
        </div>
        <h1 className="hm-titolo">{progetto.name}</h1>
      </div>

      {progetto.source_url && (
        <div className="cl-player">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video ref={video} src={progetto.source_url} controls preload="metadata" />
          <div className="cl-player-azioni">
            <button className="tk-btn" type="button" onClick={() => void tagliaQui()} disabled={!haParole}
              title={haParole ? t("Aggiunge un taglio di 30 secondi che parte dal punto in cui sei") : t("Prima serve la trascrizione")}>
              ✂ {t("Taglia da qui")}
            </button>
          </div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <h3>{t("I tre passi")}</h3>
          <span className="tk-muted">{t("trascrivi una volta, analizza, approva")}</span>
        </div>
        <div className="cl-passi">
          <button className="tk-btn" type="button" onClick={() => void trascrivi()} disabled={!!busy}>
            {busy === "trascrivi" ? "…" : `1 · ${haParole ? t("Ri-trascrivi") : t("Trascrivi")}`}
          </button>
          <span className="cl-sep">→</span>
          <label className="sb-scelta">
            <span className="sb-scelta-l">{t("quanti momenti")}</span>
            <select className="sb-mani" value={quanti} onChange={(e) => setQuanti(Number(e.target.value))}>
              {[3, 5, 8, 12].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <button className="sb-all" type="button" onClick={() => void analizza()} disabled={!!busy || !haParole}
            title={haParole ? t("Il modello legge il parlato cronometrato e propone i tagli") : t("Prima serve la trascrizione")}>
            {busy === "analizza" ? "…" : `2 · ✨ ${t("Trova i momenti")}`}
          </button>
          <span className="cl-sep">→</span>
          <button className="tk-btn" type="button" onClick={() => void esporta()} disabled={!!busy || approvati.length === 0}
            title={approvati.length ? t("Il pacchetto di montaggio delle clip approvate") : t("Approva almeno un momento")}>
            {busy === "export" ? "…" : `3 · ⬇ ${t("Pacchetto di montaggio")} (${approvati.length})`}
          </button>
        </div>
        {msg && <p className="sb-msg">{msg}</p>}
      </div>

      {momenti.length > 0 && (
        <div className="cl-momenti">
          {momenti.map((m) => {
            const tpl = templateById(m.template);
            const sub = sottotitoli[m.id];
            return (
              <div key={m.id} className={`cl-momento ${m.stato}`}>
                <div className="cl-mom-head">
                  <span className="cl-punteggio" title={t("Quanto promette, secondo il modello: è un giudizio dichiarato, non una misura")}>
                    {m.punteggio ?? "—"}
                  </span>
                  <input className="cl-titolo" defaultValue={m.titolo ?? ""} placeholder={t("Titolo in sovrimpressione")}
                    onBlur={(e) => void salvaCampo(m, { titolo: e.target.value })} />
                  <span className="cl-tempo">{mmss(Number(m.da))} → {mmss(Number(m.a))} · {Math.round(Number(m.a) - Number(m.da))}s</span>
                </div>

                {m.hook && <p className="cl-hook">«{m.hook}»</p>}
                {m.perche && <p className="cl-perche">{m.perche}</p>}

                <div className="cl-mom-riga">
                  <label className="sb-scelta">
                    <span className="sb-scelta-l">{t("Formato")}</span>
                    <select className="sb-mani" value={tpl.id} onChange={(e) => void salvaCampo(m, { template: e.target.value })}>
                      {TEMPLATE_CLIP.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
                    </select>
                  </label>
                  <label className="sb-scelta">
                    <span className="sb-scelta-l">{t("Da (s)")}</span>
                    <input className="sb-mani cl-num" type="number" step="0.5" defaultValue={Number(m.da).toFixed(1)}
                      onBlur={(e) => void salvaCampo(m, { da: Number(e.target.value), a: Number(m.a) })} />
                  </label>
                  <label className="sb-scelta">
                    <span className="sb-scelta-l">{t("A (s)")}</span>
                    <input className="sb-mani cl-num" type="number" step="0.5" defaultValue={Number(m.a).toFixed(1)}
                      onBlur={(e) => void salvaCampo(m, { da: Number(m.da), a: Number(e.target.value) })} />
                  </label>
                </div>
                <p className="cl-tpl-nota">{tpl.tagline} — {tpl.quando}</p>

                {sub && (
                  <div className="cl-sub">
                    <b>{sub.righe.length} {t("righe di sottotitolo")}</b>
                    <p>{sub.testo}</p>
                  </div>
                )}

                <div className="cl-mom-azioni">
                  <button className="tk-btn" type="button" onClick={() => guarda(m)}>▶ {t("Guarda")}</button>
                  <Link className="tk-btn" href={`/clipping/clip/${m.id}`}
                    title={t("Sottotitoli, stile, titolo e marchio, con l'anteprima dal vivo")}>
                    ✎ {t("Monta")}
                  </Link>
                  <button className="tk-btn" type="button" onClick={() => void vediSottotitoli(m)}>
                    {sub ? "▾" : "▸"} {t("Sottotitoli")}
                  </button>
                  {m.stato !== "approvato" && (
                    <button className="sb-all" type="button" onClick={() => void stato(m, "approvato")}>✓ {t("Approva")}</button>
                  )}
                  {m.stato === "approvato" && (
                    <button className="tk-btn" type="button" onClick={() => void stato(m, "proposto")}>↩ {t("Togli l'approvazione")}</button>
                  )}
                  <button className="tk-btn" type="button" onClick={() => void elimina(m)}>🗑</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {progetto.transcript && (
        <details className="panel" style={{ marginTop: 18 }}>
          <summary className="cl-summary">{t("La trascrizione completa")}</summary>
          <p className="cl-transcript">{progetto.transcript}</p>
        </details>
      )}
    </div>
  );
}
