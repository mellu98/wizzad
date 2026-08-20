import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { path, content } — salva una sezione della Bibbia.
// Il CEO scrive dalla dashboard; gli agenti Hermes NON passano da qui
// (le sezioni locked restano modificabili solo dall'umano per costituzione).
//
// Il brand viene dalla SESSIONE, non dal corpo: prima lo si accettava dal
// client, e mandare il nome di un altro tenant riscriveva la SUA Bibbia —
// posizionamento, prodotto, avatar — senza lasciare traccia di chi fosse
// stato. Un brand dichiarato dal browser è una preferenza, non un permesso.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { path?: string; content?: string; folder_id?: number | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const { path, content } = body;
  if (!path || typeof content !== "string") {
    return NextResponse.json({ ok: false, error: "Campi richiesti: path, content" }, { status: 400 });
  }
  if (content.length > 100_000) {
    return NextResponse.json({ ok: false, error: "Contenuto troppo lungo (max 100KB)" }, { status: 400 });
  }
  const supabase = getServerSupabase();
  // La stessa sezione esiste a livello brand e nelle cartelle: il folder_id
  // decide QUALE si sta scrivendo. Senza filtro si scriverebbero entrambe.
  let q = supabase
    .from("bibbia_sections")
    .update({ content, updated_at: new Date().toISOString() })
    .eq("brand", BRAND)
    .eq("path", path);
  q = Number(body.folder_id) ? q.eq("folder_id", Number(body.folder_id)) : q.is("folder_id", null);
  const { error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
