import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, avviaVideo, avviaVideoParlante } from "@/lib/studio/jobs";
import { sintetizzaVoce, vocePiena } from "@/lib/studio/elevenlabs";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { descriviPersonaggio, etichettaRiferimenti } from "@/lib/studio/formati";
import { promptImmagine, promptVideo, parolePerDurata } from "@/lib/studio/prompting";
import { promptEmozione } from "@/lib/studio/emozioni";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Il presentatore — la figura autorità che ripete il copy per tutta l'ad.
//
// È il «personaggino» delle ads di riferimento, ma nostro: l'avatar scelto,
// nello stile scelto, su FONDO BIANCO uniforme, che dice il copione con
// lip-sync nativo. Le clip non toccano le scene: sono un livello da
// sovrapporre in montaggio, e per questo il fondo deve restare bianco puro.
//
// Tre passi, perché ogni clip costa: prima la BASE (un'immagine, centesimi),
// poi la PREVIEW di 5 secondi (una clip: si giudica volto, stile e resa),
// e solo dopo TUTTA l'ad — una clip per scena, ognuna col suo pezzo di copy.
// Il video parte sempre dall'immagine base: è ciò che tiene identici volto e
// inquadratura dalla prima all'ultima clip.

const SFONDO =
  "The background is a pure, seamless, uniform white studio backdrop (#FFFFFF), evenly lit, " +
  "with no shadows cast on the background, no props, no set, no horizon line. " +
  "The background must stay pure uniform white for the entire clip: it will be keyed out in editing.";

// Lo sfondo, nelle CLIP, non si descrive più: sta nella base. Qualunque cosa
// ci sia dietro (bianco, green, un ambiente), la regola è una — non cambia.
const SFONDO_CLIP =
  "The background stays EXACTLY as in the start frame — static and unchanged for the entire clip.";

const REGIA_PRESENTATORE =
  "The presenter stands waist-up, centered, facing the camera, speaking directly to the viewer " +
  "as a confident authority figure. Natural presenter gestures, calm and credible. Static camera, no camera movement. " +
  SFONDO_CLIP;

const SFONDO_GREEN =
  "The background is a pure, seamless, uniform chroma-key green backdrop (#00B140), evenly lit, " +
  "with no shadows cast on the background, no props, no set. " +
  "The background must stay pure uniform green for the entire shot: it will be keyed out in editing.";

/** Il prompt libero dello sfondo, trasformato in regia: profondità
 *  fotografica, fuoco morbido dietro il soggetto, luce coerente sul
 *  presentatore. È il montaggio del prompt a fare la regia, non l'aggettivo. */
const sfondoDaPrompt = (idea: string) =>
  `The environment behind the presenter: ${idea.slice(0, 500)}. ` +
  "Render the environment with photographic depth, softly out of focus behind the subject; " +
  "the lighting on the presenter matches the environment's light direction and temperature. " +
  "The environment stays static for the entire shot. No text anywhere in the frame.";

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    progetto_id?: number; azione?: string; avatar_id?: number; stile?: string;
    /** la partitura della presa lunga: un blocco per pezzo di copione, col
     *  suo tono (piatto | id emozione | vuoto = neutro) e l'energia dei gesti */
    partitura?: { testo?: string; tono?: string | null; energia?: string }[];
    /** lo sfondo della base: bianco (default), green, un'immagine ambiente
     *  caricata, oppure un prompt che diventa la regia dello sfondo */
    sfondo?: { tipo?: string; url?: string; prompt?: string };
    /** la voce ElevenLabs scelta a mano per QUESTA corsa: scavalca la catena
     *  avatar → progetto. La qualità in italiano la fa la voce, non il codice:
     *  qui si sceglie con le orecchie, dal provino. */
    voice_id?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  const azione = String(body.azione ?? "");
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects")
    .select("id, aspect_ratio, style, avatar_id, voice_id")
    .eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
  const prog = pr.data as { id: number; aspect_ratio: string; style: string | null; avatar_id: number | null; voice_id: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  // ── 0. L'ambiente generato: la tavola di sfondo, SENZA persone ───────────
  // Il flow per crearsi lo sfondo su misura: si descrive il posto, esce la
  // tavola vuota (composta per lasciare spazio al presentatore al centro),
  // se ne fanno quante servono e se ne sceglie una come sfondo della base.
  // Non serve l'avatar: qui il personaggio NON deve esserci.
  if (azione === "ambiente") {
    const idea = String(body.sfondo?.prompt ?? "").trim();
    if (!idea) return NextResponse.json({ ok: false, error: "Descrivi l'ambiente: com'è il posto, la luce, cosa c'è intorno" }, { status: 400 });
    const stileA = await stileEffettivo(body.stile ?? prog.style, BRAND);
    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stileA.immagine,
        scena:
          `Empty environment plate — NO people, no characters, no hands, no faces anywhere: ${idea.slice(0, 500)}. ` +
          "The composition leaves clean, uncluttered space in the center of the frame where a presenter will be placed later. " +
          "Photographic depth, coherent light. No text anywhere.",
        camera: null,
        riferimenti: null,
        personaggio: null,
        fisicita: stileA.fisicita,
      }),
      aspectRatio: prog.aspect_ratio,
      riferimenti: [],
      projectId: pid,
      stile: stileA.id,
      op: "presentatore_ambiente",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  const avatarId = Number(body.avatar_id ?? prog.avatar_id ?? 0) || null;
  if (!avatarId) return NextResponse.json({ ok: false, error: "Scegli un avatar: il presentatore è un personaggio, non una descrizione" }, { status: 400 });
  const av = await supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id, vestiario").eq("id", avatarId).eq("brand", (await brandAttivo())).maybeSingle();
  const avatar = av.data as { id: number; name: string; description: string | null; reference_urls: string[]; voice_id: string | null; vestiario: string | null } | null;
  if (!avatar) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
  const refs = avatar.reference_urls ?? [];
  if (refs.length === 0) return NextResponse.json({ ok: false, error: `${avatar.name} non ha foto di riferimento: senza, il volto cambia a ogni clip` }, { status: 400 });

  const stile = await stileEffettivo(body.stile ?? prog.style, BRAND);
  const personaggio = descriviPersonaggio(avatar.name, avatar.description ?? null, "foto", avatar.vestiario);

  // La voce del presentatore: quella scelta a mano per questa corsa, poi la
  // catena di coerenza (avatar → progetto). In italiano la differenza la fa
  // la voce nativa: per questo si può scavalcare la catena dopo il provino.
  const voceScelta = String(body.voice_id ?? "").trim() || avatar.voice_id || prog.voice_id;

  // La base più recente per questo progetto: l'immagine da cui partono tutte
  // le clip. Il rifiuto senza base non è pignoleria: è la regola image-to-video
  // che tiene la coerenza.
  const baseRes = await supabase.from("studio_assets")
    .select("id, url")
    .eq("brand", (await brandAttivo())).eq("project_id", pid).eq("op", "presentatore_base").eq("kind", "image")
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const base = baseRes.data as { id: number; url: string } | null;

  // ── 1. La base: il presentatore fermo, sullo sfondo scelto ────────────────
  // Lo sfondo si decide QUI e vive nella base: tutte le clip partono da
  // quell'immagine, quindi lo portano con sé senza doverlo ridire.
  if (azione === "base") {
    const sf = body.sfondo ?? {};
    const tipo = ["bianco", "green", "immagine", "prompt"].includes(String(sf.tipo)) ? String(sf.tipo) : "bianco";
    let sfondoTesto = SFONDO;
    const rifSfondo: string[] = [];
    if (tipo === "green") sfondoTesto = SFONDO_GREEN;
    if (tipo === "immagine") {
      const url = String(sf.url ?? "").trim();
      if (!url) return NextResponse.json({ ok: false, error: "Carica prima l'immagine dell'ambiente" }, { status: 400 });
      rifSfondo.push(url);
      sfondoTesto =
        "The presenter stands IN the environment shown in the attached background reference image: " +
        "keep that exact environment as the backdrop, matching its perspective, and light the presenter " +
        "consistently with the environment's light. The environment stays static.";
    }
    if (tipo === "prompt") {
      const idea = String(sf.prompt ?? "").trim();
      if (!idea) return NextResponse.json({ ok: false, error: "Scrivi com'è l'ambiente: il prompt dello sfondo è vuoto" }, { status: 400 });
      sfondoTesto = sfondoDaPrompt(idea);
    }

    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine,
        scena: `Authority presenter portrait: the character stands waist-up, centered, facing the camera with a confident, trustworthy expression, hands free and relaxed. ${sfondoTesto}`,
        camera: null,
        riferimenti: etichettaRiferimenti([
          ...refs.slice(0, 5).map(() => ({ url: "", cosa: "a reference photo of the character" })),
          ...rifSfondo.map(() => ({ url: "", cosa: "the background environment of the shot — NOT a person" })),
        ]),
        personaggio,
        fisicita: stile.fisicita,
      }),
      aspectRatio: prog.aspect_ratio,
      riferimenti: [...refs.slice(0, 5), ...rifSfondo].slice(0, 6),
      projectId: pid, avatarId,
      ancora: false, stile: stile.id,
      op: "presentatore_base",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, sfondo: tipo });
  }

  if (!base) return NextResponse.json({ ok: false, error: "Prima genera la base: è l'immagine da cui partono tutte le clip" }, { status: 400 });

  const linguaClip = await linguaProgetto(prog.id);
  const promptClip = (speech: string) => promptVideo({
    regia: REGIA_PRESENTATORE,
    speech,
    mani: "libere",
    stileVideo: stile.video,
    personaggio,
    riferimenti: etichettaRiferimenti([{ url: base.url, cosa: "the start frame of this clip: the presenter on their backdrop" }]),
    // Niente tre-livelli: qui la camera è ferma e lo sfondo NON deve reagire.
    movimento: false,
    lingua: linguaClip,
  });

  // ── 2. La preview: 5 secondi, si giudica prima di pagare tutta la corsa ──
  //
  // Con la STESSA voce e lo stesso motore della presa unica: prima si
  // sintetizza l'inizio del copione (ElevenLabs), poi InfiniteTalk anima la
  // base su quell'audio. Farla con la voce nativa del modello video — com'era
  // — significava giudicare una voce che la presa unica non avrebbe mai usato,
  // e in italiano quella voce è pessima.
  if (azione === "preview") {
    const scRes = await supabase.from("studio_scenes").select("speech").eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
    const copione = (((scRes.data as { speech: string | null }[]) ?? [])
      .map((s) => (s.speech ?? "").trim()).filter(Boolean).join(" ")).trim();
    if (!copione) return NextResponse.json({ ok: false, error: "Nessun copy nelle scene: scrivilo (o adattalo) prima della preview" }, { status: 400 });
    const speech = copione.split(/\s+/).slice(0, parolePerDurata(5).max).join(" ");

    const voce = await sintetizzaVoce({ testo: speech, voiceId: voceScelta, lingua: await linguaProgetto(prog.id) });
    if (!voce.ok) return NextResponse.json({ ok: false, error: `Voce non generata: ${voce.error}` }, { status: 400 });
    const durata = Math.max(3, Math.round(speech.split(/\s+/).length / 2.6));

    const r = await avviaVideoParlante({
      imageUrl: base.url,
      audioUrl: voce.url,
      prompt:
        `${personaggio} The presenter stands waist-up, centered, facing the camera. ` +
        "The lips sync naturally to the audio, the hands gesture in rhythm with the speech. " +
        `The body stays centered, the camera is locked and static, the framing never changes. ${SFONDO_CLIP} No text on screen.`,
      durataSecondi: durata,
      projectId: pid, avatarId, stile: stile.id,
      parentId: base.id, op: "presentatore_prova",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, voce: voce.voiceId });
  }

  // ── La presa lunga: TUTTO il copione in un video solo, audio-driven ──────
  //
  // Il modo giusto per un talking-head lungo non è incollare clip da 15s:
  // si sintetizza PRIMA la voce intera (ElevenLabs, abbonamento flat), e
  // InfiniteTalk anima l'immagine base per tutta la durata dell'audio.
  // Solo bocca e braccia si muovono; la voce è quella vera, non lip-sync
  // approssimato del modello video — è lei che comanda la durata.
  if (azione === "lungo") {
    // La partitura: se arriva dal client, i blocchi (testo + tono + energia)
    // sono la fonte del copione E della timeline di recitazione. Senza,
    // si legge il copione dalle scene, piatto uniforme come prima.
    const blocchi = (body.partitura ?? [])
      .map((b) => ({ testo: String(b.testo ?? "").trim(), tono: (b.tono ?? "").trim() || null, energia: String(b.energia ?? "naturale") }))
      .filter((b) => b.testo);

    let copione: string;
    if (blocchi.length > 0) {
      copione = blocchi.map((b) => b.testo).join(" ").trim();
    } else {
      const scRes = await supabase.from("studio_scenes").select("speech").eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
      copione = (((scRes.data as { speech: string | null }[]) ?? [])
        .map((s) => (s.speech ?? "").trim()).filter(Boolean).join(" ")).trim();
    }
    if (!copione) return NextResponse.json({ ok: false, error: "Nessun copy nelle scene: il video lungo dice il copione, e il copione non c'è" }, { status: 400 });

    // La voce segue la catena di coerenza (scelta a mano → avatar → progetto),
    // in un file SOLO e con le impostazioni configurate: vocePiena restituisce
    // anche i tempi parola per parola, quindi la durata è quella vera
    // dell'audio, non una stima.
    const voce = await vocePiena({ copione, voiceId: voceScelta, progettoId: prog.id, lingua: await linguaProgetto(prog.id) });
    if (!voce.ok) return NextResponse.json({ ok: false, error: `Voce non generata: ${voce.error}` }, { status: 400 });

    // La durata vera viene dai tempi parola della sintesi; senza, si stima
    // sulla misura standard (~2,6 parole/secondo) e lo si dichiara nel job.
    const parole = voce.parole ?? [];
    const durata = parole.length > 0
      ? parole[parole.length - 1].a + 0.6
      : Math.max(10, Math.round(copione.split(/\s+/).length / 2.6));

    // ── La timeline di recitazione, dai blocchi ──────────────────────────
    // Ogni blocco riceve il suo intervallo (stimato sulle parole, scalato
    // sulla durata vera dell'audio) e le sue istruzioni: espressione dal
    // catalogo emozioni — o volutamente piatta — ed energia dei gesti.
    // «Non piatto» non è un default nascosto: è una partitura che si legge.
    const GESTI: Record<string, string> = {
      fermo: "the presenter stays almost still: hands quiet, only tiny natural micro-movements",
      naturale: "calm natural presenter gestures, in rhythm with the speech",
      energico: "animated, energetic hand gestures, slightly leaning in, higher delivery energy",
    };
    let timeline = "";
    if (blocchi.length > 0) {
      const paroleBlocco = blocchi.map((b) => b.testo.split(/\s+/).length);
      const totParole = paroleBlocco.reduce((a, b) => a + b, 0) || 1;
      const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
      let cursore = 0;
      const righe = blocchi.map((b, i) => {
        const da = cursore;
        cursore += (paroleBlocco[i] / totParole) * durata;
        const espressione = b.tono === "piatto"
          ? "deliberately flat, even, deadpan delivery: neutral expression, no emotional coloring"
          : (promptEmozione(b.tono) ?? "natural neutral expression");
        return `From ${mmss(da)} to ${mmss(Math.min(cursore, durata))} — ${espressione}. Gestures: ${GESTI[b.energia] ?? GESTI.naturale}.`;
      });
      timeline =
        "\n\nPerformance timeline (timestamps are approximate, follow the flow of the speech): " +
        righe.join(" ");
    }

    const r = await avviaVideoParlante({
      imageUrl: base.url,
      audioUrl: voce.url,
      prompt:
        `${personaggio} The presenter stands waist-up, centered, facing the camera. ` +
        "The lips sync naturally to the audio, the hands gesture in rhythm with the speech. " +
        `The body stays centered, the camera is locked and static, the framing never changes. ${SFONDO_CLIP} No text on screen.` +
        timeline,
      durataSecondi: durata,
      projectId: pid, avatarId, stile: stile.id,
      parentId: base.id, op: "presentatore_lungo",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, durata: Math.round(durata) });
  }

  // ── 3. Tutta l'ad: una clip per scena, ognuna col suo pezzo di copione ───
  if (azione === "tutte") {
    const scRes = await supabase.from("studio_scenes")
      .select("id, idx, speech, duration_s")
      .eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
    const scene = (((scRes.data as { id: number; idx: number; speech: string | null; duration_s: number }[]) ?? []))
      .filter((s) => (s.speech ?? "").trim());
    if (scene.length === 0) return NextResponse.json({ ok: false, error: "Nessuna scena con copy" }, { status: 400 });

    let avviate = 0;
    const errori: string[] = [];
    for (const s of scene) {
      const durata = Math.min(Math.max(Number(s.duration_s) || 8, 3), 15);
      const r = await avviaVideo({
        prompt: promptClip((s.speech as string).trim()),
        immagineIniziale: base.url,
        aspectRatio: prog.aspect_ratio,
        durata, parla: true,
        projectId: pid, avatarId, stile: stile.id,
        // scene_id resta vuoto DI PROPOSITO: queste clip sono un livello di
        // montaggio, non il girato della scena — agganciarle sovrascriverebbe
        // la clip principale.
        parentId: base.id, op: "presentatore",
      });
      if (r.ok) avviate += 1;
      else errori.push(`scena ${s.idx}: ${r.error}`);
      await new Promise((res) => setTimeout(res, 400));
    }
    return NextResponse.json({
      ok: avviate > 0,
      avviate, totali: scene.length,
      error: avviate === 0 ? errori[0] : undefined,
      errori: errori.length ? errori : undefined,
    }, { status: avviate > 0 ? 200 : 400 });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (base | preview | lungo | tutte)" }, { status: 400 });
}
