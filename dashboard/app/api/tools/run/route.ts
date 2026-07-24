import { NextResponse } from "next/server";
import { findTool } from "@/lib/tools/registry";
import { runTool } from "@/lib/tools/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { category, tool, values } — esegue un tool del catalogo e salva la run.
export async function POST(req: Request) {
  let body: { category?: string; tool?: string; values?: Record<string, string>; client_ref?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.category || !body.tool) {
    return NextResponse.json({ ok: false, error: "category e tool richiesti" }, { status: 400 });
  }
  const spec = findTool(body.category, body.tool);
  if (!spec) return NextResponse.json({ ok: false, error: "Tool inesistente" }, { status: 404 });

  const values = body.values ?? {};
  const missing = spec.fields
    .filter((f) => f.required && !(values[f.name] ?? "").trim())
    .map((f) => f.label);
  if (missing.length > 0) {
    return NextResponse.json({ ok: false, error: `Campi obbligatori mancanti: ${missing.join(", ")}` }, { status: 400 });
  }

  const result = await runTool(spec, values, body.client_ref);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
