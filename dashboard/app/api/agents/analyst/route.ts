import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const AGENT = "analista-pnl";

const SYSTEM_PROMPT =
  "Sei l'analista dati di Jarvis, il tracker P&L del brand ONYX (DTC italiano, pagamenti carta + contrassegno/COD). " +
  "Rispondi SOLO usando i dati forniti, in italiano, conciso e concreto. " +
  "Ricorda: il fatturato COD si riconosce solo alla consegna. " +
  "Se un dato non è disponibile, dillo chiaramente. " +
  "Sei in modalità analisi: produci insight actionable.";

const n = (v: number | null | undefined) => Number(v ?? 0);

async function startRunStep(
  supabase: ReturnType<typeof getServerSupabase>,
  runId: number,
  step: string
) {
  const { data } = await supabase
    .from("agent_run_steps")
    .insert({
      run_id: runId,
      agent: AGENT,
      step,
      area: "finance",
      status: "running",
    })
    .select("id")
    .single();
  return data?.id ? Number(data.id) : null;
}

async function finishRunStep(
  supabase: ReturnType<typeof getServerSupabase>,
  stepId: number | null,
  status: "done" | "error",
  detail: Record<string, unknown> = {}
) {
  if (!stepId) return;
  await supabase
    .from("agent_run_steps")
    .update({
      status,
      detail,
      finished_at: new Date().toISOString(),
    })
    .eq("id", stepId);
}

async function buildContext(BRAND: string): Promise<string> {
  const supabase = getServerSupabase();
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceIso = since.toISOString().slice(0, 10);

  const [monthlyRes, dailyRes, statusRes, collectionRes, refsRes, mapRes, incassatoRes] = await Promise.all([
    supabase.from("v_monthly_pnl").select("*").eq("brand", BRAND).order("month", { ascending: false }),
    supabase
      .from("v_daily_pnl")
      .select("*")
      .eq("brand", BRAND)
      .gte("date", sinceIso)
      .order("date", { ascending: true }),
    supabase.from("orders").select("cod_status").eq("brand", BRAND).eq("channel", "cod"),
    supabase.from("v_cod_collection_rate").select("*").eq("brand", BRAND).maybeSingle(),
    supabase.from("widrop_events").select("order_ref").not("order_ref", "is", null).limit(3000),
    supabase.from("widrop_order_map").select("widrop_id").limit(3000),
    supabase
      .from("v_daily_incassato")
      .select("incassato_reale, previsto_pending")
      .eq("brand", BRAND)
      .gte("date", sinceIso),
  ]);

  const codCounts: Record<string, number> = {};
  for (const r of (statusRes.data as { cod_status: string | null }[] | null) ?? []) {
    const key = r.cod_status ?? "null";
    codCounts[key] = (codCounts[key] ?? 0) + 1;
  }

  const refs = new Set(((refsRes.data as { order_ref: string }[] | null) ?? []).map((r) => r.order_ref));
  const mapped = new Set(((mapRes.data as { widrop_id: string }[] | null) ?? []).map((r) => r.widrop_id));
  const widropUnmatched = [...refs].filter((r) => !mapped.has(r)).length;

  let incassatoReale = 0;
  let previstoPending = 0;
  for (const r of (incassatoRes.data as { incassato_reale: number; previsto_pending: number }[] | null) ?? []) {
    incassatoReale += n(r.incassato_reale);
    previstoPending += n(r.previsto_pending);
  }

  const context = {
    monthly_pnl: monthlyRes.data ?? [],
    daily_pnl_last_30d: dailyRes.data ?? [],
    cod_status_counts: codCounts,
    cod_collection_rate: collectionRes.data ?? null,
    widrop_orders_unmatched: widropUnmatched,
    incassato_ultimi_30gg: {
      incassato_reale: incassatoReale,
      previsto_pending: previstoPending,
    },
  };
  return JSON.stringify(context);
}

type RawInsight = {
  severity?: string;
  title?: string;
  body?: string;
  suggestion?: string;
};

function parseInsights(text: string): RawInsight[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 6);
  } catch {
    return [];
  }
}

export async function POST() {
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" },
      { status: 400 }
    );
  }

  const supabase = getServerSupabase();
  const { data: runRow, error: runErr } = await supabase
    .from("agent_runs")
    .insert({
      brand: BRAND,
      agent: AGENT,
      status: "running",
      meta: { area: "finance", trigger: "manual" },
    })
    .select("id")
    .single();
  if (runErr || !runRow) {
    return NextResponse.json(
      { ok: false, error: runErr?.message ?? "Impossibile creare la run" },
      { status: 500 }
    );
  }
  const runId = runRow.id as number;
  let activeStepId: number | null = null;

  try {
    activeStepId = await startRunStep(
      supabase,
      runId,
      "Raccolta metriche P&L, COD e fulfillment"
    );
    const context = await buildContext(BRAND);
    await finishRunStep(supabase, activeStepId, "done", {
      window_days: 30,
      sources: 7,
    });

    activeStepId = await startRunStep(
      supabase,
      runId,
      "Analisi anomalie e opportunità"
    );
    const userPrompt =
      "DATI:\n" +
      context +
      '\n\nRispondi ESCLUSIVAMENTE con un array JSON valido (nessun testo prima o dopo) di massimo 6 insight: [{"severity":"info|warn|crit","title":"...","body":"...","suggestion":"..."}] in italiano. ' +
      "Focus: dove si perde denaro, anomalie nei dati, opportunità di miglioramento concrete.";

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: config.model || "claude-sonnet-5",
        max_tokens: 1500,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");

    await finishRunStep(supabase, activeStepId, "done", {
      model: config.model || "claude-sonnet-5",
    });
    activeStepId = await startRunStep(
      supabase,
      runId,
      "Salvataggio insight e telemetria"
    );

    const text: string = json.content?.[0]?.text ?? "";
    const raw = parseInsights(text);
    const insights = raw.map((i) => ({
      agent: AGENT,
      run_id: runId,
      severity: (["info", "warn", "crit"].includes(i.severity ?? "") ? i.severity : "info") as
        | "info"
        | "warn"
        | "crit",
      title: i.title ?? "Insight",
      body: i.body ?? "",
      suggestion: i.suggestion ?? "",
    }));

    if (insights.length > 0) {
      const { error: insErr } = await supabase.from("agent_insights").insert(insights);
      if (insErr) throw insErr;
    }

    const tokens = json.usage
      ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0)
      : null;

    await supabase
      .from("agent_runs")
      .update({
        status: "done",
        summary: `${insights.length} insight generati`,
        tokens,
        finished_at: new Date().toISOString(),
      })
      .eq("id", runId);

    await finishRunStep(supabase, activeStepId, "done", {
      insights: insights.length,
      tokens,
    });
    activeStepId = null;

    await supabase.from("ai_usage").insert({
      provider: "claude",
      action: "analysis",
      model: config.model || "claude-sonnet-5",
      tokens,
    });

    return NextResponse.json({ ok: true, insights });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await finishRunStep(supabase, activeStepId, "error", { error: msg });
    await supabase
      .from("agent_run_steps")
      .update({
        status: "error",
        detail: { error: msg },
        finished_at: new Date().toISOString(),
      })
      .eq("run_id", runId)
      .eq("status", "running");
    await supabase
      .from("agent_runs")
      .update({ status: "error", error: msg, finished_at: new Date().toISOString() })
      .eq("id", runId);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [runRes, insightsRes] = await Promise.all([
    supabase
      .from("agent_runs")
      .select("*").eq("brand", BRAND)
      .eq("agent", AGENT)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("agent_insights")
      .select("*")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return NextResponse.json({
    lastRun: runRes.data ?? null,
    insights: insightsRes.data ?? [],
  });
}
