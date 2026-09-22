import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { heygenConfig, avatarHeygen, vociHeygen, stimaSpina } from "@/lib/studio/heygen";
import { pianoLungo, doveCoprire } from "@/lib/studio/lungo";
import { avviaSpina } from "@/lib/studio/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il formato lungo: una spina parlata e cosa la copre.
//
// Tre azioni, e la divisione è quella di sempre nel progetto:
//
//   `chi`    — legge avatar e voci dal conto HeyGen. Non sceglie niente: un
//              avatar_id scritto a mano non fallisce al build, fallisce al
//              primo job, dopo aver prenotato il budget;
//   `piano`  — non scrive niente e non chiama nessun modello, quindi si
//              guarda a costo zero quante volte si vuole: quanto dura, quanto
//              costa, in quante spine esce, dove servirà una copertura;
//   `crea`   — crea il progetto, la scena che porta la spina, e manda in
//              lavorazione. Il piano si RICALCOLA qui dagli stessi input
//              invece di fidarsi di quello rimandato dal browser.

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  let body: {
    azione?: "chi" | "piano" | "crea";
    copione?: string; nome?: string;
    avatar_id?: string; avatar_genere?: "avatar" | "foto"; voice_id?: string;
    formato?: "9:16" | "1:1" | "16:9";
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const cfg = await heygenConfig();
  if (!cfg) {
    return NextResponse.json({
      ok: false,
      error: "HeyGen non è collegato. Il formato lungo è un avatar che legge un copione intero: senza quel motore non c'è la spina. Incolla la chiave in Integrazioni → HeyGen.",
    }, { status: 400 });
  }

  // Un talking photo costa 2,6 volte uno studio avatar: il prezzo al minuto
  // non è del connettore, è del motore che recita.
  const genere = body.avatar_genere === "foto" ? "foto" : "avatar";

  if (body.azione === "chi") {
    const [a, v, alMin, alMinFoto] = await Promise.all([
      avatarHeygen(), vociHeygen(), stimaSpina(60, "avatar"), stimaSpina(60, "foto"),
    ]);
    return NextResponse.json({
      ok: true,
      avatar: a.avatar, voci: v.voci,
      errore_avatar: a.error ?? null, errore_voci: v.error ?? null,
      predefiniti: { avatar_id: cfg.avatarId || null, voice_id: cfg.voiceId || null },
      limite_s: cfg.limiteS,
      euro_al_minuto: alMin.euroMinuto,
      euro_al_minuto_foto: alMinFoto.euroMinuto,
      prezzo_fonte: alMin.fonte,
    });
  }

  const copione = String(body.copione ?? "").trim();
  const lingua = await linguaBrand(BRAND);
  const euroAlMinuto = (await stimaSpina(60, genere)).euroMinuto ?? 0;

  if (body.azione === "piano") {
    const p = pianoLungo(copione, { lingua, euroAlMinuto, limiteS: cfg.limiteS });
    return NextResponse.json({ ok: true, ...p, coperture: doveCoprire(p.beat) });
  }

  if (body.azione === "crea") {
    if (!copione) return NextResponse.json({ ok: false, error: "Incolla il copione: è la cosa che l'avatar deve leggere." }, { status: 400 });
    const avatarId = String(body.avatar_id ?? cfg.avatarId ?? "").trim();
    if (!avatarId) return NextResponse.json({ ok: false, error: "Scegli chi recita: senza un avatar la spina non parte." }, { status: 400 });
    const voiceId = String(body.voice_id ?? cfg.voiceId ?? "").trim();
    if (!voiceId) return NextResponse.json({ ok: false, error: "Scegli la voce: è quella che si sentirà per tutta l'ad." }, { status: 400 });

    // Si ricalcola: fra il piano guardato e il bottone premuto il tetto per
    // render può essere cambiato, e un piano vecchio manderebbe in lavorazione
    // una spina che il fornitore tronca.
    const piano = pianoLungo(copione, { lingua, euroAlMinuto, limiteS: cfg.limiteS });
    if (piano.beat.length === 0) {
      return NextResponse.json({ ok: false, error: "Il copione è vuoto: non c'è niente da far leggere." }, { status: 400 });
    }
    if (piano.spezzoni.length > 1) {
      return NextResponse.json({
        ok: false,
        error: `Questo copione dura ${Math.round(piano.secondi)}s e il tetto per render è ${cfg.limiteS}s: uscirebbe in ${piano.spezzoni.length} spine da unire a mano. Taglialo, o alza il tetto in Integrazioni → HeyGen se il tuo piano lo permette.`,
        piano,
      }, { status: 400 });
    }

    const formato = body.formato ?? "9:16";
    const nome = String(body.nome ?? "").trim().slice(0, 120)
      || `Long form · ${new Date().toLocaleDateString("it-IT")}`;

    const { data: pRow, error: ePro } = await supabase.from("studio_projects").insert({
      brand: BRAND, name: nome, tipo: "lungo", format: formato, lingua,
      status: "draft", angle: null,
    }).select("id").single();
    if (ePro) return NextResponse.json({ ok: false, error: ePro.message }, { status: 500 });
    const progettoId = (pRow as { id: number }).id;

    // UNA scena: la spina. I beat non sono scene da generare — sono finestre
    // sulla stessa clip, e diventano segmenti del montaggio quando la spina
    // arriva e si stringe sui silenzi.
    const { data: sRow, error: eSce } = await supabase.from("studio_scenes").insert({
      brand: BRAND, project_id: progettoId, idx: 1,
      beat: "spina", speech: copione.slice(0, 20000),
      duration_s: Math.round(piano.secondi),
      status: "queued",
    }).select("id").single();
    if (eSce) return NextResponse.json({ ok: false, error: eSce.message }, { status: 500 });
    const scenaId = (sRow as { id: number }).id;

    await supabase.from("studio_projects")
      .update({ spina_scene_id: scenaId }).eq("id", progettoId).eq("brand", BRAND);

    const job = await avviaSpina({
      testo: copione, avatarId, avatarGenere: body.avatar_genere, voiceId,
      formato, secondiStimati: piano.secondi, projectId: progettoId, sceneId: scenaId,
    });

    // Rilettura: una scrittura non verificata è una speranza. E si rilegge
    // anche quando la spina NON è partita — il progetto esiste comunque, col
    // copione dentro, e buttarlo per un errore del fornitore significherebbe
    // far riscrivere tutto.
    const back = await supabase.from("studio_projects")
      .select("id, tipo, spina_scene_id").eq("id", progettoId).eq("brand", BRAND).maybeSingle();
    const salvato = back.data as { id: number; tipo: string; spina_scene_id: number | null } | null;

    return NextResponse.json({
      ok: true,
      verified: salvato?.tipo === "lungo" && salvato?.spina_scene_id === scenaId,
      progetto_id: progettoId, scena_id: scenaId,
      piano, coperture: doveCoprire(piano.beat),
      spina: job.ok
        ? { ok: true, job_id: job.job_id, stima: job.stima }
        : { ok: false, error: job.error },
    });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (chi | piano | crea)" }, { status: 400 });
}
