import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// I B-ROLL come clip separate, appese alla loro battuta.
//
// Un b-roll non è la continuazione della clip che lo precede: è girato a
// parte, dura quanto serve, e in montaggio può andare sopra il parlato, in
// mezzo schermo, o non andare affatto. Per questo nasce come scena FIGLIA
// (parent_scene_id): resta attaccato alla battuta che illustra, non entra nel
// conto del copione, e si butta senza toccare il parlato.
//
// La regola che decide se farlo: un inserto serve dove c'è qualcosa da FAR
// VEDERE — un oggetto, un numero, un prima/dopo, un gesto. Dove la battuta è
// un'opinione o una domanda, un inserto è riempitivo: costa una clip e toglie
// la faccia di chi parla, che in un'ad è la cosa che vende. Meglio nessun
// b-roll che un b-roll ovunque.
export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number; quanti?: number; scena_id?: number; testo?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const pr = await supabase.from("studio_projects")
    .select("id, name, angle, brief, style").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const prog = pr.data as { name: string; angle: string | null; brief: string | null; style: string | null };

  // ── Aggiungere un inserto a mano, su una scena precisa ────────────────
  if (body.azione === "aggiungi") {
    const sid = Number(body.scena_id);
    const testo = String(body.testo ?? "").trim();
    if (!sid || !testo) return NextResponse.json({ ok: false, error: "scena_id e testo obbligatori" }, { status: 400 });
    const madre = await supabase.from("studio_scenes")
      .select("id, idx, duration_s, luogo_id, ambiente_id").eq("id", sid).eq("project_id", pid).eq("brand", BRAND).maybeSingle();
    if (!madre.data) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    const m = madre.data as { id: number; idx: number; duration_s: number; luogo_id: number | null; ambiente_id: number | null };

    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: BRAND, project_id: pid, parent_scene_id: m.id,
      // L'indice resta quello della madre: l'inserto non sposta il copione.
      idx: m.idx, beat: "B-roll", speech: null,
      duration_s: Math.min(6, Math.max(3, Math.round(m.duration_s / 2))),
      // Muta e senza volto per costruzione: se ci fosse qualcuno che parla,
      // sarebbero due persone che parlano nello stesso momento.
      audio_mode: "muta", shot: "libere", avatar_id: null,
      direttive: testo, luogo_id: m.luogo_id, ambiente_id: m.ambiente_id,
      status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  // ── Proporli in blocco: l'AI dice DOVE hanno senso, non ovunque ───────
  if (body.azione !== "proponi") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }

  const scRes = await supabase.from("studio_scenes")
    .select("id, idx, beat, speech, duration_s, audio_mode, parent_scene_id")
    .eq("project_id", pid).eq("brand", BRAND).is("parent_scene_id", null).order("idx");
  const scene = ((scRes.data as { id: number; idx: number; beat: string | null; speech: string | null; duration_s: number; audio_mode: string | null }[]) ?? [])
    .filter((s) => (s.speech ?? "").trim() && s.audio_mode !== "muta");
  if (scene.length === 0) {
    return NextResponse.json({ ok: false, error: "Prima il copione: senza battute non c'è niente da illustrare." }, { status: 400 });
  }

  // Gli inserti che ci sono già: non si propone due volte la stessa cosa.
  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("parent_scene_id").eq("project_id", pid).eq("brand", BRAND).not("parent_scene_id", "is", null);
  const gia = new Set(((esistenti as { parent_scene_id: number }[]) ?? []).map((x) => x.parent_scene_id));

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Claude non è collegato: gli inserti si aggiungono a mano dallo Storyboard." }, { status: 400 });

  const quanti = Math.min(Math.max(Number(body.quanti) || 4, 1), 10);
  const tool = {
    name: "inserti",
    description: "Le scene che meritano un b-roll, e cosa mostrare.",
    input_schema: {
      type: "object",
      properties: {
        inserti: {
          type: "array",
          items: {
            type: "object",
            properties: {
              scena_id: { type: "number", description: "L'id della scena che l'inserto illustra." },
              cosa: { type: "string", description: "IN ENGLISH, for the video model: what is shown in the insert. A thing, a gesture, a number, a before/after — never a person talking to camera." },
              perche: { type: "string", description: "In italiano, una riga: perché QUI un inserto aiuta a vendere." },
              secondi: { type: "number", description: "Durata dell'inserto, 3-6 secondi." },
            },
            required: ["scena_id", "cosa", "perche"],
          },
        },
        scartate: { type: "string", description: "In italiano: perché le altre scene NON hanno un inserto." },
      },
      required: ["inserti"],
    },
  };

  const elenco = scene.map((s) => `id ${s.id} · scena ${s.idx} · ${s.duration_s}s${s.beat ? ` · ${s.beat}` : ""}\n  «${(s.speech ?? "").trim()}»`).join("\n");
  let json: {
    content?: { type: string; name?: string; input?: { inserti?: { scena_id: number; cosa: string; perche?: string; secondi?: number }[]; scartate?: string } }[];
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-broll-proponi", ref: pid, brand: BRAND, apiKey,
      body: {
        model: config.model || "claude-sonnet-5",
        max_tokens: 4000,
        system: [
          "Scegli DOVE un b-roll aiuta un'ad, e dove invece è riempitivo.",
          "Un b-roll è una clip separata, muta, che in montaggio va sopra il parlato o in mezzo schermo. Non è la continuazione della clip che la precede.",
          "Serve dove c'è qualcosa da FAR VEDERE: un oggetto, un gesto, un numero, un prima/dopo, un dettaglio che la parola sola non rende.",
          "NON serve dove la battuta è un'opinione, una domanda o un passaggio emotivo: lì l'inserto toglie la faccia di chi parla, che è la cosa che vende. Meglio nessun inserto che un inserto ovunque.",
          `Proponine al MASSIMO ${quanti}, e solo dove valgono davvero: se ne meritano tre, proponine tre.`,
          "Mai due inserti di fila: si perde chi parla.",
          "Il campo «cosa» è per un modello video ed è in inglese: descrivi l'inquadratura, non la battuta. Mai persone che parlano in camera, mai testo o sottotitoli dentro l'immagine.",
          prog.angle ? `Angolo dell'ad: ${prog.angle}` : "",
          prog.brief ? `Prodotto: ${prog.brief}` : "",
        ].filter(Boolean).join(" "),
        tools: [tool],
        tool_choice: { type: "tool", name: "inserti" },
        messages: [{ role: "user", content: `LE SCENE PARLATE DELL'AD «${prog.name}»:\n${elenco}` }],
      },
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
  if (json.error) return NextResponse.json({ ok: false, error: json.error.message ?? "Claude ha rifiutato" }, { status: 502 });

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "inserti")?.input;
  const proposti = (blocco?.inserti ?? [])
    .filter((i) => scene.some((s) => s.id === Number(i.scena_id)) && !gia.has(Number(i.scena_id)))
    .slice(0, quanti);
  if (proposti.length === 0) {
    return NextResponse.json({
      ok: true, creati: 0,
      nota: blocco?.scartate ?? "Nessun inserto proposto: in quest'ad il parlato regge da solo.",
    });
  }

  const righe = proposti.map((i) => {
    const madre = scene.find((s) => s.id === Number(i.scena_id))!;
    return {
      brand: BRAND, project_id: pid, parent_scene_id: madre.id,
      idx: madre.idx, beat: "B-roll", speech: null,
      duration_s: Math.min(6, Math.max(3, Math.round(Number(i.secondi) || 4))),
      audio_mode: "muta", shot: "libere", avatar_id: null,
      direttive: [i.cosa, i.perche ? `(${i.perche})` : null].filter(Boolean).join(" "),
      prompt: i.cosa,
      status: "draft",
    };
  });
  const { data, error } = await supabase.from("studio_scenes").insert(righe).select("id");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    creati: ((data as unknown[]) ?? []).length,
    nota: blocco?.scartate ?? null,
  });
}
