import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool, modelForTier, type ToolDef } from "@/lib/agents";
import { startRun, finishRun } from "@/lib/hermes-run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";
const ROUTE = "/api/hermes/orchestrate/report";

const TOOL: ToolDef = {
  name: "report_piano",
  description: "Sintetizza il report finale del piano per il CEO.",
  input_schema: {
    type: "object",
    properties: {
      report: { type: "string", description: "Report in markdown: risultato, cosa è stato prodotto per step, punti aperti, prossimi passi consigliati." },
    },
    required: ["report"],
  },
};

// POST { plan_id }
export async function POST(req: Request) {
  let body: { plan_id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.plan_id) return NextResponse.json({ ok: false, error: "plan_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [planRes, tasksRes, costRes, lastTaskRes] = await Promise.all([
    supabase.from("hermes_plans").select("name, description, last_report, report_at").eq("id", body.plan_id).single(),
    supabase.from("hermes_tasks").select("title, status, agent, output").eq("plan_id", body.plan_id).order("priority"),
    supabase.from("v_hermes_plan_cost").select("tokens, cost_eur").eq("plan_id", body.plan_id).maybeSingle(),
    supabase.from("hermes_tasks").select("updated_at").eq("plan_id", body.plan_id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (planRes.error) return NextResponse.json({ ok: false, error: planRes.error.message }, { status: 404 });
  const plan = planRes.data as { name: string; description: string | null; last_report: string | null; report_at: string | null };
  const tasks = (tasksRes.data as { title: string; status: string; agent: string | null; output: string | null }[]) ?? [];
  const cost = costRes.data as { tokens: number; cost_eur: number } | null;

  // Piano senza task: nessun report (niente chiamata al modello, niente costo).
  if (tasks.length === 0) {
    await supabase.from("hermes_plans").update({ status: "done", last_report: "Piano senza task: nulla da eseguire.", report_at: new Date().toISOString() }).eq("id", body.plan_id);
    return NextResponse.json({ ok: true, report: "Piano senza task: nulla da eseguire.", cost_eur: 0, tokens: 0, empty: true });
  }

  // IDEMPOTENZA: se esiste già un report e nessun task è cambiato da allora,
  // restituisci quello salvato senza ri-chiamare il modello (stop allo spreco).
  const lastTaskAt = (lastTaskRes.data as { updated_at: string } | null)?.updated_at ?? null;
  if (plan.last_report && plan.report_at && (!lastTaskAt || new Date(lastTaskAt) <= new Date(plan.report_at))) {
    return NextResponse.json({ ok: true, report: plan.last_report, cost_eur: Number(cost?.cost_eur ?? 0), tokens: Number(cost?.tokens ?? 0), cached: true });
  }

  const runId = await startRun(supabase, { brand: BRAND, task_id: null, kind: "orchestrate-report", route: ROUTE, model: "", input_summary: `Report piano ${body.plan_id}` });
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) { await finishRun(supabase, runId, { status: "error", error: "API key mancante" }); return NextResponse.json({ ok: false, error: "Configura la Anthropic API key" }, { status: 400 }); }
  // report = sintesi economica: modello veloce (haiku) e contesto ridotto per
  // tagliare i costi (era ~5k token/report su opus).
  const model = modelForTier("fast", config.model || "");

  // Audit FATTUALE calcolato in codice (verificabile, non "a sensazione").
  const byStatus = tasks.reduce<Record<string, number>>((a, t) => { a[t.status] = (a[t.status] ?? 0) + 1; return a; }, {});
  const doneN = (byStatus.done ?? 0) + (byStatus.review ?? 0);
  const audit = `**Verifica (dati reali):** ${doneN}/${tasks.length} step chiusi · stati ${JSON.stringify(byStatus)} · costo ${cost ? `${cost.tokens} token · € ${Number(cost.cost_eur).toFixed(4)}` : "n/d"}.`;

  // GATE anti-spreco: se NESSUN task è davvero completato, niente report LLM.
  if (doneN === 0) {
    const canned = `${audit}\n\nNessuno step è stato completato: non genero un report (risparmio token). Sblocca/riesegui i task oppure rivedi il piano.`;
    await finishRun(supabase, runId, { status: "success", model, output_summary: canned.slice(0, 400) });
    await supabase.from("hermes_plans").update({ last_report: canned, report_at: new Date().toISOString() }).eq("id", body.plan_id);
    return NextResponse.json({ ok: true, report: canned, cost_eur: Number(cost?.cost_eur ?? 0), tokens: Number(cost?.tokens ?? 0), gated: true });
  }

  const tasksCtx = tasks.map((t, i) => `${i + 1}. [${t.status}] ${t.title} (agente: ${t.agent ?? "—"})\n${(t.output ?? "(nessun output)").slice(0, 700)}`).join("\n\n");
  const system = "Sei Hermes: scrivi al CEO un report finale BREVE e concreto di un piano. In italiano, markdown, max ~10 righe, niente fronzoli.";
  const userMsg = `PIANO: ${plan.name}\n${plan.description?.slice(0, 300) ?? ""}\n\nESITO STEP:\n${tasksCtx}\n\n${audit}\n\nScrivi il report (risultato, cosa manca, prossimo passo).`;

  const r = await callTool({ apiKey: secrets.api_key, model, system, userMsg, tool: TOOL, maxTokens: 1200 });
  if (!r.ok || !r.input) { await finishRun(supabase, runId, { status: "error", model, input_tokens: r.inTok || null, output_tokens: r.outTok || null, error: r.error ?? "Report fallito" }); return NextResponse.json({ ok: false, error: r.error ?? "Report fallito" }, { status: 502 }); }
  const report = `${audit}\n\n${String((r.input as { report?: string }).report ?? "").trim()}`;

  await finishRun(supabase, runId, { status: "success", model, input_tokens: r.inTok, output_tokens: r.outTok, output_summary: report.slice(0, 1200) });
  // marca 'done' solo se TUTTI i task sono chiusi (done/review); se ci sono
  // task todo/blocked il piano resta 'active' (non fingere il completamento).
  const unfinished = tasks.some((t) => t.status === "todo" || t.status === "blocked" || t.status === "in_progress");
  await supabase.from("hermes_plans").update({ last_report: report, report_at: new Date().toISOString(), ...(unfinished ? {} : { status: "done" }) }).eq("id", body.plan_id);
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "task_done", title: `Report piano: ${plan.name}`, body: report.slice(0, 500), ref: { plan_id: body.plan_id, run_id: runId } });

  return NextResponse.json({ ok: true, report, cost_eur: Number(cost?.cost_eur ?? 0), tokens: Number(cost?.tokens ?? 0) });
}
