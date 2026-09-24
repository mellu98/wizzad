"use client";

// La pagina di UN avatar: il suo feed, la sua barra di generazione, la sua
// identità. Prima gli avatar erano righe in una lista — nome, un select
// voce, tre miniature — e per generare qualcosa con loro bisognava aprire un
// popup che si chiudeva a ogni giro.
//
// Un personaggio ricorrente non è una riga di una tabella: è un profilo. Qui
// ha una pagina sua, con in cima la sola cosa che conta davvero — la barra
// per generare — e sotto tutto quello che ha già fatto.
//
// Le tre cose che restano ferme, perché sono il motivo per cui gli avatar
// esistono:
//
// 1. le foto di RIFERIMENTO sono l'identità, e ci finiscono solo i ritratti
//    (i job con `ancora`): sono quelle allegate a ogni generazione futura;
// 2. il feed cresce senza limite e non tocca l'identità: una scena in un bar
//    non deve diventare la faccia ufficiale del personaggio;
// 3. senza riferimenti non è la stessa persona, e il sistema lo dice prima
//    invece di consegnare venti clip con venti facce.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/LinguaProvider";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { leggiJson } from "@/lib/leggi-json";

type Avatar = {
  id: number; name: string; description: string | null;
  reference_urls: string[]; voice_id: string | null; kie_voice_id: string | null;
};
type Asset = { id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string };
type Voce = { voice_id: string; name: string; category: string | null; preview_url: string | null };

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";
const handle = (n: string) => "@" + n.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "").slice(0, 18);

export default function AvatarProfilo({ avatar: iniziale, assets: assetsIniziali }: {
  avatar: Avatar; assets: Asset[];
}) {
  const t = useT();
  const [av, setAv] = useState<Avatar>(iniziale);
  const [assets, setAssets] = useState<Asset[]>(assetsIniziali);
  const [tab, setTab] = useState<"feed" | "identita" | "voce">("feed");

  // La barra: cosa si genera, e con chi dentro.
  const [cosa, setCosa] = useState<"scena" | "ritratto" | "senza">("scena");
  const [prompt, setPrompt] = useState("");
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [formato, setFormato] = useState("9:16");
  const [quante, setQuante] = useState(1);

  const [voci, setVoci] = useState<Voce[]>([]);
  const [busy, setBusy] = useState(false);
  const [inVolo, setInVolo] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const ricarica = useCallback(async () => {
    const j = await fetch("/api/studio/avatar").then(leggiJson).catch(() => null);
    if (!j?.ok) return;
    const mio = (j.avatars as Avatar[]).find((a) => a.id === av.id);
    if (mio) setAv(mio);
    setAssets(((j.clip as (Asset & { avatar_id: number })[]) ?? []).filter((c) => c.avatar_id === av.id));
    const attivi = ((j.in_generazione as number[]) ?? []).filter((x) => x === av.id).length;
    setInVolo(attivi);
    return attivi;
  }, [av.id]);

  useEffect(() => {
    void fetch("/api/studio/voci").then(leggiJson)
      .then((j) => { if (j?.ok) setVoci(j.voci ?? []); }).catch(() => null);
  }, []);

  // Il polling vive finché c'è qualcosa in volo: una pagina che interroga il
  // server per sempre è una pagina che costa a tutti e due.
  useEffect(() => {
    if (inVolo <= 0) return;
    const giro = async () => {
      const attivi = await ricarica();
      timer.current = attivi && attivi > 0 ? setTimeout(giro, 5000) : null;
    };
    timer.current = setTimeout(giro, 5000);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [inVolo, ricarica]);

  const senzaFoto = (av.reference_urls ?? []).length === 0;

  async function genera() {
    if (busy) return;
    if (!prompt.trim() && cosa !== "ritratto") { setErr(t("Scrivi cosa deve succedere.")); return; }
    if (cosa === "scena" && senzaFoto) { setErr(t("Senza foto di riferimento non è la stessa persona: genera prima un ritratto.")); return; }
    setBusy(true); setErr(null); setMsg(null);
    try {
      let fatte = 0; let stima = 0; let ultimo = "";
      for (let i = 0; i < quante; i++) {
        const azione = cosa === "ritratto" ? "genera_ritratto" : cosa === "senza" ? "genera_immagine" : "genera_scena";
        const r = await fetch("/api/studio/avatar", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione, id: av.id, prompt: prompt.trim() || undefined, stile, formato }),
        }).then(leggiJson);
        if (!r.ok) { ultimo = r.error ?? "errore"; break; }
        fatte++; stima += Number(r.stima ?? 0);
      }
      if (fatte > 0) {
        setMsg(`${fatte} ${t("in generazione")} (${eur(stima)}). ${cosa === "ritratto" ? t("Il ritratto diventa un riferimento bloccato.") : t("Arriva nel feed qui sotto.")}`);
        setInVolo((n) => n + fatte);
      }
      if (ultimo) setErr(ultimo);
    } finally { setBusy(false); }
  }

  async function salva(campo: "voce" | "kie" | "descrizione", valore: string) {
    const body: Record<string, unknown> = { azione: "salva", id: av.id };
    if (campo === "voce") body.voce = valore;
    if (campo === "kie") body.voce_kie = valore;
    if (campo === "descrizione") body.descrizione = valore;
    const r = await fetch("/api/studio/avatar", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    }).then(leggiJson);
    if (!r.ok) { setErr(r.error ?? "non salvato"); return; }
    await ricarica();
  }

  // Una foto caricata a mano diventa un riferimento bloccato: è la strada
  // più corta all'identità quando la persona esiste davvero.
  async function caricaFoto(file: File) {
    setBusy(true); setErr(null);
    try {
      const firma = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "firma", nome: file.name }),
      }));
      if (!firma.ok) throw new Error(firma.error);
      const up = await fetch(firma.url, { method: "PUT", body: file, headers: { "Content-Type": file.type || "image/jpeg" } });
      if (!up.ok) throw new Error(`upload HTTP ${up.status}`);
      const reg = await leggiJson(await fetch("/api/studio/upload", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "registra_avatar", avatar_id: av.id, path: firma.path }),
      }));
      if (!reg.ok) throw new Error(reg.error);
      await ricarica();
      setMsg(t("Foto aggiunta ai riferimenti: da adesso entra in ogni generazione."));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  async function togliRiferimento(url: string) {
    if (!confirm(t("Togliere questa foto dall'identità dell'avatar?"))) return;
    await fetch("/api/studio/avatar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "rimuovi_riferimento", id: av.id, url }),
    });
    await ricarica();
  }

  async function eliminaAsset(id: number) {
    if (!confirm(t("Eliminare questa immagine dalla libreria?"))) return;
    await fetch("/api/studio/assets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id }),
    });
    await ricarica();
  }

  const immagini = assets.filter((a) => a.kind === "image").length;
  const clip = assets.filter((a) => a.kind === "video").length;
  const vocePronta = voci.find((v) => v.voice_id === av.voice_id);

  return (
    <div className="apf">
      <div className="apf-head">
        {av.reference_urls?.[0]
          /* eslint-disable-next-line @next/next/no-img-element */
          ? <img className="apf-foto" src={av.reference_urls[0]} alt="" />
          : <div className="apf-foto apf-foto-vuota">?</div>}
        <div className="apf-id">
          <h1>{av.name} <span>{handle(av.name)}</span></h1>
          <div className="apf-conta">
            <span><b>{immagini}</b> {t("immagini")}</span>
            <span><b>{clip}</b> {t("clip")}</span>
            <span><b>{av.reference_urls?.length ?? 0}</b> {t("riferimenti")}</span>
            <span className={vocePronta ? "ok" : ""}>{vocePronta ? `🔊 ${vocePronta.name}` : t("voce non assegnata")}</span>
          </div>
        </div>
        <Link className="tk-btn" href="/studio/avatar">← {t("Tutti gli avatar")}</Link>
      </div>

      {senzaFoto && (
        <p className="apf-warn">
          <b>{t("Nessuna foto di riferimento.")}</b>{" "}
          {t("Senza, ogni generazione inventa un volto nuovo: genera un ritratto dalla descrizione, o carica una foto qui sotto.")}
        </p>
      )}

      {/* La barra: è la ragione della pagina, quindi sta in cima e non si
          chiude mai. Cosa si genera è la prima scelta, perché cambia tutto:
          il ritratto tocca l'identità, la scena la usa, l'immagine libera non
          la riguarda. */}
      {/* Le due luci intorno alla barra: lente quando aspetta, veloci e
          accese mentre genera — e la velocità sale con le copie chieste,
          così quattro immagini si VEDONO che sono quattro. */}
      <div className={`apf-barra luci ${busy || inVolo > 0 ? "in-corsa" : ""}`}
        style={{ "--respiro": `${busy || inVolo > 0 ? Math.max(0.7, 2.4 - quante * 0.35) : 6}s` } as React.CSSProperties}>
        <div className="apf-tipi">
          {([
            { id: "scena", eti: t("Scena con lui"), nota: t("Le sue foto vengono allegate: è la stessa persona, in un'altra situazione.") },
            { id: "ritratto", eti: t("Ritratto"), nota: t("Diventa un riferimento bloccato: è la faccia che userà per sempre.") },
            { id: "senza", eti: t("Senza di lui"), nota: t("Prodotto, ambiente, dettaglio: resta in libreria ma non tocca l'identità.") },
          ] as const).map((x) => (
            <button key={x.id} type="button" title={x.nota}
              className={`apf-tipo ${cosa === x.id ? "on" : ""}`} onClick={() => setCosa(x.id)}>
              {x.eti}
            </button>
          ))}
        </div>
        <textarea className="apf-prompt" rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)}
          placeholder={cosa === "ritratto"
            ? t("Vuoto = usa la descrizione del personaggio. Oppure: «in giacca, luce da finestra, sfondo casa»")
            : cosa === "senza"
              ? t("Cosa si vede: «il bite sul comodino, luce del mattino, macro»")
              : t("Cosa succede nella scena: «in palestra, si asciuga la fronte, parla alla camera»")} />
        <div className="apf-controlli">
          <select value={stile} onChange={(e) => setStile(e.target.value)} title={t("Lo stile decide il mondo visivo")}>
            {STILI_AD.map((s) => <option key={s.id} value={s.id}>{s.icon} {s.nome}</option>)}
          </select>
          <select value={formato} onChange={(e) => setFormato(e.target.value)}>
            <option value="9:16">9:16</option><option value="1:1">1:1</option><option value="16:9">16:9</option>
          </select>
          <div className="apf-quante">
            <button type="button" onClick={() => setQuante((q) => Math.max(1, q - 1))}>−</button>
            <span>{quante}/4</span>
            <button type="button" onClick={() => setQuante((q) => Math.min(4, q + 1))}>＋</button>
          </div>
          <label className="apf-carica">
            ⬆ {t("Carica una foto")}
            <input ref={fileRef} type="file" accept="image/*" hidden disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaFoto(f); e.target.value = ""; }} />
          </label>
          <button className="sb-all apf-genera" type="button" disabled={busy} onClick={genera}>
            {busy ? t("Avvio…") : `✦ ${t("Genera")}`}
          </button>
        </div>
      </div>

      {msg && <p className="apf-msg">{msg}</p>}
      {err && <p className="apf-err">{err}</p>}
      {inVolo > 0 && <p className="apf-msg">{inVolo} {t("in lavorazione: arrivano qui sotto da sole.")}</p>}

      <div className="apf-tabs" role="tablist">
        {([
          { id: "feed", eti: `${t("Feed")} · ${assets.length}` },
          { id: "identita", eti: `${t("Identità")} · ${av.reference_urls?.length ?? 0}` },
          { id: "voce", eti: t("Voce") },
        ] as const).map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={tab === x.id}
            className={`apf-tab ${tab === x.id ? "on" : ""}`} onClick={() => setTab(x.id)}>{x.eti}</button>
        ))}
      </div>

      {tab === "feed" && (
        assets.length === 0
          ? <p className="apf-vuoto">{t("Ancora niente. Genera la prima scena qui sopra: entra in libreria col suo prompt, quindi si rifà e si anima.")}</p>
          : <div className="apf-griglia">
            {assets.map((a) => (
              <figure className="apf-card" key={a.id}>
                {a.kind === "video"
                  ? <video src={a.url} controls playsInline preload="metadata" />
                  /* eslint-disable-next-line @next/next/no-img-element */
                  : <img src={a.url} alt="" loading="lazy" />}
                <figcaption>
                  <span title={a.prompt ?? ""}>{(a.prompt ?? "").slice(0, 90) || t("senza prompt")}</span>
                  <div className="apf-azioni">
                    {a.kind === "image" && (
                      <button type="button" onClick={() => { setPrompt(a.prompt ?? ""); setCosa("scena"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        {t("riprendi il prompt")}
                      </button>
                    )}
                    <a href={a.url} target="_blank" rel="noreferrer">{t("apri")}</a>
                    <button type="button" onClick={() => eliminaAsset(a.id)}>{t("elimina")}</button>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
      )}

      {tab === "identita" && (
        <div className="apf-identita">
          <p className="apf-nota">{t("Queste foto vengono allegate a OGNI generazione con questo personaggio: sono la sua identità. Cambiarle cambia la faccia di tutte le ads future — non di quelle già girate.")}</p>
          <div className="apf-refs">
            {(av.reference_urls ?? []).map((u) => (
              <div className="apf-ref" key={u}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u} alt="" />
                <button type="button" onClick={() => togliRiferimento(u)}>✕</button>
              </div>
            ))}
            <button className="apf-ref-add" type="button" onClick={() => fileRef.current?.click()}>＋<span>{t("carica")}</span></button>
          </div>
          <label className="apf-campo">
            <span>{t("Chi è")}</span>
            <textarea rows={3} defaultValue={av.description ?? ""}
              placeholder={t("Età, corporatura, capelli, come si veste, che aria ha. Serve a generare i ritratti.")}
              onBlur={(e) => void salva("descrizione", e.target.value)} />
          </label>
        </div>
      )}

      {tab === "voce" && (
        <div className="apf-identita">
          <p className="apf-nota">{t("La voce sta sull'avatar, non sul progetto: due personaggi con la stessa voce sono una persona sola, e si sente al primo stacco.")}</p>
          <label className="apf-campo">
            <span>{t("Voce ElevenLabs")}</span>
            <div className="pgd-voce">
              <select value={av.voice_id ?? ""} onChange={(e) => void salva("voce", e.target.value)}>
                <option value="">{voci.length ? t("— nessuna: userà quella del progetto") : t("Voci: collega ElevenLabs")}</option>
                {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}{v.category === "cloned" ? " · clone" : ""}</option>)}
              </select>
              {vocePronta?.preview_url && (
                <button className="pgd-link" type="button" onClick={() => void new Audio(vocePronta.preview_url!).play()}>▶ {t("Ascolta")}</button>
              )}
            </div>
          </label>
          <label className="apf-campo">
            <span>{t("Voce Kling (lip-sync)")}</span>
            <input defaultValue={av.kie_voice_id ?? ""} placeholder={t("id voce Kling")}
              onBlur={(e) => void salva("kie", e.target.value)} />
          </label>
        </div>
      )}
    </div>
  );
}
