import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, aggiornaJobInCorso } from "@/lib/studio/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BRAND = "onyx";

// La directory degli avatar: i personaggi ricorrenti delle ads. Un avatar
// senza immagini di riferimento è solo un nome — il ritratto si genera qui
// (KIE, budget prenotato) o si carica una foto.

export async function GET() {
  // Aggiorna anche i job in corso: i ritratti appena finiti compaiono subito.
  await aggiornaJobInCorso(10);
  const supabase = getServerSupabase();
  const [avRes, jobRes] = await Promise.all([
    supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id, status").eq("brand", BRAND).order("id"),
    supabase.from("studio_jobs").select("id, avatar_id, status").eq("brand", BRAND).not("avatar_id", "is", null).in("status", ["queued", "running"]),
  ]);
  return NextResponse.json({
    ok: true,
    avatars: avRes.data ?? [],
    in_generazione: ((jobRes.data as { avatar_id: number }[]) ?? []).map((j) => j.avatar_id),
  });
}

export async function POST(req: Request) {
  let body: {
    azione?: "crea" | "salva" | "elimina" | "rimuovi_riferimento" | "genera_ritratto";
    id?: number; nome?: string; descrizione?: string; voce?: string; url?: string; prompt?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "crea") {
    const nome = (body.nome ?? "").trim();
    if (!nome) return NextResponse.json({ ok: false, error: "Nome mancante" }, { status: 400 });
    const { data, error } = await supabase.from("studio_avatars").upsert({
      brand: BRAND, name: nome.slice(0, 80),
      description: body.descrizione?.trim() || null,
      voice_id: body.voce?.trim() || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "brand,name" }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  if (body.azione === "salva") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.descrizione !== undefined) patch.description = body.descrizione || null;
    if (body.voce !== undefined) patch.voice_id = body.voce || null;
    const { error } = await supabase.from("studio_avatars").update(patch).eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    const { error } = await supabase.from("studio_avatars").delete().eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "rimuovi_riferimento") {
    const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", body.id).eq("brand", BRAND).maybeSingle();
    if (!av.data) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    const refs = (((av.data as { reference_urls: string[] }).reference_urls) ?? []).filter((u) => u !== body.url);
    const { error } = await supabase.from("studio_avatars").update({ reference_urls: refs }).eq("id", body.id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, riferimenti: refs.length });
  }

  if (body.azione === "genera_ritratto") {
    const av = await supabase.from("studio_avatars").select("id, name, description, reference_urls").eq("id", body.id).eq("brand", BRAND).maybeSingle();
    const a = av.data as { id: number; name: string; description: string | null; reference_urls: string[] } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    if (!a.description?.trim() && !body.prompt?.trim()) {
      return NextResponse.json({ ok: false, error: "Scrivi prima la descrizione del personaggio: età, aspetto, come si veste, dove vive." }, { status: 400 });
    }
    // Se l'avatar ha già dei riferimenti, il nuovo ritratto parte da quelli:
    // così ogni foto aggiunta è la STESSA persona in un'altra situazione.
    const prompt = (body.prompt?.trim()) ||
      `Ritratto fotorealistico a mezzo busto di ${a.description}. Guarda in camera, espressione naturale, luce da finestra morbida, ambiente domestico italiano sfocato alle spalle. Aspetto autentico da persona vera, non da modello. Nessuna scritta.`;
    const r = await avviaImmagine({
      prompt, aspectRatio: "9:16",
      riferimenti: a.reference_urls ?? [],
      avatarId: a.id,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
