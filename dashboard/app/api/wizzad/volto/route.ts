import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { creaPersonaggioOmni, creaVoceOmni } from "@/lib/studio/providers";
import { VOCI_OMNI } from "@/lib/wizzad/ripresa";

export const dynamic = "force-dynamic";

// Prepara il volto per la ripresa unica: la voce Omni dal preset scelto e il
// personaggio Omni dalle foto del volto. Gratis da Kie (misurato nella tappa 1:
// saldo invariato). Si fa una volta per volto e voce, poi ogni clip lo richiama.
export async function POST(req: Request) {
  let body: { avatar_id?: number; voce?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const id = Number(body.avatar_id);
  const voce = VOCI_OMNI.find((v) => v.toLowerCase() === String(body.voce ?? "").toLowerCase());
  if (!id || !voce) return NextResponse.json({ ok: false, error: "Servono il volto e una voce dell'elenco." }, { status: 400 });
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_avatars").select("name, description, reference_urls, omni").eq("id", id).eq("brand", BRAND).maybeSingle();
  const av = data as { name: string; description: string | null; reference_urls: string[] | null; omni: { personaggio?: string; preset?: string } | null } | null;
  if (!av) return NextResponse.json({ ok: false, error: "Questo volto non è del progetto." }, { status: 404 });
  const preset = voce.toLowerCase();
  if (av.omni?.personaggio && av.omni.preset === preset) return NextResponse.json({ ok: true, gia: true, omni: av.omni });
  const foto = (av.reference_urls ?? []).filter(Boolean).slice(0, 2);
  if (!foto.length) return NextResponse.json({ ok: false, error: "Il volto non ha foto di riferimento: aggiungile nello Studio." }, { status: 400 });

  const v = await creaVoceOmni({ preset, nome: `${av.name} · voce` });
  if (!v.ok) return NextResponse.json({ ok: false, error: `La voce Omni non si è creata: ${v.error}` }, { status: 502 });
  const p = await creaPersonaggioOmni({ descrizione: av.description || av.name, immagini: foto, voci: [v.id], nome: av.name });
  if (!p.ok) return NextResponse.json({ ok: false, error: `Il personaggio Omni non si è creato: ${p.error}` }, { status: 502 });
  const omni = { personaggio: p.id, voce: v.id, preset, creato_il: new Date().toISOString() };
  const up = await sb.from("studio_avatars").update({ omni }).eq("id", id).eq("brand", BRAND);
  if (up.error) {
    const manca = /omni/.test(up.error.message);
    return NextResponse.json({ ok: false, error: manca ? "Il database non ha ancora la colonna «omni»: va applicata la migrazione 0165." : up.error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, omni });
}
