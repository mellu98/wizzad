import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// POST { path, locked } — blocca/sblocca una sezione della Bibbia.
//
// Il brand NON arriva dal corpo della richiesta. Prima sì, ed era il buco più
// grosso del confine fra tenant: bastava mandare `{"brand":"onyx"}` per
// sbloccare le sezioni lock della Bibbia di un altro cliente — cioè togliere
// l'approvazione umana da ciò che gli agenti possono riscrivere. Un brand
// dichiarato dal client è una preferenza, non un permesso: vale quello della
// sessione, verificato in `brandAttivo()` contro il biglietto firmato.
//
// L'audit non poteva vederlo: la query nominava `brand`, e il controllo è
// testuale. Le regole scritte valgono più di un audit che tace per caso.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let b: { path?: string; locked?: boolean; folder_id?: number | null };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!b.path || typeof b.locked !== "boolean") return NextResponse.json({ ok: false, error: "path e locked richiesti" }, { status: 400 });
  const supabase = getServerSupabase();
  let q = supabase.from("bibbia_sections").update({ locked: b.locked }).eq("brand", BRAND).eq("path", b.path);
  q = Number(b.folder_id) ? q.eq("folder_id", Number(b.folder_id)) : q.is("folder_id", null);
  const { error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  await supabase.from("hermes_events").insert({ brand: BRAND, kind: "info", title: `Sezione Bibbia ${b.locked ? "bloccata" : "sbloccata"}: ${b.path}` });
  return NextResponse.json({ ok: true, locked: b.locked });
}
