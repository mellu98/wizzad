import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { startRun, finishRun, setTaskStatus } from "@/lib/hermes-run";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
const ROUTE = "/api/hermes/knowledge/apply";

// POST { id, action: "apply" | "reject" }
// apply  -> snapshot della skill corrente (rollback), scrive il corpo proposto,
//           bump versione (o crea skill nuova), marca knowledge integrato.
// reject -> scarta la proposta.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: number; action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
  const supabase = getServerSupabase();

  // L'id viene dal browser: il brand è ciò che impedisce di applicare (o
  // scartare) la conoscenza di un altro cliente.
  const kRes = await supabase
    .from("hermes_knowledge")
    .select("id, title, status, proposed_skill, proposed_is_new, proposed_description, proposed_body, task_id")
    .eq("id", body.id).eq("brand", BRAND).maybeSingle();
  if (kRes.error) return NextResponse.json({ ok: false, error: kRes.error.message }, { status: 500 });
  const k = kRes.data as {
    title: string; status: string; proposed_skill: string | null;
    proposed_is_new: boolean; proposed_description: string | null; proposed_body: string | null; task_id: number | null;
  } | null;
  if (!k) return NextResponse.json({ ok: false, error: "Conoscenza inesistente" }, { status: 404 });

  const runId = await startRun(supabase, {
    brand: BRAND, task_id: k.task_id, kind: body.action === "reject" ? "knowledge-reject" : "knowledge-apply",
    route: ROUTE, model: "", input_summary: `${body.action ?? "apply"}: ${k.title} -> ${k.proposed_skill ?? "?"}`, ref: { knowledge_id: body.id },
  });

  if (body.action === "reject") {
    await supabase.from("hermes_knowledge").update({ status: "scartato" }).eq("id", body.id).eq("brand", BRAND);
    await finishRun(supabase, runId, { status: "success", output_summary: "Proposta scartata dal CEO." });
    await setTaskStatus(supabase, k.task_id, "done");
    await supabase.from("hermes_events").insert({
      brand: BRAND, kind: "knowledge", title: `Proposta scartata: ${k.title}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (k.status !== "analizzato" || !k.proposed_skill || !k.proposed_body) {
    await finishRun(supabase, runId, { status: "error", error: "Nessuna proposta pronta da applicare" });
    return NextResponse.json({ ok: false, error: "Nessuna proposta pronta da applicare" }, { status: 400 });
  }

  if (k.proposed_is_new) {
    // skill nuova: inserisci (o no-op se il nome esiste già)
    const { error } = await supabase.from("hermes_skills").insert({
      name: k.proposed_skill,
      description: k.proposed_description ?? "Skill generata da knowledge integrata.",
      body: k.proposed_body,
      version: 1,
    });
    if (error && !/duplicate|unique/i.test(error.message)) {
      await finishRun(supabase, runId, { status: "error", error: error.message });
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
  } else {
    const sRes = await supabase.from("hermes_skills").select("body, version").eq("name", k.proposed_skill).single();
    if (sRes.error) { await finishRun(supabase, runId, { status: "error", error: sRes.error.message }); return NextResponse.json({ ok: false, error: sRes.error.message }, { status: 500 }); }
    const cur = sRes.data as { body: string; version: number };
    // snapshot per rollback
    await supabase.from("hermes_skill_versions").insert({
      skill_name: k.proposed_skill, version: cur.version, body: cur.body,
      note: `pre-integrazione: ${k.title}`,
    });
    const { error } = await supabase.from("hermes_skills").update({
      body: k.proposed_body, version: cur.version + 1, updated_at: new Date().toISOString(),
    }).eq("name", k.proposed_skill);
    if (error) { await finishRun(supabase, runId, { status: "error", error: error.message }); return NextResponse.json({ ok: false, error: error.message }, { status: 500 }); }
  }

  await supabase.from("hermes_knowledge").update({ status: "integrato" }).eq("id", body.id).eq("brand", BRAND);
  await finishRun(supabase, runId, { status: "success", output_summary: `Skill ${k.proposed_skill} aggiornata${k.proposed_is_new ? " (nuova)" : " (nuova versione)"}.` });
  await setTaskStatus(supabase, k.task_id, "done");
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement",
    title: `Skill aggiornata: ${k.proposed_skill}`,
    body: `Integrata la knowledge "${k.title}"${k.proposed_is_new ? " (skill nuova)" : " (nuova versione)"}.`,
    ref: { knowledge_id: body.id, skill: k.proposed_skill },
  });

  return NextResponse.json({ ok: true });
}
