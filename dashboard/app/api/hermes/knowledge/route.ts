import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { title, kind, content, target_skill? } — inbox knowledge per il ciclo Improve
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { title?: string; kind?: string; content?: string; target_skill?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.title || !body.content || !["sop", "script", "nota", "link"].includes(body.kind ?? "")) {
    return NextResponse.json({ ok: false, error: "Richiesti: title, content, kind (sop|script|nota|link)" }, { status: 400 });
  }
  if (body.content.length > 200_000) {
    return NextResponse.json({ ok: false, error: "Contenuto troppo lungo (max 200KB)" }, { status: 400 });
  }
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("hermes_knowledge").insert({
    brand: BRAND, target_skill: body.target_skill || null, kind: body.kind,
    title: body.title, content: body.content,
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "knowledge",
    title: "Knowledge ricevuta: " + body.title,
    body: body.target_skill ? "Da integrare in skill: " + body.target_skill : "Skill di destinazione da decidere",
  });
  return NextResponse.json({ ok: true, id: (data as { id: number }).id });
}
