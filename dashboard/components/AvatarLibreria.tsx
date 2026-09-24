"use client";

// La libreria completa di un avatar, nella sua pagina.
//
// Stessi gesti della card (anima col popup-scena, scheda ＋, scarica,
// elimina), ma con lo spazio di una pagina intera: la directory degli avatar
// resta corta, e le novanta generazioni di un personaggio si sfogliano qui.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AnimaScena, { type AnimaParametri } from "@/components/AnimaScena";
import SchedaGenerazione from "@/components/SchedaGenerazione";
import { STILI_AD } from "@/lib/studio/styles";
import { useT } from "@/components/LinguaProvider";
import { VideoShade, ImgShade } from "@/components/Shade";
import { leggiJson } from "@/lib/leggi-json";

type Clip = { id: number; avatar_id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function AvatarLibreria({ avatarId, clip: iniziali, lingua }: { avatarId: number; clip: Clip[]; lingua?: string }) {
  const router = useRouter();
  const t = useT();
  const [clip, setClip] = useState<Clip[]>(iniziali);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [daAnimare, setDaAnimare] = useState<Clip | null>(null);
  const [scheda, setScheda] = useState<number | null>(null);
  // Tutte le azioni dietro il ＋: la card mostra il lavoro, non la pulsantiera.
  const [menu, setMenu] = useState<number | null>(null);
  const [tipo, setTipo] = useState<"tutti" | "image" | "video">("tutti");
  // Il compositore: scene e clip nuove per QUESTO avatar, da qui.
  const [idea, setIdea] = useState("");
  const [stileScelto, setStileScelto] = useState("ugc");
  // Scena (il personaggio c'è, foto allegate) o immagine libera (solo stile).
  const [modoGen, setModoGen] = useState<"scena" | "immagine">("scena");
  const [inGenerazione, setInGenerazione] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function postAsset(body: unknown) {
    const r = await fetch("/api/studio/assets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return JSON.parse(await r.text()); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // Il polling: finché c'è un job in corsa per questo avatar, la libreria si
  // aggiorna da sola — il risultato compare qui, non in un'altra pagina.
  async function ricarica(): Promise<number> {
    try {
      const r = await fetch("/api/studio/avatar");
      const j = await leggiJson(r);
      if (!j.ok) return 0;
      setClip(((j.clip as Clip[]) ?? []).filter((c) => c.avatar_id === avatarId));
      const attivi = ((j.in_generazione as number[]) ?? []).filter((x) => x === avatarId).length;
      setInGenerazione(attivi > 0);
      return attivi;
    } catch { return 0; }
  }
  function avviaPolling() {
    setInGenerazione(true);
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      const attivi = await ricarica();
      if (attivi === 0 && pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }, 7000);
  }
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  async function generaScena() {
    const prompt = idea.trim();
    if (!prompt || busy) {
      if (!prompt) setMsg(modoGen === "scena" ? t("Scrivi cosa deve succedere nella scena.") : t("Scrivi cosa si deve vedere nell'immagine."));
      return;
    }
    setBusy("scena"); setMsg(null);
    try {
      const r = await fetch("/api/studio/avatar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: modoGen === "scena" ? "genera_scena" : "genera_immagine", id: avatarId, prompt, stile: stileScelto }),
      });
      const j = await leggiJson(r);
      if (j.ok) {
        setMsg(`${modoGen === "scena" ? t("Scena in generazione") : t("Immagine in generazione")} (${eur(j.stima)}): ${t("compare qui da sola.")}`);
        setIdea(""); avviaPolling();
      } else setMsg(`${t("Non parte:")} ${j.error}`);
    } finally { setBusy(null); }
  }

  async function anima(c: Clip, p: AnimaParametri) {
    setBusy(`anima-${c.id}`); setMsg(null);
    const j = await postAsset({
      azione: "anima", id: c.id, durata: p.durata, formato: p.formato,
      ...(p.regia ? { prompt: p.regia } : {}), ...(p.speech ? { speech: p.speech } : {}),
      ...(p.mani !== "non_specificato" ? { mani: p.mani } : {}),
      ...(p.emozione ? { emozione: p.emozione } : {}),
      ...(p.voice_id ? { voice_id: p.voice_id } : {}),
      ...(p.lingua ? { lingua: p.lingua } : {}),
      ...(p.riferimenti.length ? { riferimenti: p.riferimenti } : {}),
      ...(p.muta ? { muta: true } : {}),
    });
    setMsg(j.ok
      ? `${t("Clip avviata")} (${eur(j.stima)}): ${t("compare qui da sola.")}`
      : `${t("Non parte:")} ${j.error}`);
    if (j.ok) { setDaAnimare(null); avviaPolling(); }
    setBusy(null);
  }

  async function elimina(c: Clip) {
    if (!confirm(t("Eliminare questo file? Sparisce anche dallo storage."))) return;
    setClip((cur) => cur.filter((x) => x.id !== c.id));
    const j = await postAsset({ azione: "elimina", id: c.id });
    if (!j.ok) { setMsg(`${t("Non eliminato:")} ${j.error}`); router.refresh(); }
  }

  const visibili = clip.filter((c) => tipo === "tutti" || c.kind === tipo || (tipo === "image" && c.kind !== "video"));

  return (
    <div>
      {msg && <div className="sb-msg">{msg}</div>}

      {/* Il compositore: una scena o clip nuova, senza tornare alla directory.
          Il volto lo mettono le foto di riferimento; qui si decide la scena. */}
      <div className="av-compose avl-compose">
        <textarea value={idea} onChange={(e) => setIdea(e.target.value)}
          placeholder={modoGen === "scena"
            ? t("Cosa succede: dove si trova, cosa fa, come è inquadrata. Il volto lo mettono le foto.")
            : t("Cosa si vede: il prodotto, un ambiente, un dettaglio. Il personaggio NON compare.")} />
        <div className="av-compose-go">
          <select value={modoGen}
            title={t("Scena: il personaggio c'è, le sue foto entrano come riferimento. Immagine: solo lo stile, lui non compare.")}
            onChange={(e) => setModoGen(e.target.value as "scena" | "immagine")}>
            <option value="scena">👤 {t("scena con il personaggio")}</option>
            <option value="immagine">🖼 {t("immagine libera")}</option>
          </select>
          <select value={stileScelto} onChange={(e) => setStileScelto(e.target.value)}>
            {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
          </select>
          <button className="sb-all" type="button" disabled={busy === "scena"} onClick={() => void generaScena()}>
            {busy === "scena" ? "…" : `✨ ${modoGen === "scena" ? t("Genera scena") : t("Genera immagine")}`}
          </button>
        </div>
      </div>
      {inGenerazione && <p className="sb-note">{t("Generazione in corso: la libreria si aggiorna da sola.")}</p>}

      <div className="lib-tipi" role="tablist" style={{ marginBottom: 14 }}>
        {([["tutti", t("Tutto")], ["image", t("Immagini")], ["video", t("Clip")]] as const).map(([id, label]) => (
          <button key={id} type="button" className={`lib-tipo ${tipo === id ? "on" : ""}`} onClick={() => setTipo(id)}>
            {label}
          </button>
        ))}
      </div>

      {visibili.length === 0 ? (
        <p className="tk-muted">{t("Ancora niente qui: le scene generate con questo avatar arrivano da sole.")}</p>
      ) : (
        <div className="sb-lib">
          {visibili.map((c) => (
            <figure key={c.id} className="sb-lib-item av-uniforme" title={c.prompt ?? ""}>
              {c.kind === "video"
                ? <VideoShade src={c.url} controls playsInline preload="metadata" />
                : <ImgShade src={c.url} alt={c.prompt ?? ""} loading="lazy" />}
              <span className="av-dir-tipo">{c.kind === "video" ? `▶ ${t("clip")}` : t("scena")}{c.style ? ` · ${c.style}` : ""}</span>
              <button className={`av-piu ${menu === c.id ? "on" : ""}`} type="button"
                aria-haspopup="menu" aria-expanded={menu === c.id}
                title={t("Anima, scheda, scarica, elimina")}
                onClick={() => setMenu(menu === c.id ? null : c.id)}>＋</button>
              {menu === c.id && (
                <div className="av-menu" role="menu" onMouseLeave={() => setMenu(null)}>
                  {c.kind !== "video" && (
                    <button type="button" role="menuitem" disabled={busy === `anima-${c.id}`}
                      onClick={() => { setMenu(null); setDaAnimare(c); }}>
                      <i>▶</i><span><b>{t("Anima")}</b><em>{t("da scena a clip")}</em></span>
                    </button>
                  )}
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); setScheda(c.id); }}>
                    <i>ⓘ</i><span><b>{t("Scheda")}</b><em>{t("prompt, motore, costo")}</em></span>
                  </button>
                  <a role="menuitem" href={c.url} target="_blank" rel="noreferrer" download onClick={() => setMenu(null)}>
                    <i>⬇</i><span><b>{t("Scarica")}</b></span>
                  </a>
                  <div className="av-menu-sep" aria-hidden />
                  <button type="button" role="menuitem" className="pericolo"
                    onClick={() => { setMenu(null); void elimina(c); }}>
                    <i>🗑</i><span><b>{t("Elimina")}</b></span>
                  </button>
                </div>
              )}
            </figure>
          ))}
        </div>
      )}

      {scheda != null && <SchedaGenerazione assetId={scheda} onChiudi={() => setScheda(null)} />}
      {daAnimare && (
        <AnimaScena
          url={daAnimare.url}
          linguaCasa={lingua}
          busy={busy === `anima-${daAnimare.id}`}
          onGenera={(p) => void anima(daAnimare, p)}
          onChiudi={() => setDaAnimare(null)}
        />
      )}
    </div>
  );
}
