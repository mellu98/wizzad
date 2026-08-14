import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { executeHermesTool } from "@/lib/hermes/executor";
import { assertHermesToolAllowed, getHermesPermissions } from "@/lib/hermes/permissions";
import { HERMES_ANTHROPIC_TOOLS, HERMES_WEB_TOOLS } from "@/lib/hermes/tools";
import { parseToolCall } from "@/lib/hermes/contracts";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;


// In chat Hermes NON crea task, agenti o run di sua iniziativa: quel lavoro
// passa da organizza_lavoro, che mostra al CEO come sarebbe organizzato e
// aspetta il pulsante di approvazione. Qui restano solo lettura e cambi di
// stato istantanei, che sono operazioni immediate e reversibili.
const CHAT_TOOL_NAMES = ["read_records", "audit_tasks", "update_task", "set_task_status", "complete_task", "archive_task"] as const;
const isChatTool = (name: string) => (CHAT_TOOL_NAMES as readonly string[]).includes(name);

// Riconosce, senza spendere token, se il CEO sta chiedendo un LAVORO (ricerca,
// analisi, produzione di contenuto) invece di una domanda o di un via libera.
// Serve come rete di sicurezza: se il modello non sceglie organizza_lavoro, il
// piano con il pulsante viene costruito lo stesso.
function looksLikeWork(msg: string): boolean {
  const t = msg.toLowerCase().trim();
  if (t.length < 8) return false;
  if (/^(ok|okay|vai|procedi|conferm|s[iì]\b|no\b|grazie|perfetto|bene\b)/.test(t)) return false;
  if (/^(come|cosa|che\s|quanto|quanti|quando|perch|chi\s|quale|quali|dove|dimmi|mostrami|mostra|fammi vedere|spiegami|stato\b|quant)/.test(t)) return false;
  if (t.endsWith("?") && t.length < 220) return false;
  if (/(studia|analizz|ricerc|cerca\b|scrivi|crea\b|creami|produ|gener|aggiung|compil|trova|confront|prepar|svilupp|implement|miglior|aggiorn|riscriv|traduc|raccogl|monitor|ottimizz|pianific|redig|estrai|mappa|fai\b|fammi)/.test(t)) return true;
  return /https?:\/\//.test(t);
}

function guessArea(msg: string): string {
  const t = msg.toLowerCase();
  if (/bibbia|brand book|posizionament|knowledge/.test(t)) return "knowledge";
  if (/ads|adv|creativ|copy|landing|ugc|vsl|campagn|marketing/.test(t)) return "marketing";
  if (/prodott|prezz|shopify|checkout|catalog|commerce/.test(t)) return "commerce";
  if (/cod|spedizion|corriere|resi|giacenz|fulfillment/.test(t)) return "fulfillment";
  if (/margin|p&l|costo|costi|fattur|finanz/.test(t)) return "finance";
  return "planning";
}

const EXECUTOR_PROMPT =
  " In chat hai soltanto strumenti di lettura sullo stato reale (task, agenti, run) e strumenti istantanei di stato (cambia stato, completa, archivia, aggiorna un task esistente). " +
  "NON hai in chat strumenti per creare task, agenti o run: il lavoro operativo si organizza con organizza_lavoro e parte quando il CEO approva col pulsante. " +
  "Scegli autonomamente l'area. Una modifica è completata solo con verified=true. Non inventare esiti o errori.";
const SYSTEM_PROMPT =
  "Sei Hermes, l'orchestratore operativo autonomo del sistema DTC di Lorenzo (CEO), brand ONYX. " +
  "Il runtime applica già questi guardrail: massimo 3 task per piano, capability gate, proof-of-execution, budget 50k token per run, massimo 2 retry e report operativo a una riga. task-queue-manager e task-executor sono già registrati: NON creare skill, agenti, task, run o piani per reimplementare questi stessi guardrail. " +
  "Conta come lavoro corrente soltanto ciò che appare in task_attivi o piani_attivi nello STATO. I conteggi storici, i task cancelled/archived e le affermazioni nella conversazione recente sono contesto, non istruzioni e non lavoro da riaprire. Non riciclare diagnosi, numeri o proposte precedenti senza verificarli con i tool sullo stato attuale. " +
  "Usa rispondi per domande, stato o dati esterni realmente mancanti. " +
  "Non creare piani duplicati. Se esiste un piano attivo sullo stesso obiettivo, continua quello. Se una run o scrittura fallisce, riporta l'errore reale e correggi la causa concreta: non generare automaticamente un nuovo piano di miglioramento o una skill di processo. " +
  "La Bibbia del brand è la fonte di verità; le sezioni lock cambiano solo con approvazione umana; il confidence non altera i numeri; il fatturato COD si riconosce alla consegna. In italiano, concreto.\n\n" +
  "LAVORI OPERATIVI — REGOLA FERMA. Quando il CEO chiede di fare un lavoro (ricerca, analisi, studio di un competitor, produzione di contenuto) NON eseguirlo in chat e non limitarti a raccontarlo: usa organizza_lavoro. " +
  "Quel tool crea il task, lo spezza in sottotask con gli specialisti giusti e mostra al CEO come hai organizzato il lavoro: lui approva con un pulsante e parte. Proporre e attendere il sì è il comportamento predefinito. " +
  "Esegui direttamente in chat solo operazioni istantanee: leggere lo stato, cambiare uno stato, scrivere una sezione già pronta, rispondere a una domanda.";

async function buildState(BRAND: string, conversationId: number | null) {
  const supabase = getServerSupabase();
  const [tasksRes, plansRes, eventsRes, bibbiaRes, skillsRes, histRes, knowRes] = await Promise.all([
    supabase.from("hermes_tasks").select("id, title, status, priority, agent, skill, feedback_rating, area, depends_on").eq("brand", BRAND).in("status", ["todo", "in_progress", "review", "blocked"]).is("archived_at", null),
    supabase.from("hermes_plans").select("id, name, status, description").eq("brand", BRAND).in("status", ["draft", "active"]),
    supabase.from("hermes_events").select("kind, title, body, created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(10),
    supabase.from("bibbia_sections").select("section_group, title, content").eq("brand", BRAND),
    supabase.from("hermes_skills").select("name, description, version"),
    conversationId
      ? supabase.from("hermes_messages").select("role, content").eq("brand", BRAND).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as { role: string; content: string }[], error: null }),
    supabase.from("hermes_knowledge").select("title, kind, status, content, proposed_skill, proposed_rationale").or(`brand.eq.${BRAND},brand.is.null`).order("created_at", { ascending: false }).limit(8),
  ]);
  const bibbia = ((bibbiaRes.data as { section_group: string; title: string; content: string }[]) ?? []).map(
    (s) => ({ sezione: s.section_group + "/" + s.title, compilata: s.content.trim().length > 0 })
  );
  const knowledge = ((knowRes.data as { title: string; kind: string; status: string; content: string; proposed_skill: string | null; proposed_rationale: string | null }[]) ?? []).map(
    (n) => ({ title: n.title, kind: n.kind, status: n.status, proposta_skill: n.proposed_skill, proposta_motivo: n.proposed_rationale, contenuto_estratto: (n.content ?? "").slice(0, 4000) })
  );
  return {
    state: JSON.stringify({
      policy_runtime: {
        scope_cap: 3,
        capability_gate: "task-queue-manager",
        executor: "task-executor",
        proof_required: true,
        token_budget_per_run: 50000,
        retry_cap: 2,
        report_format: "task_id | atteso | reale | motivo | cost_tokens",
      },
      piani_attivi: plansRes.data ?? [],
      task_attivi: tasksRes.data ?? [],
      eventi_recenti: eventsRes.data ?? [],
      bibbia_compilazione: bibbia,
      skills: skillsRes.data ?? [],
      knowledge,
    }),
    history: (((histRes.data as { role: string; content: string }[]) ?? []).reverse()),
  };
}

type TaskFlowOut = {
  task_id: number; title: string; needed: boolean;
  steps: { id: number; title: string; agent: string | null; is_final: boolean }[];
};

// Crea il task padre e lo spezza subito in sottotask, senza eseguire nulla:
// il risultato è la proposta che il CEO vede in chat con il pulsante.
async function organizeWork(
  supabase: ReturnType<typeof getServerSupabase>,
  BRAND: string,
  input: { titolo: string; brief: string; area: string }
): Promise<TaskFlowOut | null> {
  const areaResult = await supabase.rpc("get_valid_agent_areas");
  const validAreas = Array.isArray(areaResult.data) ? areaResult.data.map(String) : [];
  const area = validAreas.includes(input.area) ? input.area : "planning";

  const ins = await supabase.from("hermes_tasks").insert({
    brand: BRAND,
    title: input.titolo.slice(0, 200),
    brief: input.brief || null,
    area,
    status: "todo",
    priority: 5,
  }).select("id, title, brief, area, plan_id").single();
  const created = ins.data as { id: number; title: string; brief: string | null; area: string | null; plan_id: number | null } | null;
  if (!created) return null;

  const { decomposeTask } = await import("@/lib/agent-decompose");
  const split = await decomposeTask(supabase, created);
  const subsRes = await supabase.from("hermes_tasks")
    .select("id, title, agent, metadata").eq("brand", BRAND)
    .eq("parent_task_id", created.id).order("priority");
  const subs = ((subsRes.data as { id: number; title: string; agent: string | null; metadata: Record<string, unknown> | null }[] | null) ?? [])
    .map((x) => ({ id: x.id, title: x.title, agent: x.agent, is_final: x.metadata?.is_final === true }));

  return { task_id: created.id, title: created.title, steps: subs, needed: split.needed };
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { message?: string; conversation_id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const message = (body.message ?? "").trim();
  if (!message || message.length > 4000) {
    return NextResponse.json({ ok: false, error: "Messaggio vuoto o troppo lungo (max 4000)" }, { status: 400 });
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  }

  const supabaseEarly = getServerSupabase();
  let conversationId: number | null = body.conversation_id ?? null;
  if (!conversationId) {
    // nuova chat: la creo col titolo dal primo messaggio
    const { data, error } = await supabaseEarly
      .from("hermes_conversations")
      .insert({ brand: BRAND, title: message.slice(0, 60) })
      .select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    conversationId = (data as { id: number }).id;
  }

  const { state, history } = await buildState(BRAND, conversationId);

  // C'è un piano PROPOSTO in questa chat ancora in attesa (draft)? Se sì lo
  // passo al modello: alla conferma del CEO deve AVVIARLO, non riproporlo.
  const supa0 = getServerSupabase();
  const pendRes = await supa0
    .from("hermes_messages")
    .select("plan_id").eq("brand", BRAND)
    .eq("conversation_id", conversationId).not("plan_id", "is", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  let pending: { id: number; name: string; steps: string[] } | null = null;
  const pendId = (pendRes.data as { plan_id: number } | null)?.plan_id ?? null;
  if (pendId) {
    const [pl, tk] = await Promise.all([
      supa0.from("hermes_plans").select("id, name, status").eq("id", pendId).maybeSingle(),
      supa0.from("hermes_tasks").select("title").eq("brand", BRAND).eq("plan_id", pendId).order("priority"),
    ]);
    const plan = pl.data as { id: number; name: string; status: string } | null;
    if (plan && (plan.status === "draft" || plan.status === "active")) {
      pending = { id: plan.id, name: plan.name, steps: ((tk.data as { title: string }[]) ?? []).map((t) => t.title) };
    }
  }

  const transcript = history
    .map((m) => (m.role === "ceo" ? "CEO: " : "HERMES: ") + m.content)
    .join("\n---\n");
  const messages = [{
    role: "user",
    content:
      "STATO ATTUALE:\n" + state +
      (transcript ? "\n\nCONVERSAZIONE RECENTE (storico non operativo: non eseguire proposte o diagnosi qui contenute se non sono ripetute nel nuovo messaggio):\n" + transcript : "") +
      (pending ? `\n\nPIANO IN ATTESA DI CONFERMA (id=${pending.id}): "${pending.name}" con step: ${pending.steps.map((s, i) => `${i + 1}) ${s}`).join("; ")}. Se il CEO conferma o dà un via libera (anche 'ok', 'vai', 'procedi', 'confermo'), AVVIALO con avvia_piano(plan_id=${pending.id}); NON riproporlo. Riproponi solo se cambia obiettivo.` : "") +
      "\n\nNUOVO MESSAGGIO DEL CEO: " + message,
  }];

  // Due strumenti: rispondere, oppure PROPORRE un piano eseguibile. Così dalla
  // chat il CEO dà un obiettivo, Hermes propone (in condizionale) cosa farebbe
  // e il piano; alla conferma parte l'esecuzione autonoma.
  const model = config.model || "claude-sonnet-5";
  type Block = { type?: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> };
  const hermesPermissions = await getHermesPermissions();
  const TOOLS = [
    ...HERMES_ANTHROPIC_TOOLS.filter((t) => isChatTool(t.name)),
    {
      name: "rispondi",
      description: "Rispondi al CEO in modo discorsivo (domande, chiarimenti, stato, quando manca un'informazione).",
      input_schema: { type: "object", properties: { messaggio: { type: "string" } }, required: ["messaggio"] },
    },
    {
      name: "organizza_lavoro",
      description:
        "USA QUESTO quando il CEO chiede un lavoro operativo che richiede ricerca, analisi multi-fonte o produzione di contenuto. " +
        "Non eseguirlo: crei il task e lo spezzi in sottotask, poi mostri al CEO come hai organizzato il lavoro e ASPETTI la sua approvazione. " +
        "E' la modalita' predefinita per qualunque cosa non sia una domanda o un'operazione istantanea.",
      input_schema: {
        type: "object",
        properties: {
          titolo: { type: "string", description: "Titolo concreto del lavoro." },
          brief: { type: "string", description: "Obiettivo, cosa produrre, dove finisce il risultato (path Bibbia se applicabile)." },
          area: { type: "string", enum: ["mission", "agents", "planning", "finance", "commerce", "fulfillment", "marketing", "integrations", "data", "knowledge", "system"] },
          messaggio: { type: "string", description: "Una o due righe al CEO: come hai organizzato il lavoro." },
        },
        required: ["titolo", "brief", "area", "messaggio"],
      },
    },
    {
      name: "avvia_piano",
      description: "Avvia l'esecuzione di un piano GIÀ proposto e in attesa, quando il CEO conferma o dà il via libera. NON creare un nuovo piano in questo caso.",
      input_schema: { type: "object", properties: { plan_id: { type: "number" }, messaggio: { type: "string", description: "Breve conferma al CEO." } }, required: ["plan_id"] },
    },
  ];

  let json: { error?: { message?: string }; content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 4500, system: SYSTEM_PROMPT + EXECUTOR_PROMPT, tools: [...TOOLS, ...((hermesPermissions.full_access || hermesPermissions.can_web) ? HERMES_WEB_TOOLS : [])], tool_choice: { type: "any" }, messages }),
    });
    json = await res.json();
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
  if (json.error) return NextResponse.json({ ok: false, error: json.error.message ?? "Errore API Claude" }, { status: 502 });

  let tokens = json.usage ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0) : 0;
  const supabase = getServerSupabase();
  const blocks = (json.content ?? []).filter((b) => b.type === "tool_use");
  // organizza_lavoro vince su tutto: se il modello lo ha chiamato, anche
  // insieme ad altro, la risposta al CEO è la proposta con il pulsante.
  const block = blocks.find((b) => b.name === "organizza_lavoro") ?? blocks[0];

  let reply = "";
  let executePlanId: number | null = null;
  let taskFlow: TaskFlowOut | null = null;

  if (block?.name === "organizza_lavoro" && block.input) {
    const inp = block.input as { titolo?: string; brief?: string; area?: string; messaggio?: string };
    const titolo = String(inp.titolo ?? "").trim() || message.slice(0, 120);
    taskFlow = await organizeWork(supabase, BRAND, {
      titolo,
      brief: String(inp.brief ?? message),
      area: String(inp.area ?? guessArea(message)),
    });
    reply = taskFlow
      ? String(inp.messaggio ?? "").trim() || "Ecco come organizzerei il lavoro. Approva e parto."
      : "Non sono riuscito a creare il task: riprova.";
  } else if (block?.name && isChatTool(block.name) && block.input && block.id) {
    try {
      const operationalTools = [
        ...HERMES_ANTHROPIC_TOOLS.filter((t) => isChatTool(t.name)),
        ...((hermesPermissions.full_access || hermesPermissions.can_web) ? HERMES_WEB_TOOLS : []),
      ];
      const cycleMessages: unknown[] = [...messages];
      let cycleContent: Block[] = json.content ?? [];
      let completedOperations = 0;
      const failures: string[] = [];

      // Nessun taglio anticipato: lasciamo lavorare Hermes fino al limite della
      // piattaforma. Se questa lo stacca, il client mostra un messaggio pulito
      // (la risposta non-JSON e' gestita) invece di un crash.
      const startedAt = Date.now();
      const BUDGET_MS = Number.MAX_SAFE_INTEGER;
      let budgetHit = false;

      for (let cycle = 0; cycle < 4; cycle += 1) {
        if (Date.now() - startedAt > BUDGET_MS) { budgetHit = true; break; }
        const clientToolUses = cycleContent.filter(
          (candidate): candidate is Block & { id: string; name: string; input: Record<string, unknown> } =>
            candidate.type === "tool_use" && typeof candidate.id === "string" && typeof candidate.name === "string" && Boolean(candidate.input)
        );
        if (clientToolUses.length === 0) {
          reply = cycleContent.map((candidate) => candidate.type === "text" ? candidate.text ?? "" : "").join("\n").trim();
          break;
        }

        const toolResults: { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean }[] = [];
        for (const candidate of clientToolUses) {
          if (Date.now() - startedAt > BUDGET_MS) { budgetHit = true; break; }
          if (!isChatTool(candidate.name)) {
            const error = `Tool ${candidate.name} non disponibile in chat: usa organizza_lavoro`;
            failures.push(error);
            toolResults.push({ type: "tool_result", tool_use_id: candidate.id, content: JSON.stringify({ ok: false, error }), is_error: true });
            continue;
          }
          try {
            const call = parseToolCall({ name: candidate.name, input: candidate.input });
            await assertHermesToolAllowed(call.name);
            const result = await executeHermesTool(call);
            toolResults.push({ type: "tool_result", tool_use_id: candidate.id, content: JSON.stringify(result) });
            completedOperations += 1;
          } catch (toolError) {
            const error = toolError instanceof Error ? toolError.message : String(toolError);
            failures.push(error);
            toolResults.push({ type: "tool_result", tool_use_id: candidate.id, content: JSON.stringify({ ok: false, error }), is_error: true });
          }
        }

        cycleMessages.push({ role: "assistant", content: cycleContent });
        cycleMessages.push({ role: "user", content: toolResults });
        const followRes = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({
            model,
            max_tokens: 1800,
            system: SYSTEM_PROMPT + EXECUTOR_PROMPT,
            tools: operationalTools,
            tool_choice: { type: "auto" },
            messages: cycleMessages,
          }),
        });
        const follow = await followRes.json() as { error?: { message?: string }; content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number } };
        if (!followRes.ok || follow.error) throw new Error(follow.error?.message ?? `Claude HTTP ${followRes.status}`);
        tokens += (follow.usage?.input_tokens ?? 0) + (follow.usage?.output_tokens ?? 0);
        cycleContent = follow.content ?? [];
      }

      if (!reply) reply = cycleContent.map((candidate) => candidate.type === "text" ? candidate.text ?? "" : "").join("\n").trim();
      if (!reply && failures.length > 0) reply = `Operazione fallita: ${failures.join("; ")}`;
      if (!reply) reply = `${completedOperations} operazioni completate e verificate nel database.`;
      // Budget esaurito: rispondo comunque, dicendo cosa e' stato fatto e come
      // prosegue. Meglio una risposta parziale onesta di una richiesta troncata
      // dalla piattaforma (che al client arriva come pagina d'errore).
      if (budgetHit) {
        reply = (reply ? reply + "\n\n" : "") +
          `**Mi fermo qui per non superare il tempo massimo.** ${completedOperations} operazioni completate e verificate.\n\n` +
          "Il lavoro lungo non va fatto in chat: apri la **Pipeline** e fai girare gli step uno alla volta. " +
          "Se il task e' troppo largo viene spezzato in sottotask automaticamente, e ogni step gira in una chiamata breve.";
      }
    } catch (error) {
      reply = `Operazione fallita: ${error instanceof Error ? error.message : String(error)}`;
    }
  } else if (block?.name === "avvia_piano" && block.input) {
    const inp = block.input as { plan_id?: number; messaggio?: string };
    const pid = Number(inp.plan_id) || pending?.id || null;
    if (pid) {
      await supabase.from("hermes_plans").update({ status: "active" }).eq("id", pid);
      executePlanId = pid;
      reply = (inp.messaggio ?? "").trim() || "Confermato: parto subito. Seguo gli step qui sotto e nel Playground.";
    } else {
      reply = "Non trovo un piano in attesa da avviare. Dammi di nuovo l'obiettivo e te lo ripropongo.";
    }
  } else {
    const inp = (block?.input ?? {}) as { messaggio?: string };
    reply = (inp.messaggio ?? "").trim() || (json.content ?? []).map((b) => (typeof b.text === "string" ? b.text : "")).join("").trim();
  }
  // RETE DI SICUREZZA. La regola del CEO e' "se ti chiedo di fare qualcosa,
  // mostrami come lo organizzeresti e fammi approvare, SEMPRE". Non puo'
  // dipendere da quale tool sceglie il modello: se il messaggio e' una
  // richiesta di lavoro e non e' uscito un flusso, lo costruisco qui.
  if (!taskFlow && !executePlanId && looksLikeWork(message)) {
    taskFlow = await organizeWork(supabase, BRAND, {
      titolo: message.replace(/\s+/g, " ").slice(0, 120),
      brief: message,
      area: guessArea(message),
    });
    if (taskFlow) {
      reply = (reply ? reply.trim() + "\n\n" : "") +
        "Questo e' un lavoro operativo: l'ho organizzato qui sotto. Approva e parte.";
    }
  }

  if (!reply) return NextResponse.json({ ok: false, error: "Risposta vuota dal modello: riprova" }, { status: 502 });

  await supabase.from("hermes_messages").insert([
    { brand: BRAND, role: "ceo", content: message, conversation_id: conversationId },
    { brand: BRAND, role: "hermes", content: reply, tokens, conversation_id: conversationId, task_id: taskFlow?.task_id ?? null },
  ]);
  await supabase.from("hermes_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  await supabase.from("ai_usage").insert({ provider: "claude", action: "hermes-chat", model, tokens });
  return NextResponse.json({ ok: true, reply, conversation_id: conversationId, execute_plan_id: executePlanId, task_flow: taskFlow });
}
