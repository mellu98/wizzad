import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { findTool } from "@/lib/tools/registry";
import { depositaInBibbia } from "@/lib/tools/deposita";

export const dynamic = "force-dynamic";

// POST { runId } — deposita l'output di una run nella sezione della Bibbia
// che il tool dichiara. È il passo che rende la sequenza di lancio una cosa
// che si ACCUMULA invece di ripartire da zero a ogni tool.
export async function POST(req: Request) {
  let body: { runId?: number };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const runId = Number(body.runId);
  if (!Number.isFinite(runId)) {
    return NextResponse.json({ ok: false, error: "runId mancante" }, { status: 400 });
  }

  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("tool_runs")
    .select("id, category, tool_id, tool_name, output, status")
    .eq("brand", BRAND).eq("id", runId).maybeSingle();
  const run = data as {
    id: number; category: string; tool_id: string; tool_name: string;
    output: string | null; status: string;
  } | null;

  if (!run) return NextResponse.json({ ok: false, error: "Esecuzione inesistente" }, { status: 404 });
  if (run.status !== "done" || !(run.output ?? "").trim()) {
    return NextResponse.json({ ok: false, error: "Questa esecuzione non ha prodotto un output da depositare." }, { status: 400 });
  }

  const spec = findTool(run.category, run.tool_id);
  if (!spec?.deposita) {
    return NextResponse.json({
      ok: false,
      error: "Questo tool non dichiara una sezione della Bibbia: il suo output è un deliverable, non conoscenza di brand.",
    }, { status: 400 });
  }

  const esito = await depositaInBibbia({
    path: spec.deposita.path,
    contenuto: run.output ?? "",
    motivo: `${run.tool_name} (esecuzione ${run.id})`,
    attore: `tool:${run.tool_id}`,
  });

  return NextResponse.json(esito, { status: esito.ok ? 200 : 500 });
}
