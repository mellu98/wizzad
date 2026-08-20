import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("bibbia_proposals")
    .select("id, section_path, section_title, title, proposed_content, rationale, source_agent, created_at")
    .eq("brand", BRAND).eq("status", "pending").order("created_at", { ascending: false }).limit(30);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, proposals: data ?? [] });
}

// POST { id, action: "approve" | "reject" }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { id?: number; action?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.id || !body.action) return NextResponse.json({ ok: false, error: "id e action richiesti" }, { status: 400 });
  const supabase = getServerSupabase();

  // L'id arriva dal browser: senza il brand, mandarne uno altrui faceva
  // leggere la proposta di un altro cliente — e approvandola se ne copiava il
  // contenuto nella PROPRIA Bibbia. Una riga sola non è una riga mia.
  const pRes = await supabase.from("bibbia_proposals").select("*").eq("id", body.id).eq("brand", BRAND).maybeSingle();
  if (pRes.error) return NextResponse.json({ ok: false, error: pRes.error.message }, { status: 500 });
  const p = pRes.data as { section_path: string; title: string; proposed_content: string; status: string } | null;
  if (!p) return NextResponse.json({ ok: false, error: "Proposta inesistente" }, { status: 404 });
  if (p.status !== "pending") return NextResponse.json({ ok: true, already: true });

  if (body.action === "reject") {
    await supabase.from("bibbia_proposals").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("id", body.id).eq("brand", BRAND);
    return NextResponse.json({ ok: true });
  }

  // approve → scrive il contenuto nella sezione della Bibbia (append se già presente)
  const secRes = await supabase.from("bibbia_sections").select("id, content").eq("brand", BRAND).eq("path", p.section_path).maybeSingle();
  const sec = secRes.data as { id: number; content: string | null } | null;
  if (sec) {
    const merged = (sec.content && sec.content.trim())
      ? `${sec.content.trim()}\n\n---\n### ${p.title}\n${p.proposed_content}`
      : `### ${p.title}\n${p.proposed_content}`;
    await supabase.from("bibbia_sections").update({ content: merged }).eq("id", sec.id).eq("brand", BRAND);
  }
  await supabase.from("bibbia_proposals").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", body.id).eq("brand", BRAND);
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "improvement", title: `Proposta approvata in Bibbia: ${p.title}`, body: `Sezione ${p.section_path}${sec ? "" : " (sezione non trovata: contenuto non applicato)"}.` });
  return NextResponse.json({ ok: true, applied: !!sec });
}
