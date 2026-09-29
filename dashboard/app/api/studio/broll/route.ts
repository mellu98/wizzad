import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { proponiBroll } from "@/lib/studio/broll";
import { deduciMani } from "@/lib/studio/mani";
import { riusaPerInserti, testoRipresi } from "@/lib/studio/libreria-riuso";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// I B-ROLL come clip separate, appese alla loro battuta. La logica sta in
// lib/studio/broll.ts perché serve anche dopo la scrittura del copy, quando
// il preset del brand chiede di cercarli da solo.
export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number; quanti?: number; scena_id?: number; testo?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  // ── Aggiungere un inserto a mano, su una scena precisa ────────────────
  if (body.azione === "aggiungi") {
    const BRAND = await brandAttivo();
    const supabase = getServerSupabase();
    const sid = Number(body.scena_id);
    const testo = String(body.testo ?? "").trim();
    if (!sid || !testo) return NextResponse.json({ ok: false, error: "scena_id e testo obbligatori" }, { status: 400 });
    const madre = await supabase.from("studio_scenes")
      .select("id, idx, duration_s, luogo_id, ambiente_id").eq("id", sid).eq("project_id", pid).eq("brand", BRAND).maybeSingle();
    if (!madre.data) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    const m = madre.data as { id: number; idx: number; duration_s: number; luogo_id: number | null; ambiente_id: number | null };

    // Le mani si DEDUCONO dal testo dell'inserto, non si fissano a «libere».
    // Un inserto nasce per far vedere una cosa, e la cosa è quasi sempre il
    // prodotto: con «libere» il prompt diceva di non tenere niente in mano e
    // le foto vere del prodotto non venivano nemmeno allegate — la confezione
    // in campo la inventava il modello.
    const acc = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
    const mani = deduciMani({
      scelta: null, speech: null, regia: testo, inserto: true,
      tipoAttivita: (acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita,
    });

    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: BRAND, project_id: pid, parent_scene_id: m.id,
      // L'indice resta quello della madre: l'inserto non sposta il copione.
      idx: m.idx, beat: "B-roll", speech: null,
      duration_s: Math.min(6, Math.max(3, Math.round(m.duration_s / 2))),
      // Muta e senza volto per costruzione: se ci fosse qualcuno che parla,
      // sarebbero due persone che parlano nello stesso momento.
      audio_mode: "muta", shot: mani.mani, avatar_id: null,
      // `prompt` E `direttive`: il primo è la regia con cui si gira, il
      // secondo è quello che leggi nel riquadro. Scriverne uno solo è ciò che
      // rendeva l'inserto ingenerabile — «la scena non ha una regia» — e lo
      // faceva saltare in silenzio da «Genera tutto».
      prompt: testo, direttive: testo,
      luogo_id: m.luogo_id, ambiente_id: m.ambiente_id,
      status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const id = (data as { id: number }).id;
    // Prima di pagarlo, la libreria: se il girato c'è già, l'inserto nasce
    // fatto. Un errore qui non toglie l'inserto — resta in bozza, come prima.
    const lib = await riusaPerInserti(BRAND, pid, [id]).catch(() => ({ ripresi: [] }));
    return NextResponse.json({ ok: true, id, mani: mani.mani, motivo: mani.motivo, libreria: testoRipresi(lib.ripresi) });
  }

  // ── Gli inserti ancora senza clip, cercati nella libreria ─────────────
  if (body.azione === "libreria") {
    const lib = await riusaPerInserti(await brandAttivo(), pid);
    if (lib.errore) return NextResponse.json({ ok: false, error: lib.errore }, { status: 404 });
    return NextResponse.json({
      ok: true, ripresi: lib.ripresi.length,
      libreria: testoRipresi(lib.ripresi) ?? "Nessun inserto trovato in libreria: niente di abbastanza vicino (o la libreria non ha clip mute schedate). Si generano come sempre.",
    });
  }

  if (body.azione !== "proponi") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }
  const esito = await proponiBroll(pid, Number(body.quanti) || 4);
  return NextResponse.json(esito, { status: esito.ok ? 200 : 400 });
}
