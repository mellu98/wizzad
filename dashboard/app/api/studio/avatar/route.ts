import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { promptImmagine } from "@/lib/studio/prompting";
import { descriviPersonaggio, etichettaRiferimenti } from "@/lib/studio/formati";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// La directory degli avatar: i personaggi ricorrenti delle ads. Un avatar
// senza immagini di riferimento è solo un nome — il ritratto si genera qui
// (KIE, budget prenotato) o si carica una foto.

export async function GET() {
  // Aggiorna anche i job in corso: i ritratti appena finiti compaiono subito.
  await aggiornaJobInCorso(10);
  const supabase = getServerSupabase();
  const [avRes, jobRes, clipRes] = await Promise.all([
    supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id, kie_voice_id, status, vestiario, voce_descrizione").eq("brand", (await brandAttivo())).order("id"),
    supabase.from("studio_jobs").select("id, avatar_id, status").eq("brand", (await brandAttivo())).not("avatar_id", "is", null).in("status", ["queued", "running"]),
    supabase.from("studio_assets").select("id, avatar_id, kind, url, prompt, style, created_at")
      .eq("brand", (await brandAttivo())).not("avatar_id", "is", null).order("id", { ascending: false }).limit(200),
  ]);
  return NextResponse.json({
    ok: true,
    avatars: avRes.data ?? [],
    clip: clipRes.data ?? [],
    in_generazione: ((jobRes.data as { avatar_id: number }[]) ?? []).map((j) => j.avatar_id),
  });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "crea" | "salva" | "elimina" | "rimuovi_riferimento" | "genera_ritratto" | "genera_scena" | "genera_immagine";
    id?: number; nome?: string; descrizione?: string; voce?: string; voce_kie?: string; voce_descrizione?: string; vestiario?: string; url?: string; prompt?: string;
    stile?: string; formato?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "crea") {
    const nome = (body.nome ?? "").trim();
    if (!nome) return NextResponse.json({ ok: false, error: "Nome mancante" }, { status: 400 });
    const { data, error } = await supabase.from("studio_avatars").upsert({
      brand: (await brandAttivo()), name: nome.slice(0, 80),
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
    // La voce KIE del personaggio: quella che parla IN clip col lip-sync.
    if (body.voce_kie !== undefined) patch.kie_voice_id = String(body.voce_kie ?? "").trim() || null;
    // La scheda VOCE: 2-3 tratti ricopiati verbatim in ogni clip parlata —
    // stessa regola della scheda del volto, per la stessa ragione.
    if (body.voce_descrizione !== undefined) patch.voce_descrizione = String(body.voce_descrizione ?? "").trim().slice(0, 300) || null;
    // Il VESTIARIO: come è vestito, identico in ogni clip. Entra in ogni
    // prompt che descrive il personaggio (formati.ts → descriviPersonaggio).
    if (body.vestiario !== undefined) patch.vestiario = String(body.vestiario ?? "").trim().slice(0, 400) || null;
    const { error } = await supabase.from("studio_avatars").update(patch).eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    const { error } = await supabase.from("studio_avatars").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "rimuovi_riferimento") {
    const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    if (!av.data) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    const refs = (((av.data as { reference_urls: string[] }).reference_urls) ?? []).filter((u) => u !== body.url);
    const { error } = await supabase.from("studio_avatars").update({ reference_urls: refs }).eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, riferimenti: refs.length });
  }

  if (body.azione === "genera_ritratto") {
    const av = await supabase.from("studio_avatars").select("id, name, description, reference_urls, vestiario").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const a = av.data as { id: number; name: string; description: string | null; reference_urls: string[]; vestiario?: string | null } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    if (!a.description?.trim() && !body.prompt?.trim()) {
      return NextResponse.json({ ok: false, error: "Scrivi prima la descrizione del personaggio: età, aspetto, come si veste, dove vive." }, { status: 400 });
    }
    // Se l'avatar ha già dei riferimenti, il nuovo ritratto parte da quelli:
    // così ogni foto aggiunta è la STESSA persona in un'altra situazione.
    const prompt = (body.prompt?.trim()) ||
      `Photorealistic half-body portrait of: ${a.description}. Looking at the camera, natural expression, soft window light, blurred Italian home interior behind. Authentic real-person look, not a model. No text anywhere.`;
    // `op` dichiarato: e' il prefisso con cui chi aspetta ritrova il job — e
    // soprattutto il suo ERRORE. Senza, un ritratto fallito non compariva da
    // nessuna parte e il percorso guidato restava a «genero…» per sempre.
    const r = await avviaImmagine({
      prompt, aspectRatio: "9:16",
      riferimenti: a.reference_urls ?? [],
      avatarId: a.id, ancora: true, op: `ritratto-${a.id}`,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  // Una scena nuova con LA STESSA persona, nello stile scelto. A differenza del
  // ritratto non diventa un riferimento bloccato: finisce nella libreria
  // dell'avatar, pronta da animare.
  if (body.azione === "genera_scena") {
    const av = await supabase.from("studio_avatars").select("id, name, description, reference_urls, vestiario").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const a = av.data as { id: number; name: string; description: string | null; reference_urls: string[]; vestiario?: string | null } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    const refs = a.reference_urls ?? [];
    if (refs.length === 0) {
      return NextResponse.json({ ok: false, error: "Questo avatar non ha foto di riferimento: senza, non è la stessa persona. Genera prima un ritratto o carica una foto." }, { status: 400 });
    }
    const idea = (body.prompt ?? "").trim();
    if (!idea) return NextResponse.json({ ok: false, error: "Scrivi cosa deve succedere nella scena" }, { status: 400 });

    const stile = await stileEffettivo(body.stile, BRAND);
    const formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
    // Il prompt si monta come ovunque: stile in TESTA, poi la scena, le
    // etichette dei riferimenti e chi è il personaggio. Prima lo stile stava
    // in coda — la posizione che il modello tratta come nota a margine.
    const fotoRefs = refs.slice(0, 5);
    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine,
        scena: idea,
        camera: stile.camera,
        riferimenti: etichettaRiferimenti(fotoRefs.map(() => ({ url: "", cosa: "a reference photo of the character" }))),
        personaggio: descriviPersonaggio(a.name, a.description ?? null, "foto", a.vestiario ?? null),
        fisicita: stile.fisicita,
      }),
      aspectRatio: formato, riferimenti: fotoRefs,
      avatarId: a.id, ancora: false, stile: stile.id,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, stile: stile.nome });
  }

  // Un'immagine LIBERA nello stile scelto: prodotto, ambiente, dettaglio —
  // il personaggio NON c'è e le sue foto non vengono allegate. Resta nella
  // libreria dell'avatar perché nasce dalla sua pagina, ma non tocca
  // l'identità (niente `ancora`).
  if (body.azione === "genera_immagine") {
    const av = await supabase.from("studio_avatars").select("id, name").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const a = av.data as { id: number; name: string } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
    const idea = (body.prompt ?? "").trim();
    if (!idea) return NextResponse.json({ ok: false, error: "Scrivi cosa si deve vedere nell'immagine" }, { status: 400 });

    const stile = await stileEffettivo(body.stile, BRAND);
    const formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine,
        scena: idea,
        camera: stile.camera,
        fisicita: stile.fisicita,
      }),
      aspectRatio: formato, riferimenti: [],
      avatarId: a.id, ancora: false, stile: stile.id,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, stile: stile.nome });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
