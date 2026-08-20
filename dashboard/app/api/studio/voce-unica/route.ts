import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { vocePiena, trascrivi } from "@/lib/studio/elevenlabs";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { allineaScene, copioneUnico, silenzi, type ParolaTempo } from "@/lib/studio/voce-unica";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// La presa unica, in un colpo: genera, trascrive, allinea.
//
// Da qui in poi i tempi dell'ad non sono più una stima dal conteggio parole:
// sono quelli veri della voce. Le clip si generano su quelle durate, i
// sottotitoli si cronometrano su quelle parole, e il montaggio combacia.
export async function POST(req: Request) {
  let body: { progetto_id?: number; voce?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("id, name, voice_id").eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle(),
    supabase.from("studio_scenes").select("id, idx, speech").eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx"),
  ]);
  const prog = pRes.data as { id: number; name: string; voice_id: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const scene = (sRes.data as { id: number; idx: number; speech: string | null }[]) ?? [];
  const copione = copioneUnico(scene);
  if (!copione) return NextResponse.json({ ok: false, error: "Nessuna battuta scritta: sviluppa prima il copy nella Lavagna" }, { status: 400 });

  // 1) una presa sola
  const voce = await vocePiena({ copione, voiceId: body.voce ?? prog.voice_id, progettoId: pid, lingua: await linguaProgetto(pid) });
  if (!voce.ok) return NextResponse.json({ ok: false, error: voce.error }, { status: 400 });

  // 2) i tempi, parola per parola.
  //
  // Arrivano dalla sintesi stessa (`with-timestamps`): sono i tempi con cui la
  // voce è stata prodotta, non una rilettura a orecchio. Scribe resta il
  // ripiego per le voci vecchie o se l'endpoint non li restituisce.
  let grezze = voce.parole ?? [];
  let fonte = "sintesi";
  if (grezze.length === 0) {
    const tr = await trascrivi(voce.url);
    grezze = tr.parole ?? [];
    fonte = "trascrizione";
    if (!tr.ok || grezze.length === 0) {
      // La voce c'è comunque: si salva, e si dice che i tempi mancano invece di
      // inventarli. Meglio una voce senza allineamento che durate finte.
      await supabase.from("studio_projects").update({ vo_url: voce.url, voice_id: voce.voiceId }).eq("id", pid).eq("brand", (await brandAttivo()));
      return NextResponse.json({
        ok: false,
        error: `Voce generata, ma nessun tempo parola per parola (${tr.error ?? "nessuna parola"}). Le durate restano quelle stimate.`,
        vo_url: voce.url,
      }, { status: 502 });
    }
  }

  const parole: ParolaTempo[] = grezze.map((p) => ({ testo: p.testo, da: p.da, a: p.a }));
  const durata = parole[parole.length - 1].a;

  // 3) ogni scena riceve il suo pezzo di voce
  const all = allineaScene(scene, parole);
  for (const s of all.scene) {
    if (s.parole.length === 0) continue;
    await supabase.from("studio_scenes").update({
      vo_start: s.da, vo_end: s.a, vo_words: s.parole,
      duration_s: Math.max(2, Math.min(30, Math.round(s.durata))),
      updated_at: new Date().toISOString(),
    }).eq("id", s.id).eq("brand", (await brandAttivo()));
  }

  await supabase.from("studio_projects").update({
    vo_url: voce.url, vo_words: parole, vo_duration: durata,
    voice_id: voce.voiceId, updated_at: new Date().toISOString(),
  }).eq("id", pid).eq("brand", (await brandAttivo()));

  const pause = silenzi(parole).filter((p) => p.durata >= 0.8);
  const incerte = all.scene.filter((s) => s.incerta).map((s) => s.idx);

  return NextResponse.json({
    ok: true,
    url: voce.url,
    durata,
    scene_allineate: all.scene.filter((s) => s.parole.length > 0).length,
    copertura: all.copertura,
    incerte,
    pause: pause.map((p) => ({ da: Number(p.da.toFixed(2)), durata: Number(p.durata.toFixed(2)) })),
    fonte,
    messaggio: [
      `Voce unica di ${durata.toFixed(1)}s: ${all.scene.filter((s) => s.parole.length > 0).length} scene allineate sui tempi ${fonte === "sintesi" ? "esatti della sintesi" : "della trascrizione"}.`,
      incerte.length ? `⚠ Da controllare le scene ${incerte.join(", ")}: la voce non combaciava parola per parola.` : "",
      pause.length ? `${pause.length} pause lunghe: in montaggio si tagliano.` : "",
    ].filter(Boolean).join(" "),
  });
}
