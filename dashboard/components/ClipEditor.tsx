"use client";

// L'editor di un montaggio verticale.
//
// Nasce per le clip tagliate da un long-form, ma è costruito per una seconda
// vita: un'ad montata dallo Studio è lo stesso oggetto — un video verticale
// con sopra delle parole, un titolo e un marchio. Per questo l'editor non
// sa niente di «momenti» o di «scene»: riceve una sorgente, una finestra e
// delle parole cronometrate, e restituisce un `Montaggio`.
//
// L'anteprima è la parte che conta. Non è un mockup con del testo finto:
// riproduce la sorgente dentro la finestra vera e accende la parola giusta
// al millisecondo giusto, con lo stesso CSS che finirà nel render. Quello che
// vedi qui è quello che esce — se non lo fosse, l'editor servirebbe solo a
// far perdere tempo prima di scoprirlo.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import {
  STILI_SOTTOTITOLO, FAMIGLIE_SOTTOTITOLO, stileSottotitoloById, cssSottotitolo,
  montaggioDa, type Montaggio,
} from "@/lib/clipping/stili-sottotitoli";
import { righeDaParole, type ParolaTempo } from "@/lib/clipping/sottotitoli";
import { TEMPLATE_CLIP, templateById } from "@/lib/clipping/template";

type Tab = "stile" | "testo" | "video" | "titolo" | "marchio";

const TABS: { id: Tab; label: string }[] = [
  { id: "stile", label: "Stile sottotitoli" },
  { id: "testo", label: "Il testo" },
  { id: "video", label: "Inquadratura" },
  { id: "titolo", label: "Titolo" },
  { id: "marchio", label: "Marchio" },
];

export default function ClipEditor({
  momentoId, nome, sorgente, da, a, parole, montaggio: salvato, template: templateIniziale,
}: {
  momentoId: number;
  nome: string;
  sorgente: string;
  da: number;
  a: number;
  /** già rebasate sull'inizio della clip */
  parole: ParolaTempo[];
  montaggio: unknown;
  template: string | null;
}) {
  const router = useRouter();
  const t = useT();
  const [m, setM] = useState<Montaggio>(() => montaggioDa(salvato));
  const [template, setTemplate] = useState(templateIniziale ?? "pieno");
  const [tab, setTab] = useState<Tab>("stile");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sporco, setSporco] = useState(false);
  const [istante, setIstante] = useState(0);
  const video = useRef<HTMLVideoElement | null>(null);

  const tocca = (patch: Partial<Montaggio>) => { setM((c) => ({ ...c, ...patch })); setSporco(true); };
  const stile = stileSottotitoloById(m.stile);
  const durata = Math.max(0.1, a - da);

  // Le righe si ricalcolano quando cambia il modo: una parola alla volta è
  // `perRiga: 1`, non un altro algoritmo.
  const righe = useMemo(
    () => righeDaParole(parole, { perRiga: m.modo === "parola" ? 1 : m.perRiga }),
    [parole, m.modo, m.perRiga],
  );

  // Il video vive dentro la finestra della clip: si riporta all'inizio quando
  // la supera, così l'anteprima gira in loop su quello che stai montando.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const tick = () => {
      const rel = v.currentTime - da;
      if (rel < -0.3 || rel > durata) { v.currentTime = da; setIstante(0); return; }
      setIstante(Math.max(0, rel));
    };
    v.addEventListener("timeupdate", tick);
    const pronto = () => { v.currentTime = da; };
    v.addEventListener("loadedmetadata", pronto);
    return () => { v.removeEventListener("timeupdate", tick); v.removeEventListener("loadedmetadata", pronto); };
  }, [da, durata]);

  const rigaOra = righe.find((r) => istante >= r.da && istante < r.a) ?? null;
  const tpl = templateById(template);

  async function salva() {
    if (busy) return;
    setBusy("salva"); setMsg(null);
    const r = await fetch("/api/clip/momenti", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "salva", id: momentoId, editor: m, template, titolo: m.titolo }),
    });
    const j = await r.json().catch(() => ({ ok: false, error: "Risposta non valida" }));
    setMsg(j.ok ? t("Montaggio salvato.") : `${t("Non salvato:")} ${j.error}`);
    if (j.ok) { setSporco(false); router.refresh(); }
    setBusy(null);
  }

  const anteprimaStile = cssSottotitolo(stile, m.dimensione, true) as React.CSSProperties;

  return (
    <div className="ce">
      {/* ── La barra: dove sei, e le due cose che puoi fare ── */}
      <div className="ce-top">
        <button className="ce-back" type="button" onClick={() => router.back()} aria-label={t("Indietro")}>←</button>
        <b className="ce-nome">{nome}</b>
        <span className="ce-durata">{durata.toFixed(1)}s</span>
        <span className="ce-top-sp" />
        {msg && <span className="tk-muted ce-msg">{msg}</span>}
        <button className="tk-btn" type="button" onClick={() => void salva()} disabled={!!busy || !sporco}>
          {busy === "salva" ? "…" : sporco ? t("Salva") : t("Salvato")}
        </button>
      </div>

      <div className="ce-corpo">
        {/* ── Sinistra: i pannelli ── */}
        <div className="ce-pannello">
          <div className="ce-tabs" role="tablist">
            {TABS.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={tab === x.id}
                className={`ce-tab ${tab === x.id ? "on" : ""}`} onClick={() => setTab(x.id)}>
                {t(x.label)}
              </button>
            ))}
          </div>

          {tab === "stile" && (
            <div className="ce-sez">
              <div className="ce-riga-cmd">
                <div className="ce-switch" role="group" aria-label={t("Come compaiono le parole")}>
                  <button type="button" className={m.modo === "parola" ? "on" : ""} onClick={() => tocca({ modo: "parola" })}>
                    {t("Una parola")}
                  </button>
                  <button type="button" className={m.modo === "righe" ? "on" : ""} onClick={() => tocca({ modo: "righe" })}>
                    {t("Righe")}
                  </button>
                </div>
                {m.modo === "righe" && (
                  <label className="ce-mini">
                    <span>{t("parole per riga")}</span>
                    <input type="range" min={2} max={6} value={m.perRiga}
                      onChange={(e) => tocca({ perRiga: Number(e.target.value) })} />
                    <b>{m.perRiga}</b>
                  </label>
                )}
              </div>

              {FAMIGLIE_SOTTOTITOLO.map((f) => {
                const dellaFamiglia = STILI_SOTTOTITOLO.filter((s) => s.famiglia === f.id);
                if (!dellaFamiglia.length) return null;
                return (
                  <div key={f.id} className="ce-gruppo">
                    <div className="ce-gruppo-h"><b>{t(f.nome)}</b><span>{t(f.sub)}</span></div>
                    <div className="ce-stili">
                      {dellaFamiglia.map((s) => {
                        const css = cssSottotitolo(s, 7.5, true) as React.CSSProperties;
                        return (
                          <button key={s.id} type="button" title={s.quando}
                            className={`ce-stile ${m.stile === s.id ? "on" : ""}`}
                            onClick={() => tocca({ stile: s.id })}>
                            <span className="ce-stile-prova" style={{ background: s.sfondo ?? undefined }}>
                              <span style={css}>
                                {t("Il testo")}{" "}
                                <span style={s.modoEvidenza === "barra"
                                  ? { background: s.evidenza, color: "#0b0b10", padding: "0 .18em", borderRadius: ".08em" }
                                  : { color: s.evidenza }}>
                                  {t("giusto")}
                                </span>
                              </span>
                            </span>
                            <em>{s.nome}</em>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "testo" && (
            <div className="ce-sez">
              <p className="ce-nota">
                {t("Le righe vengono dai tempi veri della trascrizione: qui si legge come cadranno. Per correggere una parola sbagliata si ritrascrive la sorgente — spostare il testo a mano scollerebbe le parole dai loro istanti.")}
              </p>
              <div className="ce-righe">
                {righe.map((r, i) => (
                  <button key={i} type="button"
                    className={`ce-riga ${rigaOra === r ? "on" : ""}`}
                    onClick={() => { const v = video.current; if (v) { v.currentTime = da + r.da; setIstante(r.da); } }}>
                    <span className="ce-riga-t">{r.da.toFixed(1)}s</span>
                    <span className="ce-riga-x">{r.testo}</span>
                  </button>
                ))}
                {righe.length === 0 && <p className="tk-muted">{t("Nessuna parola in questa finestra.")}</p>}
              </div>
            </div>
          )}

          {tab === "video" && (
            <div className="ce-sez">
              <div className="ce-stili ce-stili-tpl">
                {TEMPLATE_CLIP.map((x) => (
                  <button key={x.id} type="button" title={x.quando}
                    className={`ce-stile ${template === x.id ? "on" : ""}`}
                    onClick={() => { setTemplate(x.id); setSporco(true); }}>
                    <span className="ce-tpl-ic">{x.icon}</span>
                    <em>{x.nome}</em>
                  </button>
                ))}
              </div>
              <p className="ce-nota">{tpl.tagline} — {tpl.quando}</p>
              {tpl.serveSfondo && <p className="ce-avviso">{tpl.senzaSfondo}</p>}

              <label className="ce-campo">
                <span>{t("Altezza dei sottotitoli")}</span>
                <input type="range" min={5} max={92} value={m.y} onChange={(e) => tocca({ y: Number(e.target.value) })} />
                <b>{m.y}%</b>
              </label>
              <label className="ce-campo">
                <span>{t("Dimensione del testo")}</span>
                <input type="range" min={3} max={12} step={0.2} value={m.dimensione}
                  onChange={(e) => tocca({ dimensione: Number(e.target.value) })} />
                <b>{m.dimensione.toFixed(1)}</b>
              </label>
            </div>
          )}

          {tab === "titolo" && (
            <div className="ce-sez">
              <label className="ce-campo ce-campo-largo">
                <span>{t("Titolo in sovrimpressione")}</span>
                <input value={m.titolo} onChange={(e) => tocca({ titolo: e.target.value })}
                  placeholder={t("Corto e concreto: è la promessa dei primi due secondi")} />
              </label>
              <label className="ce-campo">
                <span>{t("Resta per")}</span>
                <input type="range" min={0} max={Math.max(3, Math.round(durata))} value={m.titoloSecondi}
                  onChange={(e) => tocca({ titoloSecondi: Number(e.target.value) })} />
                <b>{m.titoloSecondi === 0 ? t("tutta la clip") : `${m.titoloSecondi}s`}</b>
              </label>
              <label className="ce-campo">
                <span>{t("Altezza")}</span>
                <input type="range" min={2} max={90} value={m.titoloY} onChange={(e) => tocca({ titoloY: Number(e.target.value) })} />
                <b>{m.titoloY}%</b>
              </label>
              <p className="ce-nota">
                {t("Il titolo non è il copy: è quello che si legge a volume zero, e nel feed decide se il video parte o si scorre.")}
              </p>
            </div>
          )}

          {tab === "marchio" && (
            <div className="ce-sez">
              <label className="ce-campo ce-campo-largo">
                <span>{t("Il tuo marchio")}</span>
                <input value={m.marchio} onChange={(e) => tocca({ marchio: e.target.value })} placeholder="@iltuobrand" />
              </label>
              <label className="ce-campo">
                <span>{t("Dove")}</span>
                <select value={m.marchioPos} onChange={(e) => tocca({ marchioPos: e.target.value as Montaggio["marchioPos"] })}>
                  <option value="basso-dx">{t("in basso a destra")}</option>
                  <option value="basso-sx">{t("in basso a sinistra")}</option>
                  <option value="alto-dx">{t("in alto a destra")}</option>
                  <option value="alto-sx">{t("in alto a sinistra")}</option>
                </select>
              </label>
              <p className="ce-nota">
                {t("Un marchio serve a farsi ritrovare quando la clip viene ripubblicata da altri: tienilo piccolo e lontano dal centro, dove le piattaforme mettono i loro pulsanti.")}
              </p>
            </div>
          )}
        </div>

        {/* ── Destra: l'anteprima vera ── */}
        <div className="ce-anteprima">
          <div className="ce-frame">
            <div className={`ce-quadro ${tpl.sotto > 0 ? "diviso" : ""}`}>
              <div className="ce-video" style={tpl.sotto > 0 ? { height: `${tpl.parlato}%` } : undefined}>
                {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                <video ref={video} src={sorgente} playsInline preload="metadata" />
              </div>
              {tpl.sotto > 0 && (
                <div className="ce-sotto" style={{ height: `${tpl.sotto}%` }}>
                  <span>{t("seconda clip")}</span>
                </div>
              )}

              {m.titolo && (m.titoloSecondi === 0 || istante < m.titoloSecondi) && (
                <div className="ce-titolo" style={{ top: `${m.titoloY}%` }}>{m.titolo}</div>
              )}

              {rigaOra && (
                <div className="ce-sub" style={{ top: `${m.y}%` }}>
                  <span className="ce-sub-riga" style={{ background: stile.sfondo ?? undefined, ...anteprimaStile }}>
                    {rigaOra.parole.map((p, i) => {
                      const acceso = istante >= p.da && istante < p.a;
                      return (
                        <span key={i} style={acceso
                          ? (stile.modoEvidenza === "barra"
                            ? { background: stile.evidenza, color: "#0b0b10", padding: "0 .16em", borderRadius: ".08em" }
                            : { color: stile.evidenza })
                          : undefined}>
                          {p.testo}{i < rigaOra.parole.length - 1 ? " " : ""}
                        </span>
                      );
                    })}
                  </span>
                </div>
              )}

              {m.marchio && <div className={`ce-marchio ${m.marchioPos}`}>{m.marchio}</div>}
            </div>
          </div>

          <div className="ce-play">
            <button className="tk-btn" type="button" onClick={() => {
              const v = video.current;
              if (!v) return;
              if (v.paused) { if (v.currentTime < da || v.currentTime > a) v.currentTime = da; void v.play().catch(() => {}); }
              else v.pause();
            }}>▶ / ❚❚</button>
            <input className="ce-scrub" type="range" min={0} max={Math.round(durata * 10)} value={Math.round(istante * 10)}
              onChange={(e) => { const v = video.current; const s = Number(e.target.value) / 10; if (v) { v.currentTime = da + s; setIstante(s); } }} />
            <span className="ce-play-t">{istante.toFixed(1)}s</span>
          </div>
          <p className="ce-nota ce-nota-c">
            {t("Quello che vedi è quello che esce: stessa finestra, stessi tempi delle parole, stesso stile del render.")}
          </p>
        </div>
      </div>
    </div>
  );
}
