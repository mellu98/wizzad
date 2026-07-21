import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

// POST { id, action: "apply" | "reject" }
// apply  -> snapshot della skill corrente (rollback), scrive il corpo proposto,
//           bump versione (o crea skill nuova), marca knowledge integrato.
// reject -> scarta la proposta.
export async function POST(req: Request) {
  let body: { id?: number; action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
  const supabase = getServerSupabase();

  const kRes = await supabase
    .from("hermes_knowledge")
    .select("id, title, status, proposed_skill, proposed_is_new, proposed_description, proposed_body")
    .eq("id", body.id).single();
  if (kRes.error) return NextResponse.json({ ok: false, error: kRes.error.message }, { status: 404 });
  const k = kRes.data as {
    title: string; status: string; proposed_skill: string | null;
    proposed_is_new: boolean; proposed_description: string | null; proposed_body: string | null;
  };

  if (body.action === "reject") {
    await supabase.from("hermes_knowledge").update({ status: "scartato" }).eq("id", body.id);
    await supabase.from("hermes_events").insert({
      brand: BRAND, kind: "knowledge", title: `Proposta scartata: ${k.title}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (k.status !== "analizzato" || !k.proposed_skill || !k.proposed_body) {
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
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
  } else {
    const sRes = await supabase.from("hermes_skills").select("body, version").eq("name", k.proposed_skill).single();
    if (sRes.error) return NextResponse.json({ ok: false, error: sRes.error.message }, { status: 500 });
    const cur = sRes.data as { body: string; version: number };
    // snapshot per rollback
    await supabase.from("hermes_skill_versions").insert({
      skill_name: k.proposed_skill, version: cur.version, body: cur.body,
      note: `pre-integrazione: ${k.title}`,
    });
    const { error } = await supabase.from("hermes_skills").update({
      body: k.proposed_body, version: cur.version + 1, updated_at: new Date().toISOString(),
    }).eq("name", k.proposed_skill);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  await supabase.from("hermes_knowledge").update({ status: "integrato" }).eq("id", body.id);
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement",
    title: `Skill aggiornata: ${k.proposed_skill}`,
    body: `Integrata la knowledge "${k.title}"${k.proposed_is_new ? " (skill nuova)" : " (nuova versione)"}.`,
    ref: { knowledge_id: body.id, skill: k.proposed_skill },
  });

  return NextResponse.json({ ok: true });
}
