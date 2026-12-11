import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { avviaImmagine } from "@/lib/studio/jobs";
import { stimaCosto } from "@/lib/studio/providers";
import { euroProve, promptProva, PROVE_N } from "@/lib/wizzad/prove";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Le quattro immagini di prova. «preventivo» non spende niente e dice la
// cifra in euro; «genera» parte SOLO con `conferma: true`, cioè dopo che chi
// lavora ha visto la cifra. Il risultato entra in libreria (op wizzad-prova-…).
export async function POST(req: Request) {
  let b: { azione?: string; avatar_id?: number | null; scelte?: Record<string, string>; conferma?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const BRAND = await brandAttivo();
  const stima = await stimaCosto("image", null, null);
  const euro = euroProve(stima);
  if (b.azione === "preventivo") return NextResponse.json({ ok: true, euro, n: PROVE_N });
  if (b.azione !== "genera") return NextResponse.json({ ok: false, error: "Azione sconosciuta." }, { status: 400 });
  if (b.conferma !== true) return NextResponse.json({ ok: false, error: `Servono ${euro.toFixed(2).replace(".", ",")} €: conferma prima di generare.` }, { status: 400 });

  const sb = getServerSupabase();
  let riferimenti: string[] = [];
  let nome: string | null = null;
  if (b.avatar_id) {
    const a = await sb.from("studio_avatars").select("name, reference_urls").eq("id", Number(b.avatar_id)).eq("brand", BRAND).maybeSingle();
    const av = a.data as { name: string; reference_urls: string[] | null } | null;
    if (!av) return NextResponse.json({ ok: false, error: "Questo volto non è del progetto." }, { status: 400 });
    nome = av.name; riferimenti = (av.reference_urls ?? []).slice(0, 6);
  }
  const op = `wizzad-prova-${randomBytes(6).toString("hex")}`;
  const scelte = b.scelte ?? {};
  let avviate = 0; let errore: string | null = null;
  for (let i = 0; i < PROVE_N; i++) {
    const r = await avviaImmagine({ prompt: promptProva(scelte, nome, i), aspectRatio: "9:16", riferimenti, op });
    if (!r.ok) { errore = r.error ?? "Non è partita."; break; }
    avviate++;
  }
  if (!avviate) return NextResponse.json({ ok: false, error: errore }, { status: 400 });
  return NextResponse.json({ ok: true, op, avviate, euro, errore_parziale: errore });
}

// Le prove di una richiesta: quelle pronte e quante sono ancora in volo.
export async function GET(req: Request) {
  const op = new URL(req.url).searchParams.get("op") ?? "";
  if (!/^wizzad-prova-[0-9a-f]{12}$/.test(op)) return NextResponse.json({ ok: false, error: "op non valida" }, { status: 400 });
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const [as, jb] = await Promise.all([
    sb.from("studio_assets").select("id, url").eq("brand", BRAND).eq("op", op).eq("kind", "image").order("id"),
    sb.from("studio_jobs").select("id, status, error, input").eq("brand", BRAND).in("status", ["queued", "running", "error"]).order("id", { ascending: false }).limit(40),
  ]);
  const miei = ((jb.data as { status: string; error: string | null; input: { op?: string } | null }[]) ?? []).filter((j) => j.input?.op === op);
  return NextResponse.json({
    ok: true, pronte: as.data ?? [],
    in_volo: miei.filter((j) => j.status !== "error").length,
    errore: miei.find((j) => j.status === "error")?.error ?? null,
  });
}
