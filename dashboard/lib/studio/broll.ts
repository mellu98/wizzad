// I B-ROLL: quali battute meritano un inserto, e quali no.
//
// La regola che decide: un inserto serve dove c'è qualcosa da FAR VEDERE —
// un oggetto, un numero, un prima/dopo, un gesto. Dove la battuta è
// un'opinione o una domanda, l'inserto toglie la faccia di chi parla, che in
// un'ad è la cosa che vende. Meglio nessun b-roll che un b-roll ovunque.
//
// Vive qui e non nella rotta perché serve anche da altre parti: il preset del
// brand può chiedere di cercarli da solo appena il copy è scritto. Una rotta
// che ne chiama un'altra è una dipendenza che si rompe al primo cookie che
// non passa.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { regolaInserto } from "@/lib/studio/broll-regole";
import { deduciMani } from "@/lib/studio/mani";
import { riusaPerInserti, testoRipresi } from "@/lib/studio/libreria-riuso";

export type EsitoBroll = { ok: boolean; creati: number; nota?: string | null; error?: string;
  /** gli inserti arrivati già fatti dalla libreria, detto in una riga */
  libreria?: string | null };

export async function proponiBroll(pid: number, quantiIn = 4): Promise<EsitoBroll> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const pr = await supabase.from("studio_projects")
    .select("id, name, angle, brief, style").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return { ok: false, creati: 0, error: "Progetto inesistente" };
  const prog = pr.data as { name: string; angle: string | null; brief: string | null; style: string | null };

  const scRes = await supabase.from("studio_scenes")
    .select("id, idx, beat, section, speech, duration_s, audio_mode, parent_scene_id")
    .eq("project_id", pid).eq("brand", BRAND).is("parent_scene_id", null).order("idx");
  const tutte = ((scRes.data as { id: number; idx: number; beat: string | null; section: string | null; speech: string | null; duration_s: number; audio_mode: string | null }[]) ?? [])
    .filter((s) => (s.speech ?? "").trim() && s.audio_mode !== "muta");
  if (tutte.length === 0) {
    return { ok: false, creati: 0, error: "Prima il copione: senza battute non c'è niente da illustrare." };
  }
  // La posizione nella vendita decide PRIMA del modello (broll-regole.ts):
  // hook, CTA, prezzo e testimonianze non ricevono un inserto — il modello
  // non li vede nemmeno. I «sì» arrivano col suggerimento di cosa mostrare,
  // i «forse» li decide lui sul contenuto.
  const regole = new Map(tutte.map((s) => [s.id, regolaInserto(s.section, s.beat)]));
  const scene = tutte.filter((s) => regole.get(s.id)!.inserto !== "no");
  const escluse = tutte.filter((s) => regole.get(s.id)!.inserto === "no");
  if (scene.length === 0) {
    return { ok: true, creati: 0, nota: `Nessuna scena vuole un inserto in questa struttura: ${escluse.map((s) => `${s.idx} (${regole.get(s.id)!.motivo})`).join("; ")}` };
  }

  // Gli inserti che ci sono già: non si propone due volte la stessa cosa.
  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("parent_scene_id").eq("project_id", pid).eq("brand", BRAND).not("parent_scene_id", "is", null);
  const gia = new Set(((esistenti as { parent_scene_id: number }[]) ?? []).map((x) => x.parent_scene_id));

  // Il tipo di attività serve a dedurre le mani: un infobusiness non ha un
  // prodotto fisico da mostrare, un e-commerce quasi sempre sì.
  const accB = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const tipo = (accB.data as { tipo_attivita: string | null } | null)?.tipo_attivita ?? null;

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return { ok: false, creati: 0, error: "Claude non è collegato: gli inserti si aggiungono a mano dallo Storyboard." };

  const quanti = Math.min(Math.max(quantiIn || 4, 1), 10);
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

  const elenco = scene.map((s) => {
    const r = regole.get(s.id)!;
    const posto = r.inserto === "si"
      ? `  INSERTO CONSIGLIATO qui — cosa mostrare: ${r.cosa ?? "la cosa di cui parla"} (${r.motivo})`
      : `  forse: ${r.cosa ?? "solo se c'è qualcosa da far vedere"}`;
    return `id ${s.id} · scena ${s.idx} · ${s.duration_s}s${s.beat ? ` · ${s.beat}` : ""}${s.section ? ` · ${s.section}` : ""}\n  «${(s.speech ?? "").trim()}»\n${posto}`;
  }).join("\n");
  let json: {
    content?: { type: string; name?: string; input?: { inserti?: { scena_id: number; cosa: string; perche?: string; secondi?: number }[]; scartate?: string } }[];
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-broll-proponi", ref: pid, brand: BRAND, apiKey, uscita: "motore",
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
          "Ogni scena porta la regola della sua posizione nella vendita: dove c'è «INSERTO CONSIGLIATO» proponilo (con quello che è scritto da mostrare, adattato al copy); dove c'è «forse» decidi tu sul contenuto. Le scene che non vogliono un inserto non sono in elenco.",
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
    return { ok: false, creati: 0, error: e instanceof Error ? e.message : String(e) };
  }
  if (json.error) return { ok: false, creati: 0, error: json.error.message ?? "Claude ha rifiutato" };

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "inserti")?.input;
  const proposti = (blocco?.inserti ?? [])
    .filter((i) => scene.some((s) => s.id === Number(i.scena_id)) && !gia.has(Number(i.scena_id)))
    .slice(0, quanti);
  if (proposti.length === 0) {
    return { ok: true, creati: 0, nota: blocco?.scartate ?? "Nessun inserto proposto: in quest'ad il parlato regge da solo." };
  }

  const righe = proposti.map((i) => {
    const madre = scene.find((s) => s.id === Number(i.scena_id))!;
    return {
      brand: BRAND, project_id: pid, parent_scene_id: madre.id,
      idx: madre.idx, beat: "B-roll", speech: null,
      duration_s: Math.min(6, Math.max(3, Math.round(Number(i.secondi) || 4))),
      audio_mode: "muta", avatar_id: null,
      // Le mani si deducono da cosa mostra l'inserto: se è il prodotto, le
      // sue foto vere devono poter entrare come riferimenti (mani.ts).
      shot: deduciMani({ scelta: null, speech: null, regia: i.cosa, tipoAttivita: tipo, inserto: true }).mani,
      direttive: [i.cosa, i.perche ? `(${i.perche})` : null].filter(Boolean).join(" "),
      prompt: i.cosa,
      status: "draft",
    };
  });
  const { data, error } = await supabase.from("studio_scenes").insert(righe).select("id");
  if (error) return { ok: false, creati: 0, error: error.message };

  // Prima di pagarli, la libreria: gli inserti che hanno già il girato
  // schedato nascono fatti. Stessa funzione pura del percorso voce fuori campo.
  const ids = ((data as { id: number }[]) ?? []).map((r) => r.id);
  const lib = await riusaPerInserti(BRAND, pid, ids).catch(() => ({ ripresi: [] }));
  return { ok: true, creati: ids.length, nota: blocco?.scartate ?? null, libreria: testoRipresi(lib.ripresi) };
}
