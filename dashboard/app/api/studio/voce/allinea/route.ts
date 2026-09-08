import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { allinea, type Parola, type Battuta } from "@/lib/voce/allinea";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// MODALITÀ B: la tua voce vera, tagliata sulle scene.
//
// Registri una volta sola tutto il copione — o carichi un file in cui lo
// leggi — e da lì escono i pezzi di ogni scena. Perché una presa sola e non
// una per scena: il timbro e il ritmo di chi legge cambiano fra una presa e
// l'altra, e in montaggio i tacchi si sentono. È la stessa ragione della
// voce unica già presente per il TTS.
//
// L'allineamento è testo↔audio, non silenzio↔silenzio: due scene possono
// essere attaccate, e una pausa può cadere in mezzo a una frase. I tempi
// parola per parola li dà Scribe; il taglio lo fa una funzione pura che si
// verifica da sola (scripts/prova-allinea.ts).
//
// Ciò che non si sa, si dichiara: un taglio con poche parole riconosciute
// esce marcato «incerto» invece di essere spacciato per misura.

const NOSTRO = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i;

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: { progetto_id?: number; url?: string; riusa?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const pr = await supabase.from("studio_projects")
    .select("id, voce_reale_url, voce_reale_parole").eq("id", pid).eq("brand", BRAND).maybeSingle();
  const prog = pr.data as { id: number; voce_reale_url: string | null; voce_reale_parole: Parola[] | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  const url = String(body.url ?? "").trim() || prog.voce_reale_url || "";
  if (!url) return NextResponse.json({ ok: false, error: "Carica la registrazione in cui leggi il copione" }, { status: 400 });
  if (!NOSTRO.test(url)) return NextResponse.json({ ok: false, error: "Il file dev'essere caricato qui, non un indirizzo esterno" }, { status: 400 });

  // Le parole con i tempi: si trascrive UNA volta e si riusa. Riallineare
  // dopo aver cambiato una battuta non deve ricomprare la trascrizione.
  let parole: Parola[] = Array.isArray(prog.voce_reale_parole) ? prog.voce_reale_parole : [];
  const stessoFile = url === prog.voce_reale_url;
  if (!parole.length || !stessoFile || body.riusa === false) {
    const tr = await trascrivi(url);
    if (!tr.ok || !(tr.parole ?? []).length) {
      return NextResponse.json({
        ok: false,
        error: `Non sono riuscito a leggere i tempi delle parole (${tr.error ?? "nessuna parola riconosciuta"}). Senza, il taglio sulle scene sarebbe inventato.`,
      }, { status: 502 });
    }
    parole = (tr.parole ?? []).map((p) => ({ testo: p.testo, da: p.da, a: p.a }));
    await supabase.from("studio_projects")
      .update({ voce_reale_url: url, voce_reale_parole: parole, audio_modo: "reale", updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
  }

  const sc = await supabase.from("studio_scenes").select("id, idx, speech")
    .eq("project_id", pid).eq("brand", BRAND).order("idx");
  const battute = ((sc.data as { id: number; idx: number; speech: string | null }[]) ?? [])
    .map((s): Battuta => ({ id: s.id, idx: s.idx, speech: s.speech ?? "" }));
  if (battute.length === 0) return NextResponse.json({ ok: false, error: "Il progetto non ha scene da allineare" }, { status: 400 });

  const tagli = allinea(parole, battute);

  // Ogni scena riceve il SUO pezzo: stesso file, tempi diversi. Non si taglia
  // l'audio in file separati — il montaggio legge i tempi, e un file solo
  // resta la presa unica che era.
  //
  // La trascrizione è già pagata quando arriviamo qui: un update silenzioso
  // che fallisce lascerebbe la scena senza audio dietro un `ok:true`.
  let incerte = 0;
  const erroriScene: { idx: number; errore: string }[] = [];
  for (const t of tagli) {
    if (t.incerto) incerte++;
    const upd = await supabase.from("studio_scenes").update({
      audio_url: url,
      audio_mode: "parlata",
      // La durata della scena diventa quella VERA della lettura: è il motivo
      // per cui questa modalità produce un montaggio che sta in piedi.
      duration_s: Math.max(2, Math.min(30, Math.round(t.a - t.da))),
      updated_at: new Date().toISOString(),
    }).eq("id", t.id).eq("brand", BRAND);
    if (upd.error) erroriScene.push({ idx: t.idx, errore: upd.error.message });
  }

  await supabase.from("audio_assets").upsert({
    brand: BRAND, project_id: pid, mode: "reale",
    text_hash: `reale:${pid}:${url.slice(-40)}`,
    storage_url: url, parole,
    params_json: { tagli },
  }, { onConflict: "brand,text_hash" });

  // Rilettura: `ok:true` solo se il DB conferma davvero l'audio scritto su
  // ogni scena, non perché nessuna chiamata ha sollevato un'eccezione.
  const back = await supabase.from("studio_scenes").select("id, audio_url")
    .eq("project_id", pid).eq("brand", BRAND).in("id", tagli.map((t) => t.id));
  const confermate = ((back.data as { id: number; audio_url: string | null }[]) ?? [])
    .filter((s) => s.audio_url === url).length;

  if (erroriScene.length > 0 || confermate < tagli.length) {
    return NextResponse.json({
      ok: false,
      error: `La lettura è già trascritta e pagata, ma il salvataggio sulle scene è riuscito solo per ${confermate}/${tagli.length} (${erroriScene[0]?.errore ?? "la rilettura non conferma tutte le scritture"}). Riprova: la trascrizione resta buona e non va rifatta.`,
      tagli, scene: tagli.length, scritte: confermate, errori_scene: erroriScene,
    }, { status: 500 });
  }

  return NextResponse.json({
    ok: true, tagli, scene: tagli.length, incerte,
    nota: incerte
      ? `${incerte} scene hanno un aggancio debole: controlla che il copione letto corrisponda a quello scritto.`
      : "Tutte le scene agganciate: le durate ora sono quelle vere della tua lettura.",
  });
}
