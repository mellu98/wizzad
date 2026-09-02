import "server-only";

// Portare un'ad da una lingua all'altra alla qualità massima possibile.
//
// La qualità massima NON è rigenerare: è tenere le clip — la recitazione, i
// gesti, il ritmo, tutto ciò che è già stato pagato e che magari è nato in una
// lingua dove i modelli rendono meglio — e rifare soltanto voce e labbra.
// È la pipeline del cinema: la performance resta, il doppiaggio la traduce.
//
// Tre regole ferme:
//
//   1. **la traduzione è transcreazione, non parola per parola.** L'argomento
//      di ogni battuta resta quello (è il flow che vende), il registro è
//      quello della lingua target, e il budget di parole è quello della clip:
//      una battuta doppiata più lunga della clip è un'ad che si tradisce.
//   2. **il mercato NON cambia con la lingua.** Tradurre in italiano un'ad
//      per il mercato italiano girata in inglese non deve toccare valuta,
//      prezzi e riferimenti: erano già giusti. La lingua è COME si parla,
//      il mercato è A CHI si vende.
//   3. **un passo di testo non si porta via il lavoro.** Il progetto tradotto
//      nasce comunque: le scene con la clip arrivano in stato `ritocco`
//      (materiale c'è, la voce dice la lingua di prima — stessa semantica
//      della variante), e il ridoppio parte solo se una strada per l'audio
//      esiste davvero. Se manca, lo si dichiara invece di accodare fallimenti.
//
// Il ridoppio costa ~0,10 € a clip contro i ~0,90 € di una clip nuova: su
// un'ad da 12 scene, tradurre costa un decimo di rigenerare.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { LINGUE, lingua, nomeLingua, istruzioneLingua } from "@/lib/lingue";
import { parolePerDurata } from "@/lib/studio/prompting";

type ScenaSorgente = {
  id: number; idx: number; beat: string | null; section: string | null;
  speech: string | null; prompt: string | null; duration_s: number;
  shot: string | null; mood: string | null; audio_mode: string | null;
  voice_id: string | null; start_image_url: string | null; video_url: string | null;
};

export type EsitoTraduzione =
  | {
      ok: true; id: number; nome: string; scene: number;
      /** clip riusate: arrivano in `ritocco` e si ridoppiano (~0,10 € l'una) */
      ridoppi: number;
      /** scene senza clip sorgente: si girano nella lingua nuova */
      da_girare: number;
      /** i ridoppi sono già in coda? Solo se una strada per l'audio esiste */
      accodati: boolean;
      avviso: string | null;
    }
  | { ok: false; error: string };

/** Il JSON che chiediamo al modello: una battuta tradotta per scena. */
type RigaTradotta = { idx: number; speech: string };

export async function traduciProgetto(opts: {
  progettoId: number;
  linguaTarget: string;
}): Promise<EsitoTraduzione> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const target = String(opts.linguaTarget ?? "").trim();
  if (!LINGUE.some((l) => l.id === target)) {
    return { ok: false, error: `Lingua «${target}» fuori catalogo: le valide sono ${LINGUE.map((l) => l.id).join(", ")}.` };
  }

  const pr = await supabase.from("studio_projects")
    .select("id, name, angle, brief, aspect_ratio, avatar_id, host_avatar_id, style, folder_id, lingua, mercato, image_model_id, video_model_id, voice_id, voce_preset, kie_voice_id, montaggio")
    .eq("id", opts.progettoId).eq("brand", BRAND).maybeSingle();
  const prog = pr.data as (Record<string, unknown> & { lingua: string | null; mercato: string | null; name: string; montaggio: unknown }) | null;
  if (!prog) return { ok: false, error: "Progetto inesistente" };

  const linguaOrigine = String(prog.lingua ?? "it");
  if (linguaOrigine === target) {
    return { ok: false, error: `L'ad è già in ${nomeLingua(target)}: non c'è niente da tradurre.` };
  }

  const sc = await supabase.from("studio_scenes")
    .select("id, idx, beat, section, speech, prompt, duration_s, shot, mood, audio_mode, voice_id, start_image_url, video_url")
    .eq("project_id", opts.progettoId).eq("brand", BRAND).order("idx");
  const scene = ((sc.data as ScenaSorgente[]) ?? []).filter((s) => (s.speech ?? "").trim());
  if (scene.length === 0) return { ok: false, error: "Nessuna scena con una battuta: prima il copione, poi la traduzione." };

  // ── La transcreazione ────────────────────────────────────────────────────
  // Una chiamata sola con tutto il copione: le battute si traducono INSIEME —
  // sono un discorso solo, e tradurle una per una perde i richiami interni
  // (il «pelato» della scena 2 deve chiamarsi come quello della scena 7).
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) {
    return { ok: false, error: "Serve la chiave Claude (Integrazioni → Claude AI): la traduzione è transcreazione, non un dizionario." };
  }
  const mercato = String(prog.mercato ?? linguaOrigine);
  const righeCopione = scene.map((s) => {
    const b = parolePerDurata(s.duration_s || 8, target);
    return `#${s.idx} [max ${b.max} parole — clip da ${s.duration_s}s] ${s.speech!.trim()}`;
  }).join("\n");

  const risposta = await chiamaClaude<{
    content?: { type: string; text?: string }[];
    error?: { message?: string };
  }>({
    fonte: "studio-traduci", uscita: { pubblico: target },
    apiKey: secrets.api_key,
    brand: BRAND,
    ref: `progetto:${opts.progettoId}`,
    body: {
      model: config.model || "claude-sonnet-5",
      max_tokens: 4000,
      system: [
        `Sei il direttore del doppiaggio: porti il copione di un'ad da ${nomeLingua(linguaOrigine)} a ${nomeLingua(target)}.`,
        "TRANSCREAZIONE, non traduzione letterale: l'argomento di ogni battuta resta identico (è la vendita), le parole diventano quelle che un madrelingua userebbe davvero. Niente calchi.",
        istruzioneLingua(target),
        `IL MERCATO RESTA ${nomeLingua(mercato).toUpperCase()}: valuta, prezzi, nomi propri e riferimenti culturali NON si toccano — erano già giusti per chi compra.`,
        "IL BUDGET DI PAROLE È UN VINCOLO TECNICO: la clip esiste già e dura quanto dura. Ogni battuta indica il suo massimo; sforare significa un doppiaggio che non entra nella clip.",
        "Il tono del copione (deadpan, ironico, solenne — quello che è) si conserva: è la performance già girata, e il doppiaggio deve starle addosso.",
        "Rispondi SOLO con un array JSON: [{\"idx\": numero, \"speech\": \"battuta tradotta\"}] — una riga per battuta, stessi idx, nessun testo fuori dal JSON.",
      ].join("\n"),
      messages: [{ role: "user", content: righeCopione }],
    },
  });
  if (risposta.error?.message) return { ok: false, error: `Claude: ${risposta.error.message}` };
  const testo = (risposta.content ?? []).map((c) => c.text ?? "").join("");
  let righe: RigaTradotta[] = [];
  try {
    const m = testo.match(/\[[\s\S]*\]/);
    righe = JSON.parse(m ? m[0] : testo) as RigaTradotta[];
  } catch {
    return { ok: false, error: `La traduzione non è tornata come JSON: ${testo.slice(0, 160)}` };
  }
  const perIdx = new Map(righe.map((r) => [Number(r.idx), String(r.speech ?? "").trim()]));
  const mancanti = scene.filter((s) => !perIdx.get(s.idx));
  if (mancanti.length > 0) {
    return { ok: false, error: `La traduzione ha saltato ${mancanti.length} battute (idx ${mancanti.map((s) => s.idx).join(", ")}): niente progetto a metà.` };
  }

  // ── Il progetto tradotto ─────────────────────────────────────────────────
  const { data: nuovo, error: eIns } = await supabase.from("studio_projects").insert({
    brand: BRAND,
    name: `${String(prog.name)} — ${nomeLingua(target)}`.slice(0, 160),
    angle: prog.angle ?? null, brief: prog.brief ?? null,
    aspect_ratio: prog.aspect_ratio ?? "9:16",
    avatar_id: prog.avatar_id ?? null, host_avatar_id: prog.host_avatar_id ?? null,
    style: prog.style ?? null, folder_id: prog.folder_id ?? null,
    lingua: target,
    // Il mercato viaggia con l'ad, non con la lingua.
    mercato,
    image_model_id: prog.image_model_id ?? null, video_model_id: prog.video_model_id ?? null,
    voice_id: prog.voice_id ?? null, voce_preset: prog.voce_preset ?? null,
    kie_voice_id: prog.kie_voice_id ?? null,
    status: "draft",
  }).select("id, name").single();
  if (eIns) return { ok: false, error: eIns.message };
  const pid = (nuovo as { id: number }).id;

  // Un batch, colonne uguali per tutte le righe: PostgREST costruisce un
  // INSERT unico con l'unione delle colonne, e una riga che non dichiara una
  // chiave prende NULL, non il default.
  const { data: nuoveScene, error: eSc } = await supabase.from("studio_scenes").insert(scene.map((s) => ({
    brand: BRAND, project_id: pid, idx: s.idx, beat: s.beat, section: s.section,
    speech: perIdx.get(s.idx)!,
    prompt: s.prompt, duration_s: s.duration_s,
    shot: s.shot ?? "libere", mood: s.mood, audio_mode: s.audio_mode ?? "auto",
    voice_id: s.voice_id,
    start_image_url: s.start_image_url,
    video_url: s.video_url,
    // La clip c'è ma pronuncia la lingua di prima: è ESATTAMENTE il ritocco
    // della variante — materiale buono, voce da rifare.
    status: s.video_url ? "ritocco" : "draft",
  }))).select("id, idx, video_url");
  if (eSc) return { ok: false, error: eSc.message };
  const create = (nuoveScene as { id: number; idx: number; video_url: string | null }[]) ?? [];

  // Il montaggio segue: stessi segmenti, scena_id rimappati per idx. Un
  // montaggio che punta alle scene dell'originale è un documento rotto.
  const mont = prog.montaggio as { segmenti?: { tipo?: string; scena_id?: number }[] } | null;
  if (mont && Array.isArray(mont.segmenti)) {
    const idPerIdx = new Map(create.map((n) => [n.idx, n.id]));
    const vecchioIdx = new Map(scene.map((s) => [s.id, s.idx]));
    const segmenti = mont.segmenti.map((seg) =>
      seg?.tipo === "scena" && seg.scena_id != null && vecchioIdx.has(seg.scena_id)
        ? { ...seg, scena_id: idPerIdx.get(vecchioIdx.get(seg.scena_id)!) }
        : seg
    ).filter((seg) => seg?.tipo !== "scena" || seg.scena_id != null);
    await supabase.from("studio_projects").update({ montaggio: { ...mont, segmenti } }).eq("id", pid).eq("brand", BRAND);
  }

  // ── L'audio: si accoda solo ciò che può davvero partire ──────────────────
  // Il ridoppio ha bisogno di una voce: quella KIE del progetto (modo testo)
  // o una traccia ElevenLabs. Se nessuna delle due esiste, le scene restano
  // in `ritocco` col motivo scritto: accodare adesso produrrebbe solo una
  // colonna di fallimenti identici.
  const eleven = await resolveCreds("elevenlabs");
  const stradaAudio = !!String(prog.kie_voice_id ?? "").trim() || !!eleven.secrets.api_key;
  const ridoppi = create.filter((s) => s.video_url);
  const daGirare = create.filter((s) => !s.video_url);
  if (stradaAudio && ridoppi.length > 0) {
    await supabase.from("studio_coda").insert(ridoppi.map((s, i) => ({
      brand: BRAND, project_id: pid, scene_id: s.id, tipo: "lipsync", ordine: i + 1, stato: "in_attesa",
    })));
  }
  if (daGirare.length > 0) {
    await supabase.from("studio_coda").insert(daGirare.map((s, i) => ({
      brand: BRAND, project_id: pid, scene_id: s.id, tipo: "video", ordine: ridoppi.length + i + 1, stato: "in_attesa",
    })));
  }

  return {
    ok: true, id: pid, nome: (nuovo as { name: string }).name,
    scene: create.length, ridoppi: ridoppi.length, da_girare: daGirare.length,
    accodati: stradaAudio && ridoppi.length > 0,
    avviso: stradaAudio
      ? null
      : `Le clip sono agganciate ma il ridoppio non può partire: serve una voce — la voce KIE del progetto (barra Motori) o ElevenLabs in Integrazioni. Sistemata quella, «Ridoppia le clip» chiude il lavoro a ~0,10 € l'una.`,
  };
}

/** La lingua di partenza dichiarata di un progetto: per l'interfaccia. */
export function linguaDi(prog: { lingua?: string | null }): string {
  return lingua(prog.lingua).id;
}
