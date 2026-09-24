import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool } from "@/lib/agents";
import { findTool } from "@/lib/tools/registry";
import { categoriaConcessa } from "@/lib/tools/concesso";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { category, tool } — compila il brief partendo dal brand attivo.
// Usa la Bibbia come verità; dove manca il dato propone un valore di partenza
// coerente (il CEO lo vede e lo corregge prima di lanciare).
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { category?: string; tool?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.category || !body.tool) return NextResponse.json({ ok: false, error: "category e tool richiesti" }, { status: 400 });
  const spec = findTool(body.category, body.tool);
  // Fuori piano (o fuori perimetro) un tool non esiste: stessa risposta.
  if (!spec || !(await categoriaConcessa(body.category, BRAND))) {
    return NextResponse.json({ ok: false, error: "Tool inesistente" }, { status: 404 });
  }

  const supabase = getServerSupabase();
  const { data } = await supabase
    .from("bibbia_sections")
    .select("path, title, content")
    .eq("brand", BRAND)
    .order("path");
  const sections = (data as { path: string; title: string; content: string | null }[] | null) ?? [];
  const filled = sections.filter((s) => (s.content ?? "").trim().length > 30);
  const bibbiaCtx = filled.length
    ? filled.map((s) => `### ${s.title} (${s.path})\n${(s.content ?? "").slice(0, 2200)}`).join("\n\n")
    : "(la Bibbia del brand è ancora vuota)";

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return NextResponse.json({ ok: false, error: "API key Anthropic mancante" }, { status: 400 });

  // Schema dinamico: una proprietà per ogni campo del brief di QUESTO tool.
  const properties: Record<string, unknown> = {};
  for (const f of spec.fields) {
    properties[f.name] = f.type === "chips"
      ? { type: "string", enum: f.options ?? [], description: f.label }
      : { type: "string", description: `${f.label}. ${f.hint ?? ""}`.trim() };
  }
  const TOOL = {
    name: "compila_brief",
    description: "Restituisce il brief compilato per il tool richiesto.",
    input_schema: {
      type: "object" as const,
      properties: {
        ...properties,
        note: { type: "string", description: "Una riga: cosa hai preso dalla Bibbia e cosa hai invece ipotizzato." },
      },
      required: spec.fields.filter((f) => f.required).map((f) => f.name),
    },
  };

  const system =
    "Compili il brief di uno strumento operativo per un e-commerce DTC italiano in contrassegno. " +
    "Usa la Bibbia del brand come VERITÀ: prodotto, prezzo, target, tono. " +
    "Dove la Bibbia non dice nulla, proponi un valore di partenza plausibile e coerente col prodotto — il CEO lo correggerà. " +
    "Non inventare dati spacciandoli per certi: nel campo `note` distingui ciò che viene dalla Bibbia da ciò che hai ipotizzato. " +
    "Per i campi a scelta multipla usa ESATTAMENTE una delle opzioni ammesse. Scrivi in italiano, conciso e concreto.";
  const userMsg =
    `BIBBIA DEL BRAND:\n${bibbiaCtx}\n\n` +
    `STRUMENTO DA COMPILARE: ${spec.name} — ${spec.description}\n\n` +
    `CAMPI:\n${spec.fields.map((f) => `- ${f.name} (${f.label})${f.options ? ` [opzioni: ${f.options.join(" | ")}]` : ""}${f.max ? ` [max ${f.max} caratteri]` : ""}`).join("\n")}\n\n` +
    "Compila il brief.";

  const r = await callTool({
    apiKey: secrets.api_key,
    model: "claude-sonnet-5",
    system, userMsg, tool: TOOL, maxTokens: 1500,
  });
  if (!r.ok || !r.input) return NextResponse.json({ ok: false, error: r.error ?? "Compilazione fallita" }, { status: 502 });

  const input = r.input as Record<string, unknown>;
  const values: Record<string, string> = {};
  for (const f of spec.fields) {
    const v = input[f.name];
    if (typeof v === "string" && v.trim()) values[f.name] = f.max ? v.slice(0, f.max) : v;
  }
  return NextResponse.json({
    ok: true,
    values,
    note: typeof input.note === "string" ? input.note : null,
    bibbiaUsed: filled.length,
  });
}
