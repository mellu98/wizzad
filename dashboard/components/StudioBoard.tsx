"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import StudioReference from "@/components/StudioReference";
import StudioSet from "@/components/StudioSet";
import { PRESET_VOCE } from "@/lib/voce/preset";
import StudioPresentatore from "@/components/StudioPresentatore";
import StudioFinale from "@/components/StudioFinale";
import StudioLavagna from "@/components/StudioLavagna";
import StileRegole from "@/components/StileRegole";
import StudioModelli from "@/components/StudioModelli";
import DirezioneDiagnosi from "@/components/DirezioneDiagnosi";
import DirezioneCast from "@/components/DirezioneCast";
import DirezioneBroll from "@/components/DirezioneBroll";
import DirezioneChat from "@/components/DirezioneChat";
import StudioVariante from "@/components/StudioVariante";
import StudioTraduci from "@/components/StudioTraduci";
import StudioImporta from "@/components/StudioImporta";
import RegiaIdea from "@/components/RegiaIdea";
import { verificaSpeech } from "@/lib/studio/prompting";
import { MANI_OPZIONI } from "@/lib/studio/prompting";
import { STILI_AD } from "@/lib/studio/styles";
import { EMOZIONI } from "@/lib/studio/emozioni";
import AssetDialog, { type AssetLite } from "@/components/AssetDialog";
import SceneComposer from "@/components/SceneComposer";
import SceneFramePicker from "@/components/SceneFramePicker";
import LuogoStudio from "@/components/LuogoStudio";
import AmbienteStudio from "@/components/AmbienteStudio";
import type { LayoutScena } from "@/lib/studio/composizione";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";
import { MODELLO_LIPSYNC } from "@/lib/studio/modelli-input";
import { regiaScena } from "@/lib/studio/coda-conti";

// Lo storyboard, sul modello MaxFusion: una card per scena con start frame,
// speech, regia e i tre bottoni di generazione — immagine, clip, voce — col
// costo stimato scritto sopra, come i crediti sul bottone Generate.
//
// "Genera tutto" lavora in due ondate: prima le immagini mancanti (parallele,
// sono veloci), poi le clip delle scene che hanno il frame (parallele, KIE
// regge le code). Una chiamata per generazione: l'attesa è del polling, mai
// di una singola richiesta HTTP.

type Scena = {
  id: number; idx: number; beat: string | null; section?: string | null; variants?: { speech?: string; regia?: string }[] | null; speech: string | null; prompt: string | null; direttive?: string | null;
  duration_s: number; shot?: string | null; avatar_id?: number | null; luogo_id?: number | null; ambiente_id?: number | null; ref_urls?: string[] | null; layout?: LayoutScena | null; mood?: string | null; audio_mode?: string | null; voice_id?: string | null; start_image_url: string | null; end_image_url: string | null;
  video_url: string | null; audio_url: string | null; status: string; error: string | null;
  /** la scena madre, quando questa è un b-roll appeso a una battuta */
  parent_scene_id?: number | null;
};
type Asset = AssetLite & { created_at: string; scene_id: number | null };
type Voce = { voice_id: string; name: string; category: string | null; preview_url: string | null };
/**
 * Il budget come lo vede la PRENOTAZIONE: il tetto della settimana
 * (`v_pool_settimana`), non quello «di oggi». La pagina partiva da
 * `v_ai_budget_today` e il polling tornava con la settimana: il badge diceva
 * «Budget a zero» mentre le clip uscivano regolarmente.
 */
type Budget = { cap: number; residuo: number; speso: number } | null;
type Check = { label: string; ok: boolean; href?: string; nota?: string };
type Avatar = { id: number; name: string; conFoto: boolean; foto?: string | null };
export type SpesaProgetto = {
  immagini: number; clip: number; falliti: number; speso: number; prenotato: number;
  speso_immagini: number; speso_clip: number;
  prima_generazione: string | null; ultima_generazione: string | null;
};
type ModelloLite = {
  id: number; kind: string; provider: string; model_id: string; label: string;
  ref_field: string | null; stima: number; enabled: boolean; is_default: boolean;
};

const eur = (v: number) => v.toFixed(2).replace(".", ",") + " €";

export default function StudioBoard({
  progettoId, nomeProgetto, formato, voceProgetto, voceKie = null, maxPrompt = null, scene: sceneIniziali, assets, budget: budgetIniziale,
  stimaImmagine, stimaVideo, hostAvatarId, dueVoci, setUrl, setNota, audioModo: audioModoIn, ambienteId, vocePreset: vocePresetIn, videoRiferimento, transcript, traduzione, parole, stileNome, stileId, checklist, avatars,
  modelli, imageModelId, videoModelId, flow, angolo, angoliBibbia, avatarId, voceUnica, spesa, lingua = "it",
  statoProgetto = "draft", autoediting = false,
}: {
  /** `studio_projects.status`: «ready» solo quando un MP4 è stato consegnato davvero */
  statoProgetto?: string;
  /** il piano ha «Montalo per me»: il prossimo passo a clip complete è quello */
  autoediting?: boolean;
  progettoId: number; nomeProgetto: string; formato: string; voceProgetto: string | null; voceKie?: string | null;
  /** `ai_models.prompt_max` del motore video di questa ad: il muro del provider */
  maxPrompt?: number | null;
  scene: Scena[]; assets: Asset[]; budget: Budget;
  stimaImmagine: number; stimaVideo: number;
  /** chi conduce e i nomi dei ruoli, nei formati a due voci */
  hostAvatarId: number | null;
  dueVoci: { conduce: string; risponde: string } | null;
  /** il fotogramma che fissa vestiti, ambiente e luce per tutte le clip */
  setUrl: string | null; setNota: string | null;
  /** come parla questa ad: voce clonata, voce reale allineata, o muta */
  audioModo: string | null; vocePreset: string | null;
  /** l ambiente di serie: vestiti, luogo, luce e inquadratura di tutte le scene */
  ambienteId?: number | null;
  videoRiferimento: string | null; transcript: string | null;
  traduzione: string | null; parole: { testo: string; da: number; a: number }[] | null;
  stileNome: string; stileId: string | null; checklist: Check[]; avatars: Avatar[];
  modelli: ModelloLite[]; imageModelId: number | null; videoModelId: number | null;
  flow: string | null; angolo: string | null; angoliBibbia: string[]; avatarId: number | null;
  voceUnica: { url: string; durata: number } | null;
  spesa: SpesaProgetto | null;
  /** la lingua parlata dell'ad: serve al «Traduci» per proporre le altre */
  lingua?: string;
}) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState<number | null>(null);
  const [audioModo, setAudioModo] = useState(audioModoIn ?? "clone");
  const [vocePreset, setVocePreset] = useState(vocePresetIn ?? "conversazionale");
  const [tab, setTab] = useState<"direzione" | "lavagna" | "storyboard" | "riferimento" | "immagini" | "video" | "presentatore" | "finale">(
    // Si parte da dove c'è lavoro da fare: progetto vergine → riferimento
    // (è il primo gesto del flusso), scene senza copy → lavagna, poi storyboard.
    sceneIniziali.length === 0 && !videoRiferimento ? "riferimento"
      : sceneIniziali.length === 0 || !sceneIniziali.some((s) => (s.speech ?? "").trim()) ? "lavagna"
        : sceneIniziali.some((s) => (s.prompt ?? "").trim() || s.start_image_url) || !videoRiferimento ? "storyboard" : "riferimento"
  );
  // Il benvenuto del progetto vergine: TRE strade, spiegate, prima che la
  // persona si perda fra le tab. Si mostra finché non c'è né copione né
  // riferimento, e una volta chiuso non torna (localStorage per progetto):
  // un popup che riappare è un popup che si impara a ignorare.
  const [benvenuto, setBenvenuto] = useState(false);
  useEffect(() => {
    const vergine = scene.length === 0 || scene.every((x) => !(x.speech ?? "").trim());
    const conRif = !!videoRiferimento || !!(transcript ?? "").trim();
    if (vergine && !conRif && !localStorage.getItem(`sb-benvenuto-${progettoId}`)) setBenvenuto(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function chiudiBenvenuto(vai?: typeof tab) {
    localStorage.setItem(`sb-benvenuto-${progettoId}`, "1");
    setBenvenuto(false);
    if (vai) setTab(vai);
  }

  const [scene, setScene] = useState<Scena[]>(sceneIniziali);
  // I campi che stai scrivendo in questo momento (non ancora salvati).
  //
  // Il polling ricarica le scene dal server ogni sei secondi: senza questo
  // registro sovrascriveva il testo sotto le dita — le parole scritte dopo
  // l'ultimo salvataggio sparivano e il cursore saltava in fondo. Qui il
  // server vince su tutto TRANNE i campi che hai in mano.
  const inScrittura = useRef<Record<string, boolean>>({});

  // Il server è la verità, tranne dove stai scrivendo: quei campi restano tuoi
  // finché il salvataggio (onBlur) non li libera.
  const conservaEdit = useCallback((dalServer: Scena[], correnti: Scena[]): Scena[] =>
    dalServer.map((n) => {
      const vecchia = correnti.find((c) => c.id === n.id);
      if (!vecchia) return n;
      const patch: Partial<Scena> = {};
      if (inScrittura.current[`${n.id}:speech`]) patch.speech = vecchia.speech;
      if (inScrittura.current[`${n.id}:prompt`]) patch.prompt = vecchia.prompt;
      if (inScrittura.current[`${n.id}:direttive`]) patch.direttive = vecchia.direttive;
      return Object.keys(patch).length ? { ...n, ...patch } : n;
    }), []);

  // Il server è la verità: dopo un router.refresh() (elimina, sposta, dividi
  // dalla Lavagna) le scene nuove arrivano nei props e lo state deve seguirle.
  // Senza questo una scena eliminata restava a schermo e il cestino sembrava
  // rotto — il DB era giusto, l'interfaccia mentiva.
  useEffect(() => { setScene((cur) => conservaEdit(sceneIniziali, cur)); }, [sceneIniziali, conservaEdit]);
  const [budget, setBudget] = useState<Budget>(budgetIniziale);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [tuttoLog, setTuttoLog] = useState<string | null>(null);
  const [voci, setVoci] = useState<Voce[]>([]);
  const [voce, setVoce] = useState<string>(voceProgetto ?? "");
  // I job in coda dal provider: servono a mostrare il posto dove il risultato
  // arriverà — una card in caricamento — invece di una libreria che sembra
  // ignorare che qualcosa sta succedendo.
  const [jobAttivi, setJobAttivi] = useState<{ id: number; kind: string; scene_id: number | null; progress: number }[]>([]);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function post(url: string, body: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const raw = await r.text();
    try { return JSON.parse(raw); } catch { return { ok: false, error: `Risposta non valida (${r.status})` }; }
  }

  const refresh = useCallback(async () => {
    const j = await post("/api/studio/refresh", { progetto_id: progettoId });
    if (j.ok) {
      setScene((cur) => conservaEdit(j.scene as Scena[], cur));
      setJobAttivi((j.job_attivi as typeof jobAttivi) ?? []);
      if (j.budget) {
        const b = j.budget as { weekly_cap?: number; cap?: number; residuo: number; speso: number };
        setBudget({ cap: Number(b.cap ?? b.weekly_cap ?? 0), residuo: Number(b.residuo), speso: Number(b.speso) });
      }
      return (j.job_attivi as unknown[]).length;
    }
    return 0;
  }, [progettoId, conservaEdit]);

  // Polling solo quando serve: parte con una generazione, si ferma quando non
  // c'è più nulla in coda.
  const avviaPolling = useCallback(() => {
    if (pollRef.current) return;
    // Primo giro subito: lo shade di caricamento deve comparire quando premi,
    // non sei secondi dopo.
    void refresh();
    pollRef.current = setInterval(async () => {
      const attivi = await refresh();
      if (attivi === 0 && pollRef.current) {
        clearInterval(pollRef.current); pollRef.current = null;
        router.refresh();
      }
    }, 6000);
  }, [refresh, router]);
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  // Voci ElevenLabs, caricate una volta al bisogno.
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/studio/voci");
        const j = await leggiJson(r);
        if (vivo && j.ok) setVoci(j.voci as Voce[]);
      } catch { /* senza chiave il selettore resta vuoto, con l'avviso */ }
    })();
    return () => { vivo = false; };
  }, []);

  // I luoghi ricorrenti: il «dove» della scena, come l'avatar è il «chi».
  const [luoghi, setLuoghi] = useState<{ id: number; name: string }[]>([]);
  // Gli AMBIENTI: vestiti + luogo + luce + inquadratura. Si scelgono una volta
  // per la serie, non venti volte.
  const [ambienti, setAmbienti] = useState<{ id: number; name: string }[]>([]);
  const [ambienteProgetto, setAmbienteProgetto] = useState<number | null>(ambienteId ?? null);
  const [ambientePopup, setAmbientePopup] = useState<"progetto" | number | null>(null);
  const [luogoPopup, setLuogoPopup] = useState<number | null>(null);
  // Il picker visivo del volto: gli avatar si scelgono guardando le facce,
  // non da un elenco di nomi. Il select resta per chi va di tastiera.
  const [voltoPicker, setVoltoPicker] = useState<number | null>(null);
  /** La scena su cui si sta scrivendo un inserto nuovo. */
  const [inserto, setInserto] = useState<number | null>(null);
  // Le regolazioni della scena (voce, audio, emozione, volto, luogo) stanno
  // chiuse finché non servono: sei select sempre aperti erano il muro che
  // faceva sembrare lo storyboard un pannello di controllo. Lo stato scelto
  // resta visibile nelle chip anche a pannello chiuso — nascondere le scelte
  // fatte sarebbe peggio che mostrarle tutte.
  const [avanzate, setAvanzate] = useState<Record<number, boolean>>({});
  const caricaLuoghi = useCallback(async () => {
    try {
      const ra = await fetch("/api/studio/ambienti");
      const ja = await leggiJson(ra);
      if (ja.ok) setAmbienti(((ja.ambienti as { id: number; name: string }[]) ?? []).map((a) => ({ id: a.id, name: a.name })));
      const r = await fetch("/api/studio/luoghi");
      const j = await leggiJson(r);
      if (j.ok) setLuoghi(((j.luoghi as { id: number; name: string }[]) ?? []).map((l) => ({ id: l.id, name: l.name })));
    } catch { /* senza luoghi il selettore resta vuoto */ }
  }, []);
  useEffect(() => { void caricaLuoghi(); }, [caricaLuoghi]);

  function patchScena(id: number, patch: Partial<Scena>) {
    setScene((cur) => cur.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  // Una scelta sulla scena (mani, voce, volto, luogo, emozione…) si mostra
  // subito e si salva davvero: quindici select mandavano la POST e non
  // guardavano la risposta. Se il server diceva no, la tendina restava sulla
  // scelta nuova, la generazione partiva con quella vecchia, e al primo
  // refresh la scelta «tornava indietro da sola». Ora si ritira, e il motivo
  // si legge sulla card — non in cima alla pagina, fuori campo.
  async function salvaScelta(id: number | null, campi: Partial<Scena>) {
    if (id == null) return;
    // Il valore di prima si legge DENTRO l'aggiornamento: dopo l'attesa della
    // risposta la pagina ha già ridisegnato, quindi è stato raccolto.
    const prima: Record<string, unknown> = {};
    setScene((cur) => cur.map((x) => {
      if (x.id !== id) return x;
      for (const k of Object.keys(campi)) prima[k] = (x as Record<string, unknown>)[k];
      return { ...x, ...campi };
    }));
    const j = await post("/api/studio/scene", { azione: "salva", scena_id: id, ...campi });
    if (!j.ok) {
      patchScena(id, { ...(prima as Partial<Scena>), error: `${t("Scelta non salvata")}: ${j.error ?? "?"}` });
      setMsg(`${t("Scelta non salvata")}: ${j.error ?? "?"}`);
    }
  }

  // I tipi di blocco offerti nel selettore: i sette beat standard più quelli
  // che il progetto usa già (i flow portano etichette loro, tipo «risultato»).
  const beatOpzioni = [...new Set([
    "hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta",
    ...scene.map((x) => (x.beat ?? "").trim().toLowerCase()).filter(Boolean),
  ])];

  // La durata a click: −/+ un secondo, dentro i limiti veri (2–30s), salvata
  // subito — il contatore delle parole si riallinea da solo.
  function cambiaDurata(s: Scena, delta: number) {
    const v = Math.min(30, Math.max(2, (Number(s.duration_s) || 8) + delta));
    if (v === s.duration_s) return;
    patchScena(s.id, { duration_s: v });
    void salva(s.id, "durata", v);
  }

  // L'export del copione: quello che c'è DAVVERO nelle scene, adesso — il
  // copy accanto alla sua regia — in un .txt da girare al team. La review
  // si fa sul testo che andrà in produzione, non su un riassunto.
  function scaricaCopione() {
    const righe: string[] = [];
    const durTot = scene.reduce((n, s) => n + (Number(s.duration_s) || 0), 0);
    righe.push(`${nomeProgetto} — copione per la review`);
    righe.push(`${scene.length} scene · ~${durTot}s · ${formato}${stileNome ? ` · ${stileNome}` : ""}`);
    if (angolo) righe.push(`Angolo: ${angolo}`);
    righe.push(new Date().toLocaleString("it-IT", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }));
    for (const s of scene) {
      righe.push("", "─".repeat(46));
      righe.push(`SCENA ${s.idx}${s.beat ? ` · ${s.beat.toUpperCase()}` : ""} · ${s.duration_s}s${s.status === "done" ? " · clip pronta" : ""}`);
      righe.push("", `DICE: ${(s.speech ?? "").trim() || "—"}`);
      righe.push("", `SI VEDE: ${(s.prompt ?? "").trim() || "—"}`);
      if ((s.direttive ?? "").trim()) righe.push(`DIRETTIVE: ${(s.direttive ?? "").trim()}`);
      const extra: string[] = [];
      if (s.avatar_id) extra.push(`volto: ${avatars.find((a) => a.id === s.avatar_id)?.name ?? s.avatar_id}`);
      if (s.luogo_id) extra.push(`luogo: ${luoghi.find((l) => l.id === s.luogo_id)?.name ?? s.luogo_id}`);
      if (s.shot && s.shot !== "non_specificato") extra.push(`mani: ${s.shot}`);
      if (s.mood) extra.push(`emozione: ${s.mood}`);
      if (extra.length) righe.push(extra.join(" · "));
    }
    righe.push("");
    const blob = new Blob([righe.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `copione-${nomeProgetto.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "ad"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function salva(id: number, campo: "speech" | "prompt" | "durata" | "direttive", valore: string | number) {
    if (campo === "speech") setSpeechToccato((c) => ({ ...c, [id]: true }));
    const j = await post("/api/studio/scene", { azione: "salva", scena_id: id, [campo]: valore });
    if (!j.ok) {
      // Il testo NON torna al server finché non è salvato: liberare il campo
      // prima della risposta lasciava il polling sovrascrivere con il valore
      // vecchio quello appena scritto — e spariva senza una parola.
      setMsg(`${t("Non salvato")} (${campo}): ${j.error ?? "?"} — ${t("il testo resta qui, riprova.")}`);
      return;
    }
    // Il campo torna al server: da qui il polling può di nuovo sovrascriverlo.
    if (campo === "speech" || campo === "prompt" || campo === "direttive") delete inScrittura.current[`${id}:${campo}`];
    // La battuta riscritta su una scena già girata: il server l'ha messa «da
    // ridoppiare» e ha staccato la voce vecchia — la card lo mostra subito,
    // e il perché si legge.
    if (campo === "speech" && j.avviso) {
      patchScena(id, { status: j.status ?? undefined, audio_url: j.audio_url ?? null });
      setMsg(String(j.avviso));
    }
  }

  async function genera(s: Scena, tipo: "immagine" | "video" | "voce" | "lipsync") {
    const k = `${s.id}-${tipo}`;
    if (busy[k]) return;
    setBusy((b) => ({ ...b, [k]: true })); setMsg(null);
    try {
      // Il parlato passa dalla sua rotta: usa la voce clonata, il tono del
      // progetto, e la CACHE — riascoltare una battuta che non è cambiata non
      // ricompra niente. È ciò che rende sensato iterare sull'audio prima di
      // pagare la clip.
      if (tipo === "voce") {
        const v = await post("/api/studio/voce/parla", { scena_id: s.id, preset: vocePreset });
        if (!v.ok) { setMsg(`Scena ${s.idx}: ${v.error}`); return; }
        patchScena(s.id, { audio_url: v.url });
        setMsg(v.riusato
          ? `Scena ${s.idx}: parlato già pronto, riusato — nessun costo.`
          : `Scena ${s.idx}: parlato pronto (${Math.round((v.durata_ms ?? 0) / 100) / 10}s).`);
        return;
      }
      const j = await post("/api/studio/genera", { scena_id: s.id, tipo });
      if (!j.ok) {
        // Il motivo si scrive SULLA scena, non solo nella riga di stato in
        // cima: una card è alta uno schermo, il bottone sta in fondo, e un
        // messaggio che compare fuori campo si legge come «non fa niente».
        // È il caso del conto del fornitore a secco: il job non nasce
        // nemmeno, quindi nessun errore arriverebbe mai da solo.
        setMsg(`Scena ${s.idx}: ${j.error}`);
        patchScena(s.id, { error: j.error });
        return;
      }
      {
        // Lo stesso stato che scrive il server (stato-scena.ts): un frame non
        // mette la scena «in generazione», e un ridoppio non le toglie il
        // «da ridoppiare» finché non torna.
        patchScena(s.id, tipo === "video" || (tipo === "lipsync" && s.status !== "ritocco")
          ? { status: "generating", error: null } : { error: null });
        // Gli avvisi della generazione (mani dedotte, ridoppio in arrivo,
        // prompt accorciato) si leggono QUI, non in un log: sono le cose che
        // decidono se la clip è quella che volevi.
        setMsg(`Scena ${s.idx}: ${tipo} in generazione · prenotati ${eur(j.stima)} · restano ${eur(j.residuo)} oggi.${j.avviso ? ` ⚠ ${j.avviso}` : ""}`);
        avviaPolling();
      }
    } finally { setBusy((b) => ({ ...b, [k]: false })); }
  }

  // Il provino della voce: appena la scegli la senti, e la puoi risentire col
  // tasto accanto. Un solo player condiviso — scegliere una voce nuova zittisce
  // il provino di quella prima.
  const provinoRef = useRef<HTMLAudioElement | null>(null);
  function provaVoce(voiceId: string) {
    const url = voci.find((x) => x.voice_id === voiceId)?.preview_url;
    if (!url) return;
    if (provinoRef.current) provinoRef.current.pause();
    provinoRef.current = new Audio(url);
    provinoRef.current.play().catch(() => { /* autoplay negato: resta il tasto ▶ */ });
  }
  useEffect(() => () => { provinoRef.current?.pause(); }, []);

  async function salvaVoce(v: string) {
    setVoce(v);
    provaVoce(v);
    await post("/api/studio/voci", { progetto_id: progettoId, voice_id: v });
  }

  // Lo stile scelto per il «rifai tutti»: parte dallo stile del progetto.
  const [stileBatch, setStileBatch] = useState<string>(stileId ?? "ugc");
  // Le indicazioni libere del batch: un comando che entra in OGNI ricreazione
  // («togli il personaggino in basso a sinistra e i sottotitoli»), mentre lo
  // stile resta la linea guida estetica.
  const [notaBatch, setNotaBatch] = useState("");
  const [prodottoBatch, setProdottoBatch] = useState(true);

  // Tutta la creative in uno stile: un rifai per ogni frame marcato, scalati
  // di mezzo secondo per non fare la fila sulla stessa richiesta. Ogni avvio
  // prenota il suo budget; se uno fallisce, gli altri continuano e il log
  // dice quale e perché.
  async function rifaiTutti() {
    if (busy.batch || frames.length === 0) return;
    setBusy((b) => ({ ...b, batch: true })); setMsg(null);
    let ok = 0; const errori: string[] = [];
    try {
      for (const f of frames) {
        const j = await post("/api/studio/assets", {
          azione: "rifai", id: f.id, progetto_id: progettoId, stile: stileBatch,
          prodotto: prodottoBatch,
          ...(notaBatch.trim() ? { prompt: notaBatch.trim() } : {}),
        });
        if (j.ok) ok++; else errori.push(`frame ${f.id}: ${j.error}`);
        await new Promise((r) => setTimeout(r, 500));
      }
      setMsg(`${ok}/${frames.length} ricreazioni avviate in stile «${STILI_AD.find((x) => x.id === stileBatch)?.nome}»: arrivano nel tab Immagini.`
        + (errori.length ? ` Non partite — ${errori[0]}${errori.length > 1 ? ` (e altre ${errori.length - 1})` : ""}` : ""));
      if (ok > 0) avviaPolling();
    } finally { setBusy((b) => ({ ...b, batch: false })); }
  }

  // Un'azione che fallisce lo DICE. Sei funzioni finivano in `if (j.ok)
  // router.refresh()` senza ramo di errore: il bottone sembrava non fare
  // niente, e «non fa niente» è la frase con cui l'utente descrive un errore
  // che non gli è stato mostrato.
  async function azioneScena(id: number, azione: "duplica" | "elimina") {
    if (azione === "elimina" && !confirm(t("Eliminare questa scena?"))) return;
    const j = await post("/api/studio/scene", { azione, scena_id: id });
    if (j.ok) router.refresh(); else setMsg(`${t("Non riuscito")}: ${j.error ?? "?"}`);
  }

  async function spostaScena(id: number, direzione: "su" | "giu") {
    const j = await post("/api/studio/scene", { azione: "sposta", scena_id: id, direzione });
    if (j.ok) router.refresh(); else setMsg(`${t("Non spostata")}: ${j.error ?? "?"}`);
  }

  // La regia riscritta DOPO le modifiche: hai toccato il copy, duplicato o
  // spostato una scena, e la regia vecchia racconta un'altra inquadratura.
  async function rigeneraRegia(id: number) {
    setBusy((b) => ({ ...b, [`regia-${id}`]: true }));
    try {
      const j = await post("/api/studio/adatta", { progetto_id: progettoId, azione: "regie", scena_id: id, forza: true });
      const a = (j.assetto ?? {}) as { volti?: number; luoghi?: number; emozioni?: number; durate?: number; blocchi?: number };
      const extra = [a.blocchi ? t("blocco") : null, a.volti ? t("volto") : null, a.luoghi ? t("luogo") : null, a.emozioni ? t("emozione") : null, a.durate ? t("secondi") : null].filter(Boolean).join(", ");
      setMsg(j.ok ? `${t("Regia riscritta sul copy attuale.")}${extra ? ` ${t("Sistemati anche:")} ${extra}.` : ""}` : `${t("Regia non riscritta:")} ${j.error}`);
      if (j.ok) { setSpeechToccato((c) => ({ ...c, [id]: false })); router.refresh(); }
    } finally { setBusy((b) => ({ ...b, [`regia-${id}`]: false })); }
  }
  async function aggiungiScena() {
    const j = await post("/api/studio/scene", { azione: "aggiungi", progetto_id: progettoId });
    if (j.ok) router.refresh(); else setMsg(`${t("Scena non aggiunta")}: ${j.error ?? "?"}`);
  }

  // La revisione totale: dopo un giro di modifiche, duplicazioni e spostamenti
  // le regie raccontano un'ad che non c'è più.
  //
  // UNA SCENA ALLA VOLTA, di proposito: la stessa strada della rigenerazione
  // singola, che rende visibilmente meglio del blocco unico — e ogni scena
  // successiva vede le regie appena scritte come contesto, quindi la
  // coerenza cresce invece di degradare. Oltre alla regia, ogni passata
  // sistema l'ASSETTO dove manca: volto, luogo, emozione, e i secondi
  // quando il copy non ci sta.
  async function rivediTutteLeRegie() {
    if (busy.regieTutte) return;
    const daFare = scene.filter((s) => (s.speech ?? "").trim());
    if (daFare.length === 0) return;
    if (!confirm(t("Riscrivo le regie di ogni scena UNA ALLA VOLTA sul copy attuale (qualità migliore del blocco unico), sistemando anche volto, luogo, emozione e secondi dove mancano. Quelle esistenti vengono sostituite. Procedo?"))) return;
    setBusy((b) => ({ ...b, regieTutte: true }));
    try {
      let fatte = 0;
      const assetto = { volti: 0, luoghi: 0, emozioni: 0, durate: 0, blocchi: 0 };
      let errore: string | null = null;
      for (const s of daFare) {
        setMsg(`${t("Regia")} ${fatte + 1}/${daFare.length} — ${t("Scena")} ${s.idx}…`);
        const j = await post("/api/studio/adatta", { progetto_id: progettoId, azione: "regie", scena_id: s.id, forza: true });
        if (!j.ok) { errore = `${t("Scena")} ${s.idx}: ${j.error}`; break; }
        fatte += 1;
        const a = (j.assetto ?? {}) as Partial<typeof assetto>;
        assetto.volti += a.volti ?? 0; assetto.luoghi += a.luoghi ?? 0;
        assetto.emozioni += a.emozioni ?? 0; assetto.durate += a.durate ?? 0;
        assetto.blocchi += a.blocchi ?? 0;
      }
      const sistemate = [
        assetto.blocchi ? `${assetto.blocchi} ${t("blocchi")}` : null,
        assetto.volti ? `${assetto.volti} ${t("volti")}` : null,
        assetto.luoghi ? `${assetto.luoghi} ${t("luoghi")}` : null,
        assetto.emozioni ? `${assetto.emozioni} ${t("emozioni")}` : null,
        assetto.durate ? `${assetto.durate} ${t("durate")}` : null,
      ].filter(Boolean).join(", ");
      setMsg(errore
        ? `${t("Riscritte")} ${fatte}, ${t("poi fermo:")} ${errore}`
        : `${fatte} ${t("regie riscritte una alla volta.")}${sistemate ? ` ${t("Assetto sistemato:")} ${sistemate}.` : ""}`);
      router.refresh();
    } finally { setBusy((b) => ({ ...b, regieTutte: false })); }
  }

  // Le regie MANCANTI, e solo quelle: è il passo in cui si fermano più ads
  // (sei su trentasei, con quarantuno scene di media). «Scrivi la regia»
  // portava allo Storyboard e lasciava cercare il bottone giusto scena per
  // scena; qui il prossimo passo la fa. Le regie già scritte non si toccano:
  // per quelle c'è «Rivedi tutte».
  async function scriviRegieMancanti() {
    if (busy.regieMancanti) return;
    const daFare = scene.filter((s) => (s.speech ?? "").trim() && !(s.prompt ?? "").trim());
    if (daFare.length === 0) { setMsg(t("Tutte le scene con una battuta hanno già la regia.")); return; }
    setBusy((b) => ({ ...b, regieMancanti: true }));
    try {
      let fatte = 0;
      let errore: string | null = null;
      for (const s of daFare) {
        setMsg(`${t("Regia")} ${fatte + 1}/${daFare.length} — ${t("Scena")} ${s.idx}…`);
        const j = await post("/api/studio/adatta", { progetto_id: progettoId, azione: "regie", scena_id: s.id });
        if (!j.ok) { errore = `${t("Scena")} ${s.idx}: ${j.error}`; break; }
        fatte += 1;
      }
      setMsg(errore
        ? `${t("Scritte")} ${fatte}, ${t("poi fermo:")} ${errore}`
        : `${fatte} ${t("regie scritte. Rileggile nello Storyboard, poi «Genera tutto» fa le immagini.")}`);
      router.refresh();
    } finally { setBusy((b) => ({ ...b, regieMancanti: false })); }
  }

  // Il frame dalla libreria: usato com'è, o come riferimento da rifare.
  const [picker, setPicker] = useState<number | null>(null);
  // Le scene il cui speech è stato toccato: la regia vecchia racconta un'altra
  // battuta, e il bottone «adatta» compare accanto a Regia finché non si
  // rigenera (o si ricarica la pagina).
  const [speechToccato, setSpeechToccato] = useState<Record<number, boolean>>({});
  async function frameDallaLibreria(scenaId: number, url: string) {
    patchScena(scenaId, { start_image_url: url });
    const j = await post("/api/studio/scene", { azione: "salva", scena_id: scenaId, start_image_url: url });
    setMsg(j.ok ? "Frame impostato dalla libreria: la clip partirà da qui." : `Non impostato: ${j.error}`);
    setPicker(null);
    if (j.ok) router.refresh();
  }
  async function clipDallaLibreria(scenaId: number, url: string) {
    patchScena(scenaId, { video_url: url, status: "done" });
    const j = await post("/api/studio/scene", { azione: "salva", scena_id: scenaId, video_url: url });
    setMsg(j.ok ? "Clip messa in scena: niente da rigenerare." : `Non impostata: ${j.error}`);
    setPicker(null);
    if (j.ok) router.refresh();
  }
  async function rifaiDallaLibreria(assetId: number, stile: string, prodotto: boolean) {
    const j = await post("/api/studio/assets", {
      azione: "rifai", id: assetId, progetto_id: progettoId, stile, prodotto,
    });
    setMsg(j.ok
      ? `Ricreazione avviata (${eur(Number(j.stima))}): arriva in libreria e nel tab Immagini, poi la scegli come frame.`
      : `Non parte: ${j.error}`);
    setPicker(null);
    if (j.ok) avviaPolling();
  }

  // Riadattare il frame: si tiene QUESTO frame come base e lo si rifà
  // adattato alla scena — stessa inquadratura, ma il visual segue la regia
  // (e la regia, se manca, si scrive prima dal copy in automatico). Il
  // risultato arriva nel tab Immagini come versione: si giudica, poi si
  // mette in scena — mai una sovrascrittura.
  async function riadattaFrame(s: Scena) {
    if (!s.start_image_url || busy[`riad-${s.id}`]) return;
    setBusy((b) => ({ ...b, [`riad-${s.id}`]: true })); setMsg(null);
    try {
      let regia = (s.prompt ?? "").trim();
      if (!regia && (s.speech ?? "").trim()) {
        setMsg(`Scena ${s.idx}: scrivo prima la regia dal copy…`);
        const g = await post("/api/studio/adatta", { progetto_id: progettoId, azione: "regie", scena_id: s.id, forza: true });
        if (!g.ok) { setMsg(`Regia non scritta: ${g.error}`); return; }
        const fresco = await post("/api/studio/refresh", { progetto_id: progettoId });
        if (fresco.ok) {
          const mia = (fresco.scene as Scena[]).find((x) => x.id === s.id);
          regia = (mia?.prompt ?? "").trim();
          setScene((cur) => conservaEdit(fresco.scene as Scena[], cur));
        }
      }
      // Se il frame è già in libreria si passa l'id: la versione resta
      // agganciata alla sua famiglia. Altrimenti l'URL basta lo stesso.
      const sorgente = assets.find((a) => a.url === s.start_image_url);
      const j = await post("/api/studio/assets", {
        azione: "rifai", progetto_id: progettoId,
        ...(sorgente ? { id: sorgente.id } : { url: s.start_image_url }),
        ...(stileId ? { stile: stileId } : {}),
        ...(regia ? { prompt: regia } : {}),
      });
      setMsg(j.ok
        ? `Scena ${s.idx}: riadattamento avviato (${eur(Number(j.stima))}). Arriva nel tab Immagini — poi «Cambia dalla libreria» per metterlo in scena.`
        : `Non parte: ${j.error}`);
      if (j.ok) avviaPolling();
    } finally { setBusy((b) => ({ ...b, [`riad-${s.id}`]: false })); }
  }

  // Svuotare la scena: via frame e clip, si torna a «Genera start frame».
  // Gli asset NON si perdono — vivono in libreria come righe loro: qui si
  // stacca solo il collegamento, e il visual si riprende quando si vuole.
  async function svuotaVisual(s: Scena) {
    if (!s.start_image_url && !s.video_url) return;
    if (!confirm(`Svuotare il visual della scena ${s.idx}? Frame e clip restano in libreria: qui la scena torna vuota.`)) return;
    patchScena(s.id, { start_image_url: null, video_url: null, status: "draft" });
    const j = await post("/api/studio/scene", {
      azione: "salva", scena_id: s.id, start_image_url: "", video_url: "",
    });
    setMsg(j.ok ? `Scena ${s.idx} svuotata: il materiale resta in libreria.` : `Non svuotata: ${j.error}`);
    if (j.ok) router.refresh();
  }

  // Ritoccare il frame della scena: sottotitoli, figura nell'angolo, personaggio,
  // greenscreen. Il risultato NON sovrascrive niente — arriva in libreria come
  // versione, e da lì lo si sceglie col picker. Una pulizia è una modifica
  // chirurgica: si giudica prima di metterla in scena.
  async function pulisciFrame(s: Scena, modo: string, nome: string, istruzione?: string) {
    if (!s.start_image_url) return;
    setBusy((b) => ({ ...b, [`pul-${s.id}`]: true })); setMsg(null);
    try {
      const j = await post("/api/studio/assets", {
        azione: "pulisci", url: s.start_image_url, modo, progetto_id: progettoId,
        ...(istruzione ? { istruzione } : {}),
      });
      setMsg(j.ok
        ? `${nome}: in generazione (${eur(Number(j.stima))}). Arriva in libreria e nel tab Immagini — poi «⋯» o «Cambia dalla libreria» per metterla in scena.`
        : `Pulizia non partita: ${j.error}`);
      if (j.ok) avviaPolling();
    } finally { setBusy((b) => ({ ...b, [`pul-${s.id}`]: false })); }
  }

  // La composizione avanzata: la scena a due avatar (o con elementi piazzati)
  // si COMPONE nel dialog, e la regia esce dalla struttura.
  // Il ritocco a mano libera: quale scena ha il campo aperto, e cosa c'è
  // scritto dentro. Sta qui e non nel DOM perché il polling ridisegna.
  const [ritocco, setRitocco] = useState<Record<number, string | undefined>>({});
  const [composer, setComposer] = useState<number | null>(null);
  async function salvaComposizione(scenaId: number, layout: LayoutScena | null, regia: string | null) {
    patchScena(scenaId, { layout, ...(regia ? { prompt: regia } : {}) });
    const j = await post("/api/studio/scene", {
      azione: "salva", scena_id: scenaId, layout, ...(regia !== null ? { prompt: regia } : {}),
    });
    setMsg(j.ok
      ? (layout ? "Composizione salvata: la regia è stata scritta dalla struttura (resta modificabile)." : "Scena tornata standard.")
      : `Composizione non salvata: ${j.error}`);
    setComposer(null);
    if (j.ok) router.refresh();
  }

  // Le foto vere del prodotto (Bibbia → Prodotto), da allegare come
  // riferimento di scena senza ricaricarle a mano: sono già nel backend.
  // Si caricano una volta, alla prima apertura del selettore.
  const [fotoProd, setFotoProd] = useState<{ id: number; url: string; shot_id: string }[] | null>(null);
  const [prodottoAperto, setProdottoAperto] = useState<number | null>(null);
  async function apriFotoProdotto(scenaId: number) {
    setProdottoAperto((cur) => (cur === scenaId ? null : scenaId));
    if (fotoProd !== null) return;
    try {
      const r = await fetch("/api/studio/prodotto");
      const j = await leggiJson(r);
      setFotoProd(j.ok ? (j.foto as { id: number; url: string; shot_id: string }[]) : []);
    } catch { setFotoProd([]); }
  }

  // I riferimenti della scena: un logo, un pack — l'elemento che il modello
  // non può inventare va ALLEGATO, non descritto nel prompt.
  async function salvaRefs(s: Scena, refs: string[]) {
    const prima = s.ref_urls ?? [];
    patchScena(s.id, { ref_urls: refs });
    const j = await post("/api/studio/scene", { azione: "salva", scena_id: s.id, ref_urls: refs });
    if (!j.ok) {
      // L'ottimismo si ritira: l'immagine sembrava tolta e sarebbe ricomparsa
      // al refresh successivo senza spiegazione.
      patchScena(s.id, { ref_urls: prima });
      setMsg(`${t("Riferimenti non salvati")}: ${j.error ?? "?"}`);
    }
  }
  async function caricaRef(s: Scena, file: File) {
    setBusy((b) => ({ ...b, [`ref-${s.id}`]: true })); setMsg(null);
    try {
      const firma = await post("/api/studio/upload", { azione: "firma", nome: file.name });
      if (!firma.ok) throw new Error(firma.error);
      const put = await fetch(firma.url, { method: "PUT", headers: { "content-type": file.type || "image/png" }, body: file });
      if (!put.ok) throw new Error(`Upload fallito (${put.status})`);
      const pub = await post("/api/studio/upload", { azione: "url_pubblico", path: firma.path });
      if (!pub.ok) throw new Error(pub.error);
      await salvaRefs(s, [...(s.ref_urls ?? []), String(pub.url)].slice(0, 4));
      setMsg("Riferimento aggiunto: entrerà com'è nella generazione dell'immagine di questa scena.");
    } catch (e) {
      setMsg("Riferimento non caricato: " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy((b) => ({ ...b, [`ref-${s.id}`]: false })); }
  }

  // «Genera tutto»: il piano si scrive sul server (/api/studio/coda) e da lì
  // avanza da solo. Ogni riga del log è un fatto avvenuto, non una promessa.
  async function generaTutto() {
    if (busy.tutto) return;
    let faseFrame = false;
    // Chi preme «Genera tutto» su un progetto senza copione non deve ricevere
    // un log di scene saltate: riceve la strada. Prima le parole, poi la
    // regia, poi le immagini — è l'ordine del mestiere, e il bottone lo dice.
    const conParole = scene.filter((x) => (x.speech ?? "").trim()).length;
    // La regia come la legge la coda (`regiaScena`): su un inserto è anche il
    // testo del riquadro B-ROLL. Contare solo `prompt` dava un conto diverso
    // da quello che il server accodava, e annunciava «saltate» scene che
    // partivano lo stesso.
    const conPrompt = scene.filter((x) => regiaScena(x)).length;
    if (scene.length === 0 || conParole === 0) {
      alert(t("Prima serve il copione: senza battute non c'è niente da girare. Ti porto alla Lavagna — scegli una strada e l'AI scrive le scene."));
      setTab("lavagna");
      return;
    }
    if (conPrompt === 0) {
      // Non un vicolo cieco: la cosa da fare si fa da qui.
      setTab("storyboard");
      if (confirm(t("Il copione c'è ma manca la regia: nessuna scena dice cosa si vede. Le scrivo adesso, una alla volta dal copy? Poi ripremi «Genera tutto» per le immagini."))) {
        void scriviRegieMancanti();
      }
      return;
    }
    // Il conto PRIMA del via. Chi è nuovo non preme un bottone che non dice
    // quanto costa, e ha ragione: la fiducia si costruisce dichiarando la
    // spesa, non nascondendola nel log a lavori partiti.
    {
      const daImg = scene.filter((x) => !x.start_image_url && !x.video_url && regiaScena(x) && x.status !== "ritocco").length;
      const daClip = scene.filter((x) => !x.video_url && regiaScena(x) && x.status !== "ritocco").length;
      const daRid = scene.filter((x) => x.status === "ritocco").length;
      if (daImg + daClip + daRid === 0 && scene.length > 0) {
        alert(t("Non c'è niente da generare: le scene hanno già immagini e clip. Se vuoi rifarne una, usa i bottoni sulla sua card."));
        return;
      }
      const voci = [
        daImg ? `${daImg} ${t("immagini")} (${eur(daImg * stimaImmagine)})` : "",
        daClip ? `${daClip} ${t("clip")} (${eur(daClip * stimaVideo)})` : "",
        daRid ? `${daRid} ${t("ridoppi lip-sync")}` : "",
      ].filter(Boolean).join(" + ");
      if (voci && !confirm(`${t("Genero")}: ${voci}.\n${t("La spesa viene prenotata sul tetto giornaliero prima di partire: se non c'è capienza, non parte. Procedo?")}`)) return;
      // La revisione che salta un conto: i frame costano centesimi, le clip
      // mezzo euro l'una. Quando ci sono ENTRAMBI da fare, la scelta di
      // fermarsi dopo i frame va offerta prima di pagare le clip — rivedere
      // otto immagini è l'unico passo del flusso che costa quasi zero.
      if (daImg > 0 && daClip > 0) {
        faseFrame = confirm(t("Vuoi fermarti dopo i frame?\n\nOK: genero SOLO le immagini — le rivedi, e ripremendo «Genera tutto» partono le clip.\nAnnulla: genero tutto in una volta come sempre."));
      }
    }
    setBusy((b) => ({ ...b, tutto: true }));
    const log: string[] = [];
    const scrivi = (r: string) => { log.push(r); setTuttoLog(log.join("\n")); };
    try {
      const senzaPrompt = scene.filter((s) => !regiaScena(s));
      if (senzaPrompt.length) scrivi(`⚠ ${senzaPrompt.length} scene senza regia: le salto (scrivi il prompt).`);

      // Il conto del FORNITORE, prima di partire. Il tetto di Jarvis limita la
      // velocità di spesa; questo dice se ne uscirà qualcosa.
      const senzaImmagine = scene.filter((s) => !s.start_image_url && !s.video_url && regiaScena(s));
      const daFare = Math.max(senzaImmagine.length, scene.filter((s) => !s.video_url && regiaScena(s)).length);
      if (daFare > 0) {
        const c = await post("/api/studio/genera", {
          tipo: "capienza", per: senzaImmagine.length ? "immagine" : "video",
          quante: daFare, progetto_id: progettoId,
        });
        const cap = c.ok ? (c.capienza as { parte: boolean; avviso: string | null }) : null;
        if (cap?.avviso) scrivi(`⚠ ${cap.avviso}`);
        if (cap && !cap.parte) { scrivi("⏹ Non parto: dal fornitore non uscirebbe niente."); return; }
      }

      // Il piano si scrive SUL SERVER e da lì avanza da solo: prima era un
      // ciclo for qui dentro, e chiudere la scheda a metà batch lasciava le
      // scene successive non avviate. Ora il callback del fornitore fa da
      // metronomo — ogni generazione che finisce tira la prossima — e questa
      // pagina è solo uno dei motori, non l'unico.
      const avvioLotto = new Date().toISOString();
      const acc = await post("/api/studio/coda", { azione: "accoda", progetto_id: progettoId, fase: faseFrame ? "frame" : "tutto" });
      if (!acc.ok) { scrivi(`✗ ${acc.error}`); return; }
      const voci = [
        acc.immagini ? `${acc.immagini} ${t("immagini")}` : "",
        acc.clip ? `${acc.clip} ${t("clip")}` : "",
        acc.ridoppi ? `${acc.ridoppi} ${t("ridoppi")}` : "",
      ].filter(Boolean).join(" + ");
      if (acc.libreria) scrivi(`↺ ${acc.libreria}`);
      scrivi(`In coda: ${voci || t("niente")} · ${acc.avviate_subito ?? 0} ${t("partite subito")}.`);
      // La capienza dichiarata dal server, sul BATCH intero: il muro dei
      // crediti a metà lotto si legge qui, prima — non si scopre dopo.
      const capB = acc.capienza as { coperte: number; totale: number; a_rischio: boolean } | undefined;
      if (capB?.a_rischio) {
        scrivi(`⚠ ${t("Il saldo del fornitore copre circa")} ${capB.coperte} ${t("generazioni su")} ${capB.totale}: ${t("le altre resteranno in coda finché non ricarichi su kie.ai — poi «Riprendi coda»")}.`);
      }
      if (faseFrame) scrivi(t("Fase frame: genero solo le immagini. Rivedile, poi ripremi «Genera tutto» per le clip."));
      scrivi(t("La coda vive sul server: puoi chiudere questa scheda, il lavoro continua e lo ritrovi qui."));

      // Il polling: aggiorna le card E spinge la coda (la rotta «stato» fa un
      // giro di motore a ogni chiamata). L'intervallo cresce da 6 a 20 secondi:
      // interrogare ogni sei secondi una clip da novecento è solo traffico.
      let passo = 6;
      let fermi = 0;
      const iniziato = Date.now();
      let ultimo = "";
      while (Date.now() - iniziato < 30 * 60_000) {
        await new Promise((r) => setTimeout(r, passo * 1000));
        passo = Math.min(20, passo + 2);
        const st = await post("/api/studio/coda", { azione: "stato", progetto_id: progettoId, da: avvioLotto });
        await refresh();
        if (!st.ok) continue;
        const riga = `${st.in_attesa} ${t("in attesa")} · ${st.in_volo} ${t("in volo")} · ${st.fatte} ${t("avviate")} · ${(st.fallite as unknown[]).length} ${t("fallite")}`;
        if (riga !== ultimo) { scrivi(riga); ultimo = riga; fermi = 0; } else { fermi += 1; }
        if (Number(st.in_attesa) === 0 && Number(st.in_volo) === 0) {
          const fallite = st.fallite as { scene_id: number; tipo: string; errore: string | null }[];
          if (fallite.length === 0) {
            // «Avviata» per la coda vuol dire consegnata al fornitore: un job
            // partito può ancora fallire di là, e quello lo dicono le card.
            scrivi(`✓ ${t("Coda svuotata: tutto consegnato al fornitore. Se una card resta in errore, il suo job è fallito di là — l'errore vero sta sulla card.")}`);
          } else {
            scrivi(`⚠ ${fallite.length} ${t("non ce l'hanno fatta")}:`);
            for (const f of fallite.slice(0, 6)) {
              const sc = scene.find((x) => x.id === f.scene_id);
              scrivi(`  ${t("scena")} ${sc?.idx ?? f.scene_id} (${f.tipo}): ${f.errore ?? "?"}`);
            }
          }
          return;
        }
        // La coda sta aspettando una riprova programmata (fornitore a secco,
        // errore transitorio): dirlo evita di fissare un log immobile.
        if (fermi === 3 && st.prossima_ripresa) {
          scrivi(`${t("In pausa fino alle")} ${new Date(String(st.prossima_ripresa)).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })} — ${t("riparte da sola, anche a scheda chiusa")}.`);
        }
      }
      scrivi(t("Smetto di guardare da qui (la coda continua sul server): lo stato si aggiorna nelle card."));
      avviaPolling();
    } finally { setBusy((b) => ({ ...b, tutto: false })); }
  }

  // La libreria: l'immagine di una scena può essere animata di nuovo, rifatta
  // con un altro avatar, o buttata. Le tre azioni passano da /api/studio/assets.
  async function azioneAsset(a: Asset, azione: "anima" | "rifai" | "elimina") {
    const k = `as-${a.id}`;
    if (busy[k]) return;
    if (azione === "elimina" && !confirm("Eliminare questo file? Sparisce anche dallo storage.")) return;
    setBusy((b) => ({ ...b, [k]: true })); setMsg(null);
    try {
      const j = await post("/api/studio/assets", { azione, id: a.id, progetto_id: progettoId });
      if (!j.ok) { setMsg(j.error); return; }
      if (azione === "elimina") { setMsg("Eliminato."); router.refresh(); return; }
      setMsg(azione === "anima"
        ? `Clip avviata (${eur(j.stima)}): arriva nel tab Video.`
        : `Ricreazione avviata (${eur(j.stima)}): arriva nel tab Immagini.`);
      avviaPolling();
    } finally { setBusy((b) => ({ ...b, [k]: false })); }
  }

  const immagini = assets.filter((a) => a.kind === "image");
  // I frame seguono l'ordine deciso col drag, non quello in cui sono stati presi.
  const frames = assets.filter((a) => a.kind === "frame")
    .sort((x, y) => (x.idx ?? 1e9) - (y.idx ?? 1e9) || x.id - y.id);
  const video = assets.filter((a) => a.kind === "video");
  const generando = scene.some((s) => s.status === "generating");

  // ── Il percorso, come lo racconta Starpop: un passo alla volta ───────────
  //
  // Sei tab con lo stesso peso non dicono da dove si comincia. La pipeline è
  // una sola — copione → storyboard → immagini → voce → clip → consegna — e
  // ognuno di questi stati è calcolato dai dati veri, non dichiarato.
  //
  // La voce unica sta PRIMA delle clip di proposito: fissa le durate vere
  // delle scene, e una clip generata sulla durata sbagliata è pagata due volte.
  // Il COPIONE sono le battute, non gli inserti: contare i b-roll fra le
  // scene farebbe sembrare l'ad più lunga di quello che è e il copione più
  // incompleto di quello che è. Il materiale (frame, clip) invece si conta
  // tutto: anche un inserto va generato e pagato.
  const battute = scene.filter((s) => !s.parent_scene_id);
  const conCopy = battute.filter((s) => (s.speech ?? "").trim()).length;
  const conRegia = battute.filter((s) => (s.prompt ?? "").trim()).length;
  const conFrame = scene.filter((s) => s.start_image_url || s.video_url).length;
  const conClip = scene.filter((s) => s.video_url).length;
  const nScene = battute.length;
  const inCoda = scene.some((s) => s.status === "generating");
  // Le scene arrivate da una variante nella banda del «ritocco»: hanno la clip,
  // ma quella clip pronuncia la battuta di prima. Il materiale c'è, la voce no.
  const daRidoppiare = scene.filter((s) => s.status === "ritocco");
  // Le mani dichiarate sono la condizione della clip: `CLAUDE.md` la chiama
  // regola ferma e in 162 clip su 163 era disattesa, perché l'opzione neutra
  // stava in cima al menu e nessuno la cambiava.
  const maniDette = (s: Scena) => !!s.shot && s.shot !== "non_specificato";
  // Non si contano più come «da sistemare»: senza dichiarazione valgono le
  // mani libere, e la clip parte. Restano un suggerimento per le scene in cui
  // il prodotto andrebbe mostrato, non un lavoro arretrato.
  const senzaManiTot = 0;

  type Passo = { n: number; tab: typeof tab; label: string; stato: "fatto" | "corso" | "dafare"; conta?: string; spiega?: string };
  const stato = (fatti: number, tot: number): Passo["stato"] =>
    tot > 0 && fatti >= tot ? "fatto" : fatti > 0 ? "corso" : "dafare";
  // L'ordine dei passi è l'ordine d'uso reale: si parte dall'ad di
  // riferimento (transcript, frame, adattamento), poi il copione, e giù fino
  // alla consegna. Il riferimento era un'appendice in fondo — ma è il primo
  // gesto del flusso, non una nota.
  const passi: Passo[] = [
    {
      // La Direzione è il passo zero: tutte le impostazioni che valgono per
      // TUTTA l'ad — chi parla, con che voce, in che mondo, con che motori.
      // Stavano sparse sopra le tab, e sopra ogni tab: una fascia di dodici
      // controlli davanti al copione non è controllo, è rumore. Qui si
      // decidono una volta, e le altre schermate tornano a fare una cosa sola.
      n: 1, tab: "direzione", label: "Direzione",
      spiega: "Le impostazioni di tutta l'ad: voce, ambiente, motori, personaggi",
      stato: (avatarId || voce || ambienteProgetto) ? "fatto" : "corso",
    },
    {
      n: 2, tab: "riferimento", label: "Riferimento",
      spiega: "Facoltativo ma consigliato: l'ad da cui parti, trascritta e smontata in frame",
      stato: frames.length > 0 ? "fatto" : (videoRiferimento || (transcript ?? "").trim()) ? "corso" : "dafare",
      conta: frames.length ? String(frames.length) : undefined,
    },
    { n: 3, tab: "lavagna", label: "Copione", spiega: "Cosa si dice, scena per scena: lo scrivi tu o lo sviluppa l'AI dal flow", stato: stato(conCopy, nScene), conta: nScene ? `${conCopy}/${nScene}` : undefined },
    { n: 4, tab: "storyboard", label: "Storyboard", spiega: "Come si vede ogni scena: regia, volto, luogo, emozione, mani", stato: stato(conRegia, nScene), conta: nScene ? `${conRegia}/${nScene}` : undefined },
    { n: 5, tab: "immagini", label: "Immagini", spiega: "Il frame di partenza di ogni clip: è quello che tiene fermo il personaggio", stato: stato(conFrame, nScene), conta: nScene ? `${conFrame}/${nScene}` : undefined },
    { n: 6, tab: "finale", label: "Voce unica", spiega: "Una presa sola per tutta l'ad: fissa le durate vere e i sottotitoli", stato: voceUnica ? "fatto" : "dafare" },
    { n: 7, tab: "video", label: "Clip", spiega: "Il video di ogni scena, generato dal suo frame", stato: stato(conClip, nScene), conta: nScene ? `${conClip}/${nScene}` : undefined },
    // Il presentatore è la RIFINITURA: si fa dopo clip e copy completi —
    // l'omino che racconta l'ad dall'angolo, per tutta la durata.
    {
      n: 8, tab: "presentatore", label: "Presentatore",
      spiega: "Rifinitura: la figura autorità che racconta l'ad intera in una presa",
      stato: assets.some((a) => a.op === "presentatore_lungo" && a.kind === "video") ? "fatto"
        : assets.some((a) => (a.op ?? "").startsWith("presentatore")) ? "corso" : "dafare",
    },
    // «Fatto» solo quando un MP4 è stato consegnato davvero: `ready` lo
    // scrive la consegna del render dopo aver riletto lo storage. Prima non
    // c'era nessun «fatto» e il tracker restava a lampeggiare su un'ad finita.
    { n: 9, tab: "finale", label: "Consegna", spiega: "Materiale in ordine di montaggio, copy accanto alle clip, MP4 montato",
      stato: statoProgetto === "ready" ? "fatto" : conClip === nScene && nScene > 0 && daRidoppiare.length === 0 ? "corso" : "dafare" },
  ];

  // La prossima azione: una sola, calcolata, col bottone che porta lì.
  // Tradotta QUI, alla costruzione: i testi coi numeri dentro non possono
  // essere chiavi di catalogo, quindi si compongono da pezzi tradotti.
  const prossimo: { testo: string; bottone: null | { label: string; vai: typeof tab; agisci?: "genera" | "regie" } } = inCoda
    ? { testo: t("Generazioni in corso: i risultati arrivano da soli, non serve ripremere."), bottone: null }
    : nScene === 0 || conCopy === 0
      ? { testo: t("Si parte dal copione: scegli le sezioni del flow e falle sviluppare all'AI. Il copy costa millesimi, una clip cinquanta centesimi — si gioca qui."), bottone: { label: `✎ ${t("Scrivi il copione")}`, vai: "lavagna" as const } }
      : conCopy < nScene
        ? { testo: `${nScene - conCopy} ${t("scene sono ancora senza battuta: si scrivono nella Lavagna prima di generare qualsiasi cosa.")}`, bottone: { label: `✎ ${t("Completa il copione")}`, vai: "lavagna" as const } }
        : conRegia < nScene
          ? { testo: `${t("Il copione c'è. Ora la regia:")} ${nScene - conRegia} ${t("scene non dicono ancora cosa si vede. Le scrive l'AI una alla volta, dal copy e dall'assetto dell'ad — poi le rileggi.")}`, bottone: { label: `🎬 ${t("Scrivi le regie mancanti")}`, vai: "storyboard" as const, agisci: "regie" as const } }
          : conFrame < nScene
            ? { testo: `${t("Mancano")} ${nScene - conFrame} ${t("immagini di partenza: sono il frame che tiene fermo il personaggio. «Genera tutto» le fa in parallelo.")}`, bottone: { label: `🖼 ${t("Genera le immagini")}`, vai: "storyboard" as const, agisci: "genera" as const } }
            : !voceUnica && conClip < nScene
              ? { testo: t("Prima delle clip, la voce unica: una presa sola fissa le durate vere delle scene e i sottotitoli al fotogramma. Farla dopo significa clip da rigenerare."), bottone: { label: `🎙 ${t("Fai la voce unica")}`, vai: "finale" as const } }
              : conClip < nScene && senzaManiTot > 0
                ? { testo: `${senzaManiTot} ${t("scene non dicono cosa fanno le mani: le genero a mani libere. Se in qualcuna il prodotto va mostrato, dichiaralo — un clic contro una clip da rifare.")}`, bottone: { label: `🖐 ${t("Dichiara le mani")}`, vai: "storyboard" as const } }
              : conClip < nScene
                ? { testo: `${t("Le durate sono quelle vere. Mancano")} ${nScene - conClip} ${t("clip: «Genera tutto» fa partire quelle delle scene pronte.")}`, bottone: { label: `▶ ${t("Genera le clip")}`, vai: "storyboard" as const, agisci: "genera" as const } }
                : daRidoppiare.length > 0
                  ? { testo: `${daRidoppiare.length} ${t("clip arrivate dalla variante dicono ancora le parole di prima: si ridoppiano col lip-sync, dieci centesimi l'una invece di sessanta.")}`, bottone: { label: `💋 ${t("Ridoppia le clip")}`, vai: "storyboard" as const, agisci: "genera" as const } }
                  : statoProgetto === "ready"
                    ? { testo: t("L'ad è pronta: l'MP4 montato è nella Consegna. Da qui si scarica, o si rimonta dopo una modifica."), bottone: { label: `⬇ ${t("Scarica l'MP4")}`, vai: "finale" as const } }
                    : autoediting
                      ? { testo: t("Tutte le clip ci sono. Un gesto e un worker monta l'MP4 con l'ordine e i tagli dell'editor: puoi chiudere la pagina, torna qui pronto."), bottone: { label: `⚙ ${t("Montalo per me")}`, vai: "finale" as const } }
                      : { testo: t("Tutte le clip ci sono: nell'Editor decidi ordine e tagli, poi scarichi il pacchetto e chiudi in CapCut o con Remotion."), bottone: { label: `📦 ${t("Vai alla consegna")}`, vai: "finale" as const } };

  // Il passo da fare ADESSO, marcato nel tracker: una cosa alla volta. È il
  // primo non completato (il Riferimento, facoltativo, non blocca la mira).
  const mira = passi.find((p) => p.stato !== "fatto" && p.n !== 1)?.n ?? null;

  return (
    <div className="sb">
      {benvenuto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) chiudiBenvenuto(); }}>
          <div className="an-dlg sb-benv">
            <div className="an-head">
              <b>{t("Da dove partiamo?")}</b>
              <span className="tk-muted">{t("Tre strade: scegline una e il resto viene da sé, un passo alla volta.")}</span>
              <button className="an-x" type="button" onClick={() => chiudiBenvenuto()} aria-label="Chiudi">✕</button>
            </div>
            <div className="av-vie sb-benv-vie">
              <button type="button" className="av-via" onClick={() => chiudiBenvenuto("riferimento")}>
                <span className="av-via-ic">🎞</span>
                <b>{t("Parti da un'ad di riferimento")}</b>
                <em>{t("Carichi un'ad che funziona già: si trascrive da sola, la riscrivi per il tuo prodotto e la giri col tuo avatar. La strada consigliata.")}</em>
              </button>
              <button type="button" className="av-via" onClick={() => chiudiBenvenuto("lavagna")}>
                <span className="av-via-ic">⚑</span>
                <b>{t("Scegli un framework vincente")}</b>
                <em>{t("La struttura di una campagna reale: le sezioni nascono in fila e l'AI scrive il copione, ognuna col suo compito.")}</em>
              </button>
              <button type="button" className="av-via" onClick={() => chiudiBenvenuto("lavagna")}>
                <span className="av-via-ic">✍</span>
                <b>{t("Incolla il tuo copy")}</b>
                <em>{t("Hai già il copione: si spezza in scene sulla durata che scegli, con le regie scritte in sequenza.")}</em>
              </button>
            </div>
            <p className="sb-benv-nota">{t("In alto c'è sempre il «prossimo passo»: dice cosa fare adesso, e il passo da completare lampeggia nel percorso.")}</p>
          </div>
        </div>
      )}
      <div className="sb-bar">
        <div className="sb-passi" role="tablist" aria-label="Percorso dell'ad">
          {passi.map((p) => (
            <button key={p.n} type="button" role="tab" aria-selected={tab === p.tab}
              className={`sb-passo ${p.stato} ${tab === p.tab ? "on" : ""} ${mira === p.n ? "mira" : ""}`}
              title={p.spiega ? t(p.spiega) : undefined}
              onClick={() => setTab(p.tab)}>
              <span className="sb-passo-n">{p.stato === "fatto" ? "✓" : p.n}</span>
              <span className="sb-passo-l">{t(p.label)}</span>
              {p.conta && <span className="sb-passo-c">{p.conta}</span>}
            </button>
          ))}
        </div>
        <div className="sb-right">
          {/* La variante vive qui, accanto a «Genera tutto»: si decide di
              farla guardando un'ad finita, non da un menu altrove. */}
          {scene.some((s) => (s.speech ?? "").trim()) && (
            <StudioVariante progettoId={progettoId} nome={nomeProgetto} />
          )}
          {/* La traduzione vive accanto alla variante: stessa filosofia —
              il materiale pagato si riusa, si rifà solo ciò che cambia. */}
          {scene.some((s) => s.video_url) && (
            <StudioTraduci progettoId={progettoId} linguaAttuale={lingua} />
          )}
          {/* L'import vive dove serve: un copione scritto fuori diventa l'ad. */}
          <StudioImporta progettoId={progettoId} />
          <button className="sb-all" onClick={generaTutto} disabled={busy.tutto} type="button">
            {busy.tutto ? t("In lavorazione…") : `▶ ${t("Genera tutto")}`}
          </button>
          {/* La ripresa manuale: dopo una ricarica del fornitore i rinvii
              della sospensione non hanno più senso — questo li azzera e fa
              partire subito un giro, invece di aspettare l'onda successiva. */}
          <button className="sb-ghost" type="button" disabled={busy.tutto}
            title={t("Dopo una ricarica del fornitore: azzera i rinvii delle voci sospese e riparte subito")}
            onClick={async () => {
              const r = await post("/api/studio/coda", { azione: "riprendi", progetto_id: progettoId });
              if (r.ok) setTuttoLog(`${t("Riprese")}: ${r.riprese} · ${r.avviate_subito ?? 0} ${t("partite subito")}.`);
              else setTuttoLog(`✗ ${r.error ?? t("non riuscito")}`);
              void refresh();
            }}>
            ⟳ {t("Riprendi coda")}
          </button>
        </div>
      </div>

      {/* La prossima azione, una sola. È la differenza fra un tool che si
          impara e un tool che si usa. */}
      <div className={`sb-next ${inCoda ? "coda" : ""}`}>
        <span className="sb-next-eti">{inCoda ? t("In corso") : t("Prossimo passo")}</span>
        <span className="sb-next-txt">{prossimo.testo}</span>
        {prossimo.bottone && (prossimo.bottone.agisci || tab !== prossimo.bottone.vai) && (
          <button className="sb-next-btn" type="button" disabled={busy.tutto || busy.regieMancanti}
            onClick={() => {
              setTab(prossimo.bottone!.vai);
              // Dove il passo è UNA azione, il bottone la fa: portare nella
              // tab giusta e lasciar cercare il bottone giusto non è guidare.
              if (prossimo.bottone!.agisci === "genera") void generaTutto();
              if (prossimo.bottone!.agisci === "regie") void scriviRegieMancanti();
            }}>
            {prossimo.bottone.label}
          </button>
        )}
      </div>

      {tab === "direzione" && (
        <div className="sb-dir">
          {/* Prima di tutto: cosa manca perché l'ad sia coerente. È la
              domanda che si faceva solo dopo aver pagato le clip. */}
          <DirezioneDiagnosi progettoId={progettoId} onFatto={() => void refresh()}
            // Un bloccante che si legge e basta è un avviso che si ignora: ognuno
            // porta al controllo che lo chiude. Il volto è la tendina qui sotto;
            // luogo e ambiente sono l'ambiente della serie (vestiti + luogo +
            // luce, un popup solo); il set vive nella tab del riferimento.
            onNavigaBloccante={(azione) => {
              if (azione === "set") { setTab("riferimento"); return; }
              if (azione === "luogo") { setAmbientePopup("progetto"); return; }
              document.getElementById("dir-avatar")?.scrollIntoView({ behavior: "smooth", block: "center" });
            }} />
          {/* Chi recita e come si vede: voce, vestiti, inquadratura fissa.
              Una domanda sola, in un posto solo. */}
          <DirezioneCast progettoId={progettoId} onAggiorna={() => void refresh()} />
          {/* Gli inserti: pochi e dove servono, mai ovunque. */}
          <DirezioneBroll progettoId={progettoId} onAggiorna={() => void refresh()} />
          {/* Parlare all'ad invece di compilarla: la stessa decisione detta
              una volta («Anna su tutte le scene parlate») vale trenta gesti
              sparsi, ed è il punto in cui si smette di farla. */}
          <DirezioneChat progettoId={progettoId} onAggiorna={() => void refresh()} />
          <p className="sb-dir-guida">
            {t("Quello che vale per TUTTA l'ad si decide qui, una volta: come parla, in che mondo, con che volti e con che motori. Le altre schermate tornano a fare una cosa sola — il copione, la regia, le clip.")}
          </p>
          <div className="sb-dir-riga">
          {/* Come parla l'ad. Il modo viene prima della voce: con «muta» non
              serve nemmeno sceglierla, e con «reale» la voce è la tua vera. */}
          <select className="sb-voice" value={audioModo ?? "clone"} title="Come parla questa ad"
            onChange={(e) => { setAudioModo(e.target.value); void post("/api/studio/progetto", { azione: "audio", id: progettoId, modo: e.target.value }); }}>
            <option value="clone">🎙 Voce clonata</option>
            <option value="reale">👤 La mia voce vera</option>
            <option value="muto">🔇 Senza parlato</option>
          </select>
          {audioModo !== "muto" && (
            <select className="sb-voice" value={vocePreset ?? "conversazionale"} title="Come si parla: il tono di tutte le scene"
              onChange={(e) => { setVocePreset(e.target.value); void post("/api/studio/progetto", { azione: "audio", id: progettoId, preset: e.target.value }); }}>
              {PRESET_VOCE.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.nome}</option>)}
            </select>
          )}
          {/* Come si gira questa serie: si sceglie qui una volta e vale per
              tutte le scene. È il motivo per cui venti clip nascono nello
              stesso mondo invece che in venti mondi diversi. */}
          <select className="sb-voice" value={ambienteProgetto ?? ""}
            title="Vestiti, luogo, luce e inquadratura di tutta la serie"
            onChange={(e) => {
              const v = e.target.value === "__nuovo" ? null : (e.target.value ? Number(e.target.value) : null);
              if (e.target.value === "__nuovo") { setAmbientePopup("progetto"); return; }
              setAmbienteProgetto(v);
              void post("/api/studio/progetto", { azione: "ambiente", id: progettoId, ambiente_id: v });
            }}>
            <option value="">👕 Ambiente della serie…</option>
            {ambienti.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            <option value="__nuovo">＋ Gestisci ambienti…</option>
          </select>
          <select className="sb-voice" value={voce} onChange={(e) => salvaVoce(e.target.value)} title="Voce del progetto (ElevenLabs) — scegliendola la senti">
            <option value="">{voci.length ? "Voce del progetto…" : "Voci: configura ElevenLabs"}</option>
            {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}{v.category === "cloned" ? " · clone" : ""}</option>)}
          </select>
          {voce && voci.find((x) => x.voice_id === voce)?.preview_url && (
            <button className="sb-voice-play" type="button" title="Risenti il provino di questa voce"
              onClick={() => provaVoce(voce)}>▶</button>
          )}
          </div>
        </div>
      )}

      {tab === "direzione" && <div className="sb-check">
        <span className="sb-check-stile">{stileNome}</span>
        {checklist.map((c) => (
          <a key={c.label} className={`sb-check-item ${c.ok ? "ok" : "ko"}`}
            href={c.href ?? "#"} title={c.nota ?? ""}
            onClick={(e) => { if (!c.href) e.preventDefault(); }}>
            {c.ok ? "✓" : "○"} {c.label}
          </a>
        ))}
        {budget && (
          <a className={`sb-check-item bud ${Number(budget.cap) > 0 && Number(budget.residuo) > 0 ? "" : "ko"}`} href="/studio/motori"
            title={t("Apri il budget AI: è il tetto della settimana che decide se una generazione può partire")}>
            {Number(budget.cap) <= 0
              ? t("Budget a zero — impostalo")
              : Number(budget.residuo) <= 0
                ? `${t("Budget della settimana finito")} (${eur(Number(budget.cap))})`
                : `${t("Budget settimana")} ${eur(Number(budget.residuo))} / ${eur(Number(budget.cap))}`}
          </a>
        )}
      </div>}

      {tab === "direzione" && (<>
        <div id="dir-avatar" />
        <StudioModelli
          progettoId={progettoId} modelli={modelli}
          immagine={imageModelId} video={videoModelId}
          avatars={avatars} avatarId={avatarId}
          hostAvatarId={hostAvatarId} dueVoci={dueVoci}
          voceKie={voceKie}
        />
        <StileRegole stileId={stileId} />
      </>)}
      {msg && <div className="sb-msg">{msg}</div>}
      {tuttoLog && <pre className="sb-log">{tuttoLog}</pre>}

      {tab === "storyboard" && (
        <div className="sb-scenes">
          {scene.some((s) => (s.speech ?? "").trim()) && (
            <div className="sb-regie-bar">
              {scene.some((s) => (s.speech ?? "").trim() && !(s.prompt ?? "").trim()) && (
                <button className="sb-all" type="button" disabled={busy.regieMancanti || busy.regieTutte} onClick={scriviRegieMancanti}>
                  {busy.regieMancanti ? t("Scrivo…") : `✎ ${t("Scrivi le")} ${scene.filter((s) => (s.speech ?? "").trim() && !(s.prompt ?? "").trim()).length} ${t("regie mancanti")}`}
                </button>
              )}
              <button className="tk-btn" type="button" disabled={busy.regieTutte || busy.regieMancanti} onClick={rivediTutteLeRegie}>
                {busy.regieTutte ? "Riscrivo…" : "↻ Rivedi tutte le regie"}
              </button>
              <span className="tk-muted">
                {t("una scena alla volta: riscrive la regia sul copy attuale e sistema volto, luogo, emozione e secondi dove mancano")}
              </span>
            </div>
          )}
          {/* Solo le scene del copione: gli inserti vivono appesi alla loro
              battuta, poco più sotto. Metterli in fila fra le battute
              cambierebbe il conto del copione e farebbe sembrare l'ad più
              lunga di quello che è. */}
          {scene.filter((x) => !x.parent_scene_id).map((s) => (
            <div key={s.id} className={`sb-scene ${s.status === "error" ? "err" : ""}`}>
              <div className="sb-scene-head">
                <span className="sb-n">{t("Scena")} {s.idx}</span>
                {/* Il tipo di blocco si CAMBIA, non si subisce: la scena che
                    era «risultato» può diventare «offerta» senza rifarla. */}
                <select className="sb-beat sb-beat-sel" value={s.beat ?? ""}
                  title={t("Che tipo di blocco è questa scena nell'ad: cambialo e la scena resta, cambia solo il ruolo")}
                  onChange={(e) => {
                    const v = e.target.value || null;
                    void salvaScelta(s.id, { beat: v });
                  }}>
                  <option value="">— {t("blocco")}</option>
                  {beatOpzioni.map((b) => <option key={b} value={b}>{b.toUpperCase()}</option>)}
                </select>
                <span className="sb-durbox" title={t("Durata della clip in secondi")}>
                  <button type="button" className="sb-dur-step" aria-label={t("un secondo in meno")}
                    onClick={() => cambiaDurata(s, -1)}>−</button>
                  <input
                    className="sb-dur" type="number" min={2} max={30} value={s.duration_s}
                    onChange={(e) => patchScena(s.id, { duration_s: Number(e.target.value) })}
                    onBlur={(e) => salva(s.id, "durata", Number(e.target.value))}
                  />
                  <span className="sb-dur-s">s</span>
                  <button type="button" className="sb-dur-step" aria-label={t("un secondo in più")}
                    onClick={() => cambiaDurata(s, +1)}>＋</button>
                </span>
                <span className={`sb-st sb-st-${s.status}`}>
                  {s.status === "generating" ? t("in generazione…")
                    : s.status === "done" ? t("clip pronta")
                      : s.status === "error" ? t("errore")
                        : s.status === "ritocco"
                          // Il ridoppio in volo lascia la scena in `ritocco`
                          // (sembrerebbe pronta a metà lavoro): il volo si
                          // legge dal job, non dallo stato.
                          ? (jobAttivi.some((j) => j.scene_id === s.id && j.kind === "video") ? t("ridoppio in corso…") : t("da ridoppiare"))
                          : t("bozza")}
                </span>
              </div>
              {/* Ogni selettore porta la sua etichetta scritta sopra: cinque
                  select anonimi in fila si imparano, cinque etichettati si
                  usano al primo giro. */}
              {/* La riga essenziale: le mani (obbligatorie per la clip), le
                  chip di ciò che è stato regolato, e la porta per regolarlo.
                  Il resto sta chiuso: sei select sempre aperti non erano
                  «controllo», erano rumore — e le scelte fatte restano
                  comunque in vista qui sotto. */}
              <div className="sb-scelte">
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Mani")}</span>
                  {/* Niente bordo d'allarme sull'automatico: è un default
                      dichiarato, non un campo mancante. Un avviso che non
                      corrisponde a un problema insegna a ignorare gli avvisi. */}
                  <select className="sb-mani"
                    value={s.shot ?? "non_specificato"} title={t("Cosa fanno le mani nella clip")}
                    onChange={(e) => { void salvaScelta(s.id, { shot: e.target.value }); }}>
                    {MANI_OPZIONI.map((m) => <option key={m.id} value={m.id} title={m.nota}>{t(m.label)}</option>)}
                  </select>
                </label>
                {(() => {
                  const chips: { ic: string; testo: string }[] = [];
                  if (s.voice_id) chips.push({ ic: "🎙", testo: voci.find((v) => v.voice_id === s.voice_id)?.name ?? t("voce propria") });
                  if ((s.audio_mode ?? "auto") !== "auto") chips.push({ ic: s.audio_mode === "muta" ? "🔇" : "🗣", testo: t(String(s.audio_mode)) });
                  if (s.mood) chips.push({ ic: "🎭", testo: t(EMOZIONI.find((e) => e.id === s.mood)?.label ?? s.mood) });
                  if (s.avatar_id) chips.push({ ic: "👤", testo: avatars.find((a) => a.id === s.avatar_id)?.name ?? `#${s.avatar_id}` });
                  if (s.luogo_id) chips.push({ ic: "📍", testo: luoghi.find((l) => l.id === s.luogo_id)?.name ?? `#${s.luogo_id}` });
                  if (s.layout) chips.push({ ic: "⊞", testo: t("composizione") });
                  return chips.map((c) => (
                    <button key={c.ic + c.testo} type="button" className="sb-chip-scelta"
                      title={t("Regolazione attiva: apri per cambiarla")}
                      onClick={() => setAvanzate((a) => ({ ...a, [s.id]: true }))}>
                      {c.ic} {c.testo}
                    </button>
                  ));
                })()}
                <button type="button" className={`sb-regola ${avanzate[s.id] ? "on" : ""}`}
                  aria-expanded={!!avanzate[s.id]}
                  title={t("Voce, audio, emozione, volto, luogo, composizione: si regolano solo se serve — i default vanno bene per la maggior parte delle scene")}
                  onClick={() => setAvanzate((a) => ({ ...a, [s.id]: !a[s.id] }))}>
                  ⚙ {avanzate[s.id] ? t("chiudi") : t("regola")}
                </button>
                <span className="sb-tools">
                  <button onClick={() => rigeneraRegia(s.id)} disabled={busy[`regia-${s.id}`] || !(s.speech ?? "").trim()}
                    title="Riscrivi la regia in base al copy attuale: da premere dopo modifiche, duplicazioni o spostamenti" type="button">
                    {busy[`regia-${s.id}`] ? "…" : "↻"}
                  </button>
                  <button onClick={() => spostaScena(s.id, "su")} title="Sposta su" type="button">↑</button>
                  <button onClick={() => spostaScena(s.id, "giu")} title="Sposta giù" type="button">↓</button>
                  <button onClick={() => azioneScena(s.id, "duplica")} title="Duplica" type="button">⧉</button>
                  <button onClick={() => azioneScena(s.id, "elimina")} title="Elimina" type="button">✕</button>
                </span>
              </div>


              {avanzate[s.id] && (
                <div className="sb-scelte sb-scelte-avanzate">
                {/* La voce di QUESTA scena: vuoto = quella del progetto. In
                    un'ad con più personaggi ognuno ha la sua. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Voce")}</span>
                  <select className="sb-mani" value={s.voice_id ?? ""}
                    title={t("La voce di questa scena (ElevenLabs): vuoto = la voce del progetto")}
                    onChange={(e) => {
                      const v = e.target.value || null;
                      void salvaScelta(s.id, { voice_id: v });
                      if (v) provaVoce(v);
                    }}>
                    {/* Vuoto = la catena di coerenza: avatar della scena,
                        altrimenti progetto. La voce sta sul personaggio. */}
                    <option value="">🎙 {t("eredita · avatar → progetto")}</option>
                    {voci.map((v) => (
                      <option key={v.voice_id} value={v.voice_id}>{v.name}{v.category === "cloned" ? " · clone" : ""}</option>
                    ))}
                  </select>
                </label>
                {/* La clip parla o è muta: due protocolli di produzione. Auto =
                    se c'è lo speech lo dice, com'è sempre stato. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Audio")}</span>
                  <select className="sb-mani" value={s.audio_mode ?? "auto"}
                    title={t("La clip segue lo speech (lip-sync) oppure nasce muta, con la voce sopra in montaggio")}
                    onChange={(e) => {
                      const v = e.target.value;
                      void salvaScelta(s.id, { audio_mode: v });
                    }}>
                    <option value="auto">🔊 {t("auto · dice lo speech")}</option>
                    <option value="parlata">🗣 {t("parlata · lip-sync")}</option>
                    <option value="muta">🔇 {t("muta · voce in montaggio")}</option>
                    {/* La clip nasce DALLA voce: ElevenLabs legge lo speech con
                        la voce del progetto, InfiniTalk sincronizza le labbra.
                        Stessa voce in tutte le scene — mai quella del modello. */}
                    <option value="voce">🎤 {t("voce standard · lip-sync vero")}</option>
                  </select>
                </label>
                {/* Lo stato emotivo: neutro di default. Scelto, entra nel prompt
                    come espressione + linguaggio del corpo — «esausto» sono
                    palpebre pesanti e spalle crollate, non una didascalia. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Emozione")}</span>
                  <select className="sb-mani" value={s.mood ?? ""} title={t("Lo stato emotivo della scena: entra nella generazione come espressione e corpo")}
                    onChange={(e) => {
                      const v = e.target.value || null;
                      void salvaScelta(s.id, { mood: v });
                    }}>
                    <option value="">😐 {t("neutro")}</option>
                    <optgroup label={t("Il problema addosso")}>
                      {EMOZIONI.filter((e) => e.gruppo === "negativa").map((e) => <option key={e.id} value={e.id}>{t(e.label)}</option>)}
                    </optgroup>
                    <optgroup label={t("La soluzione addosso")}>
                      {EMOZIONI.filter((e) => e.gruppo === "positiva").map((e) => <option key={e.id} value={e.id}>{t(e.label)}</option>)}
                    </optgroup>
                  </select>
                </label>
                {/* Chi sta in scena: un'ad con due personaggi non ha un volto solo.
                    Vuoto = l'avatar del progetto, come per la voce. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Volto")}</span>
                  <span className="sb-volto-riga">
                    <select className="sb-mani" value={s.avatar_id ?? ""} title={t("Chi compare in questa scena (le sue foto entrano nella generazione)")}
                      onChange={(e) => {
                        const v = e.target.value ? Number(e.target.value) : null;
                        void salvaScelta(s.id, { avatar_id: v });
                      }}>
                      <option value="">👤 {t("avatar del progetto")}</option>
                      {avatars.map((a) => (
                        <option key={a.id} value={a.id} disabled={!a.conFoto}>{a.name}{a.conFoto ? "" : ` — ${t("senza foto")}`}</option>
                      ))}
                    </select>
                    <button type="button" className="sb-volto-btn"
                      title={t("Scegli il volto guardando le foto")}
                      onClick={() => setVoltoPicker(s.id)}>
                      {(() => {
                        const av = avatars.find((a) => a.id === (s.avatar_id ?? avatarId));
                        // eslint-disable-next-line @next/next/no-img-element
                        return av?.foto ? <img src={av.foto} alt="" loading="lazy" /> : <>👤</>;
                      })()}
                    </button>
                  </span>
                </label>
                {/* Il DOVE della scena, come l'avatar è il chi: il ristorante 1
                    resta il ristorante 1. Il 📍 apre il popup per crearli e
                    generarne le prove. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Luogo")}</span>
                  <select className="sb-mani" value={s.luogo_id ?? ""}
                    title={t("Il posto ricorrente della scena: le sue immagini entrano nella generazione, e il suo avatar di casa porta il volto se la scena non ne ha uno")}
                    onChange={(e) => {
                      const v = e.target.value ? Number(e.target.value) : null;
                      void salvaScelta(s.id, { luogo_id: v });
                    }}>
                    <option value="">📍 {t("nessun luogo")}</option>
                    {luoghi.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>
                {/* L'ambiente della SCENA: vince su quello della serie. Una
                    serie ha un assetto solo, ma una scena può cambiare stanza
                    senza rifare tutto il progetto. */}
                <label className="sb-scelta">
                  <span className="sb-scelta-l">{t("Ambiente")}</span>
                  <select className="sb-mani" value={s.ambiente_id ?? ""}
                    title={t("Vestiti, luogo, luce e inquadratura di questa scena. Vuoto = quello della serie")}
                    onChange={(e) => {
                      const v = e.target.value ? Number(e.target.value) : null;
                      void salvaScelta(s.id, { ambiente_id: v });
                    }}>
                    <option value="">👕 {t("come la serie")}</option>
                    {ambienti.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <span className="sb-tools">
                  <button onClick={() => setAmbientePopup(s.id)} type="button"
                    className={s.ambiente_id ? "sb-tool-on" : ""}
                    title={t("Ambienti: vestiti, luogo, luce e inquadratura salvati insieme")}>
                    👕
                  </button>
                  <button onClick={() => setLuogoPopup(s.id)} type="button"
                    className={s.luogo_id ? "sb-tool-on" : ""}
                    title={t("Luoghi ricorrenti: creali, genera le prove nello stile dell'ad e scegli il riferimento")}>
                    📍
                  </button>
                  <button onClick={() => setPicker(s.id)} type="button"
                    title="Scegli da quello che è già stato generato: immagini e clip">
                    ⋯
                  </button>
                  <button onClick={() => setComposer(s.id)} type="button"
                    className={s.layout ? "sb-tool-on" : ""}
                    title={s.layout ? "Composizione avanzata attiva (split): apri per modificarla" : "Composizione avanzata: due avatar, divisorio, elementi piazzati nel quadro"}>
                    ⊞
                  </button>
                </span>
                </div>
              )}

              <div className="sb-scene-body">
                <div className="sb-frames">
                  <div className={`sb-frame ${formato === "9:16" ? "tall" : formato === "1:1" ? "square" : ""} ${(busy[`${s.id}-immagine`] || busy[`${s.id}-video`] || jobAttivi.some((jb) => jb.scene_id === s.id)) ? "sb-frame-lavora" : ""}`}>
                    {s.video_url ? (
                      <video src={s.video_url} controls playsInline />
                    ) : s.start_image_url ? (
                      <img src={s.start_image_url} alt={`Scena ${s.idx}`} />
                    ) : (
                      <button className="sb-frame-gen" type="button" disabled={busy[`${s.id}-immagine`]}
                        onClick={() => genera(s, "immagine")}>
                        {busy[`${s.id}-immagine`] ? "…" : <>{t("Genera")}<br />start frame<br /><em>{eur(stimaImmagine)}</em></>}
                      </button>
                    )}
                  </div>
                  {/* Il frame può anche VENIRE dalla libreria: usato com'è, o
                      come riferimento da rifare nello stile. */}
                  <button className="sb-frame-lib" type="button" onClick={() => setPicker(s.id)}
                    title={t("Scegli il frame dalla libreria, o parti da un'immagine come riferimento")}>
                    🖼 {s.start_image_url ? t("Cambia dalla libreria") : t("Dalla libreria")}
                  </button>
                  {s.start_image_url && (
                    <button className="sb-frame-lib" type="button" disabled={busy[`riad-${s.id}`]}
                      title={t("Rifai questo frame adattandolo alla scena: stessa base, il visual segue regia e copy. Il risultato arriva nel tab Immagini come versione.")}
                      onClick={() => void riadattaFrame(s)}>
                      {busy[`riad-${s.id}`] ? "…" : <>🔁 {t("Riadatta al copy")} · {eur(stimaImmagine)}</>}
                    </button>
                  )}
                  {(s.start_image_url || s.video_url) && (
                    <button className="sb-frame-lib" type="button" onClick={() => void svuotaVisual(s)}
                      title={t("Torna alla scena vuota: frame e clip restano in libreria")}>
                      🧹 {t("Svuota la scena")}
                    </button>
                  )}
                  {s.start_image_url && (
                    <select className="sb-frame-lib sb-frame-pul" value="" disabled={busy[`pul-${s.id}`]}
                      title="Ritocca questo frame: il risultato resta in libreria come versione, non sovrascrive"
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!v) return;
                        const nomi: Record<string, string> = {
                          sottotitoli: "Senza sottotitoli", angolo: "Senza figura nell'angolo",
                          personaggio: "Senza personaggio", greenscreen: "Su greenscreen",
                        };
                        if (v === "libero") { setRitocco((r) => ({ ...r, [s.id]: "" })); e.currentTarget.value = ""; return; }
                        void pulisciFrame(s, v, nomi[v] ?? v);
                        e.currentTarget.value = "";
                      }}>
                      <option value="">{busy[`pul-${s.id}`] ? "…" : `✨ Ritocca · ${eur(stimaImmagine)}`}</option>
                      <option value="sottotitoli">🚫 Togli i sottotitoli</option>
                      <option value="angolo">🧹 Togli figura nell&apos;angolo</option>
                      <option value="personaggio">🧍 Togli il personaggio</option>
                      <option value="greenscreen">🟩 Metti su greenscreen</option>
                      <option value="libero">✍️ Dimmi tu cosa cambiare…</option>
                    </select>
                  )}
                  {/* Il ritocco a parole: scrivi cosa cambiare e invia. Resta
                      una modifica chirurgica — il resto dell'immagine non si
                      tocca — e il risultato arriva in libreria come versione. */}
                  {ritocco[s.id] !== undefined && (
                    <div className="sb-ritocco">
                      <input
                        autoFocus value={ritocco[s.id] ?? ""}
                        placeholder="es. togli la lampada · aggiungi una tazza sul tavolo · sfondo bianco"
                        onChange={(e) => setRitocco((r) => ({ ...r, [s.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") { setRitocco((r) => ({ ...r, [s.id]: undefined })); return; }
                          if (e.key !== "Enter") return;
                          const testo = (ritocco[s.id] ?? "").trim();
                          if (!testo) return;
                          void pulisciFrame(s, "libero", testo, testo);
                          setRitocco((r) => ({ ...r, [s.id]: undefined }));
                        }}
                      />
                      <span className="sb-ritocco-nota">
                        Invio per generare · Esc per annullare — cambia solo quello che scrivi
                      </span>
                    </div>
                  )}
                  {s.audio_url && (
                    <>
                      <audio className="sb-audio" src={s.audio_url} controls />
                      {/* Con quale voce è stato fatto: senza, per rifarlo uguale
                          si tira a indovinare fra venti nomi. */}
                      <div className="sb-audio-meta">
                        <span title="La voce usata per questo audio">
                          🎙 {voci.find((v) => v.voice_id === (s.voice_id ?? voce))?.name
                            ?? (s.voice_id ? "voce non più in lista" : "voce del progetto")}
                        </span>
                        <button type="button" title="Togli l'audio (la voce si rigenera quando vuoi)"
                          onClick={async () => {
                            if (!confirm("Togliere l'audio di questa scena?")) return;
                            patchScena(s.id, { audio_url: null });
                            const j = await post("/api/studio/scene", { azione: "salva", scena_id: s.id, audio_url: "" });
                            setMsg(j.ok ? `Scena ${s.idx}: audio tolto.` : `Non tolto: ${j.error}`);
                            if (j.ok) router.refresh();
                          }}>✕</button>
                      </div>
                    </>
                  )}
                </div>

                <div className="sb-fields">
                  <label>
                    <span className="sb-lab-riga">{t("Cosa dice")} <em className="sb-lab-tec">speech</em></span>
                    <textarea
                      value={s.speech ?? ""} placeholder={t("Cosa dice la persona, come lo direbbe davvero…")}
                      onChange={(e) => { inScrittura.current[`${s.id}:speech`] = true; patchScena(s.id, { speech: e.target.value }); }}
                      onBlur={(e) => salva(s.id, "speech", e.target.value)}
                    />
                    {(() => {
                      // Il budget di parole della durata: oltre, il modello
                      // accelera o taglia. Meglio vederlo mentre si scrive.
                      const v = verificaSpeech(s.speech ?? "", s.duration_s || 8);
                      return <span className={`lav-parole ${v.stato}`}>{v.messaggio}</span>;
                    })()}
                  </label>
                  <label>
                    <span className="sb-lab-riga">
                      {t("Cosa si vede")} <em className="sb-lab-tec">regia</em>
                      {/* Lo speech è cambiato: la regia vecchia racconta un'altra
                          battuta. Il bottone compare solo quando serve. */}
                      {speechToccato[s.id] && (s.speech ?? "").trim() && (
                        <button className="sb-adatta" type="button" disabled={busy[`regia-${s.id}`]}
                          title={t("Adatta la regia al nuovo speech")} onClick={() => rigeneraRegia(s.id)}>
                          {busy[`regia-${s.id}`] ? t("adatto…") : `↻ ${t("adatta al nuovo speech")}`}
                        </button>
                      )}
                      {/* Regia vuota + copy scritto: il bottone che la compila
                          dal copy sta QUI, dove serve — non solo in cima. */}
                      {!(s.prompt ?? "").trim() && (s.speech ?? "").trim() && !speechToccato[s.id] && (
                        <button className="sb-adatta" type="button" disabled={busy[`regia-${s.id}`]}
                          title={t("L'AI scrive la regia leggendo il copy di questa scena")} onClick={() => rigeneraRegia(s.id)}>
                          {busy[`regia-${s.id}`] ? t("scrivo…") : `✦ ${t("Scrivila dal copy")}`}
                        </button>
                      )}
                      {/* In alto a destra: l'idea creativa. Entra nella regia
                          che c'è già invece di essere appesa al prompt, così il
                          risultato è testo da rileggere — non una sorpresa che
                          si scopre nel frame. */}
                      {(s.prompt ?? "").trim() && (
                        <RegiaIdea progettoId={progettoId} scenaId={s.id} scena={s.idx} regia={s.prompt ?? ""} />
                      )}
                    </span>
                    {/* Mentre l'AI riscrive, il posto dove arriverà è visibile:
                        skeleton al posto del testo, non una pagina muta. */}
                    {(busy[`regia-${s.id}`] || (busy.regieTutte && (s.speech ?? "").trim())) ? (
                      <span className="sb-regia-skel" aria-busy="true">
                        <span className="lav-skel-riga" style={{ width: "92%" }} />
                        <span className="lav-skel-riga" style={{ width: "78%" }} />
                        <span className="lav-skel-riga" style={{ width: "56%" }} />
                        <em>riscrivo la regia sul copy attuale…</em>
                      </span>
                    ) : (
                    <textarea
                      value={s.prompt ?? ""} placeholder={t("Inquadratura, ambiente, azione, luce. Il volto lo mette l'avatar.")}
                      onChange={(e) => { inScrittura.current[`${s.id}:prompt`] = true; patchScena(s.id, { prompt: e.target.value }); }}
                      onBlur={(e) => salva(s.id, "prompt", e.target.value)}
                    />
                    )}
                    {/* Il muro del provider, mostrato prima di premere.
                        KIE rifiuta il prompt intero oltre `prompt_max`, e il
                        prompt intero è regia + stile + battuta + il resto: la
                        regia è la parte che decidi tu, quindi è qui che si
                        guarda. Oltre la soglia il sistema compatta da solo i
                        blocchi generici e, se non basta, accorcia la regia —
                        ma sceglierlo tu è meglio che scoprirlo dopo. */}
                    {(() => {
                      const car = (s.prompt ?? "").length;
                      if (!maxPrompt || car === 0) return null;
                      // Quanto lascia libero il resto del prompt: stile,
                      // personaggio, battuta, etichette, movimento, anti-deriva.
                      const soglia = Math.round(maxPrompt * 0.55);
                      if (car <= soglia) {
                        return <em className="sb-parole ok">{car} caratteri di regia · il prompt intero sta sotto i {maxPrompt} del modello</em>;
                      }
                      return (
                        <em className="sb-parole lungo">
                          {car} caratteri di regia: col resto del prompt si supera il limite di {maxPrompt} caratteri del
                          modello. Verrà compattato da solo — accorciala tu di ~{car - soglia} per decidere cosa tenere.
                        </em>
                      );
                    })()}
                    {/* Le direttive extra della clip: come svilupparla, oltre
                        la regia. Campo suo — rigenerare la regia non le tocca. */}
                    <span className="sb-lab-riga sb-dirett-eti">{t("Direttive clip")} <em className="sb-lab-tec">{t("facoltative")}</em></span>
                    <input
                      className="sb-direttive"
                      value={s.direttive ?? ""}
                      placeholder={t("es. camera handheld, ritmo lento, chiudi col prodotto in primo piano")}
                      onChange={(e) => { inScrittura.current[`${s.id}:direttive`] = true; patchScena(s.id, { direttive: e.target.value }); }}
                      onBlur={(e) => salva(s.id, "direttive", e.target.value)}
                    />
                    <span className="sb-refs">
                      <span className="sb-refs-eti" title={t("Un logo, un pack, una grafica: l'elemento che il modello non può inventare va allegato, non descritto. Entra nella generazione dell'immagine di questa scena, esattamente com'è.")}>
                        {t("Riferimenti scena")}
                      </span>
                      {(s.ref_urls ?? []).map((u) => (
                        <span className="sb-ref" key={u}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u} alt="" />
                          <button type="button" title="Togli questo riferimento"
                            onClick={() => salvaRefs(s, (s.ref_urls ?? []).filter((x) => x !== u))}>✕</button>
                        </span>
                      ))}
                      {(s.ref_urls ?? []).length < 4 && (
                        <label className="sb-ref-add" title={t("Carica un'immagine (es. il logo di Shopify)")}>
                          {busy[`ref-${s.id}`] ? "…" : "＋"}
                          <input type="file" accept="image/*" hidden
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaRef(s, f); e.currentTarget.value = ""; }} />
                        </label>
                      )}
                      {/* Le foto del prodotto stanno già nel backend (Bibbia →
                          Prodotto): da qui si allegano con un click, senza
                          ricaricarle. */}
                      {(s.ref_urls ?? []).length < 4 && (
                        <button className={`sb-ref-add sb-ref-prod-btn ${prodottoAperto === s.id ? "on" : ""}`} type="button"
                          title={t("Allega una foto vera del prodotto (da Bibbia → Prodotto)")}
                          onClick={() => void apriFotoProdotto(s.id)}>🧴</button>
                      )}
                      {prodottoAperto === s.id && (
                        <span className="sb-ref-prod">
                          {fotoProd === null ? (
                            <em className="tk-muted">…</em>
                          ) : fotoProd.length === 0 ? (
                            <em className="tk-muted">{t("Nessuna foto del prodotto: caricale in Bibbia → Prodotto.")}</em>
                          ) : (
                            fotoProd
                              .filter((f) => !(s.ref_urls ?? []).includes(f.url))
                              .slice(0, 8)
                              .map((f) => (
                                <button key={f.id} type="button" className="sb-ref-prod-pick" title={f.shot_id}
                                  onClick={() => { void salvaRefs(s, [...(s.ref_urls ?? []), f.url].slice(0, 4)); setProdottoAperto(null); }}>
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={f.url} alt={f.shot_id} loading="lazy" />
                                </button>
                              ))
                          )}
                        </span>
                      )}
                    </span>
                  </label>
                </div>
              </div>

              {/* Il consiglio va con la causa vera: il blocco «public figure»
                  è il filtro volti di Google sulle FOTO DI RIFERIMENTO, non
                  sulla regia — «ritocca la regia» manderebbe fuori strada. */}
              {s.error && (
                <div className="sb-err">
                  {t("Errore:")} {s.error} — {/public figure|flagged/i.test(s.error)
                    ? t("è il filtro volti di Google, scattato sulle foto di riferimento (non sulla regia) — è probabilistico: riprova, lo stesso input di solito passa. Se continua, usa come volto dell'avatar un ritratto generato invece di una foto reale.")
                    /* Il conto del fornitore è un muro diverso da un rifiuto:
                       la generazione non è nemmeno partita, quindi «ritocca la
                       regia e riprova» manderebbe a cercare un problema che
                       non c'è. */
                    : /crediti|kie\.ai|ricarica|a secco/i.test(s.error)
                    ? t("non è la regia: il conto del fornitore non copre questa generazione. Ricarica i crediti e il bottone torna a funzionare — non è stato prenotato niente.")
                    : t("la prenotazione è stata rilasciata, ritocca la regia e riprova.")}
                </div>
              )}

              <div className="sb-scene-actions">
                {s.start_image_url && (
                  <button className="sb-btn" type="button" disabled={busy[`${s.id}-immagine`] || (budget != null && Number(budget.residuo) <= 0)}
                    title={budget != null && Number(budget.residuo) <= 0 ? t("Budget della settimana finito: nessuna generazione può partire") : undefined}
                    onClick={() => {
                      // Un frame nuovo rende la clip vecchia sbagliata: la clip
                      // resta in libreria, ma la scena la perde. Sessanta
                      // centesimi buttati senza saperlo è il caso reale
                      // successo sulla scena 15.
                      if (s.video_url && !confirm(t("Questa scena ha già la clip (0,60 €): con un frame nuovo va rifatta. La clip resta in libreria. Continuo?"))) return;
                      genera(s, "immagine");
                    }}>
                    ↻ {t("Rigenera frame")} · {eur(stimaImmagine)}
                  </button>
                )}
                <button className="sb-btn sb-btn-go" type="button"
                  disabled={!s.start_image_url || !maniDette(s) || busy[`${s.id}-video`] || s.status === "generating" || (budget != null && Number(budget.residuo) <= 0)}
                  title={!s.start_image_url
                    ? t("Serve prima l'immagine iniziale")
                    : !maniDette(s) ? t("Scegli cosa fanno le mani: senza, il modello ci mette qualcosa da solo")
                    : budget != null && Number(budget.residuo) <= 0 ? t("Budget della settimana finito: nessuna generazione può partire") : ""}
                  onClick={() => genera(s, "video")}>
                  {s.video_url ? `↻ ${t("Rigenera clip")}` : `▶ ${t("Genera clip")}`} · {eur(stimaVideo)}
                </button>
                <button className="sb-btn" type="button" disabled={busy[`${s.id}-voce`] || !(s.speech ?? "").trim()}
                  title={!(s.speech ?? "").trim() ? t("Scrivi prima lo speech") : t("Ascolta la battuta con la tua voce prima di pagare la clip: costa una frazione, e se il testo non cambia è gratis")}
                  onClick={() => genera(s, "voce")}>
                  {s.audio_url ? `↻ ${t("Rifai il parlato")}` : `♪ ${t("Senti come suona")}`}
                </button>
                {/* La scena arrivata da una variante nella banda del ritocco.
                    L'avviso sta scritto e non nascosto in un hover, perché è
                    l'unico modo di accorgersene prima del montaggio: la clip
                    sembra pronta e dice un'altra frase. */}
                {s.status === "ritocco" && (
                  <p className="sb-err sb-ritocco">
                    {t("Questa clip è stata girata sulla battuta di prima: il visivo va bene, l'audio no. Ridoppiala col lip-sync qui sotto — dieci centesimi invece di sessanta, e il frame non si tocca.")}
                  </p>
                )}
                {/* La clip c'è ma la voce è quella inventata dal modello:
                    Kling la ridoppia — labbra sull'audio nuovo, voce
                    sostituita. Con la voce KIE del progetto, o sincronizzando
                    sulla traccia della scena. */}
                {s.video_url && (
                  <button className="sb-btn" type="button"
                    disabled={busy[`${s.id}-lipsync`] || s.status === "generating" || jobAttivi.some((j) => j.scene_id === s.id && j.kind === "video")}
                    title={s.audio_url
                      ? t("Ridoppia la clip sulla voce di questa scena: labbra rifatte sull'audio, voce sostituita")
                      : t("Ridoppia la clip: ElevenLabs legge la battuta con la voce della scena e le labbra si rifanno su quella")}
                    onClick={() => genera(s, "lipsync")}>
                    💋 {t("Adatta lip-sync")} · {eur(modelli.find((m) => m.model_id === MODELLO_LIPSYNC)?.stima ?? 0.1)}
                  </button>
                )}
                {/* Il perché di un bottone spento, scritto invece che nascosto
                    nell'hover: è la riga che rende la card usabile al primo
                    giro, senza esperienza. */}
                {s.start_image_url && !maniDette(s) && (
                  <span className="sb-scene-guida">
                    ← {t("scegli le Mani qui sopra: è l'unica cosa che manca alla clip")}
                  </span>
                )}
                {!s.start_image_url && !s.video_url && (
                  <span className="sb-scene-guida">
                    {t("La clip parte dall'immagine: genera prima lo start frame (o prendilo dalla libreria), poi il bottone si accende.")}
                  </span>
                )}
                {/* Il muro del budget, detto PRIMA di premere e vicino al
                    bottone: il badge in Direzione non si vede da qui, e un
                    bottone spento senza motivo è un bottone rotto. */}
                {budget != null && Number(budget.residuo) <= 0 && (
                  <span className="sb-scene-guida">
                    {t("Il budget AI della settimana è finito: alzalo in Motori e budget, poi i bottoni si riaccendono.")}
                  </span>
                )}
              </div>

              {/* I B-ROLL di questa battuta: clip separate, mute, collegate da
                  una linea perché appartengono a lei. Non seguono la sua clip
                  — in montaggio vanno sopra il parlato, in mezzo schermo, o
                  non vanno affatto: è una decisione dell'editing, non della
                  generazione. */}
              {scene.filter((b) => b.parent_scene_id === s.id).map((b) => (
                <div className="sb-broll" key={b.id}>
                  <span className="sb-broll-eti">B-ROLL</span>
                  <div className="sb-broll-corpo">
                    {/* Un inserto è una clip che si paga come le altre, quindi
                        si dirige come le altre: il frame con le sue azioni, la
                        regia con l'idea creativa, i riferimenti, il dove e il
                        chi. Prima era una riga con un bottone — e su una riga
                        non si decide niente: le uniche scelte possibili erano
                        «genera» e «butta». */}
                    <div className="sb-broll-top">
                      <div className="sb-broll-visual">
                        <div className={`sb-frame ${formato === "9:16" ? "tall" : formato === "1:1" ? "square" : ""} ${(busy[`${b.id}-immagine`] || busy[`${b.id}-video`] || jobAttivi.some((jb) => jb.scene_id === b.id)) ? "sb-frame-lavora" : ""}`}>
                          {b.video_url ? (
                            <video src={b.video_url} controls playsInline />
                          ) : b.start_image_url ? (
                            <img src={b.start_image_url} alt={t("Inserto")} />
                          ) : (
                            <button className="sb-frame-gen" type="button" disabled={busy[`${b.id}-immagine`]}
                              onClick={() => genera(b, "immagine")}>
                              {busy[`${b.id}-immagine`] ? "…" : <>{t("Genera")}<br />start frame<br /><em>{eur(stimaImmagine)}</em></>}
                            </button>
                          )}
                        </div>
                        <button className="sb-frame-lib" type="button" onClick={() => setPicker(b.id)}
                          title={t("Scegli il frame dalla libreria, o parti da un'immagine come riferimento")}>
                          🖼 {b.start_image_url ? t("Cambia dalla libreria") : t("Dalla libreria")}
                        </button>
                        {(b.start_image_url || b.video_url) && (
                          <button className="sb-frame-lib" type="button" onClick={() => void svuotaVisual(b)}
                            title={t("Torna alla scena vuota: frame e clip restano in libreria")}>
                            🧹 {t("Svuota la scena")}
                          </button>
                        )}
                        {b.start_image_url && (
                          <select className="sb-frame-lib sb-frame-pul" value="" disabled={busy[`pul-${b.id}`]}
                            title={t("Ritocca questo frame: il risultato resta in libreria come versione, non sovrascrive")}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (!v) return;
                              const nomi: Record<string, string> = {
                                sottotitoli: "Senza sottotitoli", angolo: "Senza figura nell'angolo",
                                personaggio: "Senza personaggio", greenscreen: "Su greenscreen",
                              };
                              void pulisciFrame(b, v, nomi[v] ?? v);
                              e.currentTarget.value = "";
                            }}>
                            <option value="">{busy[`pul-${b.id}`] ? "…" : `✨ ${t("Ritocca")} · ${eur(stimaImmagine)}`}</option>
                            <option value="sottotitoli">🚫 Togli i sottotitoli</option>
                            <option value="angolo">🧹 Togli figura nell&apos;angolo</option>
                            <option value="personaggio">🧍 Togli il personaggio</option>
                            <option value="greenscreen">🟩 Metti su greenscreen</option>
                          </select>
                        )}
                      </div>

                      <div className="sb-broll-testo">
                        <span className="sb-lab-riga">
                          {t("Cosa si vede")} <em className="sb-lab-tec">regia</em>
                          {/* L'idea creativa vale anche qui: un inserto è una
                              scena, e correggerla a parole costa millesimi
                              contro i sessanta centesimi di una clip. */}
                          {(b.prompt ?? "").trim() && (
                            <RegiaIdea progettoId={progettoId} scenaId={b.id} scena={b.idx} regia={b.prompt ?? ""} />
                          )}
                        </span>
                        {/* Questo testo È la regia dell'inserto: la rotta tiene
                            allineate `prompt` e `direttive`, perché un b-roll
                            non ha un secondo campo dove dire le stesse cose. */}
                        <textarea
                          className="sb-broll-txt" rows={3} value={b.prompt ?? b.direttive ?? ""}
                          placeholder={t("Cosa si vede: «la confezione in mano, macro, luce da finestra»")}
                          onChange={(e) => { inScrittura.current[`${b.id}:prompt`] = true; patchScena(b.id, { prompt: e.target.value }); }}
                          onBlur={(e) => salva(b.id, "prompt", e.target.value)} />
                        <span className="sb-refs">
                          <span className="sb-refs-eti" title={t("Il pack, il logo, la grafica: l'elemento che il modello non può inventare va allegato, non descritto. In un inserto è quasi sempre la cosa da mostrare.")}>
                            {t("Riferimenti scena")}
                          </span>
                          {(b.ref_urls ?? []).map((u) => (
                            <span className="sb-ref" key={u}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={u} alt="" />
                              <button type="button" title={t("Togli questo riferimento")}
                                onClick={() => salvaRefs(b, (b.ref_urls ?? []).filter((x) => x !== u))}>✕</button>
                            </span>
                          ))}
                          {(b.ref_urls ?? []).length < 4 && (
                            <label className="sb-ref-add" title={t("Carica un'immagine")}>
                              {busy[`ref-${b.id}`] ? "…" : "＋"}
                              <input type="file" accept="image/*" hidden
                                onChange={(e) => { const f = e.target.files?.[0]; if (f) void caricaRef(b, f); e.currentTarget.value = ""; }} />
                            </label>
                          )}
                          {(b.ref_urls ?? []).length < 4 && (
                            <button className={`sb-ref-add sb-ref-prod-btn ${prodottoAperto === b.id ? "on" : ""}`} type="button"
                              title={t("Allega una foto vera del prodotto (da Bibbia → Prodotto)")}
                              onClick={() => void apriFotoProdotto(b.id)}>🧴</button>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Le scelte che cambiano l'inserto, tutte sulla stessa
                        riga: quanto dura, cosa fanno le mani, chi si vede
                        (di norma nessuno), dove, con che assetto. */}
                    <div className="sb-broll-riga">
                      <span className="sb-broll-dur">
                        {b.duration_s}s · {t("muta")}
                        {b.video_url ? <b> · ✓ {t("pronta")}</b> : null}
                      </span>
                      <select className="sb-broll-sel" value={b.shot ?? "libere"}
                        title={t("Se l'inserto mostra il prodotto, le sue foto vere entrano come riferimenti; con le mani libere il modello non mette niente in mano")}
                        onChange={(e) => {
                          void salvaScelta(b.id, { shot: e.target.value });
                        }}>
                        <option value="libere">🖐 {t("mani libere")}</option>
                        <option value="prodotto">📦 {t("mostra il prodotto")}</option>
                      </select>
                      {/* Il volto in un inserto è un'ECCEZIONE, quindi si
                          chiede: un b-roll esiste per mostrare la cosa, e di
                          suo non porta nessuno. Ma «le mani di Marco che
                          aprono la scatola» è un inserto legittimo, e senza
                          questo controllo non c'era modo di chiederlo. */}
                      <select className="sb-broll-sel" value={b.avatar_id ?? ""}
                        title={t("Chi si vede nell'inserto. Vuoto = nessuno in campo")}
                        onChange={(e) => {
                          const v = e.target.value ? Number(e.target.value) : null;
                          void salvaScelta(b.id, { avatar_id: v });
                        }}>
                        <option value="">👤 {t("nessuno in campo")}</option>
                        {avatars.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                      <select className="sb-broll-sel" value={b.luogo_id ?? ""}
                        title={t("Il posto: le sue immagini entrano nella generazione")}
                        onChange={(e) => {
                          const v = e.target.value ? Number(e.target.value) : null;
                          void salvaScelta(b.id, { luogo_id: v });
                        }}>
                        <option value="">📍 {t("nessun luogo")}</option>
                        {luoghi.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                      <select className="sb-broll-sel" value={b.ambiente_id ?? ""}
                        title={t("Vestiti, luogo, luce e inquadratura. Vuoto = come la serie")}
                        onChange={(e) => {
                          const v = e.target.value ? Number(e.target.value) : null;
                          void salvaScelta(b.id, { ambiente_id: v });
                        }}>
                        <option value="">👕 {t("come la serie")}</option>
                        {ambienti.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                      {!b.start_image_url ? (
                        <button className="sb-btn" type="button"
                          disabled={busy[`${b.id}-immagine`] || b.status === "generating"}
                          onClick={() => genera(b, "immagine")}>
                          🖼 {t("Genera il frame")} · {eur(stimaImmagine)}
                        </button>
                      ) : (
                        <>
                          <button className="sb-btn" type="button"
                            disabled={busy[`${b.id}-immagine`] || b.status === "generating"}
                            onClick={() => genera(b, "immagine")}>
                            ↻ {t("Rigenera frame")} · {eur(stimaImmagine)}
                          </button>
                          <button className="sb-btn sb-btn-go" type="button"
                            disabled={busy[`${b.id}-video`] || b.status === "generating"}
                            onClick={() => genera(b, "video")}>
                            {b.video_url ? `↻ ${t("Rigenera clip")}` : `▶ ${t("Genera la clip")}`} · {eur(stimaVideo)}
                          </button>
                        </>
                      )}
                      <button className="pgd-link sb-broll-via" type="button" onClick={() => azioneScena(b.id, "elimina")}>
                        {t("togli")}
                      </button>
                    </div>
                    {/* L'errore dell'inserto si legge sull'inserto. Finiva solo
                        nella riga di stato in cima alla pagina, che con una
                        card lunga non si vede nemmeno: da qui sembrava che il
                        bottone non facesse niente. */}
                    {b.error && <div className="sb-broll-err">{t("Errore:")} {b.error}</div>}
                  </div>
                </div>
              ))}

              {/* Aggiungere UN inserto, su questa battuta.
                  La rotta lo sapeva già fare — l'azione «aggiungi» esiste da
                  quando esistono i figli — ma non la chiamava nessuno: l'unica
                  strada erano le proposte in blocco dalla Direzione, che è il
                  gesto giusto per un'ad intera e quello sbagliato quando ti
                  serve un inserto SU QUESTA riga.
                  Nessuna finestra: un inserto è una frase, e si scrive dove
                  andrà a stare. Invio conferma, Esc annulla. */}
              {inserto === s.id ? (
                <div className="sb-broll sb-broll-nuovo">
                  <span className="sb-broll-eti">B-ROLL</span>
                  <input autoFocus className="sb-broll-txt" placeholder={t("Cosa si vede: «la confezione in mano, macro»")}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") { setInserto(null); return; }
                      if (e.key !== "Enter") return;
                      const testo = (e.target as HTMLInputElement).value.trim();
                      if (!testo) { setInserto(null); return; }
                      setInserto(null);
                      void post("/api/studio/broll", {
                        azione: "aggiungi", progetto_id: progettoId, scena_id: s.id, testo,
                      }).then((j) => {
                        if (j.ok) { router.refresh(); if (j.libreria) setMsg(String(j.libreria)); }
                        else setMsg(`${t("Inserto non aggiunto")}: ${j.error ?? "?"}`);
                      });
                    }}
                    onBlur={() => setInserto(null)} />
                </div>
              ) : (
                <button className="sb-broll-add" type="button" onClick={() => setInserto(s.id)}>
                  ＋ {t("inserto su questa battuta")}
                </button>
              )}
            </div>
          ))}
          <button className="sb-add" onClick={aggiungiScena} type="button">＋ {t("Aggiungi scena")}</button>
          {/* L'export per il team: il copione com'è DAVVERO — copy accanto
              alla sua regia, scena per scena — in un .txt che si gira in
              review senza dare accesso allo Studio. */}
          <div className="sb-export">
            <button className="tk-btn" type="button" onClick={scaricaCopione}
              title={t("Scarica copy e regia di ogni scena in un file di testo, pronto da girare al team per la review")}>
              ⬇ {t("Scarica il copione (copy + regia)")}
            </button>
            <span className="tk-muted">{t("un .txt con tutto il copione com'è adesso: per la review del team, fuori dallo Studio")}</span>
          </div>
          {generando && <p className="sb-note">{t("Generazioni in corso: la pagina si aggiorna da sola ogni pochi secondi.")}</p>}
        </div>
      )}

      {tab === "riferimento" && frames.length > 0 && (
        // La creative intera, rifatta in uno stile di animazione: scegli lo
        // stile e ogni frame marcato viene ricreato lì — stesso beat, stessa
        // composizione, il nostro avatar e il nostro prodotto. I risultati
        // arrivano nel tab Immagini, da lì si animano.
        <div className="sb-next" style={{ marginBottom: 10 }}>
          <span className="sb-next-eti">Rifai la creative</span>
          <span className="sb-next-txt">
            Ricrea i <b>{frames.length} frame marcati</b> in uno stile di animazione, uno per uno,
            tenendo l&apos;inquadratura di ognuno.
          </span>
          <input className="sb-batch-nota" value={notaBatch} onChange={(e) => setNotaBatch(e.target.value)}
            placeholder="Indicazioni per tutti i frame (es. togli il personaggino in basso a sinistra e i sottotitoli)"
            title="Comando applicato a OGNI ricreazione, oltre allo stile" />
          <select className="sb-voice" value={stileBatch} onChange={(e) => setStileBatch(e.target.value)}>
            {STILI_AD.map((st) => <option key={st.id} value={st.id}>{st.icon} {st.nome}</option>)}
          </select>
          <select className="sb-voice" value={prodottoBatch ? "si" : "no"} onChange={(e) => setProdottoBatch(e.target.value === "si")}
            title="Acceso: il tuo prodotto entra in ogni ricreazione. Spento: nessun prodotto in nessun frame.">
            <option value="si">🧴 col prodotto</option>
            <option value="no">senza prodotto</option>
          </select>
          <button className="sb-next-btn" type="button" disabled={busy.batch}
            onClick={rifaiTutti}>
            {busy.batch ? "Avvio…" : `✨ Rifai tutti · ${eur(frames.length * stimaImmagine)}`}
          </button>
        </div>
      )}
      {tab === "riferimento" && (
        <StudioSet
          progettoId={progettoId}
          setUrl={setUrl}
          setNota={setNota}
          frames={assets.filter((a) => a.kind === "image" || a.kind === "frame").map((a) => ({ id: a.id, url: a.url }))}
          onAggiorna={refresh}
        />
      )}
      {tab === "riferimento" && (
        <StudioReference
          progettoId={progettoId}
          videoUrl={videoRiferimento}
          transcript={transcript}
          traduzione={traduzione}
          parole={parole}
          frames={frames}
          derivati={assets}
          scene={scene.map((s) => ({
            id: s.id, idx: s.idx, beat: s.beat, speech: s.speech,
            start_image_url: s.start_image_url, video_url: s.video_url, duration_s: s.duration_s,
          }))}
          onAggiorna={refresh}
          avatars={avatars}
          stileProgetto={stileId}
          stimaImmagine={stimaImmagine}
          stimaVideo={stimaVideo}
          onGenerazione={avviaPolling}
        />
      )}

      {tab === "lavagna" && (
        <StudioLavagna
          progettoId={progettoId} flow={flow} angolo={angolo}
          scene={scene as never[]} angoliBibbia={angoliBibbia}
          haRiferimento={!!(transcript ?? "").trim()}
        />
      )}

      {picker != null && (
        <SceneFramePicker
          progettoId={progettoId}
          stileProgetto={stileId}
          stimaImmagine={stimaImmagine}
          onUsa={(url) => void frameDallaLibreria(picker, url)}
          onUsaClip={(url) => void clipDallaLibreria(picker, url)}
          onRifai={(id, stile, prodotto) => void rifaiDallaLibreria(id, stile, prodotto)}
          onChiudi={() => setPicker(null)}
        />
      )}

      {/* Il picker visivo del volto: le facce, non i nomi. */}
      {voltoPicker != null && (() => {
        const s = scene.find((x) => x.id === voltoPicker);
        if (!s) return null;
        const scegli = (v: number | null) => {
          void salvaScelta(s.id, { avatar_id: v });
          setVoltoPicker(null);
        };
        const progAv = avatars.find((a) => a.id === avatarId);
        return (
          <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setVoltoPicker(null); }}>
            <div className="an-dlg vp-dlg">
              <div className="an-head">
                <b>👤 {t("Chi sta in scena")} {s.idx}</b>
                <span className="tk-muted">{t("il volto lo mettono le sue foto di riferimento")}</span>
                <button className="an-x" type="button" onClick={() => setVoltoPicker(null)} aria-label={t("Chiudi")}>✕</button>
              </div>
              <div className="vp-grid">
                <button type="button" className={`vp-item ${s.avatar_id == null ? "sel" : ""}`} onClick={() => scegli(null)}>
                  {progAv?.foto
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={progAv.foto} alt="" loading="lazy" />
                    : <span className="vp-vuoto">👤</span>}
                  <b>{t("avatar del progetto")}</b>
                  <em>{progAv?.name ?? t("nessuno")}</em>
                </button>
                {avatars.map((a) => (
                  <button key={a.id} type="button" disabled={!a.conFoto}
                    className={`vp-item ${s.avatar_id === a.id ? "sel" : ""}`}
                    onClick={() => scegli(a.id)}>
                    {a.foto
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={a.foto} alt="" loading="lazy" />
                      : <span className="vp-vuoto">👤</span>}
                    <b>{a.name}</b>
                    <em>{a.conFoto ? "" : t("senza foto")}</em>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Come si gira la serie: vestiti, luogo, luce e inquadratura salvati
          insieme. Aperto dalla barra vale per tutto il progetto, aperto da una
          scena vale solo per quella. */}
      {ambientePopup !== null && (
        <AmbienteStudio
          attivo={ambientePopup === "progetto" ? ambienteProgetto : (scene.find((x) => x.id === ambientePopup)?.ambiente_id ?? null)}
          conSet={!!setUrl}
          luoghi={luoghi}
          onScegli={(aid) => {
            if (ambientePopup === "progetto") {
              setAmbienteProgetto(aid);
              void post("/api/studio/progetto", { azione: "ambiente", id: progettoId, ambiente_id: aid });
            } else if (typeof ambientePopup === "number") {
              void salvaScelta(ambientePopup, { ambiente_id: aid });
            }
          }}
          onChiudi={() => { setAmbientePopup(null); void caricaLuoghi(); }}
        />
      )}

      {/* Il popup dei luoghi: creare, provare, scegliere il riferimento, e
          assegnare il luogo alla scena da cui è stato aperto. */}
      {luogoPopup != null && (
        <LuogoStudio
          stileId={stileId} formato={formato} progettoId={progettoId}
          avatars={avatars.map((a) => ({ id: a.id, name: a.name }))}
          luogoAttivo={scene.find((x) => x.id === luogoPopup)?.luogo_id ?? null}
          stimaImmagine={stimaImmagine}
          onAssegna={(lid) => {
            void salvaScelta(luogoPopup, { luogo_id: lid });
            setLuogoPopup(null);
            void caricaLuoghi();
          }}
          onChiudi={() => { setLuogoPopup(null); void caricaLuoghi(); }}
        />
      )}

      {composer != null && (() => {
        const s = scene.find((x) => x.id === composer);
        if (!s) return null;
        return (
          <SceneComposer
            layout={s.layout ?? null}
            avatars={avatars}
            refs={s.ref_urls ?? []}
            formato={formato}
            nomi={Object.fromEntries(avatars.map((a) => [a.id, a.name]))}
            onSalva={(lay, regia) => void salvaComposizione(s.id, lay, regia)}
            onChiudi={() => setComposer(null)}
          />
        );
      })()}

      {/* La tab del presentatore: la rifinitura finale, con la sua partitura. */}
      {tab === "presentatore" && (
        <StudioPresentatore
          progettoId={progettoId}
          avatars={avatars}
          avatarId={avatarId}
          stileId={stileId}
          scene={scene.map((s) => ({ id: s.id, idx: s.idx, speech: s.speech, duration_s: s.duration_s, mood: s.mood ?? null }))}
          assets={assets}
          stimaImmagine={stimaImmagine}
          stimaVideo={stimaVideo}
          onGenerazione={avviaPolling}
        />
      )}

      {tab === "finale" && (
        <StudioFinale nome={nomeProgetto} formato={formato} scene={scene} assets={assets}
          progettoId={progettoId} stimaImmagine={stimaImmagine} stimaVideo={stimaVideo}
          voceUnica={voceUnica} spesa={spesa} />
      )}

      {(tab === "immagini" || tab === "video") && (
        <div className="sb-lib">
          {/* Il posto dove il risultato arriverà: una card in caricamento per
              ogni job in coda, con la scena e l'avanzamento del provider. */}
          {jobAttivi
            .filter((jb) => (tab === "video" ? jb.kind === "video" : jb.kind !== "video"))
            .map((jb) => {
              const sc = scene.find((s) => s.id === jb.scene_id);
              return (
                <figure key={`job-${jb.id}`} className={`sb-lib-item sb-lib-load ${formato === "9:16" ? "tall" : ""}`} aria-busy="true">
                  <div className="sb-lib-shimmer">
                    <span className="sb-lib-load-ic">{jb.kind === "video" ? "▶" : "🖼"}</span>
                  </div>
                  <figcaption>
                    <span className="sb-lib-op">in generazione</span>
                    {sc ? `Scena ${sc.idx}` : jb.kind === "video" ? "Clip" : "Immagine"}
                    {jb.progress > 0 && ` · ${Math.round(jb.progress)}%`}
                  </figcaption>
                </figure>
              );
            })}
          {(tab === "immagini" ? immagini : video).length === 0
            && jobAttivi.filter((jb) => (tab === "video" ? jb.kind === "video" : jb.kind !== "video")).length === 0 && (
            <p className="tk-muted">Ancora niente qui: ogni generazione finita entra in libreria con il prompt che l&apos;ha prodotta.</p>
          )}
          {(tab === "immagini" ? immagini : video).map((a) => (
            <figure key={a.id} className="sb-lib-item">
              <button className="rf-del" type="button" title="Elimina" disabled={busy[`as-${a.id}`]}
                onClick={() => azioneAsset(a, "elimina")}>🗑</button>
              {a.kind === "video"
                ? <video src={a.url} controls playsInline />
                : <img src={a.url} alt={a.prompt ?? ""} loading="lazy"
                    className="sb-lib-open" title="Apri: versioni, pulizie, anima"
                    onClick={() => setAperto(a.id)} />}
              <figcaption title={a.prompt ?? ""}>
                {a.op && <span className="sb-lib-op">{a.op}</span>}
                {(a.prompt ?? "—").slice(0, 80)}
              </figcaption>
              <div className="sb-lib-acts">
                {a.kind !== "video" && (
                  <select defaultValue="" onChange={async (e) => {
                    const sid = Number(e.target.value);
                    if (!sid) return;
                    await post("/api/studio/scene", { azione: "salva", scena_id: sid, start_image_url: a.url });
                    router.refresh();
                  }}>
                    <option value="" disabled>→ usa in scena…</option>
                    {scene.map((s) => <option key={s.id} value={s.id}>Scena {s.idx}</option>)}
                  </select>
                )}
                {a.kind !== "video" && (
                  <>
                    <button className="tk-btn" type="button" disabled={busy[`as-${a.id}`]}
                      title="Trasforma questa immagine in una clip" onClick={() => azioneAsset(a, "anima")}>
                      ▶ Anima · {eur(stimaVideo)}
                    </button>
                    <button className="tk-btn" type="button" disabled={busy[`as-${a.id}`]}
                      title="Rigenera la stessa inquadratura con l'avatar del progetto" onClick={() => azioneAsset(a, "rifai")}>
                      ✨ Rifai · {eur(stimaImmagine)}
                    </button>
                  </>
                )}
                <a className="sb-lib-dl" href={a.url} target="_blank" rel="noreferrer" download>Scarica</a>
              </div>
            </figure>
          ))}
        </div>
      )}

      {aperto != null && (() => {
        const a = assets.find((x) => x.id === aperto);
        if (!a) return null;
        // Cliccando una versione si apre comunque la famiglia intera, con
        // quella già in vista: è l'unico modo per confrontarla con le sorelle.
        const radice = (a.parent_id ? assets.find((x) => x.id === a.parent_id) : null) ?? a;
        return (
          <AssetDialog
            asset={radice} figli={assets.filter((x) => x.parent_id === radice.id)}
            vistaIniziale={a.id}
            scene={scene.map((s) => ({ id: s.id, idx: s.idx, beat: s.beat }))}
            avatars={avatars} stileProgetto={stileId} progettoId={progettoId}
            stimaImmagine={stimaImmagine} stimaVideo={stimaVideo}
            onChiudi={() => setAperto(null)}
            onCambiato={(conGenerazione) => { if (conGenerazione) avviaPolling(); router.refresh(); }}
          />
        );
      })()}
    </div>
  );
}
