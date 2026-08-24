import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { accodaProgetto, avanzaCoda } from "@/lib/studio/coda";
import { accredita } from "@/lib/crediti";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il regalo di benvenuto: da UNA foto a una clip di te che parli, guidato.
//
// È il primo «aha» dell'onboarding — il momento in cui il prodotto smette di
// essere una promessa: carichi un ritratto, il sistema crea l'avatar, un
// mini-progetto podcast con una battuta di benvenuto, e genera frame + clip.
// UNA volta per brand (il marcatore è `brief = 'benvenuto'` sul progetto):
// un regalo che si ripete non è un regalo, è un buco nel conto.
//
// Chi paga la generazione: in modo `jarvis` un bonus una tantum di 1 € entra
// nel libro mastro (riga `bonus`/`benvenuto`, idempotente: si controlla che
// non esista già) e copre frame + clip; in `kie_diretto` gira sulla chiave
// del cliente come tutto il resto. Niente vie terze: le credenziali di
// piattaforma non si prestano fuori dalle regole che già esistono.

const SCRIPT = (nome: string) =>
  `Ciao! Sono ${nome}, e questa è la mia prima clip fatta qui: da una mia foto a me che parlo, in un minuto.`;

const REGIA = "[MEDIUM CLOSE-UP] The person from the reference photo at a microphone in a modern minimalist podcast studio: dark wood desk, professional microphone on a boom arm, dark acoustic foam panels and warm practical lamps glowing in the background. They look straight into the camera with a warm genuine smile, give a small welcoming wave with one hand, then rest both forearms on the desk.";

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: { azione?: "stato" | "crea" | "anteprima"; path?: string; nome?: string; consenso?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const progettoEsistente = async () => {
    const { data } = await supabase.from("studio_projects")
      .select("id").eq("brand", BRAND).eq("brief", "benvenuto").maybeSingle();
    return (data as { id: number } | null)?.id ?? null;
  };

  if (body.azione === "stato") {
    const pid = await progettoEsistente();
    // Il motore c'è? Meglio dirlo al passo 1 che scoprirlo alla fine: una
    // chiave KIE collegata, oppure i crediti Jarvis del piano.
    const [kie, acc] = await Promise.all([
      supabase.from("integration_settings").select("brand", { count: "exact", head: true })
        .eq("brand", BRAND).eq("connector", "kie"),
      supabase.from("accounts").select("crediti_modo").eq("brand", BRAND).maybeSingle(),
    ]);
    const motore = (kie.count ?? 0) > 0 || (acc.data as { crediti_modo: string | null } | null)?.crediti_modo === "jarvis";
    return NextResponse.json({ ok: true, usato: !!pid, progetto_id: pid, motore });
  }

  if (body.azione === "anteprima") {
    const pid = await progettoEsistente();
    if (!pid) return NextResponse.json({ ok: true, usato: false });
    const { data } = await supabase.from("studio_scenes")
      .select("start_image_url, video_url, status, error")
      .eq("project_id", pid).eq("brand", BRAND).order("idx").limit(1).maybeSingle();
    // Un giro di coda a ogni sguardo: chi aspetta la sua prima clip È uno
    // dei motori, come nel resto dello Studio.
    await avanzaCoda(6).catch(() => {});
    return NextResponse.json({ ok: true, usato: true, progetto_id: pid, scena: data ?? null });
  }

  if (body.azione === "crea") {
    // Il consenso non è una spunta di stile: l'immagine di una persona che
    // parla è un dato suo. Senza la dichiarazione dei diritti, niente clip.
    if (body.consenso !== true) {
      return NextResponse.json({ ok: false, error: "Serve la conferma dei diritti sulla foto: è il volto di qualcuno." }, { status: 400 });
    }
    const path = String(body.path ?? "").trim();
    if (!path) return NextResponse.json({ ok: false, error: "Carica prima la foto." }, { status: 400 });
    // Solo il prefisso degli upload: un path arbitrario punterebbe dentro
    // qualunque cartella dello storage. Gli URL sono pubblici comunque, ma il
    // confine si scrive anche dove oggi non farebbe danni — è così che regge
    // domani.
    if (!/^upload\//.test(path) || path.includes("..")) {
      return NextResponse.json({ ok: false, error: "Percorso foto non valido: ricarica l'immagine." }, { status: 400 });
    }

    const gia = await progettoEsistente();
    if (gia) return NextResponse.json({ ok: false, error: "Il benvenuto è già stato usato: è un regalo, e i regali non si ripetono. Il progetto è nello Studio.", progetto_id: gia }, { status: 409 });

    const fotoUrl = supabase.storage.from("studio").getPublicUrl(path).data.publicUrl;
    const acc = await supabase.from("accounts").select("name, crediti_modo, lingua").eq("brand", BRAND).maybeSingle();
    const conto = acc.data as { name: string | null; crediti_modo: string | null; lingua: string | null } | null;
    const nome = (String(body.nome ?? "").trim() || (conto?.name ?? "io").split("·")[0].trim()).slice(0, 60);

    // Il bonus, prima della generazione e UNA volta sola: in modo jarvis la
    // clip la regaliamo davvero — 1 € nel libro mastro, non uno sconto muto.
    if (conto?.crediti_modo === "jarvis") {
      const { data: giaBonus } = await supabase.from("credit_ledger")
        .select("id").eq("brand", BRAND).eq("nota", "benvenuto").limit(1).maybeSingle();
      if (!giaBonus) {
        await accredita({ brand: BRAND, importo: 1, tipo: "bonus", nota: "benvenuto", attore: "sistema" });
      }
    }

    const { data: av, error: eAv } = await supabase.from("studio_avatars")
      .insert({ brand: BRAND, name: nome, reference_urls: [fotoUrl] }).select("id").single();
    if (eAv) return NextResponse.json({ ok: false, error: eAv.message }, { status: 500 });
    const avatarId = (av as { id: number }).id;

    const { data: pr, error: eP } = await supabase.from("studio_projects")
      .insert({
        brand: BRAND, name: "Benvenuto ✨", style: "podcast", aspect_ratio: "9:16",
        avatar_id: avatarId, lingua: conto?.lingua ?? "it", brief: "benvenuto",
      }).select("id").single();
    if (eP) return NextResponse.json({ ok: false, error: eP.message }, { status: 500 });
    const pid = (pr as { id: number }).id;

    const { error: eS } = await supabase.from("studio_scenes").insert({
      brand: BRAND, project_id: pid, idx: 1, beat: "Benvenuto",
      speech: SCRIPT(nome), prompt: REGIA, duration_s: 8,
      shot: "libere", audio_mode: "auto", mood: "felice", status: "draft",
    });
    if (eS) return NextResponse.json({ ok: false, error: eS.message }, { status: 500 });

    const acco = await accodaProgetto(pid);
    if (!acco.ok) return NextResponse.json({ ok: false, error: acco.error, progetto_id: pid }, { status: 400 });
    const giro = await avanzaCoda(6);

    return NextResponse.json({
      ok: true, progetto_id: pid, avviate: giro.avviate,
      capienza: acco.capienza ?? null,
    });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (stato | crea | anteprima)" }, { status: 400 });
}
