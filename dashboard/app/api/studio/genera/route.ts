import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { avviaImmagine } from "@/lib/studio/jobs";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { risolviModello } from "@/lib/studio/models";
import { promptImmagine } from "@/lib/studio/prompting";
import { brandAttivo } from "@/lib/brand";
import { capienzaFornitore } from "@/lib/studio/saldo";
import { generaImmagineScena, generaVideoScena, generaVoceScena, generaLipSyncScena, type EsitoScena } from "@/lib/studio/genera-scena";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Le generazioni di una scena vivono in `lib/studio/genera-scena.ts`, e questa
// rotta è il loro adattatore HTTP: stessa logica per chi preme un bottone e per
// la coda che avanza dal server. Qui restano solo le due operazioni che non
// sono «una scena»: il controllo di capienza del fornitore e il Banana Clone.

function rispondi(r: EsitoScena): NextResponse {
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: r.status });
  return NextResponse.json(r);
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    scena_id?: number; tipo?: "immagine" | "video" | "voce" | "ricrea" | "lipsync" | "capienza";
    prompt?: string; slot?: "start" | "end";
    progetto_id?: number; frame_url?: string;
    /** solo per `capienza`: cosa e quante generazioni sta per chiedere il batch */
    quante?: number; per?: "immagine" | "video";
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // ── Capienza del fornitore, PRIMA del batch ───────────────────────────────
  // Non genera niente: legge il saldo in crediti di KIE e il consumo tipico
  // misurato sulla storia di questo brand, e dice quante generazioni copre. È
  // il controllo che «Genera tutto» fa prima di partire, così un conto a secco
  // si scopre una volta invece di ventotto.
  if (body.tipo === "capienza") {
    const quale: "image" | "video" = body.per === "immagine" ? "image" : "video";
    const pid = Number(body.progetto_id) || null;
    const m = await risolviModello({ kind: quale, progettoId: pid });
    const cap = await capienzaFornitore({
      kind: quale,
      model: m.ok ? m.modello.model_id : null,
      chieste: Math.max(1, Number(body.quante) || 1),
    });
    return NextResponse.json({ ok: true, capienza: cap });
  }

  // "Ricrea con AI": il Banana Clone. Un frame del riferimento viene rigenerato
  // con la stessa composizione, nello stile del progetto e col nostro prodotto.
  // Non è una generazione di scena — il frame arriva da fuori — quindi resta qui.
  if (body.tipo === "ricrea") {
    const pid = Number(body.progetto_id);
    const frame = String(body.frame_url ?? "").trim();
    if (!pid || !frame) return NextResponse.json({ ok: false, error: "progetto_id e frame_url obbligatori" }, { status: 400 });
    const pr = await supabase.from("studio_projects").select("style, aspect_ratio, avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
    const prog = pr.data as { style: string; aspect_ratio: string; avatar_id: number | null } | null;
    if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    const stile = await stileEffettivo(prog.style, BRAND);
    let avatarRefs: string[] = [];
    if (prog.avatar_id) {
      const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", prog.avatar_id).eq("brand", BRAND).maybeSingle();
      avatarRefs = ((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? [];
    }
    const scena = (body.prompt?.trim()) ||
      "Faithfully recreate this exact shot: same composition, same layout, same lighting. Replace the product with OUR product (the one in the product reference photo, when attached) and the person with the character from the reference images. Remove every burned-in text, caption and subtitle.";
    const r = await avviaImmagine({
      prompt: promptImmagine({ stile: stile.immagine, scena, camera: stile.camera, fisicita: stile.fisicita }),
      aspectRatio: prog.aspect_ratio ?? "9:16",
      riferimenti: [frame, ...avatarRefs].slice(0, 5),
      projectId: pid,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  const sid = Number(body.scena_id);
  if (!sid) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });

  if (body.tipo === "voce") return rispondi(await generaVoceScena(sid));
  if (body.tipo === "lipsync") return rispondi(await generaLipSyncScena(sid));
  if (body.tipo === "immagine") {
    return rispondi(await generaImmagineScena(sid, { prompt: body.prompt, slot: body.slot }));
  }
  if (body.tipo === "video") return rispondi(await generaVideoScena(sid, { prompt: body.prompt }));

  return NextResponse.json({ ok: false, error: "tipo non valido (immagine | video | voce | lipsync)" }, { status: 400 });
}
