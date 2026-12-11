import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import { nomeRicetta, ricettaDi } from "@/lib/wizzad/libreria";

export const dynamic = "force-dynamic";

// Il libro delle ricette: un'ad riuscita si salva come modello. Non nasce una
// tabella: la ricetta è un campo dell'ad (`wizzad.modello`), con formato,
// variante e scelte che l'ad ha già. Salvare o togliere costa zero.
export async function POST(req: Request) {
  let body: { ad_id?: number; azione?: string; nome?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!Number.isInteger(body.ad_id)) return NextResponse.json({ ok: false, error: "ad mancante" }, { status: 400 });
  if (body.azione !== "salva" && body.azione !== "togli") return NextResponse.json({ ok: false, error: "azione: salva o togli" }, { status: 400 });
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const { data, error } = await sb.from("studio_projects").select("id, name, wizzad").eq("id", body.ad_id).eq("brand", brand).maybeSingle();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const ad = data as { id: number; name: string; wizzad: Record<string, unknown> | null } | null;
  if (!ad) return NextResponse.json({ ok: false, error: "Ad inesistente." }, { status: 404 });
  if (!ad.wizzad) return NextResponse.json({ ok: false, error: "Questa ad viene dallo Studio, non ha una ricetta da salvare." }, { status: 400 });

  const nuovo: Record<string, unknown> = { ...ad.wizzad };
  if (body.azione === "salva") nuovo.modello = { nome: nomeRicetta(body.nome, ad.name), salvata_il: new Date().toISOString() };
  else delete nuovo.modello;
  const { error: eu } = await sb.from("studio_projects").update({ wizzad: nuovo }).eq("id", ad.id).eq("brand", brand);
  if (eu) return NextResponse.json({ ok: false, error: eu.message }, { status: 500 });
  const { data: r } = await sb.from("studio_projects").select("wizzad").eq("id", ad.id).eq("brand", brand).maybeSingle();
  const ricetta = ricettaDi((r as { wizzad: { modello?: { nome?: unknown; salvata_il?: unknown } } | null } | null)?.wizzad);
  if ((body.azione === "salva") !== !!ricetta) return NextResponse.json({ ok: false, error: "Non risulta salvata." }, { status: 500 });
  return NextResponse.json({ ok: true, ricetta });
}
