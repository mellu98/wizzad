"use client";

// La generazione libera: il tavolo da disegno dello Studio.
//
// Modellata sul playground di un provider — il feed sopra, la barra del prompt
// sotto, sempre a portata — ma con le tre cose che un playground esterno non
// ha: la spesa prenotata sul tetto PRIMA di partire, il risultato che entra in
// libreria con prompt e modello (quindi si rifà), e i riferimenti veri del
// brand a un clic: le foto degli avatar e del prodotto, non file da ripescare.
//
// Il prompt è dell'utente parola per parola: nessuno stile viene anteposto,
// nessun blocco aggiunto. Un playground che riscrive quello che chiedi non è
// un playground.

import { useCallback, useEffect, useRef, useState } from "react";
import { scintilla, puntoCaldo, puoRiaccendere } from "@/lib/studio/scintilla";
import AnimaScena, { type AnimaParametri } from "@/components/AnimaScena";
import { useT } from "@/components/LinguaProvider";
import { VideoShade, ImgShade } from "@/components/Shade";
import { leggiJson } from "@/lib/leggi-json";

type Voce = { id: number; kind: string; url: string; prompt: string | null; model: string | null; op: string | null; parent_id: number | null; created_at: string };
type Job = { id: number; kind: string; status: string; progress: number };
type Modello = { id: number; model_id: string; label: string; stima: number; ref_max: number; is_default: boolean };
type Rif = { url: string; eti: string };
type Stile = { id: string; nome: string; icon: string; skill: boolean };

const eur = (v: number) => new Intl.NumberFormat("it-IT", { useGrouping: true, style: "currency", currency: "EUR" }).format(v);
const FORMATI = ["9:16", "1:1", "16:9", "3:4", "4:3"];

// La card che genera: il bagliore sta SOTTO tutta la card, non intorno al
// campo di testo. È il motore che si accende, e il motore non è il textarea —
// il modello, il formato, lo stile e il numero di copie stanno tutti lì dentro.
//
// A ogni interazione la luce dà uno strappo breve e irregolare: la regola su
// cosa conta come interazione (e perché uno spazio non conta) sta in
// `lib/studio/scintilla.ts`, che è pura e provata.
// Il tassello del feed: una figure che dice alla griglia quante righe
// occupa. Il feed era in `columns` CSS, che riempie la PRIMA colonna dall'alto
// in basso prima di passare alla seconda: la generazione più nuova finiva in
// cima a sinistra e la seconda più nuova SOTTO di lei, non accanto — su
// quattro colonne, l'ordine si leggeva a serpentina. Con la griglia a righe
// dense l'ordine è quello di lettura: le più nuove in alto, attraverso le
// colonne, e i buchi si riempiono con ciò che ci sta.
const RIGA_PX = 8;
const SPAZIO_PX = 12;
function Tassello({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const misura = () => {
      const h = el.getBoundingClientRect().height;
      el.style.gridRowEnd = `span ${Math.max(1, Math.ceil((h + SPAZIO_PX) / RIGA_PX))}`;
    };
    misura();
    const ro = new ResizeObserver(misura);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <figure ref={ref} className={className}>{children}</figure>;
}

export default function StudioGenera({
  modelli, avatarRefs, prodottoRefs, feedIniziale, residuo, lingua, stili,
}: {
  modelli: Modello[];
  /** le foto degli avatar del brand, già etichettate col nome */
  avatarRefs: Rif[];
  prodottoRefs: Rif[];
  feedIniziale: Voce[];
  residuo: number;
  lingua: string;
  /** il catalogo degli stili, skill del brand comprese */
  stili: Stile[];
}) {
  const t = useT();
  const [feed, setFeed] = useState<Voce[]>(feedIniziale);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [resto, setResto] = useState(residuo);
  const [prompt, setPrompt] = useState("");

  // Il bagliore della card. Non è uno stato React: è una manipolazione diretta
  // del nodo, perché deve poter RIPARTIRE a metà — e un'animazione CSS
  // riparte solo togliendo e rimettendo la regola, cosa che un re-render non
  // fa. Un `key` che cambia a ogni tasto avrebbe rimontato la card intera.
  const aloneRef = useRef<HTMLDivElement | null>(null);
  const ultimoBagliore = useRef(0);
  const accendi = useCallback(() => {
    const el = aloneRef.current;
    if (!el) return;
    const ora = Date.now();
    // Senza pausa, a velocità di battitura il flash non finisce mai e la card
    // resta accesa fissa: il contrario di «reagisce a quello che scrivi».
    if (!puoRiaccendere(ultimoBagliore.current, ora)) return;
    ultimoBagliore.current = ora;
    const p = puntoCaldo(Math.random());
    el.style.setProperty("--sx", `${p.x}%`);
    el.style.setProperty("--sy", `${p.y}%`);
    el.classList.remove("scintilla");
    // Il reflow è quello che fa ripartire l'animazione da capo.
    void el.offsetWidth;
    el.classList.add("scintilla");
  }, []);
  const [modello, setModello] = useState<string>(() => String(modelli.find((m) => m.is_default)?.id ?? modelli[0]?.id ?? ""));
  const [formato, setFormato] = useState("1:1");
  const [stile, setStile] = useState("");
  const [quante, setQuante] = useState(1);
  const [refs, setRefs] = useState<Rif[]>([]);
  const [pannelloRef, setPannelloRef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [grande, setGrande] = useState<Voce | null>(null);
  const [daAnimare, setDaAnimare] = useState<Voce | null>(null);
  const [busyAnima, setBusyAnima] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mScelto = modelli.find((m) => String(m.id) === modello) ?? null;
  const stimaLotto = (mScelto?.stima ?? 0.05) * quante;
  const senzaRif = (mScelto?.ref_max ?? 0) === 0;

  const ricarica = useCallback(async () => {
    try {
      const j = await fetch("/api/studio/libera").then(leggiJson);
      if (!j.ok) return 0;
      setFeed(j.feed); setJobs(j.jobs); setResto(j.residuo);
      return (j.jobs as Job[]).length;
    } catch { return 0; }
  }, []);

  // Il polling: finché ci sono job in corso si interroga il provider (refresh)
  // e si rilegge il feed. Si spegne da solo quando non resta niente in coda.
  const avviaPolling = useCallback(() => {
    if (timerRef.current) return;
    const giro = async () => {
      await fetch("/api/studio/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => null);
      const attivi = await ricarica();
      timerRef.current = attivi > 0 ? setTimeout(giro, 5000) : null;
    };
    timerRef.current = setTimeout(giro, 4000);
  }, [ricarica]);

  useEffect(() => {
    void ricarica().then((attivi) => { if (attivi > 0) avviaPolling(); });
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [ricarica, avviaPolling]);

  async function genera() {
    if (busy || !prompt.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/libera", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, modello: modello || null, formato, quante, stile: stile || null, riferimenti: refs.map((r) => r.url) }),
      }).then(leggiJson);
      if (!j.ok) { setMsg(j.error ?? "Non riuscito"); return; }
      const righe = [
        j.avviate === j.chieste ? `${j.avviate === 1 ? t("Immagine avviata") : `${j.avviate} ${t("immagini avviate")}`} (${eur(j.stima)}).` : `${j.avviate} ${t("su")} ${j.chieste} ${t("avviate")} (${eur(j.stima)}).`,
        j.errore_parziale ? `${t("Poi si è fermato:")} ${j.errore_parziale}` : null,
        j.avviso,
      ].filter(Boolean);
      setMsg(righe.join(" "));
      avviaPolling();
      await ricarica();
    } finally { setBusy(false); }
  }

  async function caricaRif(files: File[]) {
    setCaricando(true);
    try {
      for (const f of files.slice(0, 4)) {
        const firma = await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "firma", nome: f.name, content_type: f.type }),
        }).then(leggiJson);
        if (!firma.ok) throw new Error(firma.error ?? "firma non riuscita");
        const put = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": f.type || "image/jpeg" }, body: f });
        if (!put.ok) throw new Error(`upload fallito (HTTP ${put.status})`);
        const pub = await fetch("/api/studio/upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
        }).then(leggiJson);
        if (!pub.ok) throw new Error(pub.error ?? "URL non ottenuto");
        setRefs((r) => [...r, { url: pub.url, eti: f.name.slice(0, 18) }].slice(0, 8));
      }
    } catch (e) { setMsg((e as Error).message); }
    finally { setCaricando(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function elimina(a: Voce) {
    if (!confirm(t("Eliminare questa immagine dalla libreria?"))) return;
    const j = await fetch("/api/studio/assets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "elimina", id: a.id }),
    }).then(leggiJson);
    if (j.ok) { setFeed((f) => f.filter((x) => x.id !== a.id)); setGrande(null); }
    else setMsg(j.error ?? "Non eliminata");
  }

  async function scarica(a: Voce) {
    // Blob vero, non una scheda aperta: gli URL dei provider scadono, e questo
    // è il momento buono per portarla a casa.
    try {
      const b = await fetch(a.url).then((r) => r.blob());
      const o = URL.createObjectURL(b);
      const el = document.createElement("a");
      el.href = o; el.download = `jarvis-${a.id}.${a.kind === "video" ? "mp4" : "png"}`;
      el.click(); URL.revokeObjectURL(o);
    } catch { window.open(a.url, "_blank"); }
  }

  async function anima(a: Voce, p: AnimaParametri) {
    setBusyAnima(true);
    try {
      const j = await fetch("/api/studio/assets", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          azione: "anima", id: a.id, durata: p.durata, formato: p.formato,
          ...(p.regia ? { prompt: p.regia } : {}), ...(p.speech ? { speech: p.speech } : {}),
          ...(p.mani !== "non_specificato" ? { mani: p.mani } : {}),
          ...(p.emozione ? { emozione: p.emozione } : {}),
          ...(p.voice_id ? { voice_id: p.voice_id } : {}),
          ...(p.lingua ? { lingua: p.lingua } : {}),
          ...(p.riferimenti.length ? { riferimenti: p.riferimenti } : {}),
          ...(p.muta ? { muta: true } : {}),
        }),
      }).then(leggiJson);
      setMsg(j.ok ? `${t("Clip avviata")} (${eur(j.stima)}): ${t("compare nel feed da sola.")}` : `${t("Non parte:")} ${j.error}`);
      if (j.ok) { setDaAnimare(null); avviaPolling(); }
    } finally { setBusyAnima(false); }
  }

  return (
    <div className="fg">
      {msg && <p className="fg-msg">{msg}</p>}

      {feed.length === 0 && jobs.length === 0 ? (
        <div className="fg-vuoto">
          <b>{t("Il foglio è bianco.")}</b>
          <p>{t("Scrivi qui sotto cosa vuoi vedere: l'immagine parte da zero, senza stile e senza avatar — a meno che tu non li alleghi come riferimento. Tutto quello che generi resta in libreria col suo prompt, pronto da rifare o da animare.")}</p>
        </div>
      ) : (
        <div className="fg-feed">
          {jobs.map((j) => (
            <Tassello className="fg-card fg-load" key={`j${j.id}`}>
              <div className="sb-lib-shimmer"><span className="sb-lib-load-ic">{j.kind === "video" ? "🎬" : "🖼"}</span></div>
              <figcaption>{j.kind === "video" ? t("clip in lavorazione") : t("in generazione")}{j.progress ? ` · ${j.progress}%` : "…"}</figcaption>
            </Tassello>
          ))}
          {feed.map((a) => (
            <Tassello className="fg-card" key={a.id}>
              {a.kind === "video"
                ? <VideoShade src={a.url} controls playsInline preload="metadata" />
                : <ImgShade src={a.url} alt={a.prompt ?? ""} loading="lazy" onClick={() => setGrande(a)} />}
              <div className="fg-azioni">
                {a.kind === "image" && (
                  <>
                    <button type="button" title={t("Anima: da immagine a clip")} onClick={() => setDaAnimare(a)}>▶</button>
                    <button type="button" title={t("Usa come riferimento della prossima generazione")}
                      onClick={() => setRefs((r) => r.some((x) => x.url === a.url) ? r : [...r, { url: a.url, eti: `#${a.id}` }].slice(0, 8))}>↩</button>
                    {a.prompt && (
                      <button type="button" title={t("Riprendi il prompt")} onClick={() => setPrompt(a.prompt ?? "")}>✎</button>
                    )}
                  </>
                )}
                <button type="button" title={t("Scarica")} onClick={() => void scarica(a)}>⬇</button>
                <button type="button" className="fg-del" title={t("Elimina")} onClick={() => void elimina(a)}>✕</button>
              </div>
            </Tassello>
          ))}
        </div>
      )}

      {/* ── La barra: sempre lì, come sul playground di un provider ─────── */}
      {/* Il guscio esiste per una ragione tecnica: `.fg-barra` ha uno sfondo
          e un contesto di impilamento suo (position fixed + z-index), quindi
          un pseudo-elemento a z-index negativo ci finirebbe SOPRA e tingerebbe
          la card invece di illuminarla da sotto. L'alone e' un fratello che
          sta dietro. */}
      <div className="fg-guscio">
        <div ref={aloneRef} className={`fg-alone ${busy ? "in-corsa" : ""}`} aria-hidden
          style={{ "--respiro": busy ? `${Math.max(0.7, 2.4 - quante * 0.35)}s` : "7s" } as React.CSSProperties} />
      <div className="fg-barra">
        {pannelloRef && (
          <div className="fg-refs-pannello">
            <div className="fg-refs-testa">
              <b>{t("Riferimenti")}</b>
              <span className="tk-muted">
                {senzaRif
                  ? t("questo motore NON li accetta: verranno ignorati")
                  : t("entrano nella generazione: volto, prodotto, composizione")}
              </span>
              <button className="fp-x" type="button" onClick={() => setPannelloRef(false)}>✕</button>
            </div>
            {avatarRefs.length > 0 && (
              <div className="fg-refs-gruppo">
                <em>{t("I tuoi avatar")}</em>
                <div className="fg-refs-riga">
                  {avatarRefs.map((r) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={r.url} src={r.url} alt={r.eti} title={r.eti}
                      className={refs.some((x) => x.url === r.url) ? "on" : ""}
                      onClick={() => setRefs((cur) => cur.some((x) => x.url === r.url)
                        ? cur.filter((x) => x.url !== r.url) : [...cur, r].slice(0, 8))} />
                  ))}
                </div>
              </div>
            )}
            {prodottoRefs.length > 0 && (
              <div className="fg-refs-gruppo">
                <em>{t("Il prodotto")}</em>
                <div className="fg-refs-riga">
                  {prodottoRefs.map((r) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={r.url} src={r.url} alt={r.eti} title={r.eti}
                      className={refs.some((x) => x.url === r.url) ? "on" : ""}
                      onClick={() => setRefs((cur) => cur.some((x) => x.url === r.url)
                        ? cur.filter((x) => x.url !== r.url) : [...cur, r].slice(0, 8))} />
                  ))}
                </div>
              </div>
            )}
            <input ref={fileRef} type="file" accept="image/*" multiple hidden
              onChange={(e) => void caricaRif([...(e.target.files ?? [])])} />
            <button className="skl-ghost" type="button" disabled={caricando}
              onClick={() => fileRef.current?.click()}>
              {caricando ? t("Carico…") : `+ ${t("Dal computer")}`}
            </button>
          </div>
        )}

        {refs.length > 0 && (
          <div className="fg-chips">
            {refs.map((r) => (
              <span className="fg-chip" key={r.url}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.url} alt="" />
                {r.eti}
                <button type="button" onClick={() => setRefs((cur) => cur.filter((x) => x.url !== r.url))}>✕</button>
              </span>
            ))}
            {senzaRif && <span className="fg-chip-avviso">⚠ {t("il motore scelto ignora i riferimenti")}</span>}
          </div>
        )}

        <div className="fg-riga1">
          <button className={`fg-piu ${refs.length ? "on" : ""}`} type="button"
            title={t("Riferimenti: avatar, prodotto, immagini tue")}
            onClick={() => { accendi(); setPannelloRef((v) => !v); }}>+</button>
          {/* Il campo non porta più le luci: le porta la card. Un alone
              intorno al solo textarea diceva «stai scrivendo»; quello che
              serve dire è «stai parlando col motore», e il motore comprende
              anche il modello, il formato, lo stile e quante copie. */}
          <div className="fg-campo">
            <textarea
              value={prompt} rows={1}
              placeholder={t("Descrivi la scena che immagini — il prompt è tuo parola per parola")}
              onChange={(e) => {
                // Una lettera accende, uno spazio no: la pausa fra due parole
                // non è un pensiero nuovo, e far lampeggiare a metà di ogni
                // frase trasforma il segnale in rumore.
                if (scintilla(prompt, e.target.value)) accendi();
                setPrompt(e.target.value);
              }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void genera(); } }}
            />
          </div>
          <button className="fg-vai" type="button" disabled={busy || !prompt.trim()} onClick={() => void genera()}>
            {busy ? "…" : `${t("Genera")} ✦ ${quante}`}
          </button>
        </div>

        <div className="fg-riga2">
          <select value={modello} onChange={(e) => { accendi(); setModello(e.target.value); }} aria-label={t("Motore")}>
            {modelli.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.label} · {eur(m.stima)}{m.ref_max === 0 ? ` — ${t("senza riferimenti")}` : ""}
              </option>
            ))}
          </select>
          <select value={formato} onChange={(e) => { accendi(); setFormato(e.target.value); }} aria-label={t("Formato")}>
            {FORMATI.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          {/* La skill di stile: opt-in. Vuoto = prompt puro, che resta la
              promessa della pagina; scelto, il suo blocco APRE il prompt e la
              generazione vive nel mondo visivo di quello stile. */}
          <select value={stile} onChange={(e) => { accendi(); setStile(e.target.value); }} aria-label={t("Stile")}
            title={t("Vuoto: il prompt parte nudo, parola per parola. Con uno stile, il suo blocco apre il prompt — le skill del brand vincono sul catalogo.")}>
            <option value="">✎ {t("senza stile · prompt puro")}</option>
            {stili.map((s) => (
              <option key={s.id} value={s.id}>{s.icon} {s.nome}{s.skill ? ` · ${t("skill")}` : ""}</option>
            ))}
          </select>
          <span className="fg-quante">
            <button type="button" onClick={() => { accendi(); setQuante((q) => Math.max(1, q - 1)); }} aria-label={t("una in meno")}>−</button>
            <b>{quante}</b>
            <button type="button" onClick={() => { accendi(); setQuante((q) => Math.min(4, q + 1)); }} aria-label={t("una in più")}>＋</button>
          </span>
          <span className="fg-conto" title={t("Stima del lotto · residuo del tetto di oggi")}>
            {eur(stimaLotto)} · {t("residuo")} {eur(resto)}
          </span>
        </div>
      </div>
      </div>

      {/* La lightbox: l'immagine intera col suo prompt — che è il pezzo che
          serve per rifarla o per variarla. */}
      {grande && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setGrande(null); }}>
          <div className="fg-grande" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={grande.url} alt="" />
            <div className="fg-grande-lato">
              {grande.prompt && <p className="fg-grande-prompt">{grande.prompt}</p>}
              <p className="tk-muted">{grande.model ?? ""}</p>
              <div className="fg-grande-azioni">
                <button className="sb-all" type="button" onClick={() => { setDaAnimare(grande); setGrande(null); }}>▶ {t("Anima")}</button>
                <button className="skl-ghost" type="button" onClick={() => { setPrompt(grande.prompt ?? ""); setGrande(null); }}>✎ {t("Riprendi il prompt")}</button>
                <button className="skl-ghost" type="button" onClick={() => void scarica(grande)}>⬇ {t("Scarica")}</button>
                <button className="skl-ghost fg-del" type="button" onClick={() => void elimina(grande)}>{t("Elimina")}</button>
              </div>
            </div>
            <button className="fp-x" type="button" onClick={() => setGrande(null)}>✕</button>
          </div>
        </div>
      )}

      {daAnimare && (
        <AnimaScena
          url={daAnimare.url}
          linguaCasa={lingua}
          busy={busyAnima}
          onGenera={(p) => void anima(daAnimare, p)}
          onChiudi={() => setDaAnimare(null)}
        />
      )}
    </div>
  );
}
