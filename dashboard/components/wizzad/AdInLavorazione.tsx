"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Ad } from "@/lib/wizzad/dati";
import { contoAd, euro } from "@/lib/wizzad/conto";
import { avanzamento, azioni, ETICHETTA, soloLettura, statoDi, type Azione, type Ruolo, type ScenaUI, type Stato } from "@/lib/wizzad/scene";
import { MODELLO_OMNI } from "@/lib/wizzad/ripresa";
import { formato as formatoDi } from "@/lib/wizzad/formati";
import { minuti, parole, promessaDiGuadagno, secondiDi } from "@/lib/wizzad/copione";
import { regiaDaProporre } from "@/lib/wizzad/scene-avanzate";
import ScenaAvanzata, { type Invito } from "./ScenaAvanzata";
import ChatAd from "./ChatAd";
import GeneraMancante from "./GeneraMancante";

const FASI = ["Direzione", "Copione", "Scene", "Consegna"] as const;
const TONO: Record<Stato, string> = { da_fare: "", frame: "blu", in_corso: "warn", pronta: "ok", errore: "bad" };
const PARTENZA: Record<string, string> = { video: "Un video che funziona", copione: "Un copione che avevo", formato: "Un formato pronto" };

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

export default function AdInLavorazione({ ad }: { ad: Ad }) {
  const router = useRouter();
  const av = avanzamento(ad.scene);
  const [fase, setFase] = useState<number>(av.tutte ? 3 : 2);
  const [cur, setCur] = useState(ad.scene[0]?.id ?? 0);
  const [testi, setTesti] = useState<Record<number, string>>({});
  const [modifica, setModifica] = useState<number | null>(null);
  const [vede, setVede] = useState<string | null>(null);
  const [preventivo, setPreventivo] = useState<{ azione: Azione; euro: number | null; poi: number | null } | null>(null);
  const [lavoro, setLavoro] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [invito, setInvito] = useState<Invito>(null);
  const conto = useMemo(() => contoAd(ad.jobs), [ad.jobs]);
  const f = formatoDi(ad.wizzad?.formato);
  const sc = ad.scene.find((s) => s.id === cur) ?? ad.scene[0];
  // La ripresa unica: la prima scena è la ripresa, la seconda l'allungamento.
  const ripresa = !!(f.ripresa && ad.wizzad?.formato);
  const baseFatta = ripresa && ad.scene[0] ? ad.jobs.some((j) => j.scene_id === ad.scene[0].id && j.status === "done" && j.model === MODELLO_OMNI) : false;
  const ruoloDi = (s: ScenaUI): Ruolo => {
    if (!ripresa) return null;
    const i = ad.scene.indexOf(s);
    return { ruolo: i === 0 ? "base" : "allunga", baseFatta, allungaFatto: !!ad.scene[1]?.video_url };
  };
  const voceScelta = (ad.wizzad?.scelte?.voce ?? "").toLowerCase();
  const voltoPronto = !ripresa || (!!ad.avatarOmni && ad.avatarOmni === voceScelta);
  const occupate = ad.scene.some((s) => statoDi(s) === "in_corso") || ad.render?.stato === "in_attesa" || ad.render?.stato === "preso";

  // Mentre qualcosa lavora, la pagina si rilegge da sola: niente da cliccare per vedere a che punto è.
  useEffect(() => {
    if (!occupate) return;
    // In locale il fornitore non può richiamare l'app: prima di rileggere la
    // pagina si chiede a lui come stanno i job (la stessa rotta del polling
    // dello Studio). Senza, l'ad restava «in corso» finché non si ricaricava.
    const t = setInterval(() => {
      fetch("/api/studio/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ progetto_id: ad.id }) })
        .catch(() => {})
        .finally(() => router.refresh());
    }, 8000);
    return () => clearInterval(t);
  }, [occupate, router]);

  useEffect(() => { setPreventivo(null); setVede(null); setErrore(null); }, [cur]);

  const battuta = (s: ScenaUI) => testi[s.id] ?? s.speech ?? "";

  async function salvaBattuta(s: ScenaUI) {
    const nuova = battuta(s).trim();
    setModifica(null);
    if (nuova === (s.speech ?? "").trim()) return;
    setErrore(null);
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: s.id, speech: nuova, durata: Math.min(15, secondiDi(nuova)) });
    if (!r.ok) { setErrore(r.error ?? "La battuta non si è salvata."); return; }
    // D6: una battuta cambiata sotto una regia vecchia si propone di rifarla, mai in silenzio.
    const inv = regiaDaProporre({
      prima: { speech: s.speech, prompt: s.prompt, direttive: s.direttive, mood: s.mood ?? null, avatar_id: s.avatar_id ?? null, ref_urls: s.ref_urls ?? [] },
      dopo: { speech: nuova },
    });
    if (inv.proponi && inv.perche) setInvito({ scena_id: s.id, perche: inv.perche });
    router.refresh();
  }

  async function salvaVede(s: ScenaUI) {
    if (vede == null) return;
    const r = await post("/api/studio/scene", { azione: "salva", scena_id: s.id, prompt: vede.trim() });
    if (!r.ok) { setErrore(r.error ?? "Non si è salvato."); return; }
    setVede(null); router.refresh();
  }

  async function chiediPreventivo(a: Azione) {
    if (a.id === "battuta") { setModifica(sc.id); return; }
    setErrore(null); setPreventivo({ azione: a, euro: null, poi: null });
    const r = await post("/api/wizzad/preventivo", { scena_id: sc.id, tipo: a.id });
    if (!r.ok) { setPreventivo(null); setErrore(r.error ?? "Preventivo non disponibile."); return; }
    setPreventivo({ azione: a, euro: r.euro, poi: a.nota && r.poi_allunga ? r.poi_allunga : null });
  }

  async function fallo() {
    if (!preventivo) return;
    setLavoro("Parte la generazione…"); setErrore(null);
    const r = preventivo.azione.id === "video"
      ? await post("/api/wizzad/clip", { scena_id: sc.id })
      : await post("/api/studio/genera", { scena_id: sc.id, tipo: preventivo.azione.id });
    setLavoro(null); setPreventivo(null);
    if (!r.ok) { setErrore(r.error ?? "Non è partita."); return; }
    router.refresh();
  }

  async function preparaVolto() {
    setLavoro("Preparo il volto per Omni…"); setErrore(null);
    const r = await post("/api/wizzad/volto", { avatar_id: ad.avatarId, voce: voceScelta });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "Il volto non si è preparato."); return; }
    router.refresh();
  }

  async function monta() {
    setLavoro("Metto l'ad in coda per il montaggio…"); setErrore(null);
    const r = await post("/api/studio/render", { azione: "crea", progetto_id: ad.id });
    setLavoro(null);
    if (!r.ok) { setErrore(r.error ?? "Il montaggio non è partito."); return; }
    router.refresh();
  }

  const totSec = ad.scene.reduce((a, s) => a + (Number(s.duration_s) || 0), 0);
  const direzione: [string, string][] = [
    ["Formato", `${f.nome}${ad.wizzad?.variante ? `, ${ad.wizzad.variante.toLowerCase()}` : ""}`],
    ["Parte da", PARTENZA[ad.wizzad?.partenza ?? ""] ?? "Lo Studio"],
    ["Volto", ad.avatar ?? "Nessuno scelto"],
    ...f.controlli.filter((c) => c.id !== "volto").map((c) => [c.etichetta, ad.wizzad?.scelte?.[c.id] ?? "—"] as [string, string]),
    ["Angolo", ad.angle ?? "—"],
    ["Durata", `${ad.scene.length} scene · ${minuti(totSec)}`],
  ];

  return (
    <>
      <div className="wz-testa">
        <Link href="/wizzad" className="wz-nota" style={{ textDecoration: "none", fontWeight: 600 }}>‹ Crea</Link>
        <h1 style={{ fontSize: 22 }}>{ad.name}</h1>
        <div className="wz-fasi" role="tablist" aria-label="Passi">
          {FASI.map((x, i) => (
            <button key={x} role="tab" aria-selected={fase === i} className={`wz-fase${fase === i ? " on" : ""}`} onClick={() => setFase(i)} disabled={i === 3 && !av.tutte}>
              {x}{i === 2 && <span style={{ fontWeight: 500 }}>{av.pronte}/{av.totale}</span>}
            </button>
          ))}
        </div>
        <span className="wz-nota">{av.tutte ? "Tutte le scene sono pronte: monta e scarica." : `${av.pronte} scene pronte su ${av.totale}. La Consegna si apre quando sono tutte pronte.`}</span>
      </div>

      {errore && <span className="wz-errore" role="alert">{errore}</span>}
      {lavoro && <span className="wz-nota" role="status">{lavoro}</span>}

      {fase === 0 && (
        <div className="wz-due">
          <section className="wz-card">
            <span className="wz-kicker">Come è girata quest'ad</span>
            <div className="wz-righe" style={{ marginTop: 8 }}>
              {direzione.map(([k, v]) => <div key={k} className="wz-riga"><span>{k}</span><span>{v}</span></div>)}
            </div>
            <p className="wz-nota" style={{ marginBottom: 0 }}>Le scelte valgono per tutte le scene. Poi ogni clip la cambi da sola, nella fase Scene.</p>
          </section>
          <aside className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="wz-kicker">Il video di partenza</span>
            {ad.reference_video_url
              ? <><video src={ad.reference_video_url} controls style={{ width: "100%", borderRadius: 12, background: "#F5F6F8" }} /><span className="wz-nota">Materiale di studio: le sue clip non vanno mai in onda.</span></>
              : <span className="wz-nota">Nessuno: quest'ad parte dal copione.</span>}
          </aside>
        </div>
      )}

      {fase === 1 && (
        <section className="wz-card">
          <div className="wz-copione">
            {ad.scene.map((s, i) => (
              <div key={s.id} className="wz-battuta">
                <span className="n">{i + 1}</span>
                <span className="blocco">{minuti(Number(s.duration_s) || 0)}</span>
                <span>
                  {modifica === s.id
                    ? <textarea rows={2} value={battuta(s)} onChange={(e) => setTesti({ ...testi, [s.id]: e.target.value })} aria-label={`Battuta ${i + 1}`} autoFocus />
                    : <span style={{ fontSize: 14.5 }}>{battuta(s) || <em className="wz-nota">Muta</em>}</span>}
                  {promessaDiGuadagno(battuta(s)) && <span className="wz-avviso" style={{ display: "block", marginTop: 6 }}><b>È una promessa di guadagno: così non può uscire.</b> Riscrivila.</span>}
                </span>
                <span className="sec">{parole(battuta(s))} parole
                  {modifica === s.id
                    ? <button className="wz-chip on" onClick={() => salvaBattuta(s)}>Fatto</button>
                    : <button className="wz-chip" onClick={() => setModifica(s.id)}>Cambia</button>}
                </span>
              </div>
            ))}
          </div>
          <p className="wz-nota" style={{ marginBottom: 0 }}>Il testo è tuo: lo cambi dove vuoi, e cambia solo la sua scena. Cambiare una battuta non spende niente; la clip si rifà quando lo decidi tu.</p>
        </section>
      )}

      {fase === 2 && sc && (
        <div className="wz-tre">
          <nav className="wz-scene" aria-label="Scene">
            {ad.scene.map((s, i) => {
              const k = statoDi(s);
              return (
                <button key={s.id} className={`wz-scena${s.id === sc.id ? " on" : ""}`} onClick={() => setCur(s.id)} aria-current={s.id === sc.id ? "true" : undefined}>
                  <span className="n">{i + 1}</span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span className="t">{s.speech || "Muta"}</span>
                    <span style={{ display: "flex", gap: 6 }}><span className={`wz-tag ${TONO[k]}`}>{ETICHETTA[k]}</span><span className="wz-nota">{s.duration_s} s</span></span>
                  </span>
                </button>
              );
            })}
          </nav>

          <section className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{ fontSize: 17 }}>{ripresa ? (ad.scene.indexOf(sc) === 0 ? "La ripresa · prima parte" : "L'allungamento") : `Scena ${ad.scene.indexOf(sc) + 1}`}</h2>
              <span className={`wz-tag ${TONO[statoDi(sc)]}`}>{ETICHETTA[statoDi(sc)]}</span>
              <span className="wz-nota">{sc.duration_s} s · {euro(conto.perScena.get(sc.id) ?? 0)} finora</span>
            </div>
            <div style={{ display: "flex", gap: 18, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div className="wz-anteprima">
                {sc.video_url ? <video src={sc.video_url} controls playsInline /> : sc.start_image_url ? <img src={sc.start_image_url} alt={`Fotogramma della scena ${ad.scene.indexOf(sc) + 1}`} /> : (ruoloDi(sc)?.ruolo === "allunga" ? "Ancora niente: parte dalla fine della ripresa, senza fotogramma." : "Ancora niente: prima il fotogramma, poi la clip.")}
              </div>
              <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}><span className="wz-kicker">Cosa dice</span><span className="wz-nota">{parole(battuta(sc))} parole</span></div>
                  {modifica === sc.id
                    ? <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}><textarea rows={3} value={battuta(sc)} onChange={(e) => setTesti({ ...testi, [sc.id]: e.target.value })} aria-label="Cosa dice" autoFocus /><span><button className="wz-btn piccolo" onClick={() => salvaBattuta(sc)}>Salva · 0 €</button></span></div>
                    : <p style={{ margin: "6px 0 0", fontSize: 15 }}>{battuta(sc) || <em className="wz-nota">Muta</em>}</p>}
                </div>
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}><span className="wz-kicker">Cosa si vede</span>
                    <button className="wz-chip" onClick={() => (vede == null ? setVede(sc.prompt ?? "") : salvaVede(sc))}>{vede == null ? "Cambia" : "Salva · 0 €"}</button></div>
                  {vede == null
                    ? <p className="wz-nota" style={{ margin: "6px 0 0", fontSize: 13.5 }}>{sc.direttive || sc.prompt || "La regia la scrive il motore quando fa il fotogramma."}</p>
                    : <textarea rows={3} value={vede} onChange={(e) => setVede(e.target.value)} aria-label="Cosa si vede" style={{ marginTop: 6 }} />}
                </div>
                {sc.error && <span className="wz-errore">L'ultima generazione non è andata: {sc.error}</span>}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <span className="wz-kicker">Solo questa clip</span>
              <div className="wz-azioni">
                {soloLettura(azioni(sc, ruoloDi(sc)), !ad.wizzad).map((a) => (
                  <button key={a.id} className={`wz-chip${preventivo?.azione.id === a.id ? " on" : ""}`} disabled={!!a.motivo || !!lavoro} title={a.motivo ?? undefined} onClick={() => chiediPreventivo(a)}>{a.etichetta}</button>
                ))}
              </div>
              {soloLettura(azioni(sc, ruoloDi(sc)), !ad.wizzad).filter((a) => a.motivo).slice(0, 1).map((a) => <span key={a.id} className="wz-nota">{a.etichetta}: {a.motivo}</span>)}
              {preventivo && (
                <div className="wz-preventivo">
                  <span>{preventivo.azione.etichetta}: {preventivo.euro == null ? "calcolo il costo…" : <>costa circa <b>{euro(preventivo.euro)}</b>.{preventivo.azione.nota ? ` ${preventivo.azione.nota}` : " Le altre scene non si toccano."}{preventivo.poi ? ` L'allungamento costa altri ${euro(preventivo.poi)}.` : ""}</>}</span>
                  <span style={{ flex: 1 }} />
                  <button className="wz-btn chiaro piccolo" onClick={() => setPreventivo(null)}>Annulla</button>
                  <button className="wz-btn blu piccolo" disabled={preventivo.euro == null || !!lavoro} onClick={fallo}>Fallo · {euro(preventivo.euro)}</button>
                </div>
              )}
            </div>
            <ScenaAvanzata ad={ad} sc={sc} ripresa={ripresa} invito={invito} setInvito={setInvito} bloccato={!!lavoro || sc.status === "generating"} />
          </section>

          <aside style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <ChatAd ad={ad} scenaId={sc.id} bloccato={!!lavoro} />
            <GeneraMancante adId={ad.id} bloccato={!!lavoro} />
            {!voltoPronto && (
              <div className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8, background: "#F5F8FF", boxShadow: "none" }}>
                <span className="wz-kicker">Il volto per Omni</span>
                <span style={{ fontSize: 13.5 }}>{ad.avatar ?? "Il volto"} non è ancora pronto con la voce {ad.wizzad?.scelte?.voce ?? "scelta"}. Lo preparo una volta: poi ogni ripresa ha lo stesso volto e la stessa voce.</span>
                <button className="wz-btn piccolo" style={{ alignSelf: "flex-start" }} onClick={preparaVolto} disabled={!!lavoro || !ad.avatarId}>Prepara il volto · 0 €</button>
              </div>
            )}
            <div className="wz-card wz-conto">
              <span className="wz-kicker">Il conto</span>
              <div><span>Speso per quest'ad</span><b>{euro(conto.totale)}</b></div>
              <div><span>Di cui rifacimenti scartati</span><b>{euro(conto.scarti)}</b></div>
              <div><span>Generazioni</span><b>{conto.generazioni}</b></div>
              <div><span>Misurato sul formato</span><b>{euro(f.costoMisurato)} a video</b></div>
            </div>
            <div className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="wz-kicker">Materiale di quest'ad</span>
              <Link href="/wizzad/libreria" style={{ fontSize: 13.5 }}>Apri la Libreria</Link>
              <span className="wz-nota">Ogni clip fatta finisce lì, con il suo costo.</span>
            </div>
          </aside>
        </div>
      )}

      {fase === 3 && (
        <div className="wz-due">
          <section className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {ripresa && (ad.scene[1]?.video_url || ad.scene[0]?.video_url) && !ad.render?.video_url && (
              <>
                <span className="wz-kicker">La ripresa intera, prima del montaggio</span>
                <video src={(ad.scene[1]?.video_url || ad.scene[0]?.video_url) ?? undefined} controls style={{ width: 320, maxWidth: "100%", aspectRatio: "9/16", borderRadius: 14, background: "#F5F6F8" }} />
              </>
            )}
            <span className="wz-kicker">L'ad montata</span>
            {ad.render?.video_url
              ? <video src={ad.render.video_url} controls style={{ width: 320, maxWidth: "100%", aspectRatio: "9/16", borderRadius: 14, background: "#F5F6F8" }} />
              : <div className="wz-anteprima" style={{ width: 240 }}>
                  {ad.render?.stato === "in_attesa" || ad.render?.stato === "preso" ? "In montaggio…" : ad.render?.stato === "errore" ? `Il montaggio non è andato: ${ad.render.errore ?? "errore"}` : "Non ancora montata."}
                </div>}
            <div className="wz-azioni">
              {ad.render?.video_url && <a className="wz-btn" href={ad.render.video_url} download>Scarica l'ad</a>}
              <button className="wz-btn chiaro" onClick={monta} disabled={!!lavoro || ad.render?.stato === "in_attesa" || ad.render?.stato === "preso"}>{ad.render?.video_url ? "Rimonta · 0 €" : "Monta l'ad · 0 €"}</button>
            </div>
            <span className="wz-nota">Il montaggio unisce le clip, mette i sottotitoli e non spende crediti.</span>
          </section>
          <aside className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="wz-kicker">Clip separate</span>
            {ad.scene.map((s, i) => s.video_url
              ? <a key={s.id} href={s.video_url} download style={{ fontSize: 13.5 }}>Scena {i + 1} · {s.duration_s} s</a>
              : <span key={s.id} className="wz-nota">Scena {i + 1}: non ancora fatta</span>)}
            <span className="wz-nota" style={{ marginTop: 6 }}>Le varianti (gancio, copy, stile, personaggi) arrivano nella prossima tappa.</span>
          </aside>
        </div>
      )}
    </>
  );
}
