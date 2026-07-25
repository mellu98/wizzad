import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { buildChain, loadAgents } from "@/lib/agent-delegate";

// Decomposizione in sottotask.
//
// Il timeout non si combatte alzando i limiti: si combatte spezzando il lavoro.
// Un task come "studia il competitor X" è troppo grande per una chiamata sola.
// Hermes lo struttura e basta; poi ogni sottotask è un lavoro piccolo, con un
// obiettivo unico, eseguito in una chiamata breve dall'agente giusto:
//
//   Analisi competitor ZQuiet          ← task padre (Hermes non lo esegue)
//     ├─ Studia la landing             ← sottotask, una chiamata breve
//     ├─ Studia l'offerta e i prezzi   ← sottotask
//     ├─ Studia le recensioni          ← sottotask
//     └─ Sintesi e scrittura in Bibbia ← sottotask finale, dipende dai fratelli

type SB = ReturnType<typeof getServerSupabase>;
const BRAND = "onyx";

const DECOMPOSE_TOOL: ToolDef = {
  name: "spezza_in_sottotask",
  description: "Spezza un obiettivo in pochi sottotask piccoli e indipendenti, ognuno eseguibile in una singola chiamata breve.",
  input_schema: {
    type: "object",
    properties: {
      serve_decomposizione: {
        type: "boolean",
        description: "false se il task è già abbastanza piccolo da essere eseguito in una chiamata sola.",
      },
      motivo: { type: "string", description: "Una riga: perché serve (o non serve) spezzarlo." },
      sottotask: {
        type: "array",
        maxItems: 5,
        items: {
          type: "object",
          properties: {
            titolo: { type: "string", description: "Cosa fa, in modo specifico e stretto. Es. 'Studia la landing di ZQuiet: struttura e copy'." },
            brief: { type: "string", description: "Istruzioni operative: cosa guardare, cosa estrarre, dove finisce il risultato." },
            fonte: { type: "string", description: "URL o fonte da usare, se applicabile. Stringa vuota se non serve." },
            finale: { type: "boolean", description: "true SOLO per l'ultimo passo di sintesi, che raccoglie gli altri e scrive il risultato." },
          },
          required: ["titolo", "brief", "fonte", "finale"],
        },
      },
    },
    required: ["serve_decomposizione", "motivo", "sottotask"],
  },
};

export type DecomposeResult = {
  ok: boolean;
  needed: boolean;
  parentId?: number;
  created: { id: number; title: string; agent: string | null }[];
  reason: string;
  error?: string;
};

/**
 * Spezza un task in sottotask e li assegna. Non esegue nulla: prepara il lavoro
 * perché ogni pezzo possa girare in una chiamata breve.
 */
export async function decomposeTask(
  sb: SB,
  task: { id: number; title: string; brief?: string | null; area?: string | null; plan_id?: number | null },
): Promise<DecomposeResult> {
  const existing = await sb
    .from("hermes_tasks")
    .select("id")
    .eq("parent_task_id", task.id)
    .is("archived_at", null);
  if (((existing.data as { id: number }[] | null) ?? []).length > 0) {
    return { ok: true, needed: false, created: [], reason: "Il task è già stato spezzato in sottotask." };
  }

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return { ok: false, needed: false, created: [], reason: "", error: "API key mancante" };

  // Modello veloce: strutturare è un lavoro di forma, non di ragionamento profondo.
  const model = modelForTier("fast", config.model || "");
  const system =
    "Sei Hermes, orchestratore. Il tuo compito qui NON è eseguire: è STRUTTURARE il lavoro.\n" +
    "Spezza l'obiettivo in sottotask piccoli, specifici e indipendenti, ognuno completabile in una singola chiamata breve " +
    "(pochi minuti di lavoro, una fonte, un output stretto). Regole:\n" +
    "1. Massimo 5 sottotask. Meglio 3 buoni che 5 vaghi.\n" +
    "2. Ogni sottotask ha UN obiettivo solo. Se un titolo contiene 'e' che unisce due lavori diversi, va spezzato ancora.\n" +
    "3. I sottotask di raccolta devono poter girare in parallelo: non farli dipendere l'uno dall'altro.\n" +
    "4. L'ultimo sottotask (finale=true) è la sintesi: raccoglie gli altri e scrive il risultato dove serve.\n" +
    "5. Se il task è già piccolo, rispondi serve_decomposizione=false e lista vuota.\n" +
    "Esempio: 'studia il competitor X' → studia la landing · studia offerta e prezzi · studia le recensioni · sintesi in Bibbia.\n" +
    "In italiano.";
  const userMsg =
    `TASK DA STRUTTURARE:\nTitolo: ${task.title}\nBrief: ${task.brief || "(nessuno)"}\nArea: ${task.area ?? "—"}\n\n` +
    "Spezzalo in sottotask piccoli ed eseguibili.";

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: DECOMPOSE_TOOL, maxTokens: 1600 });
  if (!r.ok || !r.input) return { ok: false, needed: false, created: [], reason: "", error: r.error ?? "Decomposizione fallita" };

  const p = r.input as {
    serve_decomposizione?: boolean; motivo?: string;
    sottotask?: { titolo: string; brief: string; fonte: string; finale: boolean }[];
  };
  const list = (p.sottotask ?? []).filter((s) => s.titolo?.trim()).slice(0, 5);
  if (p.serve_decomposizione === false || list.length === 0) {
    return { ok: true, needed: false, created: [], reason: p.motivo ?? "Task già abbastanza piccolo." };
  }

  // Ogni sottotask riceve il proprio specialista tramite la catena di delega.
  const agents = await loadAgents(sb);
  const created: { id: number; title: string; agent: string | null }[] = [];
  const collectorIds: number[] = [];

  for (const [i, sub] of list.entries()) {
    const chain = await buildChain(sb, { title: sub.titolo, brief: sub.brief, area: task.area }, agents);
    const agentId = chain.specialistId;
    const isFinal = sub.finale === true || i === list.length - 1;

    const ins = await sb.from("hermes_tasks").insert({
      brand: BRAND,
      plan_id: task.plan_id ?? null,
      parent_task_id: task.id,
      title: sub.titolo.slice(0, 200),
      brief: `${sub.brief}${sub.fonte?.trim() ? `\n\nFONTE: ${sub.fonte.trim()}` : ""}` +
        `\n\n[sottotask di #${task.id} — lavoro stretto: un obiettivo solo, una chiamata breve]`,
      area: task.area ?? "planning",
      status: "todo",
      priority: i + 1,
      agent: agentId,
      assigned_agent_id: agentId,
      // la sintesi parte solo dopo i fratelli che raccolgono
      depends_on: isFinal && collectorIds.length > 0 ? collectorIds : null,
      metadata: {
        subtask_of: task.id,
        is_final: isFinal,
        delegation_chain: chain.path,
        delegation_method: chain.method,
      },
    }).select("id, title").single();

    const row = ins.data as { id: number; title: string } | null;
    if (row) {
      created.push({ id: row.id, title: row.title, agent: agentId });
      if (!isFinal) collectorIds.push(row.id);
    }
  }

  // Il padre non si esegue: aspetta i figli.
  await sb.from("hermes_tasks").update({
    status: "blocked",
    metadata: { decomposed: true, subtask_count: created.length },
    updated_at: new Date().toISOString(),
  }).eq("id", task.id);

  await sb.from("hermes_events").insert({
    brand: BRAND, kind: "plan",
    title: `Task #${task.id} spezzato in ${created.length} sottotask`,
    body: created.map((c) => `#${c.id} ${c.title}${c.agent ? ` → ${c.agent}` : ""}`).join("\n"),
    ref: { task_id: task.id },
  });

  return { ok: true, needed: true, parentId: task.id, created, reason: p.motivo ?? "" };
}
