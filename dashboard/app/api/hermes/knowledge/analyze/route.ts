import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { extractUrls, fetchReadable } from "@/lib/fetch-content";
import { createTask, startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const ROUTE = "/api/hermes/knowledge/analyze";

const SYSTEM = `Sei l'agente di integrazione della conoscenza del sistema Hermes (ecommerce DTC italiano, ONYX).
Ricevi un CONTENUTO grezzo (trascrizione video formativo, SOP, nota, o link con contesto) e l'elenco delle SKILL esistenti (procedure operative condivise tra i brand).

Il tuo compito:
1. Studia il contenuto ed estrai SOLO le parti operative e riutilizzabili (procedure, criteri, esempi, regole). Scarta chiacchiere, intro, sponsor.
2. Decidi la skill di destinazione più pertinente TRA QUELLE ESISTENTI. Scegli una skill nuova solo se nessuna esistente è davvero adatta.
3. Integra il materiale nel corpo della skill scelta: mantieni il formato esistente (procedura numerata, "Formato output", "Regole"), NON cancellare ciò che c'è già — aggiungi o migliora sezioni specifiche. Marca le aggiunte con un commento <!-- da knowledge: TITOLO --> dove sensato. Sostituisci una parte esistente solo se il nuovo materiale la migliora chiaramente, e spiegalo.
4. Se decidi per una skill nuova, scrivi un corpo completo nel formato SOP standard (procedura numerata, formato output, regole) e una description con trigger chiaro.

Rispondi SOLO con un oggetto JSON valido, senza testo attorno, con questi campi:
{
  "target_skill": "<nome-skill-esistente-o-nuova>",
  "is_new_skill": <true|false>,
  "new_description": "<solo se is_new_skill: description con trigger>",
  "rationale": "<2-4 frasi: perché quella skill e cosa hai integrato/cambiato>",
  "integrated_body": "<il corpo COMPLETO e aggiornato della skill, in italiano, formato SOP>"
}`;

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [kRes, sRes] = await Promise.all([
    supabase.from("hermes_knowledge").select("id, title, kind, content, target_skill, task_id").eq("id", body.id).single(),
    supabase.from("hermes_skills").select("name, description, body"),
  ]);
  if (kRes.error) return NextResponse.json({ ok: false, error: kRes.error.message }, { status: 404 });
  const k = kRes.data as { title: string; kind: string; content: string; target_skill: string | null; task_id: number | null };
  const skills = (sRes.data as { name: string; description: string; body: string }[]) ?? [];

  // Task (board + playground) — riusa quello già creato per questa knowledge
  let taskId = k.task_id;
  if (!taskId) {
    taskId = await createTask(supabase, {
      brand: BRAND,
      title: `Analisi knowledge: ${k.title}`,
      brief: "Studio autonomo del contenuto e proposta di integrazione in una skill.",
      agent: "orchestratore",
      status: "in_progress",
    });
    if (taskId) await supabase.from("hermes_knowledge").update({ task_id: taskId }).eq("id", body.id);
  } else {
    await setTaskStatus(supabase, taskId, "in_progress");
  }

  // Record di esecuzione (telemetria)
  const runId = await startRun(supabase, {
    brand: BRAND, task_id: taskId, kind: "knowledge-analyze", route: ROUTE,
    model: "", input_summary: `${k.title}\n\n${(k.content ?? "").slice(0, 1500)}`, ref: { knowledge_id: body.id },
  });
  const fail = async (msg: string, code: number, model = "", inTok = 0, outTok = 0) => {
    await finishRun(supabase, runId, {
      status: "error", model,
      input_tokens: inTok || null, output_tokens: outTok || null, error: msg,
    });
    await setTaskStatus(supabase, taskId, "blocked");
    return NextResponse.json({ ok: false, error: msg }, { status: code });
  };

  // Se la knowledge è "magra" ma contiene un link, Hermes lo apre e ne studia il contenuto.
  let content = k.content;
  const stripped = content.replace(/https?:\/\/\S+/g, "").trim();
  // Gate qualità: niente analisi (costosa) su contenuti banali senza link
  // (es. feedback "troppo lento"): non producono valore operativo.
  if (stripped.length < 40 && extractUrls(content).length === 0) {
    return fail("Contenuto troppo scarno per un'analisi utile: aggiungi dettaglio o un link.", 400);
  }
  let fetchedNote = "";
  if (stripped.length < 500) {
    const urls = extractUrls(content);
    if (urls.length) {
      const got = await fetchReadable(urls[0]);
      if (got && got.text) {
        content = `${content}\n\n[Contenuto scaricato da ${got.url} (${got.source})]\n${got.text}`;
        fetchedNote = ` (contenuto scaricato da ${got.source})`;
        await supabase.from("hermes_knowledge").update({ content: content.slice(0, 200_000) }).eq("id", body.id);
      }
    }
  }

  const { secrets, config } = await resolveCreds("claude");
  const model = config.model || "claude-sonnet-5";
  const apiKey = secrets.api_key;
  if (!apiKey) return fail("Configura la Anthropic API key in Integrazioni → Claude AI", 400, model);

  const skillsCtx = skills.map((s) => `### SKILL: ${s.name}\ndescription: ${s.description}\n--- corpo ---\n${s.body}`).join("\n\n");
  const capped = content.slice(0, 40_000);
  const userMsg =
    `SKILL ESISTENTI:\n${skillsCtx}\n\n` +
    `CONTENUTO DA STUDIARE (tipo: ${k.kind}${k.target_skill ? `, hint CEO: ${k.target_skill}` : ""}):\n` +
    `Titolo: ${k.title}\n\n${capped}`;

  // Tool use forzato: il modello risponde con un oggetto strutturato, così
  // non dipendiamo dal parsing di JSON estratto dal testo (fragile e soggetto
  // a troncamento). max_tokens ampio perche' il corpo skill puo' essere lungo.
  const TOOL = {
    name: "proponi_integrazione",
    description: "Registra la proposta di integrazione della knowledge in una skill Hermes.",
    input_schema: {
      type: "object" as const,
      properties: {
        target_skill: { type: "string", description: "Nome della skill esistente scelta, oppure il nome di una skill nuova." },
        is_new_skill: { type: "boolean", description: "true se serve creare una skill nuova, false se si integra in una esistente." },
        new_description: { type: "string", description: "Solo se is_new_skill: description con trigger chiaro." },
        rationale: { type: "string", description: "2-4 frasi: perche' quella skill e cosa hai integrato/cambiato." },
        integrated_body: { type: "string", description: "Il corpo COMPLETO e aggiornato della skill, in italiano, formato SOP." },
      },
      required: ["target_skill", "is_new_skill", "rationale", "integrated_body"],
    },
  };

  type Block = { type?: string; text?: string; name?: string; input?: Record<string, unknown> };
  let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model, max_tokens: 8000, system: SYSTEM,
        tools: [TOOL],
        tool_choice: { type: "tool", name: "proponi_integrazione" },
        messages: [{ role: "user", content: userMsg }],
      }),
    });
    json = await res.json();
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 502, model);
  }
  const inTok = json.usage?.input_tokens ?? 0;
  const outTok = json.usage?.output_tokens ?? 0;
  if (json.error) return fail(json.error.message ?? "Errore API Claude", 502, model, inTok, outTok);

  // Preleva l'input del tool (JSON garantito). Fallback: estrai JSON dal testo.
  let parsed: { target_skill?: string; is_new_skill?: boolean; new_description?: string; rationale?: string; integrated_body?: string } | null = null;
  const toolBlock = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "proponi_integrazione");
  if (toolBlock?.input && typeof toolBlock.input === "object") {
    parsed = toolBlock.input as NonNullable<typeof parsed>;
  } else {
    const raw = (json.content ?? []).map((b) => (typeof b.text === "string" ? b.text : "")).join("").trim();
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) { try { parsed = JSON.parse(m[0]); } catch { /* niente */ } }
  }
  if (!parsed) {
    const msg = json.stop_reason === "max_tokens"
      ? "La risposta del modello si è troncata (contenuto troppo lungo): riprova o accorcia la knowledge."
      : "Analisi non interpretabile (il modello non ha prodotto la proposta strutturata).";
    return fail(msg, 502, model, inTok, outTok);
  }
  if (!parsed.target_skill || !parsed.integrated_body) return fail("Analisi incompleta (skill o corpo mancanti)", 502, model, inTok, outTok);

  const exists = skills.some((s) => s.name === parsed.target_skill);
  const isNew = parsed.is_new_skill === true || !exists;

  const { error: upErr } = await supabase.from("hermes_knowledge").update({
    status: "analizzato",
    proposed_skill: parsed.target_skill,
    proposed_is_new: isNew,
    proposed_description: isNew ? parsed.new_description ?? null : null,
    proposed_body: parsed.integrated_body,
    proposed_rationale: parsed.rationale ?? null,
    analyzed_at: new Date().toISOString(),
  }).eq("id", body.id);
  if (upErr) return fail(upErr.message, 500, model);

  // chiudi telemetria e porta il task in Review (aspetta l'OK del CEO)
  const outSummary =
    `Proposta: ${isNew ? "NUOVA skill " : "skill "}${parsed.target_skill}${fetchedNote}\n` +
    `${parsed.rationale ?? ""}\n\n[corpo skill, ${(parsed.integrated_body ?? "").length} car.]\n${(parsed.integrated_body ?? "").slice(0, 1200)}`;
  await finishRun(supabase, runId, { status: "success", model, input_tokens: inTok, output_tokens: outTok, output_summary: outSummary });
  await setTaskStatus(supabase, taskId, "review");

  await supabase.from("ai_usage").insert({ provider: "claude", action: "hermes-knowledge-analyze", model, tokens: inTok + outTok });
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement",
    title: `Knowledge analizzata: ${k.title}`,
    body: `Proposta: integrare in ${isNew ? "NUOVA skill " : "skill "}${parsed.target_skill}.${fetchedNote} ${parsed.rationale ?? ""}`,
    ref: { knowledge_id: body.id, task_id: taskId, run_id: runId },
  });

  return NextResponse.json({ ok: true, target_skill: parsed.target_skill, is_new: isNew });
}
