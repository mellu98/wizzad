import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { montaggioAI } from "@/lib/studio/montaggio-ai";
import { haFunzione } from "@/lib/funzioni";
import { normalizzaMontaggio, montaggioDaScene, type ScenaPerMontaggio, type Montaggio } from "@/lib/studio/montaggio";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il montaggio di un'ad: si legge, si salva, si fa proporre all'AI.
//
// Due regole ferme:
//   - `salva` NORMALIZZA prima di scrivere: il browser può mandare qualunque
//     cosa, il documento salvato rispetta le scene vere e i loro confini;
//   - `ai` non scrive niente: la proposta torna al browser come bozza, si
//     guarda nell'anteprima e si salva solo quando convince.

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: { azione?: "salva" | "ai"; progetto_id?: number; montaggio?: unknown; istruzione?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("id, montaggio").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("id, idx, beat, speech, duration_s, video_url, start_image_url, audio_url")
      .eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { id: number; montaggio: unknown } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const scene = ((sRes.data as ScenaPerMontaggio[]) ?? []);

  if (body.azione === "salva") {
    const { montaggio, scartati } = normalizzaMontaggio(body.montaggio, scene);
    const { error } = await supabase.from("studio_projects")
      .update({ montaggio, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // Rilettura: una scrittura non verificata è una speranza.
    const back = await supabase.from("studio_projects").select("montaggio").eq("id", pid).eq("brand", BRAND).maybeSingle();
    const salvato = (back.data as { montaggio: Montaggio | null } | null)?.montaggio;
    return NextResponse.json({
      ok: true, verified: (salvato?.segmenti.length ?? 0) === montaggio.segmenti.length,
      montaggio: salvato ?? montaggio, scartati,
    });
  }

  if (body.azione === "ai") {
    // L'autoediting è una FUNZIONE di piano (B e C), non un modulo: la stanza
    // del montaggio resta aperta a tutti — a mano si monta comunque — ma il
    // montatore AI si accende solo dove il piano lo include. Il superadmin
    // dentro un brand vede quello che vede il cliente: stessa regola dei moduli.
    if (!(await haFunzione("autoediting", BRAND))) {
      return NextResponse.json({
        ok: false,
        error: "L'autoediting è dei piani B e C: il tuo monta a mano — ordine, tagli e card restano tutti disponibili. Per farlo proporre all'AI, passa di piano da Impostazioni.",
      }, { status: 403 });
    }
    const corrente = normalizzaMontaggio(prog.montaggio ?? body.montaggio, scene).montaggio
      ?? montaggioDaScene(scene);
    const r = await montaggioAI({
      progettoId: pid,
      istruzione: String(body.istruzione ?? ""),
      // La bozza corrente del BROWSER vince su quella salvata: il montatore
      // deve partire da quello che l'utente sta guardando.
      corrente: body.montaggio != null ? normalizzaMontaggio(body.montaggio, scene).montaggio : corrente,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, montaggio: r.montaggio, nota: r.nota, scartati: r.scartati });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (salva | ai)" }, { status: 400 });
}
