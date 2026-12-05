import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { stimaSuiSecondi } from "@/lib/wizzad/conto";
import { prezzoUnitario } from "@/lib/costi-listino";
import { formato as formatoDi } from "@/lib/wizzad/formati";
import { EURO_PER_CREDITO, euroParte } from "@/lib/wizzad/ripresa";

export const dynamic = "force-dynamic";

// Il preventivo di UNA clip, in euro, prima di spendere. La stima è quella
// del motore che il progetto userebbe; per la clip si scala sui secondi
// della scena. Non prenota e non spende niente.
export async function POST(req: Request) {
  let body: { scena_id?: number; tipo?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const sid = Number(body.scena_id);
  const tipo = body.tipo === "immagine" ? "image" : body.tipo === "video" ? "video" : null;
  if (!sid || !tipo) return NextResponse.json({ ok: false, error: "scena_id e tipo (immagine o video) servono" }, { status: 400 });
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_scenes").select("project_id, duration_s").eq("id", sid).eq("brand", BRAND).maybeSingle();
  const sc = data as { project_id: number; duration_s: number } | null;
  if (!sc) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
  // La ripresa unica di «Persona che parla»: crediti Kie al secondo × secondi
  // della parte × prezzo del credito nel listino di oggi.
  if (tipo === "video") {
    const pr = await sb.from("studio_projects").select("wizzad").eq("id", sc.project_id).eq("brand", BRAND).maybeSingle();
    const f = formatoDi((pr.data as { wizzad: { formato?: string } | null } | null)?.wizzad?.formato);
    const haFormato = !!(pr.data as { wizzad: { formato?: string } | null } | null)?.wizzad?.formato;
    if (haFormato && f.ripresa) {
      const { data: madri } = await sb.from("studio_scenes").select("id").eq("brand", BRAND).eq("project_id", sc.project_id).is("parent_scene_id", null).order("idx");
      const ids = ((madri as { id: number }[] | null) ?? []).map((x) => x.id);
      const parte = ids.indexOf(sid) === 0 ? "base" : "allunga";
      const giorno = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
      const perCredito = (await prezzoUnitario("kie", "credito", giorno).catch(() => null)) ?? EURO_PER_CREDITO;
      const euro = euroParte(f.ripresa, parte, perCredito);
      const allunga = parte === "base" && ids[1] ? euroParte(f.ripresa, "allunga", perCredito) : null;
      return NextResponse.json({ ok: true, euro, secondi: parte === "base" ? f.ripresa.base : f.ripresa.allunga, parte, poi_allunga: allunga });
    }
  }
  const stima = await stimaCosto(tipo, null, sc.project_id);
  const euro = tipo === "image" ? Math.ceil(stima * 100) / 100 : stimaSuiSecondi(stima, Number(sc.duration_s) || 8);
  return NextResponse.json({ ok: true, euro, secondi: Number(sc.duration_s) || 8 });
}
