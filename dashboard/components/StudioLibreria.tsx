"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { verificaSpeech } from "@/lib/studio/prompting";
import { VideoShade, ImgShade } from "@/components/Shade";
import { leggiJson } from "@/lib/leggi-json";
import { istantiFotogrammi } from "@/lib/studio/classifica-clip";
import { albero, postoDi } from "@/lib/studio/cartelle-libreria";

// La libreria di tutto lo Studio.
//
// Ogni progetto ha la sua galleria, l'avatar ha la sua — ma non esisteva un
// posto dove vedere TUTTO quello che è stato generato, attraverso i progetti.
// Per ripescare una clip di due settimane fa bisognava ricordarsi in quale ad
// stava. Qui c'è ogni asset, filtrabile per tipo e per progetto, e ogni card
// dice da dove viene e porta al progetto dove si agisce.
//
// Gli URL dei provider scadono: il download da qui è un blob vero, non una
// scheda aperta, per lo stesso motivo della tab Finale.

type Asset = {
  id: number;
  project_id: number | null;
  scene_id: number | null;
  avatar_id: number | null;
  kind: string;
  url: string;
  prompt: string | null;
  style: string | null;
  model: string | null;
  source: string;
  op: string | null;
  meta: { job_id?: number; voice_id?: string; t?: number; durata_fonte?: string } | null;
  created_at: string;
  // ── La scheda b-roll ───────────────────────────────────────────────────
  // Quello che serve a RITROVARE e a USARE un pezzo di girato, non a
  // produrlo. `parlato` è il campo che decide più di tutti: sotto una voce
  // fuori campo una clip che parla non entra, e «non lo so» vale come no.
  titolo?: string | null;
  tag?: string[] | null;
  durata_s?: number | null;
  larghezza?: number | null;
  altezza?: number | null;
  parlato?: boolean | null;
  diritti?: string | null;
  archiviata?: boolean | null;
  // La scheda del montatore: le colonne del foglio.
  tipologia?: string | null;
  girata_il?: string | null;
  luogo?: string | null;
  soggetto?: string | null;
  angolo?: string | null;
  copione?: string | null;
  qualita?: string | null;
  stato?: string | null;
};

const TIPOLOGIE: { id: string; label: string }[] = [
  { id: "talking_head", label: "UGC / Talking head" },
  { id: "testimonianza", label: "Testimonianza" },
  { id: "voce_fuori_campo", label: "Voce fuori campo (muta)" },
  { id: "broll", label: "B-roll" },
  { id: "dimostrazione", label: "Dimostrazione" },
  { id: "unboxing", label: "Unboxing" },
  { id: "prodotto", label: "Prodotto (macro, packshot)" },
  { id: "anatomia", label: "Anatomia / medico" },
  { id: "lifestyle", label: "Lifestyle / ambiente" },
  { id: "ad_intera", label: "Ad intera (riferimento)" },
];
const codiceClip = (id: number) => `CLP-${String(id).padStart(3, "0")}`;
type JobAttivo = { id: number; kind: string; project_id: number | null; cost_estimate: number; created_at: string };
type JobDettaglio = {
  id: number;
  provider: string;
  model: string | null;
  status: string;
  input: Record<string, unknown> | null;
  output: { crediti?: number | null; costo_stimato?: boolean } | null;
  cost_estimate: number;
  cost_actual: number | null;
  created_at: string;
  finished_at: string | null;
};
type ScenaLite = { id: number; idx: number; beat: string | null; speech: string | null; duration_s: number };

const TIPI: { id: string; label: string }[] = [
  { id: "tutti", label: "Tutto" },
  { id: "image", label: "Immagini" },
  { id: "video", label: "Clip" },
  { id: "frame", label: "Frame" },
  { id: "audio", label: "Audio" },
];

const KIND_LABEL: Record<string, string> = { image: "Immagine", video: "Clip", frame: "Frame", audio: "Audio" };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

/**
 * Durata e misure di un video: le legge il browser dal file, ed è l'unico
 * posto dove esistono davvero. Il server non esegue ffprobe, e una durata
 * dedotta dalla scena è quella CHIESTA al motore — non quella uscita, che sui
 * motori a durate fisse (Wan: 5/10/15) è un'altra.
 *
 * Un file che non si apre non è un errore da mostrare: è una sorgente scaduta
 * o un formato che il browser non legge, e la card continuerà a dichiarare il
 * buco. Un avviso per ogni clip sarebbe rumore.
 */
function misuraVideo(url: string): Promise<{ durata: number; w: number; h: number } | null> {
  return new Promise((risolvi) => {
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true;
    const chiudi = (r: { durata: number; w: number; h: number } | null) => {
      v.removeAttribute("src"); v.load(); risolvi(r);
    };
    v.onloadedmetadata = () => {
      const d = Number(v.duration);
      chiudi(Number.isFinite(d) && d > 0 ? { durata: d, w: v.videoWidth, h: v.videoHeight } : null);
    };
    v.onerror = () => chiudi(null);
    v.src = url;
  });
}

/**
 * I fotogrammi da far guardare al modello, estratti QUI: il file è già nel
 * browser (o raggiungibile dallo storage, che risponde con CORS aperto), e il
 * server non esegue ffmpeg. JPEG a 512 px: bastano per dire cosa si vede e
 * pesano poche decine di KB ciascuno. Un fotogramma che non si legge si salta;
 * nessun fotogramma è un errore che si dice, non una scheda inventata.
 */
function fotogrammiDa(src: string, istanti: number[], remoto: boolean): Promise<string[]> {
  return new Promise((risolvi) => {
    const v = document.createElement("video");
    v.muted = true; v.preload = "auto"; v.playsInline = true;
    if (remoto) v.crossOrigin = "anonymous";
    const out: string[] = [];
    let i = 0;
    const fine = () => { clearTimeout(timer); v.removeAttribute("src"); v.load(); risolvi(out); };
    const timer = setTimeout(fine, 25_000);
    const prossimo = () => {
      if (i >= istanti.length) { fine(); return; }
      v.currentTime = Math.min(istanti[i], Math.max(0, (v.duration || istanti[i]) - 0.05));
    };
    v.onseeked = () => {
      try {
        const w = 512, h = Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 512) || 512;
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        c.getContext("2d")?.drawImage(v, 0, 0, w, h);
        out.push(c.toDataURL("image/jpeg", 0.72));
      } catch { /* un fotogramma che non si legge (CORS, codec) si salta */ }
      i += 1; prossimo();
    };
    v.onloadeddata = () => prossimo();
    v.onerror = fine;
    v.src = src;
  });
}

/** Il formato dalle misure: una lettura, non una colonna. */
function formatoDa(w?: number | null, h?: number | null): string | null {
  if (!w || !h) return null;
  const r = w / h;
  return r < 0.8 ? "9:16" : r > 1.25 ? "16:9" : "1:1";
}

/** Il nome sulla card: il titolo della scheda, altrimenti l'inizio del
 *  prompt (la prima frase dice cosa si vede), altrimenti il codice. */
function titoloCard(a: Asset): string {
  if (a.titolo?.trim()) return a.titolo.trim();
  const p = (a.prompt ?? "").replace(/\s+/g, " ").trim();
  if (p) {
    const frase = p.split(/(?<=[.!?])\s/)[0];
    return frase.length > 80 ? `${frase.slice(0, 78).trim()}…` : frase;
  }
  return a.kind === "video" ? codiceClip(a.id) : `${KIND_LABEL[a.kind] ?? a.kind} #${a.id}`;
}

/** Cosa manca a una clip per entrare in un montaggio. Si dice nella card:
 *  una libreria mente in un modo solo, sembrando piena e non pescabile. */
function buchiScheda(a: Asset): string[] {
  if (a.kind !== "video") return [];
  const b: string[] = [];
  if (a.durata_s == null) b.push("durata");
  if (a.parlato == null) b.push("parla?");
  if (!formatoDa(a.larghezza, a.altezza)) b.push("formato");
  return b;
}

// Il tempo di sviluppo di una generazione: da quando è partita a quando il
// provider ha consegnato. Sotto il minuto si dice in secondi.
const durataSviluppo = (da: string, a: string | null) => {
  if (!a) return null;
  const sec = Math.round((new Date(a).getTime() - new Date(da).getTime()) / 1000);
  if (sec < 0) return null;
  if (sec < 60) return `${sec} s`;
  return `${Math.floor(sec / 60)} min ${sec % 60} s`;
};

const OP_LABEL: Record<string, string> = {
  no_subs: "pulizia · senza sottotitoli",
  no_person: "pulizia · senza personaggio",
  no_overlay: "pulizia · senza figura nell'angolo",
  greenscreen: "pulizia · su greenscreen",
  rifai: "rifatta con il nostro avatar",
  anima: "animata da un frame",
};

export default function StudioLibreria({
  assets,
  progetti,
  avatars,
  jobAttivi,
  jobDettagli,
  scene,
  troncata = false,
}: {
  troncata?: boolean;
  assets: Asset[];
  progetti: Record<number, string>;
  avatars: Record<number, string>;
  jobAttivi: JobAttivo[];
  jobDettagli: Record<number, JobDettaglio>;
  scene: Record<number, ScenaLite>;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState("tutti");
  const [progetto, setProgetto] = useState<string>("tutti");
  const [msg, setMsg] = useState<string | null>(null);
  const [caricando, setCaricando] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dettaglio, setDettaglio] = useState<Asset | null>(null);
  // La scelta per montare un'ad: un array e non un Set, perché **l'ordine è
  // l'informazione**. La sequenza in cui marchi le clip diventa la scaletta del
  // progetto, e un Set la perderebbe.
  const [scelti, setScelti] = useState<number[]>([]);
  const [montando, setMontando] = useState(false);
  // «Pronte per una VSL»: le clip mute, cioè quelle che possono stare sotto
  // una voce narrante. È il filtro che si usa davvero quando si monta, e
  // senza di lui bisogna aprirle una per una per scoprire che parlano.
  const [soloVsl, setSoloVsl] = useState(false);
  const [schedaAperta, setSchedaAperta] = useState<number | null>(null);
  // Cosa sto caricando. Sta accanto al bottone e non dentro un pannello
  // perché decide due cose subito: se la clip parla, e se va trascritta.
  // «auto» di default: il tipo, il titolo e se qualcuno parla li riconosce
  // la classificazione. Sceglierlo a mano resta possibile e vince.
  const [tipoUpload, setTipoUpload] = useState("auto");
  // La cartella aperta: «parlato» o «parlato::marco». Null = tutto.
  const [cartella, setCartella] = useState<string | null>(null);
  const [aperte, setAperte] = useState<Record<string, boolean>>({});
  // La ricerca: chi cerca una clip la chiama come la chiamerebbe un montatore
  // («bite comodino», «Marco cucina»), non scorre seicento card.
  const [q, setQ] = useState("");

  /** Classifica una clip: fotogrammi dal browser, il resto lo fa il server. */
  async function classifica(id: number, src: string, durata: number | null, remoto: boolean): Promise<{ ok: boolean; avviso?: string | null; error?: string }> {
    const foto = await fotogrammiDa(src, istantiFotogrammi(durata), remoto);
    if (foto.length === 0) return { ok: false, error: "il browser non è riuscito a leggere il video per estrarre i fotogrammi" };
    const j = await fetch("/api/studio/libreria", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "classifica", id, fotogrammi: foto }),
    }).then(leggiJson).catch((e: unknown) => ({ ok: false, error: (e as Error).message }));
    return j.ok ? { ok: true, avviso: j.avviso ?? null } : { ok: false, error: j.error ?? "classificazione non riuscita" };
  }
  // Le misure scritte in questa sessione: la pagina è server-rendered e non
  // si ricarica a ogni misura, quindi la card legge da qui.
  const [misure, setMisure] = useState<Record<number, { durata_s: number; larghezza: number; altezza: number }>>({});
  const [scheda, setScheda] = useState<Record<number, Partial<Asset>>>({});
  const misurate = useRef<Set<number>>(new Set());
  const t = useT();

  /** La scheda di una clip, riletta dal server dopo ogni scrittura. */
  async function salvaScheda(id: number, patch: Record<string, unknown>) {
    const j = await fetch("/api/studio/libreria", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "aggiorna", id, ...patch }),
    }).then(leggiJson).catch(() => ({ ok: false, error: "rete" }));
    if (!j.ok) { setMsg(j.error ?? "non salvato"); return; }
    setScheda((p) => ({ ...p, [id]: { ...(p[id] ?? {}), ...j.media } }));
    setMsg(null);
  }

  /** L'asset come va letto: la riga del server più quello che è cambiato qui. */
  const conScheda = (a: Asset): Asset => ({ ...a, ...(misure[a.id] ?? {}), ...(scheda[a.id] ?? {}) });

  // Finché ci sono generazioni in corso la pagina si aggiorna da sola: il
  // risultato compare al posto della card in caricamento, senza F5.
  //
  // Non basta rileggere il DB: lo stato di un job lo aggiorna solo il refresh
  // server-side, che interroga il provider (e chiude i job scaduti rendendo il
  // budget). Prima si sincronizza, poi si rilegge.
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    const sync = async () => {
      try {
        await fetch("/api/studio/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      } catch { /* il provider può non rispondere: si ritenta al giro dopo */ }
      router.refresh();
    };
    if (jobAttivi.length > 0 && !pollRef.current) {
      void sync();
      pollRef.current = setInterval(sync, 8000);
    }
    if (jobAttivi.length === 0 && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [jobAttivi.length, router]);

  const conteggi = useMemo(() => {
    // Le archiviate non si vedono, quindi non si contano: i numeri delle
    // schede e quelli delle cartelle devono essere gli stessi.
    const vive = assets.filter((a) => !a.archiviata);
    const c: Record<string, number> = { tutti: vive.length };
    for (const a of vive) c[a.kind] = (c[a.kind] ?? 0) + 1;
    c.vsl = vive.filter((a) => a.kind === "video" && conScheda(a).parlato === false).length;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, scheda]);

  // I progetti che compaiono nel filtro sono solo quelli con almeno un asset;
  // "avatar" raccoglie il materiale generato fuori dai progetti.
  const progettiConAsset = useMemo(() => {
    const ids = [...new Set(assets.filter((a) => a.project_id != null).map((a) => a.project_id as number))];
    return ids.sort((x, y) => y - x).map((id) => ({ id, nome: progetti[id] ?? `Progetto #${id}` }));
  }, [assets, progetti]);
  const haFuoriProgetto = useMemo(() => assets.some((a) => a.project_id == null), [assets]);

  // Le cartelle si leggono dalla scheda, con le correzioni fatte in questa
  // sessione: si cambia la tipologia e la clip cambia cartella subito.
  const alb = useMemo(
    () => albero(assets.map(conScheda)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assets, scheda],
  );
  const dentroCartella = useMemo(() => {
    if (!cartella) return null;
    const [id, chiave] = cartella.split("::");
    const c = alb.cartelle.find((x) => x.id === id);
    if (!c) return new Set<number>();
    return new Set(chiave ? c.sotto.find((x) => x.chiave === chiave)?.ids ?? [] : c.ids);
  }, [cartella, alb]);

  const parole = useMemo(() => q.toLowerCase().split(/\s+/).filter(Boolean), [q]);
  // Quante cose aspettano di essere messe in ordine: le clip senza cartella e
  // quelle senza un nome italiano. È il numero sul bottone che le sistema.
  const daSistemare = useMemo(
    () => alb.da_classificare + assets.filter((a) => a.kind === "video" && !a.archiviata && !conScheda(a).titolo && postoDi(conScheda(a)).cartella !== "da_classificare").length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alb, assets, scheda],
  );

  /**
   * «Metti in ordine»: i tre passi che prima erano tre bottoni, in fila.
   *   1. le clip generate prendono la tipologia dalla loro scena (gratis);
   *   2. quelle senza nome ricevono un titolo italiano dal loro prompt;
   *   3. le caricate si guardano (fotogrammi + trascrizione), dieci per giro.
   * Ogni passo dice il suo esito; uno che fallisce non ferma gli altri.
   */
  async function mettiInOrdine() {
    setCaricando(true); setMsg("Leggo le scene delle clip generate…");
    const esiti: string[] = [];
    try {
      const post = (body: object) => fetch("/api/studio/libreria", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      }).then(leggiJson).catch((e: unknown) => ({ ok: false, error: (e as Error).message }));
      const a = await post({ azione: "tipologie_dalle_scene" });
      if (a.ok) { if (a.scritte) esiti.push(`${a.scritte} clip generate messe nella loro cartella`); }
      else esiti.push(`cartelle dalle scene non riuscite: ${a.error}`);

      setMsg("Do un nome italiano alle clip che non ce l'hanno…");
      const b = await post({ azione: "scheda_auto" });
      if (b.ok) { if (b.scritte) esiti.push(`${b.scritte} clip con un nome nuovo`); }
      else esiti.push(String(b.error ?? "nomi non scritti"));

      const l = await fetch("/api/studio/libreria?tipo=video").then(leggiJson);
      type M = { id: number; url: string; source: string | null; durata_s: number | null; meta: Record<string, unknown> | null };
      const da = l.ok ? ((l.media as M[]) ?? []).filter((x) => x.source === "upload" && !x.meta?.classificata).slice(0, 10) : [];
      let fatte = 0; const problemi: string[] = [];
      for (const x of da) {
        setMsg(`Guardo la clip caricata ${fatte + problemi.length + 1} di ${da.length}…`);
        const r = await classifica(x.id, x.url, x.durata_s, true);
        if (r.ok) fatte += 1; else problemi.push(`${codiceClip(x.id)}: ${r.error}`);
      }
      if (fatte) esiti.push(`${fatte} clip caricate classificate`);
      if (problemi.length) esiti.push(`da guardare a mano: ${problemi.join(" · ")}`);
      setMsg(esiti.length ? `${esiti.join(". ")}.` : "Niente da sistemare: quello che resta in «Da classificare» va schedato a mano dalla card.");
      router.refresh();
    } finally { setCaricando(false); }
  }

  const visibili = useMemo(
    () =>
      assets.filter((a) => {
        if (a.archiviata) return false;
        if (dentroCartella && !dentroCartella.has(a.id)) return false;
        if (parole.length > 0) {
          const c = conScheda(a);
          const testo = [c.titolo, c.prompt, c.soggetto, c.luogo, c.angolo, c.copione, codiceClip(a.id), ...(c.tag ?? [])]
            .filter(Boolean).join(" ").toLowerCase();
          if (!parole.every((p) => testo.includes(p))) return false;
        }
        // Il filtro della VSL non è «le clip»: è «le clip che possono stare
        // sotto una voce narrante». Una parlata e una non schedata sono fuori
        // per la stessa ragione — la prima si sente, la seconda non si sa.
        if (soloVsl && !(a.kind === "video" && conScheda(a).parlato === false)) return false;
        if (tipo !== "tutti" && a.kind !== tipo) return false;
        if (progetto === "tutti") return true;
        if (progetto === "fuori") return a.project_id == null;
        return a.project_id === Number(progetto);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assets, tipo, progetto, soloVsl, misure, scheda, dentroCartella, parole]
  );

  // Le clip senza misure si misurano quando la pagina è aperta, poche per
  // volta: una libreria da quattrocento file non si scarica tutta per
  // contarne i secondi. Il risultato si scrive, così si misura una volta sola.
  useEffect(() => {
    const daFare = visibili
      .filter((a) => a.kind === "video" && !misurate.current.has(a.id) && (a.durata_s == null || a.larghezza == null))
      .slice(0, 5);
    if (daFare.length === 0) return;
    let vivo = true;
    void (async () => {
      for (const a of daFare) {
        misurate.current.add(a.id);
        const m = await misuraVideo(a.url);
        if (!vivo || !m) continue;
        const j = await fetch("/api/studio/libreria", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ azione: "misura", id: a.id, durata_s: m.durata, larghezza: m.w, altezza: m.h }),
        }).then(leggiJson).catch(() => ({ ok: false }));
        if (j.ok) {
          setMisure((p) => ({ ...p, [a.id]: { durata_s: m.durata, larghezza: m.w, altezza: m.h } }));
        }
      }
    })();
    return () => { vivo = false; };
  }, [visibili]);

  const jobVisibili = useMemo(
    () =>
      jobAttivi.filter((j) => {
        const kindAsset = j.kind === "video" ? "video" : "image";
        if (tipo !== "tutti" && kindAsset !== tipo) return false;
        if (progetto === "tutti") return true;
        if (progetto === "fuori") return j.project_id == null;
        return j.project_id === Number(progetto);
      }),
    [jobAttivi, tipo, progetto]
  );

  async function scarica(a: Asset) {
    const est = (a.url.split("?")[0].split(".").pop() ?? (a.kind === "video" ? "mp4" : a.kind === "audio" ? "mp3" : "png")).slice(0, 4);
    const nomeFile = `studio-${a.kind}-${a.id}.${est}`;
    try {
      const r = await fetch(a.url);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      const el = document.createElement("a");
      el.href = obj; el.download = nomeFile; document.body.appendChild(el); el.click(); el.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 4000);
    } catch {
      window.open(a.url, "_blank", "noreferrer");
      setMsg("Il provider non permette il download diretto: il file si è aperto in una scheda, salvalo da lì.");
    }
  }

  const provenienza = (a: Asset) => {
    if (a.project_id != null) return { label: progetti[a.project_id] ?? `Progetto #${a.project_id}`, href: `/studio/${a.project_id}` };
    if (a.avatar_id != null) return { label: avatars[a.avatar_id] ?? `Avatar #${a.avatar_id}`, href: "/studio/avatar" };
    return null;
  };

  return (
    <>
      <div className="lib-testa">
        {/* Dal computer alla libreria: stesso percorso firmato degli altri
            upload (il browser carica dritto su storage, il server non vede i
            byte). Le immagini caricate sono materiale come le generate: fanno
            da riferimento per le statiche e da partenza per «rifai». */}
        <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            if (!files.length) return;
            setCaricando(true); setMsg(null);
            let fatte = 0, classificate = 0;
            const nonClassificate: string[] = [];
            try {
              // Nessun tetto: chi vende il brand carica l'archivio intero in
              // una volta. Uno alla volta, con l'avanzamento scritto — un
              // caricamento da cento file che tace per dieci minuti sembra
              // fermo.
              for (const [n, f] of files.entries()) {
                if (files.length > 1) setMsg(`Carico e classifico ${n + 1} di ${files.length}: ${f.name}…`);
                const firma = await fetch("/api/studio/upload", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ azione: "firma", nome: f.name, content_type: f.type }),
                }).then(leggiJson);
                if (!firma.ok) throw new Error(firma.error ?? "firma non riuscita");
                const put = await fetch(firma.url, { method: "PUT", headers: { "Content-Type": f.type || "image/jpeg" }, body: f });
                if (!put.ok) throw new Error(`upload fallito (HTTP ${put.status})`);
                // Un VIDEO girato da te entra come clip, con durata e misure
                // lette dal file prima di spedirlo: senza, sarebbe un file in
                // libreria che nessun montaggio può usare. Cosa NON si legge
                // dal file è se qualcuno parla — lo dichiari tu nella card, e
                // finché non lo fai la clip resta fuori dalle VSL.
                if (f.type.startsWith("video/")) {
                  const locale = URL.createObjectURL(f);
                  const m = await misuraVideo(locale);
                  URL.revokeObjectURL(locale);
                  const pub = await fetch("/api/studio/upload", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ azione: "url_pubblico", path: firma.path }),
                  }).then(leggiJson);
                  if (!pub.ok) throw new Error(pub.error ?? "URL non disponibile");
                  const auto = tipoUpload === "auto";
                  const parlante = ["talking_head", "testimonianza"].includes(tipoUpload);
                  const regV = await fetch("/api/studio/libreria", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      azione: "registra_video", url: pub.url,
                      titolo: f.name.replace(/\.[^.]+$/, ""), titolo_da_file: true, tag: ["girata"],
                      durata_s: m?.durata ?? null, larghezza: m?.w ?? null, altezza: m?.h ?? null,
                      tipologia: auto ? undefined : tipoUpload,
                      // Su un parlato il copione si TRASCRIVE dal file: è il
                      // campo con cui lo ritrovi, e una battuta ricordata a
                      // memoria è un'altra battuta.
                      trascrivi: parlante,
                    }),
                  }).then(leggiJson);
                  if (!regV.ok) throw new Error(regV.error ?? "registrazione non riuscita");
                  if (regV.avviso) setMsg(String(regV.avviso));
                  fatte += 1;
                  // La classificazione: titolo, tag, tipo, chi e dove dai
                  // fotogrammi, se parla dalla trascrizione. Se non riesce la
                  // clip resta caricata, col motivo scritto.
                  const idNuovo = Number((regV.media as { id?: number } | undefined)?.id);
                  if (idNuovo) {
                    const locale2 = URL.createObjectURL(f);
                    const cl = await classifica(idNuovo, locale2, m?.durata ?? null, false);
                    URL.revokeObjectURL(locale2);
                    if (cl.ok) classificate += 1;
                    else nonClassificate.push(`${f.name}: ${cl.error}`);
                    if (cl.avviso) nonClassificate.push(`${f.name}: ${cl.avviso}`);
                  }
                  continue;
                }
                const reg = await fetch("/api/studio/upload", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ azione: "registra_libreria", path: firma.path }),
                }).then(leggiJson);
                if (!reg.ok) throw new Error(reg.error ?? "registrazione non riuscita");
                fatte += 1;
              }
              setMsg([
                fatte === 1 ? "Caricata." : `${fatte} file caricati.`,
                classificate ? `${classificate} ${classificate === 1 ? "clip classificata" : "clip classificate"} da sola: titolo, tag, tipo e se qualcuno parla. Controlla la «Scheda» e correggi quello che non torna.` : "",
                nonClassificate.length ? `Da guardare: ${nonClassificate.join(" · ")}` : "",
              ].filter(Boolean).join(" "));
              router.refresh();
            } catch (err) {
              setMsg(`${fatte ? `${fatte} caricate, poi ` : ""}errore: ${(err as Error).message}`);
            } finally {
              setCaricando(false);
              if (fileRef.current) fileRef.current.value = "";
            }
          }} />
        <input type="search" className="lib-cerca" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t("Cerca: nome, tag, chi appare, dove, CLP-…")} aria-label={t("Cerca nella libreria")} />
        <button type="button" className="lib-btn primario" disabled={caricando}
          onClick={() => fileRef.current?.click()}>
          {caricando ? t("Lavoro…") : t("＋ Carica")}
        </button>
        {/* Un bottone solo per «sistemare»: prima erano due (nome, classifica)
            e nessuno dei due toccava le clip generate. Il numero è quanto
            aspetta: a zero il bottone sparisce. */}
        {daSistemare > 0 && (
          <button type="button" className="lib-btn" disabled={caricando} onClick={() => void mettiInOrdine()}
            title={t("Mette le clip nella loro cartella, dà un nome italiano a quelle che non ce l'hanno e classifica quelle caricate")}>
            {t("✦ Metti in ordine")} <span className="lib-btn-n">{daSistemare}</span>
          </button>
        )}
        {/* Quello che si usa una volta al mese sta in un menu, non in fila. */}
        <details className="lib-menu">
          <summary className="lib-btn">{t("Altro")} ▾</summary>
          <div className="lib-menu-pop">
            <label className="lib-menu-voce">
              <span>{t("Quando carichi, le clip sono:")}</span>
              <select value={tipoUpload} onChange={(e) => setTipoUpload(e.target.value)}>
                <option value="auto">{t("✦ da riconoscere da sole")}</option>
                {TIPOLOGIE.map((tp) => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
              </select>
            </label>
            {/* L'archivio esce come foglio, nelle colonne che usi già. */}
            <a className="lib-menu-voce" href="/api/studio/libreria?csv=1&tipo=video" download>
              {t("↓ Scarica il foglio delle clip (CSV)")}
            </a>
            {/* Il passaggio di mano: uno script e non uno zip — seicento clip
                sono gigabyte, e un server che li impacchetta li perde a metà. */}
            <a className="lib-menu-voce" href="/api/studio/libreria?pacchetto=1" download>
              {t("📦 Pacchetto per chi compra il brand")}
              <small>{t("uno script che ricrea la libreria in cartelle: node <file>.mjs")}</small>
            </a>
          </div>
        </details>
      </div>

      <div className="lib-filtri">
        <div className="lib-tipi" role="tablist" aria-label="Filtra per tipo">
          {TIPI.map((tt) => (
            <button
              key={tt.id}
              type="button"
              className={`lib-tipo ${tipo === tt.id ? "on" : ""}`}
              onClick={() => setTipo(tt.id)}
              disabled={tt.id !== "tutti" && !(conteggi[tt.id] > 0)}
            >
              {t(tt.label)} <span>{conteggi[tt.id] ?? 0}</span>
            </button>
          ))}
          {/* Il filtro che serve quando si monta: le clip che possono stare
              sotto una voce narrante. Il numero accanto è il magazzino vero
              di una VSL — «quattrocento clip» non lo è. */}
          <button type="button" className={`lib-tipo ${soloVsl ? "on" : ""}`}
            title="Le clip mute: quelle che possono stare sotto una voce fuori campo"
            onClick={() => setSoloVsl((x) => !x)}>
            {t("Pronte per una VSL")} <span>{conteggi.vsl ?? 0}</span>
          </button>
        </div>
        {(progettiConAsset.length > 0 || haFuoriProgetto) && (
          <select className="lib-prog" value={progetto} onChange={(e) => setProgetto(e.target.value)} aria-label="Filtra per progetto">
            <option value="tutti">{t("Tutti i progetti")}</option>
            {progettiConAsset.map((p) => (
              <option key={p.id} value={String(p.id)}>{p.nome}</option>
            ))}
            {haFuoriProgetto && <option value="fuori">{t("Fuori progetto (avatar)")}</option>}
          </select>
        )}
      </div>

      {msg && <p className="lib-msg-riga" role="status">{msg}</p>}

      <div className="lib-corpo">
      {alb.totale > 0 && (
        <aside className="lib-albero" aria-label={t("Cartelle")}>
          <button type="button" className={`lib-cart ${cartella == null ? "on" : ""}`} onClick={() => setCartella(null)}>
            <span>{t("Tutto")}</span><span className="lib-cart-n">{alb.totale}</span>
          </button>
          {alb.cartelle.map((c) => {
            const aperta = aperte[c.id] ?? cartella?.startsWith(c.id) ?? false;
            return (
              <div key={c.id} className={`lib-cart-g g-${c.id}`}>
                <div className="lib-cart-riga">
                  <button type="button" className="lib-cart-chev" aria-expanded={aperta}
                    aria-label={`${aperta ? t("Chiudi") : t("Apri")} ${c.nome}`}
                    onClick={() => setAperte((p) => ({ ...p, [c.id]: !aperta }))}>{aperta ? "▾" : "▸"}</button>
                  <button type="button" className={`lib-cart ${cartella === c.id ? "on" : ""}`} title={c.cosa}
                    onClick={() => { setCartella(c.id); setAperte((p) => ({ ...p, [c.id]: true })); }}>
                    <span>{t(c.nome)}</span><span className="lib-cart-n">{c.ids.length}</span>
                  </button>
                </div>
                {aperta && c.sotto.map((so) => (
                  <button type="button" key={so.chiave}
                    className={`lib-cart sub ${cartella === `${c.id}::${so.chiave}` ? "on" : ""} ${/da scrivere$/.test(so.nome) ? "buco" : ""}`}
                    onClick={() => setCartella(`${c.id}::${so.chiave}`)}>
                    <span>{so.nome}</span><span className="lib-cart-n">{so.ids.length}</span>
                  </button>
                ))}
              </div>
            );
          })}
          {/* Quello che manca perché l'archivio sia consegnabile, detto
              dove si guarda: una cartella «Da classificare» piena è il
              lavoro di oggi, non un dettaglio. */}
          <p className="lib-albero-nota">
            {alb.da_classificare > 0
              ? <>{alb.da_classificare} {t("da classificare: «✦ Metti in ordine» sistema le generate dalla loro scena e guarda quelle caricate.")}</>
              : t("Tutto classificato: il pacchetto è pronto da consegnare.")}
            {troncata && <> {t("La pagina mostra gli ultimi 600 file; il pacchetto li porta tutti.")}</>}
          </p>
        </aside>
      )}
      <div className="lib-vista">
      {visibili.length === 0 && jobVisibili.length === 0 ? (
        <p className="tk-muted">
          {assets.length === 0
            ? t("Ancora niente in libreria. Ogni immagine, clip e voce generata nei progetti finisce qui da sola.")
            : "Nessun asset con questi filtri."}
        </p>
      ) : (
        <div className="sb-lib">
          {jobVisibili.map((j) => (
            <figure className={`sb-lib-item sb-lib-load ${j.kind === "video" ? "tall" : ""}`} key={`job-${j.id}`}>
              <div className="sb-lib-shimmer"><span className="sb-lib-load-ic">{j.kind === "video" ? "🎬" : "🖼"}</span></div>
              <figcaption>
                {j.kind === "video" ? "Clip" : "Immagine"} in generazione · job #{j.id}
                {j.project_id != null && ` · ${progetti[j.project_id] ?? `Progetto #${j.project_id}`}`}
              </figcaption>
            </figure>
          ))}

          {visibili.map((a) => {
            const da = provenienza(a);
            const pos = scelti.indexOf(a.id);
            const scegliibile = a.kind === "video" || a.kind === "image";
            return (
              <figure className={`sb-lib-item ${pos >= 0 ? "scelto" : ""}`} key={a.id}>
                {scegliibile && (
                  <button type="button" className={`lib-pick ${pos >= 0 ? "on" : ""}`}
                    title={pos >= 0 ? t("Togli dalla scaletta") : t("Aggiungi alla scaletta di una nuova ad")}
                    aria-pressed={pos >= 0}
                    onClick={() => setScelti((s) => pos >= 0 ? s.filter((x) => x !== a.id) : [...s, a.id])}>
                    {pos >= 0 ? pos + 1 : "+"}
                  </button>
                )}
                {a.kind === "video" ? (
                  <VideoShade src={a.url} controls preload="metadata" />
                ) : a.kind === "audio" ? (
                  <div className="lib-audio">
                    <span className="lib-audio-ic">🎙</span>
                    <audio src={a.url} controls preload="none" />
                  </div>
                ) : (
                  <ImgShade src={a.url} alt={a.prompt ?? KIND_LABEL[a.kind] ?? a.kind} loading="lazy"
                    className="sb-lib-open" onClick={() => setDettaglio(a)} />
                )}
                {/* Tre righe, non dieci: come si chiama, cosa serve per
                    montarla, da dove viene. Il prompt intero sta in «Dettagli». */}
                {(() => {
                  const c = conScheda(a);
                  const buchi = buchiScheda(c);
                  const meta = [
                    KIND_LABEL[a.kind] ?? a.kind,
                    a.kind === "video" && c.durata_s != null ? `${Number(c.durata_s).toFixed(1)}s` : null,
                    a.kind === "video" ? formatoDa(c.larghezza, c.altezza) : null,
                    a.kind === "video" ? (c.parlato === false ? "muta" : c.parlato === true ? "parlata" : null) : null,
                    quando(a.created_at),
                  ].filter(Boolean).join(" · ");
                  return (
                    <figcaption className="lib-cap">
                      <strong className="lib-titolo" title={c.titolo ?? a.prompt ?? undefined}>{titoloCard(c)}</strong>
                      <span className="lib-meta">{meta}</span>
                      {da && <Link href={da.href} className="lib-da">{da.label}</Link>}
                      {buchi.length > 0 && <em className="lib-buchi">{t("manca")}: {buchi.join(", ")}</em>}
                    </figcaption>
                  );
                })()}
                {/* «Parla o no» si dichiara dove si guarda la clip, non in un
                    pannello che nessuno apre: è la spunta che la fa entrare
                    nelle VSL, e due clic qui valgono venti minuti dopo. */}
                {a.kind === "video" && conScheda(a).parlato == null && (
                  <div className="lib-chiede">
                    <span>qualcuno parla?</span>
                    <button type="button" onClick={() => void salvaScheda(a.id, { parlato: false })}>no</button>
                    <button type="button" onClick={() => void salvaScheda(a.id, { parlato: true })}>sì</button>
                  </div>
                )}
                {/* La scheda dell'archivio, dove si guarda la clip.
                    Le tre domande con cui si cerca davvero — chi appare, di
                    cosa parla, dove è girata — non stanno in un pannello che
                    nessuno apre: stanno sulla card, e si scrivono uscendo dal
                    campo. Il codice CLP- deriva dall'id e non è una colonna:
                    un contatore separato prima o poi dà lo stesso codice a
                    due righe, ed è l'errore che rende inutile un archivio. */}
                {a.kind === "video" && schedaAperta === a.id && (() => {
                  const c = conScheda(a);
                  return (
                    <div className="lib-scheda">
                      <span className="lib-codice">{codiceClip(a.id)}</span>
                      <input defaultValue={c.titolo ?? ""} placeholder="nome clip"
                        onBlur={(e) => { if (e.target.value !== (c.titolo ?? "")) void salvaScheda(a.id, { titolo: e.target.value }); }} />
                      <div className="lib-riga2">
                        <select defaultValue={c.tipologia ?? ""} onChange={(e) => void salvaScheda(a.id, { tipologia: e.target.value })}>
                          <option value="">tipologia…</option>
                          {TIPOLOGIE.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                        <input type="date" defaultValue={c.girata_il ?? ""} title="quando è stata girata"
                          onBlur={(e) => { if (e.target.value !== (c.girata_il ?? "")) void salvaScheda(a.id, { girata_il: e.target.value }); }} />
                      </div>
                      <div className="lib-riga2">
                        <input defaultValue={c.soggetto ?? ""} placeholder="chi appare"
                          onBlur={(e) => { if (e.target.value !== (c.soggetto ?? "")) void salvaScheda(a.id, { soggetto: e.target.value }); }} />
                        <input defaultValue={c.luogo ?? ""} placeholder="dove"
                          onBlur={(e) => { if (e.target.value !== (c.luogo ?? "")) void salvaScheda(a.id, { luogo: e.target.value }); }} />
                      </div>
                      <input defaultValue={c.angolo ?? ""} placeholder="angolo / topic"
                        onBlur={(e) => { if (e.target.value !== (c.angolo ?? "")) void salvaScheda(a.id, { angolo: e.target.value }); }} />
                      <textarea defaultValue={c.copione ?? ""} rows={3} placeholder="cosa dice, parola per parola"
                        onBlur={(e) => { if (e.target.value !== (c.copione ?? "")) void salvaScheda(a.id, { copione: e.target.value }); }} />
                      <div className="lib-riga2">
                        <select defaultValue={c.qualita ?? "grezza"} onChange={(e) => void salvaScheda(a.id, { qualita: e.target.value })}>
                          <option value="grezza">grezza</option><option value="montata">montata</option><option value="pronta">pronta</option>
                        </select>
                        <select defaultValue={c.stato ?? "da_usare"} onChange={(e) => void salvaScheda(a.id, { stato: e.target.value })}>
                          <option value="da_usare">da usare</option><option value="in_uso">in uso</option>
                          <option value="usata">usata</option><option value="scartata">scartata</option>
                        </select>
                      </div>
                    </div>
                  );
                })()}
                <div className="lib-azioni">
                  {a.kind === "video" && (
                    <button type="button" aria-expanded={schedaAperta === a.id}
                      onClick={() => setSchedaAperta(schedaAperta === a.id ? null : a.id)}>
                      {schedaAperta === a.id ? t("Chiudi") : t("Scheda")}
                    </button>
                  )}
                  <button type="button" onClick={() => setDettaglio(a)}>{t("Dettagli")}</button>
                  <button type="button" onClick={() => scarica(a)} aria-label={t("Scarica")} title={t("Scarica")}>↓</button>
                </div>
              </figure>
            );
          })}
        </div>
      )}
      </div>
      </div>

      {/* La scaletta in costruzione: sta in fondo allo schermo e segue chi
          scorre, perché si sceglie scorrendo. In cima, fuori vista, la scelta
          si dimenticava. */}
      {scelti.length > 0 && (
        <div className="lib-scelta" role="region" aria-label={t("Clip scelte")}>
          <span>{scelti.length} {scelti.length === 1 ? t("scelta") : t("scelte")} · {t("l'ordine è la scaletta")}</span>
          <button type="button" className="lib-btn" onClick={() => setScelti([])}>{t("Annulla")}</button>
          <button type="button" className="lib-btn primario" disabled={montando}
            onClick={async () => {
              setMontando(true); setMsg(null);
              try {
                const r = await fetch("/api/studio/progetto", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ azione: "da_libreria", asset_ids: scelti }),
                });
                const j = await leggiJson(r);
                if (!j.ok) { setMsg(j.error ?? "Non riuscito"); return; }
                router.push(`/studio/${j.id}`);
              } catch (e) { setMsg((e as Error).message); }
              finally { setMontando(false); }
            }}>
            {montando ? t("Creo…") : `🎬 ${t("Fai un'ad da queste")}`}
          </button>
        </div>
      )}

      {dettaglio && (
        <DettaglioAsset
          asset={dettaglio}
          job={dettaglio.meta?.job_id != null ? jobDettagli[dettaglio.meta.job_id] ?? null : null}
          scena={dettaglio.scene_id != null ? scene[dettaglio.scene_id] ?? null : null}
          da={provenienza(dettaglio)}
          onScarica={() => scarica(dettaglio)}
          onChiudi={() => setDettaglio(null)}
        />
      )}
    </>
  );
}

// La scheda di una generazione: come è nata, con quale motore, quanto ci ha
// messo, quanto è costata, e il prompt esatto — pronto da copiare per rifarla.
function DettaglioAsset({
  asset, job, scena, da, onScarica, onChiudi,
}: {
  asset: Asset;
  job: JobDettaglio | null;
  scena: ScenaLite | null;
  da: { label: string; href: string } | null;
  onScarica: () => void;
  onChiudi: () => void;
}) {
  const [copiato, setCopiato] = useState(false);

  const input = (job?.input ?? {}) as Record<string, unknown>;
  const prompt = asset.prompt || (typeof input.prompt === "string" ? input.prompt : null);
  const modello = job?.model ?? asset.model;
  const sviluppo = job ? durataSviluppo(job.created_at, job.finished_at) : null;

  // Quanti riferimenti sono entrati nella generazione: i campi immagine noti
  // del catalogo modelli. È la differenza fra "stesso volto" e deriva.
  const riferimenti = ["image_input", "image_urls", "reference_urls"]
    .reduce((n, k) => n + (Array.isArray(input[k]) ? (input[k] as unknown[]).length : 0), 0);
  const durataClip = input.duration != null ? String(input.duration) : null;

  // Le parole della clip chiudono il cerchio: o sono parlate dentro la clip
  // (lip-sync, formato personaggio_parlante), o stanno nella scena e vanno
  // sopra in montaggio (voce narrante, clip muta per protocollo). La scheda
  // le mostra in entrambi i casi — senza, la clip è solo movimento.
  const parlata = typeof input.speech === "string" && input.speech.trim() ? input.speech.trim() : null;
  const narrata = !parlata && scena?.speech?.trim() ? scena.speech.trim() : null;
  const testoDetto = parlata ?? narrata;
  const secondiClip = Number(durataClip ?? scena?.duration_s ?? 0);
  const esitoParole = testoDetto && secondiClip > 0 && asset.kind === "video"
    ? verificaSpeech(testoDetto, secondiClip) : null;

  // La spesa: il costo reale se il provider l'ha detto in euro, altrimenti la
  // stima consolidata — dichiarata come tale, mai spacciata per vera.
  const eAudio = asset.kind === "audio";
  const costo = job ? Number(job.cost_actual ?? job.cost_estimate) : null;
  const costoStimato = job ? job.cost_actual == null || job.output?.costo_stimato === true : false;
  const crediti = job?.output?.crediti ?? null;

  async function copia() {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiato(true);
      setTimeout(() => setCopiato(false), 2500);
    } catch { /* clipboard negata: il testo resta selezionabile */ }
  }

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="ad-dlg">
        <div className="fp-head">
          <h3>{KIND_LABEL[asset.kind] ?? asset.kind} #{asset.id}{asset.style ? ` · ${asset.style}` : ""}</h3>
          <span className="fp-hint">tutto quello che serve per rifarla uguale</span>
          <button className="fp-x" onClick={onChiudi} type="button" aria-label="Chiudi">✕</button>
        </div>

        <div className="ad-body">
          <div className="ad-view">
            {asset.kind === "video" ? (
              <video src={asset.url} controls playsInline />
            ) : eAudio ? (
              <div className="lib-audio"><span className="lib-audio-ic">🎙</span><audio src={asset.url} controls /></div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={asset.url} alt="" />
            )}
            <div className="ad-view-bar">
              <span className="ad-view-tag">{asset.source === "generated" ? "generata" : "caricata a mano"}</span>
              <button className="sb-lib-dl lib-dl-btn" type="button" onClick={onScarica}>↓ Scarica</button>
            </div>
          </div>

          <div className="ad-side">
            <div className="av-sez">Com&apos;è nata</div>
            <dl className="lib-det">
              {asset.op && <><dt>Operazione</dt><dd>{OP_LABEL[asset.op] ?? asset.op}</dd></>}
              {asset.style && <><dt>Stile</dt><dd>{asset.style}</dd></>}
              <dt>Motore</dt>
              <dd>{modello ?? "non registrato"}{job && ` · ${job.provider === "kie" ? "KIE" : job.provider}`}</dd>
              {da && <><dt>Dove vive</dt><dd><Link href={da.href} className="lib-da">{da.label}</Link></dd></>}
              {riferimenti > 0 && <><dt>Riferimenti allegati</dt><dd>{riferimenti} immagin{riferimenti === 1 ? "e" : "i"}</dd></>}
              {durataClip && <><dt>Durata chiesta</dt><dd>{durataClip}s</dd></>}
              {asset.meta?.voice_id && <><dt>Voce</dt><dd>{asset.meta.voice_id}</dd></>}
            </dl>

            <div className="av-sez">Tempi e spesa</div>
            <dl className="lib-det">
              <dt>Creata</dt>
              <dd>{new Date(asset.created_at).toLocaleString("it-IT", { day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}</dd>
              {sviluppo && <><dt>Tempo di sviluppo</dt><dd>{sviluppo}</dd></>}
              {eAudio ? (
                <><dt>Spesa</dt><dd>abbonamento ElevenLabs flat — non tocca il budget AI</dd></>
              ) : costo != null ? (
                <>
                  <dt>Spesa</dt>
                  <dd>
                    {eur(costo)}{costoStimato && <span className="tk-muted"> (stima consolidata)</span>}
                    {crediti != null && <span className="tk-muted"> · {crediti} crediti KIE</span>}
                  </dd>
                </>
              ) : (
                <><dt>Spesa</dt><dd>nessun job registrato{asset.source !== "generated" ? " — caricata a mano, costo zero" : ""}</dd></>
              )}
            </dl>

            {testoDetto && (
              <>
                <div className="av-sez">
                  Cosa deve dire
                  <button className="sb-lib-dl lib-dl-btn" type="button" style={{ marginLeft: 8 }}
                    onClick={() => navigator.clipboard.writeText(testoDetto).catch(() => {})}>
                    ⧉ Copia
                  </button>
                </div>
                <p className="lib-det-nota">
                  {parlata
                    ? "Parlata dentro la clip, con lip-sync: il modello pronuncia queste parole."
                    : `Voce narrante${scena?.beat ? ` del beat «${scena.beat}»` : ""}: la clip nasce muta per protocollo, questo testo va sopra in montaggio (o con la Voce unica del progetto).`}
                </p>
                <p className="lib-det-prompt">{testoDetto}</p>
                {esitoParole && (
                  <p className={`lib-det-nota ${esitoParole.stato === "lungo" ? "tk-bad" : esitoParole.stato === "ok" ? "tk-good" : ""}`}>
                    {esitoParole.parole} parole per {secondiClip}s ({esitoParole.min}–{esitoParole.max} è la misura giusta)
                    {esitoParole.stato === "lungo" && " — in montaggio andrà letto veloce o tagliato"}
                  </p>
                )}
              </>
            )}
            {!testoDetto && asset.kind === "video" && (
              <>
                <div className="av-sez">Cosa deve dire</div>
                <p className="tk-muted" style={{ fontSize: 12 }}>
                  Nessun testo: né battuta nella generazione né speech nella scena.
                  Una clip senza parole è b-roll — se doveva dire qualcosa, scrivilo nello storyboard della scena.
                </p>
              </>
            )}

            <div className="av-sez">
              Prompt utilizzato
              {prompt && (
                <button className="sb-lib-dl lib-dl-btn" type="button" onClick={copia} style={{ marginLeft: 8 }}>
                  {copiato ? "✓ Copiato" : "⧉ Copia"}
                </button>
              )}
            </div>
            {prompt
              ? <p className="lib-det-prompt">{prompt}</p>
              : <p className="tk-muted">Nessun prompt registrato: probabilmente è un frame estratto o un caricamento manuale.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
