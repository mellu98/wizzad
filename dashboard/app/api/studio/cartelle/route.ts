import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Le cartelle dei progetti: più prodotti nello stesso brand, o test staccati
// che non devono mescolarsi. Ogni cartella usa la Bibbia del brand oppure ne
// ha una propria — e l'AI dei progetti dentro legge solo quella.

export async function GET() {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const [fRes, pRes] = await Promise.all([
    supabase.from("studio_folders").select("id, name, note, bibbia_mode").eq("brand", brand).order("created_at"),
    supabase.from("studio_projects").select("id, folder_id").eq("brand", brand),
  ]);
  const cartelle = (fRes.data as { id: number; name: string; note: string | null; bibbia_mode: string }[]) ?? [];
  const progetti = (pRes.data as { id: number; folder_id: number | null }[]) ?? [];
  return NextResponse.json({
    ok: true,
    cartelle: cartelle.map((c) => ({ ...c, progetti: progetti.filter((p) => p.folder_id === c.id).length })),
    senza_cartella: progetti.filter((p) => p.folder_id == null).length,
  });
}

export async function POST(req: Request) {
  let body: { azione?: string; nome?: string; cartella_id?: number; progetto_id?: number; folder_id?: number | null; bibbia?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();
  const brand = await brandAttivo();

  if (body.azione === "crea") {
    const nome = String(body.nome ?? "").trim();
    if (!nome) return NextResponse.json({ ok: false, error: "Il nome serve" }, { status: 400 });
    const modo = body.bibbia === "propria" ? "propria" : "brand";
    const { data, error } = await supabase.from("studio_folders")
      .insert({ brand, name: nome, bibbia_mode: modo }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const id = (data as { id: number }).id;

    // La Bibbia propria nasce con la STESSA struttura del brand, vuota: le
    // sezioni sono il modo di lavorare, il contenuto è della cartella.
    if (modo === "propria") {
      const seed = await supabase.from("bibbia_sections").select("section_group, path, title, hint, locked")
        .eq("brand", brand).is("folder_id", null);
      const sezioni = (seed.data as { section_group: string; path: string; title: string; hint: string | null; locked: boolean }[]) ?? [];
      if (sezioni.length > 0) {
        const ins = await supabase.from("bibbia_sections").insert(sezioni.map((s) => ({
          brand, folder_id: id, section_group: s.section_group, path: s.path,
          title: s.title, hint: s.hint, locked: s.locked, content: "",
        })));
        if (ins.error) return NextResponse.json({ ok: false, error: `Cartella creata ma Bibbia non seminata: ${ins.error.message}` }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true, id, bibbia: modo });
  }

  if (body.azione === "rinomina") {
    const nome = String(body.nome ?? "").trim();
    if (!body.cartella_id || !nome) return NextResponse.json({ ok: false, error: "cartella_id e nome obbligatori" }, { status: 400 });
    const { error } = await supabase.from("studio_folders").update({ name: nome }).eq("id", body.cartella_id).eq("brand", brand);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // La Bibbia propria si può attivare anche dopo: nasce vuota in quel momento.
  if (body.azione === "bibbia_propria") {
    if (!body.cartella_id) return NextResponse.json({ ok: false, error: "cartella_id mancante" }, { status: 400 });
    const [seed, esistenti] = await Promise.all([
      supabase.from("bibbia_sections").select("section_group, path, title, hint, locked")
        .eq("brand", brand).is("folder_id", null),
      supabase.from("bibbia_sections").select("path").eq("brand", brand).eq("folder_id", body.cartella_id),
    ]);
    const giaFatte = new Set((((esistenti.data as { path: string }[]) ?? [])).map((x) => x.path));
    const sezioni = (((seed.data as { section_group: string; path: string; title: string; hint: string | null; locked: boolean }[]) ?? []))
      .filter((s) => !giaFatte.has(s.path));
    if (sezioni.length > 0) {
      const ins = await supabase.from("bibbia_sections").insert(sezioni.map((s) => ({
        brand, folder_id: body.cartella_id, section_group: s.section_group, path: s.path,
        title: s.title, hint: s.hint, locked: s.locked, content: "",
      })));
      if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
    }
    const { error } = await supabase.from("studio_folders").update({ bibbia_mode: "propria" }).eq("id", body.cartella_id).eq("brand", brand);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    if (!body.cartella_id) return NextResponse.json({ ok: false, error: "cartella_id mancante" }, { status: 400 });
    // I progetti NON si toccano: tornano «senza cartella». La Bibbia della
    // cartella invece se ne va con lei (cascade): era sua.
    const { error } = await supabase.from("studio_folders").delete().eq("id", body.cartella_id).eq("brand", brand);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "assegna") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const fid = Number(body.folder_id) || null;
    if (fid) {
      const f = await supabase.from("studio_folders").select("id").eq("id", fid).eq("brand", brand).maybeSingle();
      if (!f.data) return NextResponse.json({ ok: false, error: "Cartella inesistente" }, { status: 404 });
    }
    const { error } = await supabase.from("studio_projects")
      .update({ folder_id: fid, updated_at: new Date().toISOString() })
      .eq("id", body.progetto_id).eq("brand", brand);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (crea | rinomina | bibbia_propria | elimina | assegna)" }, { status: 400 });
}
