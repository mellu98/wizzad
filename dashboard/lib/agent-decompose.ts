import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { buildChain, loadAgents } from "@/lib/agent-delegate";
import { brandAttivo } from "@/lib/brand";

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
            titolo: { type: "string", description: "Cosa fa, in modo specifico e stretto. Es. 'Recensioni ZQuiet su Trustpilot'." },
            brief: { type: "string", description: "Istruzioni operative per UNA sola cosa: quale fonte, cosa estrarre, dove finisce il risultato." },
            fonte: { type: "string", description: "La singola fonte/URL da usare (es. 'Amazon', 'Trustpilot', 'https://...'). Stringa vuota se non serve." },
            ruolo: { type: "string", description: "Il tipo di specialista che serve, es. 'raccolta recensioni', 'analisi landing page', 'estrazione ad library'." },
            sequenziale: { type: "boolean", description: "true se questo passo deve aspettare che finisca il precedente (stessa fonte da esaurire, o serve il suo output)." },
            finale: { type: "boolean", description: "true SOLO per l'ultimo passo di sintesi, che raccoglie gli altri e scrive il risultato." },
          },
          required: ["titolo", "brief", "fonte", "ruolo", "sequenziale", "finale"],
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
  const BRAND = await brandAttivo();
  const existing = await sb
    .from("hermes_tasks")
    .select("id").eq("brand", BRAND)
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
    "2. UNA COSA PER VOLTA. Un sottotask = un obiettivo + UNA fonte. 'Cerca recensioni su Amazon, Trustpilot e Reddit' NON è un sottotask: sono tre.\n" +
    "3. Se il lavoro tocca più fonti, fai un sottotask per fonte e mettili in sequenza (sequenziale=true dal secondo in poi): step 1 lavora, step 2 aspetta, step 3 aspetta.\n" +
    "4. Indica per ognuno il `ruolo` dello specialista che serve: se non esiste verrà creato.\n" +
    "5. L'ultimo sottotask (finale=true) è la sintesi: NON raccoglie dati nuovi, riorganizza quelli raccolti dagli altri e produce la risposta completa.\n" +
    "6. Se il task è già piccolo e monofonte, rispondi serve_decomposizione=false e lista vuota.\n\n" +
    "Esempio — 'studia le recensioni di X':\n" +
    "  1. Recensioni di X su Amazon (fonte: Amazon)\n" +
    "  2. Recensioni di X su Trustpilot (fonte: Trustpilot, sequenziale)\n" +
    "  3. Recensioni di X su Reddit e blog (fonte: Reddit, sequenziale)\n" +
    "  4. Sintesi dei temi ricorrenti (finale)\n\n" +
    "Esempio — 'studia il competitor X': landing · offerta e prezzi · recensioni · ad library · sintesi.\n" +
    "In italiano.";
  const userMsg =
    `TASK DA STRUTTURARE:\nTitolo: ${task.title}\nBrief: ${task.brief || "(nessuno)"}\nArea: ${task.area ?? "—"}\n\n` +
    "Spezzalo in sottotask piccoli ed eseguibili.";

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: DECOMPOSE_TOOL, maxTokens: 1600 });
  if (!r.ok || !r.input) return { ok: false, needed: false, created: [], reason: "", error: r.error ?? "Decomposizione fallita" };

  const p = r.input as {
    serve_decomposizione?: boolean; motivo?: string;
    sottotask?: { titolo: string; brief: string; fonte: string; ruolo: string; sequenziale: boolean; finale: boolean }[];
  };
  const list = (p.sottotask ?? []).filter((s) => s.titolo?.trim()).slice(0, 5);
  if (p.serve_decomposizione === false || list.length === 0) {
    return { ok: true, needed: false, created: [], reason: p.motivo ?? "Task già abbastanza piccolo." };
  }

  // Ogni sottotask riceve il proprio specialista tramite la catena di delega.
  // Se lo specialista non esiste, l'Officina lo crea: un ruolo scoperto non
  // deve bloccare il flusso.
  let agents = await loadAgents(sb);
  const created: { id: number; title: string; agent: string | null }[] = [];
  const collectorIds: number[] = [];
  let previousId: number | null = null;

  for (const [i, sub] of list.entries()) {
    const isFinal = sub.finale === true || i === list.length - 1;
    let chain = await buildChain(sb, { title: sub.titolo, brief: sub.brief, area: task.area }, agents);

    // La sintesi la fa il MANAGER di area: riorganizza il lavoro dei suoi
    // specialisti e produce la risposta completa per Hermes.
    let agentId = isFinal ? (chain.managerId ?? chain.specialistId) : chain.specialistId;

    if (!agentId && !isFinal) {
      try {
        const { designAgent } = await import("@/lib/agent-orchestrate");
        const made = await designAgent(sb, {
          need: `${sub.ruolo || sub.titolo}. Lavoro stretto e ripetibile: ${sub.brief}`.slice(0, 600),
          area: task.area ?? undefined,
          autoEnable: true,
          planId: task.plan_id ?? null,
        });
        if (made.ok && made.agentId) {
          await sb.from("agent_registry").update({ enabled: true }).eq("id", made.agentId);
          agents = await loadAgents(sb);
          chain = await buildChain(sb, { title: sub.titolo, brief: sub.brief, area: task.area }, agents);
          agentId = chain.specialistId ?? made.agentId;
        }
      } catch { /* creazione fallita: il sottotask resta senza agente e si vede */ }
    }

    // Sequenza: se il passo e marcato sequenziale aspetta il precedente.
    // La sintesi aspetta tutti i raccoglitori.
    const deps = isFinal
      ? (collectorIds.length > 0 ? collectorIds : null)
      : (sub.sequenziale === true && previousId ? [previousId] : null);

    const ins = await sb.from("hermes_tasks").insert({
      brand: BRAND,
      plan_id: task.plan_id ?? null,
      parent_task_id: task.id,
      title: sub.titolo.slice(0, 200),
      brief: isFinal
        ? `${sub.brief}\n\n[SINTESI — non raccogliere dati nuovi: riorganizza gli output dei sottotask fratelli e produci la risposta completa]`
        : `${sub.brief}${sub.fonte?.trim() ? `\n\nFONTE UNICA: ${sub.fonte.trim()}` : ""}` +
          `\n\n[sottotask ${i + 1}/${list.length} di #${task.id} — UNA cosa sola, una fonte sola, una chiamata breve]`,
      area: task.area ?? "planning",
      status: "todo",
      priority: i + 1,
      agent: agentId,
      assigned_agent_id: agentId,
      depends_on: deps,
      metadata: {
        subtask_of: task.id,
        step: i + 1,
        is_final: isFinal,
        sequential: sub.sequenziale === true,
        source: sub.fonte || null,
        delegation_chain: chain.path,
        delegation_method: chain.method,
      },
    }).select("id, title").single();

    const row = ins.data as { id: number; title: string } | null;
    if (row) {
      created.push({ id: row.id, title: row.title, agent: agentId });
      if (!isFinal) { collectorIds.push(row.id); previousId = row.id; }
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
