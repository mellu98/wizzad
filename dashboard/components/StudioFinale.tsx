"use client";

import { useEffect, useState } from "react";
import PubblicazioneCopy from "@/components/PubblicazioneCopy";
import { leggiJson } from "@/lib/leggi-json";
import { etichettaAd } from "@/lib/studio/meta-legame";

// Il tavolo di consegna. Quando le clip sono pronte il lavoro non finisce
// dentro Jarvis: finisce in CapCut. Qui il materiale sta in ordine di
// montaggio, ogni pezzo col suo copy accanto, e si scarica.
//
// Gli URL dei provider scadono: scaricare presto non è un vezzo.

type Scena = {
  id: number; idx: number; beat: string | null; speech: string | null; prompt: string | null;
  duration_s: number; start_image_url: string | null; video_url: string | null; audio_url: string | null;
  status: string;
};
type Asset = {
  id: number; kind: string; url: string; prompt: string | null; scene_id: number | null;
  parent_id: number | null; chosen_id: number | null; op: string | null; idx: number | null;
  meta?: { t?: number } | null;
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

type Spesa = {
  immagini: number; clip: number; falliti: number; speso: number; prenotato: number;
  speso_immagini: number; speso_clip: number;
  prima_generazione: string | null; ultima_generazione: string | null;
};

function NomeSuMeta({ etichetta }: { etichetta: string }) {
  const [fatto, setFatto] = useState(false);
  return (
    <div className="fin-meta">
      <div>
        <b>Il nome da dare all&apos;inserzione su Meta</b>
        <code>{etichetta}</code>
        <span className="tk-muted">
          Tieni «{etichetta.split(" ·")[0]}» all&apos;inizio del nome, anche nelle copie: quando colleghi Meta, wizzadd.ai riconosce da lì quale inserzione è quest&apos;ad e ti dice cosa migliorare. Un&apos;inserzione senza il tag resta da legare a mano.
        </span>
      </div>
      <button className="tk-btn" type="button" onClick={() => {
        void navigator.clipboard.writeText(etichetta).then(() => { setFatto(true); setTimeout(() => setFatto(false), 1600); }).catch(() => {});
      }}>{fatto ? "Copiato" : "⧉ Copia il nome"}</button>
    </div>
  );
}

export default function StudioFinale({
  nome, formato, scene, assets, progettoId, stimaImmagine = 0, stimaVideo = 0, voceUnica = null, spesa = null,
}: {
  nome: string; formato: string; scene: Scena[]; assets: Asset[];
  progettoId?: number; stimaImmagine?: number; stimaVideo?: number;
  voceUnica?: { url: string; durata: number } | null;
  spesa?: Spesa | null;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pacchetto, setPacchetto] = useState<Record<string, string> | null>(null);
  const [voce, setVoce] = useState(voceUnica);
  type RenderJob = { stato: string; video_url: string | null; errore: string | null; creato_il?: string; aggiornato_il?: string };
  // Come è stato svegliato il worker all'ultimo accodamento: «dispatch» parte
  // entro un minuto, «orario» al prossimo giro (ogni due ore). Si dice,
  // perché «puoi chiudere la pagina» vale solo se qualcuno prenderà il job.
  const [sveglia, setSveglia] = useState<{ ok: boolean; via: string; motivo?: string } | null>(null);
  const [renderJob, setRenderJob] = useState<RenderJob | null>(null);
  const [renderBusy, setRenderBusy] = useState(false);

  // Un render lasciato a metà si RITROVA: la coda vive sul server, e chi
  // riapre la pagina deve vedere l'MP4 pronto (o il lavoro in corso) senza
  // ripremere niente.
  useEffect(() => {
    if (!progettoId) return;
    fetch("/api/studio/render", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "stato", progetto_id: progettoId }),
    }).then(leggiJson).then((st) => {
      if (st?.ok && st.job) setRenderJob(st.job as RenderJob);
    }).catch(() => {});
  }, [progettoId]);

  // «Montalo per me»: accoda il render e resta a guardare finché l'MP4
  // arriva. La coda vive sul server: chiudere la pagina non ferma niente —
  // riaprendo, il primo giro di stato ritrova il job dov'era.
  async function montaAutomatico() {
    if (renderBusy || !progettoId) return;
    setRenderBusy(true);
    try {
      const r = await fetch("/api/studio/render", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "crea", progetto_id: progettoId }),
      }).then(leggiJson);
      if (!r.ok) { setMsg(r.error ?? "render non accodato"); return; }
      setRenderJob(r.job as RenderJob);
      if (r.sveglia) setSveglia(r.sveglia as { ok: boolean; via: string; motivo?: string });
      for (let i = 0; i < 60; i++) {
        await new Promise((res) => setTimeout(res, 10_000));
        const st = await fetch("/api/studio/render", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "stato", progetto_id: progettoId }),
        }).then(leggiJson).catch(() => null);
        if (st?.ok && st.job) {
          setRenderJob(st.job as RenderJob);
          if (st.job.stato === "fatto" || st.job.stato === "errore") break;
        }
      }
    } finally { setRenderBusy(false); }
  }

  // La presa unica. Va fatta PRIMA di generare le clip: fissa le durate vere di
  // ogni scena, e da lì in poi i sottotitoli sono precisi al fotogramma invece
  // di essere stimati sulla lunghezza delle parole.
  //
  // Generare la voce scena per scena sembra equivalente e non lo è: il timbro
  // cambia a ogni chiamata e in montaggio si sentono i tagli.
  async function generaVoce() {
    if (busy || !progettoId) return;
    setBusy(true); setMsg("Genero la voce e la trascrivo parola per parola… (può volerci un minuto)");
    try {
      const r = await fetch("/api/studio/voce-unica", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error);
      setVoce({ url: j.url as string, durata: Number(j.durata) });
      setMsg(j.messaggio as string);
    } catch (e) {
      setMsg("Voce unica non riuscita: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  // Scaricare davvero, non aprire una scheda: si prende il blob e lo si salva
  // col nome giusto. Se il provider non lo permette (CORS), si apre — e lo si
  // dice, invece di far finta che sia andata.
  async function scarica(url: string, nomeFile: string): Promise<boolean> {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = obj; a.download = nomeFile; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 4000);
      return true;
    } catch {
      window.open(url, "_blank", "noreferrer");
      return false;
    }
  }

  const pronte = scene.filter((s) => s.video_url || s.start_image_url);
  const est = (url: string, fallback: string) => (url.split("?")[0].split(".").pop() ?? fallback).slice(0, 4);

  async function scaricaTutto() {
    if (busy) return;
    setBusy(true); setMsg("Scarico…");
    let ok = 0, aperti = 0;
    for (const s of pronte) {
      const url = s.video_url ?? s.start_image_url!;
      const nomeFile = `${slug(nome)}-${String(s.idx).padStart(2, "0")}-${slug(s.beat ?? "scena")}.${est(url, s.video_url ? "mp4" : "jpg")}`;
      (await scarica(url, nomeFile)) ? ok++ : aperti++;
      await new Promise((r) => setTimeout(r, 400));
    }
    setMsg(aperti === 0
      ? `${ok} file scaricati. Trascinali in CapCut nell'ordine dei numeri.`
      : `${ok} scaricati, ${aperti} aperti in una scheda (il provider non permette il download diretto: salvali da lì).`);
    setBusy(false);
  }

  // Il progetto di montaggio: Jarvis lo prepara, il tuo computer lo
  // renderizza. Sono file di testo, si scaricano uno a uno mantenendo i nomi
  // (src/Ad.tsx deve finire in una cartella src/).
  async function esporta() {
    if (busy || !progettoId) return;
    setBusy(true); setMsg("Preparo il progetto di montaggio…");
    try {
      const r = await fetch("/api/studio/export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId }),
      });
      const j = await leggiJson(r);
      if (!j.ok) throw new Error(j.error);
      setPacchetto(j.files as Record<string, string>);
      setMsg(
        `Progetto pronto: ${j.scene} scene, ${Number(j.durata).toFixed(1)}s. ` +
        `Scarica i file mantenendo i nomi, poi tre comandi.` +
        (j.avvisi?.length ? ` ⚠ ${j.avvisi.join(" ")}` : "")
      );
    } catch (e) {
      setMsg("Export fallito: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  function scaricaTesto(nomeFile: string, contenuto: string) {
    const blob = new Blob([contenuto], { type: "text/plain;charset=utf-8" });
    const obj = URL.createObjectURL(blob);
    const a = document.createElement("a");
    // Il "/" nel nome non sopravvive al download: diventa "-" e il LEGGIMI
    // spiega dove rimetterlo.
    a.href = obj; a.download = nomeFile.replace(/\//g, "-"); a.click();
    setTimeout(() => URL.revokeObjectURL(obj), 4000);
  }

  async function scaricaPacchetto() {
    if (!pacchetto) return;
    for (const [nomeFile, contenuto] of Object.entries(pacchetto)) {
      scaricaTesto(nomeFile, contenuto);
      await new Promise((r) => setTimeout(r, 250));
    }
    setMsg("Scaricati. Rimetti src-Ad.tsx, src-Root.tsx e src-index.ts dentro una cartella src/ (togliendo il prefisso), poi: npm install · npm run assets · npm run render");
  }

  // La scaletta: un file di testo da tenere aperto di fianco al montaggio.
  function scaricaScaletta() {
    const righe = [
      `${nome} — scaletta di montaggio (${formato})`,
      `Generata il ${new Date().toLocaleString("it-IT")}`,
      `Durata prevista: ${mmss(pronte.reduce((t, s) => t + (s.duration_s || 0), 0))}`,
      ``,
    ];
    for (const s of scene) {
      righe.push(`── ${s.idx}. ${s.beat ?? "scena"} · ${s.duration_s}s ${s.video_url ? "· clip pronta" : s.start_image_url ? "· solo frame" : "· vuota"}`);
      if (s.speech?.trim()) righe.push(`   COPY: ${s.speech.trim()}`);
      if (s.video_url) righe.push(`   clip:  ${s.video_url}`);
      else if (s.start_image_url) righe.push(`   frame: ${s.start_image_url}`);
      if (s.audio_url) righe.push(`   voce:  ${s.audio_url}`);
      righe.push("");
    }
    const blob = new Blob([righe.join("\n")], { type: "text/plain;charset=utf-8" });
    const obj = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = obj; a.download = `${slug(nome)}-scaletta.txt`; a.click();
    setTimeout(() => URL.revokeObjectURL(obj), 4000);
    setMsg("Scaletta salvata.");
  }

  async function copiaCopy() {
    const testo = scene
      .filter((s) => (s.speech ?? "").trim())
      .map((s) => `${s.idx}. ${s.beat ?? ""}\n${s.speech!.trim()}`)
      .join("\n\n");
    if (!testo) { setMsg("Nessuno speech scritto: il copy si scrive nello Storyboard."); return; }
    try { await navigator.clipboard.writeText(testo); setMsg("Copy copiato: incollalo nei sottotitoli di CapCut."); }
    catch { setMsg("Copia non riuscita: selezionalo a mano dallo Storyboard."); }
  }

  // Materiale generato che non è agganciato a nessuna scena: le pulizie dei
  // frame, le ricreazioni, le clip nate da un frame. Serve in montaggio quanto
  // il resto, e senza questa sezione resterebbe sepolto in libreria.
  const sciolti = assets.filter((a) => a.kind !== "frame" && !a.scene_id);

  const conClip = scene.filter((s) => s.video_url).length;
  const conCopy = scene.filter((s) => (s.speech ?? "").trim()).length;

  // Quanto costa arrivare in fondo: si sa PRIMA di premere, non a fattura
  // arrivata. Immagini mancanti + clip mancanti, ai prezzi dei motori scelti.
  const daFare = {
    immagini: scene.filter((s) => !s.start_image_url && !s.video_url).length,
    clip: scene.filter((s) => !s.video_url).length,
  };
  const costoResiduo = daFare.immagini * stimaImmagine + daFare.clip * stimaVideo;

  return (
    <div className="fin">
      <div className="fin-bar">
        <div className="fin-stato">
          <b>{conClip}/{scene.length}</b> clip pronte · <b>{conCopy}/{scene.length}</b> con copy ·
          durata prevista <b>{mmss(pronte.reduce((t, s) => t + (s.duration_s || 0), 0))}</b>
          {costoResiduo > 0 && (
            <> · per finirla <b title={`${daFare.immagini} immagini + ${daFare.clip} clip`}>
              {costoResiduo.toFixed(2).replace(".", ",")} €
            </b></>
          )}
        </div>
        <button className="tk-btn" type="button" onClick={copiaCopy}>⧉ Copia tutto il copy</button>
        <button className="tk-btn" type="button" onClick={scaricaScaletta}>↓ Scaletta .txt</button>
        <button className="tk-btn" type="button" onClick={scaricaTutto} disabled={busy || pronte.length === 0}>
          {busy ? "…" : `↓ Scarica ${pronte.length} file`}
        </button>
        {progettoId && (
          <button className="tk-btn" type="button" onClick={generaVoce} disabled={busy || conCopy === 0}
            title="Una presa sola per tutta l'ad: fissa le durate vere delle scene e rende i sottotitoli precisi al fotogramma">
            {busy ? "…" : voce ? "↻ Rifai la voce unica" : "🎙 Voce unica"}
          </button>
        )}
        {progettoId && (
          // L'editor viene PRIMA del pacchetto: tagli, ordine, card e scritte
          // si decidono lì con l'anteprima, e il pacchetto li cuoce dentro.
          <a className="tk-btn" href={`/studio/${progettoId}/editor`}
            title="Ordine, tagli, card di testo e scritte: si decide con l'anteprima, a mano o con l'AI">
            ✂ Editor di montaggio
          </a>
        )}
        {progettoId && (
          <button className="sb-all" type="button" onClick={esporta} disabled={busy || scene.length === 0}>
            {busy ? "…" : "🎬 Monta il video"}
          </button>
        )}
        {progettoId && (
          // L'autoediting fino in fondo (piani B/C): il render lo fa un
          // worker e l'MP4 torna qui. Chi non ha la funzione riceve il
          // motivo vero, non un bottone che sparisce.
          <button className="tk-btn" type="button" onClick={montaAutomatico} disabled={renderBusy}
            title="Accoda il render: un worker monta l'MP4 con il montaggio dell'editor e te lo consegna qui">
            {renderBusy ? "…" : renderJob?.stato === "fatto" ? "⚙ Rimonta l'MP4" : "⚙ Montalo per me (MP4)"}
          </button>
        )}
        {renderJob?.stato === "fatto" && renderJob.video_url && (
          <a className="sb-all" href={renderJob.video_url} target="_blank" rel="noreferrer">⬇ Scarica l'MP4</a>
        )}
      </div>
      {renderJob && renderJob.stato !== "fatto" && (() => {
        // Da quanto aspetta, detto in minuti: tre render sono rimasti «in
        // coda» per quindici giorni sotto la frase «parte da solo». Un'attesa
        // che si conta è un'attesa che si può giudicare.
        const daMin = renderJob.creato_il ? Math.max(0, Math.round((Date.now() - new Date(renderJob.creato_il).getTime()) / 60_000)) : null;
        const lunga = daMin != null && daMin > 150;
        return (
          <p className={lunga ? "sb-err" : "tk-muted"}>
            {renderJob.stato === "in_attesa" && (
              lunga
                ? `Render in coda da ${Math.round(daMin / 60)} ore e nessun worker l'ha preso: il montaggio automatico non sta girando. Intanto l'ad si chiude con «Monta il video» (pacchetto Remotion) o nell'Editor; chi amministra deve attivare il worker (workflow render-worker su GitHub, segreto RENDER_WORKER_URL).`
                : sveglia?.ok
                  ? `Render in coda${daMin != null ? ` da ${daMin} min` : ""}: il worker è stato svegliato, parte entro un minuto e ci mette qualche minuto — puoi chiudere la pagina, torna qui pronto.`
                  : `Render in coda${daMin != null ? ` da ${daMin} min` : ""}: parte al prossimo giro del worker (ogni due ore)${sveglia?.motivo ? ` — ${sveglia.motivo}` : ""}. Puoi chiudere la pagina, torna qui pronto.`
            )}
            {renderJob.stato === "preso" && "Un worker sta montando l'MP4… (qualche minuto: il render è la parte lenta)"}
            {renderJob.stato === "errore" && `Render fallito: ${renderJob.errore ?? "?"} — sistemata la causa, ripremi il bottone.`}
          </p>
        );
      })()}

      {/* L'ultimo gesto prima di caricare: testo principale, titolo e
          descrizione, in due varianti. Compare solo a lavoro finito, e quando
          non e' finito dice perche' invece di mostrare un bottone spento. */}
      {progettoId && <PubblicazioneCopy progettoId={progettoId} />}

      {/* Il nome dell'inserzione su Meta: il filo che domani lega l'ad ai suoi
          numeri (lib/studio/meta-legame.ts). Si tende adesso o non si tende. */}
      {progettoId && <NomeSuMeta etichetta={etichettaAd(progettoId, nome)} />}

      {/* Il copione completo, visibile: tutto il copy dell'ad nell'ordine di
          montaggio. Il bottone lo copiava soltanto — un copione si legge. */}
      {conCopy > 0 && (
        <div className="fin-copione">
          <div className="fin-copione-h">
            <b>Copione completo</b>
            <span className="tk-muted">
              {scene.filter((s) => (s.speech ?? "").trim()).map((s) => s.speech!.trim()).join(" ").split(/\s+/).length} parole
              {" · "}{mmss(pronte.reduce((t, s) => t + (s.duration_s || 0), 0))} previsti
            </span>
            <button className="sb-lib-dl lib-dl-btn" type="button" onClick={copiaCopy}>⧉ Copia</button>
          </div>
          {scene.filter((s) => (s.speech ?? "").trim()).map((s) => (
            <p className="fin-copione-riga" key={s.id}>
              <span className="fin-copione-n">{s.idx}{s.beat ? ` · ${s.beat}` : ""} · {s.duration_s}s</span>
              {s.speech!.trim()}
            </p>
          ))}
        </div>
      )}

      {voce ? (
        <div className="fin-voce">
          <b>Voce unica · {voce.durata.toFixed(1)}s</b>
          <audio src={voce.url} controls preload="metadata" />
          <span className="fin-voce-nota">
            Le durate delle scene e i sottotitoli del montaggio vengono da qui: sono tempi veri, non stime.
          </span>
        </div>
      ) : (
        <p className="fin-voce-vuota">
          Nessuna voce unica. Senza, ogni clip parla con la propria voce nativa e i sottotitoli del
          montaggio restano <b>approssimati sulla lunghezza delle parole</b>. Con la presa unica il ritmo
          è lo stesso dall&apos;inizio alla fine e i tempi sono al fotogramma — conviene farla{" "}
          <b>prima</b> di generare le clip, così le durate delle scene sono già quelle giuste.
        </p>
      )}

      {pacchetto && (
        <div className="fin-export">
          <div className="fin-export-h">
            <b>Progetto di montaggio pronto</b>
            <button className="sb-all" type="button" onClick={scaricaPacchetto}>
              ↓ Scarica i {Object.keys(pacchetto).length} file
            </button>
          </div>
          <ol className="fin-export-step">
            <li>Scarica i file in una cartella nuova. Quelli che iniziano con <code>src-</code> vanno
              dentro una sottocartella <code>src/</code>, togliendo il prefisso.</li>
            <li><code>npm install</code></li>
            <li><code>npm run assets</code> — porta clip e voci in locale: <b>gli URL dei provider scadono</b>.</li>
            <li><code>npm run render</code> — produce l&apos;mp4. Oppure <code>npm run studio</code> per
              guardarlo e spostare le cose prima.</li>
          </ol>
          <p className="mt-nota">
            Il montaggio è codice React: aprilo con Claude Code e chiedi logo, effetti sonori, una X
            rossa sulle obiezioni. Le istruzioni per lui sono già dentro <code>CLAUDE.md</code>.
          </p>
          <div className="fin-export-file">
            {Object.keys(pacchetto).map((f) => (
              <button key={f} type="button" onClick={() => scaricaTesto(f, pacchetto[f])}>{f}</button>
            ))}
          </div>
        </div>
      )}
      {msg && <div className="sb-msg">{msg}</div>}

      {/* Il resoconto: quanto è costato sviluppare QUESTA ad, dalla view.
          È il numero che si confronta col rendimento della campagna — un'ad
          da 3 € di sviluppo che ne fattura 300 è il gioco riuscito. */}
      {spesa && (spesa.immagini > 0 || spesa.clip > 0) && (
        <div className="fin-spesa">
          <div className="fin-spesa-tot">
            <span>Costo di sviluppo</span>
            <b>{Number(spesa.speso).toFixed(2).replace(".", ",")} €</b>
            {Number(spesa.prenotato) > 0 && <em>+ {Number(spesa.prenotato).toFixed(2).replace(".", ",")} € in corso</em>}
          </div>
          <div className="fin-spesa-det">
            <span>{spesa.immagini} immagini · {Number(spesa.speso_immagini).toFixed(2).replace(".", ",")} €</span>
            <span>{spesa.clip} clip · {Number(spesa.speso_clip).toFixed(2).replace(".", ",")} €</span>
            {spesa.falliti > 0 && <span className="tk-muted">{spesa.falliti} generazioni fallite — budget restituito, non contano</span>}
            {spesa.prima_generazione && spesa.ultima_generazione && (
              <span className="tk-muted">
                lavorata dal {new Date(spesa.prima_generazione).toLocaleDateString("it-IT", { day: "numeric", month: "short" })} al{" "}
                {new Date(spesa.ultima_generazione).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
              </span>
            )}
            <span className="tk-muted">le voci ElevenLabs sono abbonamento flat: non entrano in questo conto</span>
          </div>
        </div>
      )}

      <p className="sim-note">
        I file sono numerati nell&apos;ordine delle scene: trascinati in CapCut si montano da soli.
        Il <b>copy di ogni scena</b> è qui accanto al suo pezzo, pronto per i sottotitoli.
        Scarica presto: gli URL dei provider scadono.
      </p>

      <div className="fin-lista">
        {scene.map((s) => {
          const url = s.video_url ?? s.start_image_url;
          return (
            <div key={s.id} className={`fin-riga ${url ? "" : "vuota"}`}>
              <div className="fin-n">{String(s.idx).padStart(2, "0")}</div>
              <div className="fin-vis">
                {s.video_url
                  ? <video src={s.video_url} controls playsInline preload="metadata" />
                  : s.start_image_url
                    ? <img src={s.start_image_url} alt="" loading="lazy" />
                    : <span className="fin-vuoto">niente ancora</span>}
              </div>
              <div className="fin-txt">
                <div className="fin-head">
                  <b>{s.beat ?? `Scena ${s.idx}`}</b>
                  <span className="fin-dur">{s.duration_s}s</span>
                  <span className={`fin-tag ${s.video_url ? "ok" : s.start_image_url ? "mid" : "ko"}`}>
                    {s.video_url ? "clip" : s.start_image_url ? "solo frame" : "vuota"}
                  </span>
                </div>
                <p className="fin-copy">{(s.speech ?? "").trim() || <em>nessun copy per questa scena</em>}</p>
                <div className="fin-acts">
                  {(s.speech ?? "").trim() && (
                    <button className="tk-btn" type="button"
                      onClick={() => navigator.clipboard.writeText(s.speech!.trim()).then(
                        () => setMsg(`Copy della scena ${s.idx} copiato.`),
                        () => setMsg("Copia non riuscita.")
                      )}>⧉ Copia copy</button>
                  )}
                  {url && (
                    <button className="tk-btn" type="button"
                      onClick={() => scarica(url, `${slug(nome)}-${String(s.idx).padStart(2, "0")}-${slug(s.beat ?? "scena")}.${est(url, s.video_url ? "mp4" : "jpg")}`)}>
                      ↓ Scarica {s.video_url ? "clip" : "frame"}
                    </button>
                  )}
                  {s.audio_url && (
                    <button className="tk-btn" type="button"
                      onClick={() => scarica(s.audio_url!, `${slug(nome)}-${String(s.idx).padStart(2, "0")}-voce.mp3`)}>
                      ↓ Voce
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {sciolti.length > 0 && (
        <>
          <div className="av-sez">Materiale extra — non agganciato a una scena ({sciolti.length})</div>
          <div className="fin-extra">
            {sciolti.map((a) => (
              <figure key={a.id} className="fin-extra-item">
                {a.kind === "video"
                  ? <video src={a.url} controls playsInline preload="metadata" />
                  : <img src={a.url} alt="" loading="lazy" />}
                <figcaption>{a.op ?? (a.kind === "video" ? "clip" : "immagine")}</figcaption>
                <button className="tk-btn" type="button"
                  onClick={() => scarica(a.url, `${slug(nome)}-extra-${a.id}.${est(a.url, a.kind === "video" ? "mp4" : "jpg")}`)}>
                  ↓ Scarica
                </button>
              </figure>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function slug(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "onyx";
}
