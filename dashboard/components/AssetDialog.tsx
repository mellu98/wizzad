"use client";

import { useState } from "react";
import { STILI_AD } from "@/lib/studio/styles";
import { leggiJson } from "@/lib/leggi-json";

// Il banco di lavoro di una singola immagine.
//
// Da un frame nascono più versioni — senza sottotitoli, senza personaggio, su
// greenscreen, rifatta col nostro avatar, animata — e restano tutte. Qui si
// vedono in fila, si sceglie quella definitiva, e si torna indietro quando la
// nuova è peggio della vecchia: è il motivo per cui teniamo la parentela.

export type AssetLite = {
  id: number; kind: string; url: string; prompt: string | null;
  parent_id: number | null; chosen_id: number | null; op: string | null;
  style: string | null; idx: number | null; meta?: { t?: number } | null;
};
type Scena = { id: number; idx: number; beat: string | null };
type Avatar = { id: number; name: string; conFoto: boolean };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";
const ETICHETTA: Record<string, string> = {
  no_subs: "senza sottotitoli",
  no_person: "senza personaggio",
  no_overlay: "senza figura nell'angolo",
  greenscreen: "su greenscreen",
  rifai: "rifatta con avatar",
  anima: "clip",
};
const nomeVersione = (a: AssetLite) => ETICHETTA[a.op ?? ""] ?? (a.kind === "video" ? "clip" : "versione");

export default function AssetDialog({
  asset, figli, scene, avatars, stileProgetto, progettoId,
  stimaImmagine, stimaVideo, vistaIniziale, onChiudi, onCambiato,
}: {
  asset: AssetLite; figli: AssetLite[]; scene: Scena[]; avatars: Avatar[];
  stileProgetto: string | null; progettoId: number | null;
  stimaImmagine: number; stimaVideo: number;
  /** quale versione mostrare all'apertura (se arrivi cliccando su un figlio) */
  vistaIniziale?: number;
  onChiudi: () => void;
  /** chiamata dopo ogni scrittura: la pagina ricarica e riparte il polling */
  onCambiato: (conGenerazione: boolean) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [vista, setVista] = useState<number>(vistaIniziale ?? asset.chosen_id ?? asset.id);

  // Rifai
  const [avatarSel, setAvatarSel] = useState("");
  const [stileSel, setStileSel] = useState(stileProgetto ?? "ugc");
  const [ideaRifai, setIdeaRifai] = useState("");
  // Il prodotto è una scelta di scena: l'hook lo mostra, la scena di sonno no.
  const [conProdotto, setConProdotto] = useState(true);
  // Anima
  const [contesto, setContesto] = useState("");
  const [speech, setSpeech] = useState("");
  const [durata, setDurata] = useState(8);

  const tutte = [asset, ...figli];
  const mostrata = tutte.find((a) => a.id === vista) ?? asset;

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/studio/assets", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // Le generazioni partono SEMPRE dall'immagine mostrata: se hai già tolto i
  // sottotitoli, l'animazione parte da quella pulita, non dall'originale.
  const base = () => ({
    id: mostrata.id,
    ...(progettoId ? { progetto_id: progettoId } : {}),
  });

  async function lancia(k: string, body: Record<string, unknown>, fatto: (j: Record<string, unknown>) => string) {
    if (busy) return;
    setBusy(k); setMsg(null);
    const j = await post({ ...base(), ...body });
    setMsg(j.ok ? fatto(j) : `Non parte: ${j.error}`);
    if (j.ok) onCambiato(true);
    setBusy(null);
  }

  const pulisci = (modo: string, nome: string) =>
    lancia(`pul-${modo}`, { azione: "pulisci", modo },
      (j) => `${nome}: in generazione (${eur(Number(j.stima))}). Compare qui fra le versioni appena pronta.`);

  const rifai = () =>
    lancia("rifai", {
      azione: "rifai", prompt: ideaRifai.trim() || undefined,
      ...(avatarSel ? { avatar_id: Number(avatarSel) } : {}), stile: stileSel,
      prodotto: conProdotto,
    }, (j) => `Ricreazione avviata (${eur(Number(j.stima))}).`);

  const anima = () =>
    lancia("anima", {
      azione: "anima", prompt: contesto.trim() || undefined,
      speech: speech.trim() || undefined, durata, stile: stileSel,
    }, (j) => `Clip da ${j.durata}s avviata (${eur(Number(j.stima))}). Arriva nel tab Video.`);

  async function scegli(id: number | null) {
    setBusy("scegli");
    const j = await post({ azione: "scegli", id: asset.id, scelto_id: id });
    setMsg(j.ok ? (id ? "Versione definitiva impostata." : "Tornato all'originale.") : `Fallito: ${j.error}`);
    if (j.ok) onCambiato(false);
    setBusy(null);
  }

  async function elimina(a: AssetLite) {
    if (a.id === asset.id) { setMsg("Per eliminare l'originale usa il cestino sulla card."); return; }
    if (!confirm("Eliminare questa versione? Sparisce anche dallo storage.")) return;
    setBusy(`del-${a.id}`);
    const j = await post({ azione: "elimina", id: a.id });
    if (j.ok) { if (vista === a.id) setVista(asset.id); onCambiato(false); setMsg("Versione eliminata."); }
    else setMsg(`Non eliminata: ${j.error}`);
    setBusy(null);
  }

  async function usaInScena(scenaId: number) {
    if (!scenaId) return;
    setBusy("scena");
    const r = await fetch("/api/studio/scene", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "salva", scena_id: scenaId, start_image_url: mostrata.url }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    setMsg(j.ok ? "Impostata come start frame della scena." : "Non impostata.");
    if (j.ok) onCambiato(false);
    setBusy(null);
  }

  const eImmagine = mostrata.kind !== "video";

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="ad-dlg">
        <div className="fp-head">
          <h3>Frame {asset.idx ?? ""} — {tutte.length} version{tutte.length === 1 ? "e" : "i"}</h3>
          <span className="fp-hint">le generazioni partono dalla versione che stai guardando</span>
          <button className="fp-x" onClick={onChiudi} type="button" aria-label="Chiudi">✕</button>
        </div>

        <div className="ad-body">
          <div className="ad-view">
            {eImmagine
              ? <img src={mostrata.url} alt="" />
              : <video src={mostrata.url} controls playsInline />}
            <div className="ad-view-bar">
              <span className="ad-view-tag">
                {mostrata.id === asset.id ? "originale" : nomeVersione(mostrata)}
                {asset.chosen_id === mostrata.id && " · definitiva"}
              </span>
              <a className="sb-lib-dl" href={mostrata.url} target="_blank" rel="noreferrer" download>Scarica</a>
            </div>
          </div>

          <div className="ad-side">
            {msg && <div className="sb-msg">{msg}</div>}

            <div className="av-sez">Versioni — scegli quella definitiva</div>
            <div className="ad-vers">
              {tutte.map((a) => (
                <figure key={a.id} className={`ad-ver ${vista === a.id ? "on" : ""}`}>
                  {a.kind === "video"
                    ? <video src={a.url} muted preload="metadata" onClick={() => setVista(a.id)} />
                    : <img src={a.url} alt="" loading="lazy" onClick={() => setVista(a.id)} />}
                  <figcaption>{a.id === asset.id ? "originale" : nomeVersione(a)}</figcaption>
                  {asset.chosen_id === a.id && <span className="ad-ver-ok">✓</span>}
                  {a.id !== asset.id && (
                    <button className="ad-ver-del" type="button" title="Elimina questa versione"
                      disabled={busy === `del-${a.id}`} onClick={() => elimina(a)}>🗑</button>
                  )}
                </figure>
              ))}
            </div>
            <div className="ad-vers-go">
              <button className="tk-btn" type="button" disabled={busy === "scegli" || mostrata.id === asset.id}
                onClick={() => scegli(mostrata.id)}>
                ✓ Mostra questa sulla card
              </button>
              {asset.chosen_id && (
                <button className="tk-btn" type="button" disabled={busy === "scegli"} onClick={() => scegli(null)}>
                  ↺ Torna all&apos;originale
                </button>
              )}
            </div>

            <div className="av-sez">Pulisci il frame · {eur(stimaImmagine)} l&apos;una</div>
            <div className="ad-clean">
              <button className="tk-btn" type="button" disabled={!eImmagine || !!busy}
                title="Toglie sottotitoli, watermark e grafiche, ricostruendo cosa c'era dietro"
                onClick={() => pulisci("sottotitoli", "Senza sottotitoli")}>
                {busy === "pul-sottotitoli" ? "…" : "🚫 Togli i sottotitoli"}
              </button>
              <button className="tk-btn" type="button" disabled={!eImmagine || !!busy}
                title="Toglie la persona e ricostruisce lo sfondo: resta la scena vuota, pronta per il nostro avatar"
                onClick={() => pulisci("personaggio", "Senza personaggio")}>
                {busy === "pul-personaggio" ? "…" : "🧍 Togli il personaggio"}
              </button>
              <button className="tk-btn" type="button" disabled={!eImmagine || !!busy}
                title="Toglie SOLO la figura in greenscreen incollata nell'angolo, più i sottotitoli: il soggetto principale resta"
                onClick={() => pulisci("angolo", "Senza figura nell'angolo")}>
                {busy === "pul-angolo" ? "…" : "🧹 Togli figura nell'angolo"}
              </button>
              <button className="tk-btn" type="button" disabled={!eImmagine || !!busy}
                title="Tiene solo la persona e mette il fondo verde: pronta da scontornare in montaggio"
                onClick={() => pulisci("greenscreen", "Su greenscreen")}>
                {busy === "pul-greenscreen" ? "…" : "🟩 Metti su greenscreen"}
              </button>
            </div>

            <div className="av-sez">Rifai con il nostro personaggio · {eur(stimaImmagine)}</div>
            <div className="ad-form">
              <div className="ad-row">
                <select value={avatarSel} onChange={(e) => setAvatarSel(e.target.value)}>
                  <option value="">Avatar del progetto</option>
                  {avatars.map((a) => (
                    <option key={a.id} value={a.id} disabled={!a.conFoto}>
                      {a.name}{a.conFoto ? "" : " — senza foto"}
                    </option>
                  ))}
                </select>
                <select value={stileSel} onChange={(e) => setStileSel(e.target.value)}>
                  {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
                </select>
              </div>
              <textarea value={ideaRifai} onChange={(e) => setIdeaRifai(e.target.value)}
                placeholder="Modifiche alla scena (facoltativo). Vuoto = stessa inquadratura, nostro avatar." />
              <label className="ad-prodotto" title="Acceso: il tuo prodotto entra nella scena (con le sue foto vere). Spento: la scena si rifà senza nessun prodotto.">
                <input type="checkbox" checked={conProdotto} onChange={(e) => setConProdotto(e.target.checked)} />
                🧴 Prodotto nella scena
                <em>{conProdotto ? "il tuo prodotto ci sarà" : "nessun prodotto, nemmeno in bocca o in mano"}</em>
              </label>
              <button className="sb-all" type="button" disabled={!eImmagine || !!busy} onClick={rifai}>
                {busy === "rifai" ? "…" : "✨ Rifai"}
              </button>
            </div>

            <div className="av-sez">Anima questa immagine · {eur(stimaVideo)}</div>
            <div className="ad-form">
              <textarea value={contesto} onChange={(e) => setContesto(e.target.value)}
                placeholder="Cosa succede nella clip: movimento di camera, gesto, azione. Vuoto = movimento naturale minimo, tutto il resto identico." />
              <textarea value={speech} onChange={(e) => setSpeech(e.target.value)}
                placeholder="Battuta in italiano (facoltativa): la pronuncia il modello, con lip-sync." />
              <label className="ad-dur">
                Durata <b>{durata}s</b>
                <input type="range" min={2} max={16} step={1} value={durata}
                  onChange={(e) => setDurata(Number(e.target.value))} />
              </label>
              <button className="sb-all" type="button" disabled={!eImmagine || !!busy} onClick={anima}>
                {busy === "anima" ? "…" : "▶ Anima"}
              </button>
            </div>

            {scene.length > 0 && (
              <>
                <div className="av-sez">Manda nello storyboard</div>
                <select className="ad-scena" defaultValue="" disabled={!eImmagine || !!busy}
                  onChange={(e) => usaInScena(Number(e.target.value))}>
                  <option value="" disabled>→ usa come start frame di…</option>
                  {scene.map((s) => <option key={s.id} value={s.id}>Scena {s.idx}{s.beat ? ` · ${s.beat}` : ""}</option>)}
                </select>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
