import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { montaggioAI } from "@/lib/studio/montaggio-ai";
import { haFunzione } from "@/lib/funzioni";
import { normalizzaMontaggio, montaggioDaScene, diagnosiMontaggio, type ScenaPerMontaggio, type Montaggio } from "@/lib/studio/montaggio";
import { togliIBuchi, type Parola, type Pezzo } from "@/lib/studio/silenzi";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { scenePerMontaggio } from "@/lib/studio/montaggio-dati";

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
  let body: {
    azione?: "salva" | "ai" | "versioni" | "metti_da_parte" | "usa" | "scarta" | "buchi";
    progetto_id?: number; montaggio?: unknown; istruzione?: string;
    nome?: string; versione_id?: number;
    soglia?: number; respiro?: number; minimo?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const [pRes, dati] = await Promise.all([
    supabase.from("studio_projects").select("id, montaggio, vo_url").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    scenePerMontaggio(BRAND, pid),
  ]);
  const prog = pRes.data as { id: number; montaggio: unknown; vo_url: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const scene: ScenaPerMontaggio[] = dati.scene;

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

  // ── Le versioni messe da parte ──────────────────────────────────────────
  //
  // Un'ad si testa cambiando il montaggio, non il materiale: le clip sono già
  // pagate e riordinarle costa zero. Ma finché il montaggio era uno solo, la
  // seconda idea si provava buttando la prima — e chi monta non prova più.
  //
  // `studio_projects.montaggio` resta l'ATTIVO, l'unico che il render legge:
  // qui non nasce una seconda verità, nasce una storia.

  if (body.azione === "versioni") {
    const { data } = await supabase.from("studio_montaggi")
      .select("id, nome, segmenti, durata_s, creato_il")
      .eq("project_id", pid).eq("brand", BRAND).order("creato_il", { ascending: false }).limit(20);
    return NextResponse.json({ ok: true, versioni: data ?? [] });
  }

  if (body.azione === "metti_da_parte") {
    // Si mette da parte quello che hai DAVANTI, non quello che è salvato: è la
    // versione che stai guardando, e chiederti di salvarla prima sarebbe
    // chiederti di sovrascrivere proprio ciò che vuoi conservare.
    const { montaggio } = normalizzaMontaggio(body.montaggio ?? prog.montaggio, scene);
    const { durata } = diagnosiMontaggio(montaggio, scene);
    const { data, error } = await supabase.from("studio_montaggi").insert({
      brand: BRAND, project_id: pid,
      nome: String(body.nome ?? "").trim().slice(0, 80) || `Versione del ${new Date().toLocaleDateString("it-IT")}`,
      doc: montaggio, segmenti: montaggio.segmenti.length, durata_s: durata,
    }).select("id, nome, segmenti, durata_s, creato_il").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, versione: data });
  }

  if (body.azione === "usa") {
    const { data } = await supabase.from("studio_montaggi")
      .select("doc").eq("id", Number(body.versione_id)).eq("project_id", pid).eq("brand", BRAND).maybeSingle();
    if (!data) return NextResponse.json({ ok: false, error: "Versione inesistente" }, { status: 404 });
    // Si ri-normalizza: una versione messa da parte tre giorni fa può puntare
    // a scene che nel frattempo sono state eliminate.
    const { montaggio, scartati } = normalizzaMontaggio((data as { doc: unknown }).doc, scene);
    const { error } = await supabase.from("studio_projects")
      .update({ montaggio, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, montaggio, scartati });
  }

  if (body.azione === "scarta") {
    const { error } = await supabase.from("studio_montaggi")
      .delete().eq("id", Number(body.versione_id)).eq("project_id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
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

  // ── I buchi di voce ─────────────────────────────────────────────────────
  //
  // Il primo gesto di chiunque monti un parlato: via le attese. Questa azione
  // NON scrive il montaggio — restituisce i pezzi, il browser li applica e
  // tu guardi l'anteprima prima di salvare. Stessa regola del montatore AI:
  // propone, non applica.
  //
  // Quello che scrive è solo la CACHE della trascrizione sul file: Scribe
  // costa, e la stessa clip non si ritrascrive a ogni giro. Le parole sono
  // una proprietà del file, non del montaggio — quindi vivono sull'asset.
  if (body.azione === "buchi") {
    if (prog.vo_url) {
      return NextResponse.json({
        ok: false,
        error: "Quest'ad ha una voce unica: è una presa sola, cronometrata sull'ordine delle scene. Accorciare le clip la manderebbe fuori sincrono, e l'audio non si ritaglia da qui. I buchi si tolgono sul copione, prima di incidere la voce.",
      }, { status: 400 });
    }

    const { montaggio } = normalizzaMontaggio(body.montaggio ?? prog.montaggio ?? montaggioDaScene(scene), scene);
    const perId = new Map(scene.map((s) => [s.id, s]));
    // Le scene da guardare: quelle che in questo montaggio si SENTONO. Una
    // clip muta non ha buchi di voce, e una scena fuori dal montaggio non è
    // nel video.
    const candidate = [...new Set(
      montaggio.segmenti
        .filter((sg): sg is Extract<typeof sg, { tipo: "scena" }> => sg.tipo === "scena" && !sg.muta)
        .map((sg) => sg.scena_id),
    )].filter((id) => {
      const s = perId.get(id);
      return !!s && !!(s.audio_url || s.video_url);
    });

    // Un tetto per richiesta: la rotta ha 120 secondi, e mezza ad guardata
    // con l'altra metà dichiarata è meglio di un timeout che non dice niente.
    const MAX = 24;
    const lotto = candidate.slice(0, MAX);
    const rimaste = candidate.length - lotto.length;

    // La cache: le parole già lette di quei file.
    const urls = lotto.map((id) => {
      const s = perId.get(id)!;
      return (s.audio_url || s.video_url)!;
    });
    const { data: assetRows } = await supabase.from("studio_assets")
      .select("id, url, meta, durata_s").eq("brand", BRAND).in("url", urls);
    const assetPerUrl = new Map(
      ((assetRows ?? []) as { id: number; url: string; meta: Record<string, unknown>; durata_s: number | null }[])
        .map((a) => [a.url, a]),
    );

    const pezzi: Record<number, Pezzo[]> = {};
    const conti: { scena: number; idx: number; tolti: number; tagli: number; cache: boolean }[] = [];
    // Le parole lette tornano al browser: coi loro tempi i sottotitoli
    // dell'anteprima diventano esatti senza ricaricare la pagina.
    const paroleOut: Record<string, Parola[]> = {};
    const senza: { idx: number; motivo: string }[] = [];
    let scritte = 0;

    // A gruppi, non in fila: con dodici clip una trascrizione dopo l'altra
    // supera il tempo della rotta. Stessa forma della riconciliazione dei job.
    const GRUPPO = 4;
    for (let i = 0; i < lotto.length; i += GRUPPO) {
      await Promise.all(lotto.slice(i, i + GRUPPO).map(async (id) => {
        const s = perId.get(id)!;
        const url = (s.audio_url || s.video_url)!;
        const asset = assetPerUrl.get(url) ?? null;
        const inCache = Array.isArray((asset?.meta as { parole?: unknown } | undefined)?.parole)
          ? ((asset!.meta as { parole: Parola[] }).parole)
          : null;

        let parole = inCache;
        if (!parole) {
          const r = await trascrivi(url);
          if (!r.ok || !r.parole?.length) {
            senza.push({ idx: s.idx, motivo: r.error ?? "nessuna parola riconosciuta" });
            return;
          }
          parole = r.parole;
          if (asset) {
            // La cache si scrive e si rilegge: `.select()` restituisce la
            // riga aggiornata, che è la rilettura.
            const { data: back } = await supabase.from("studio_assets")
              .update({ meta: { ...(asset.meta ?? {}), parole } })
              .eq("id", asset.id).eq("brand", BRAND).select("id");
            if (back?.length) scritte += 1;
          }
        }

        paroleOut[url] = parole;
        // La durata MISURATA del file vince su quella chiesta al motore:
        // sui motori a durate fisse sono due numeri diversi, e un taglio in
        // coda calcolato su quella chiesta cade fuori dal file.
        const r = togliIBuchi(parole, {
          durata: Math.max(0.5, Number(asset?.durata_s) || s.duration_s || 8),
          ...(Number.isFinite(body.soglia) ? { soglia: Number(body.soglia) } : {}),
          ...(Number.isFinite(body.respiro) ? { respiro: Number(body.respiro) } : {}),
          ...(Number.isFinite(body.minimo) ? { minimo: Number(body.minimo) } : {}),
        });
        if (r.pezzi.length === 0 || r.tolti <= 0) return;
        pezzi[id] = r.pezzi;
        conti.push({ scena: id, idx: s.idx, tolti: r.tolti, tagli: r.tagli, cache: !!inCache });
      }));
    }

    return NextResponse.json({
      ok: true,
      pezzi,
      parole: paroleOut,
      conti: conti.sort((a, b) => a.idx - b.idx),
      senza: senza.sort((a, b) => a.idx - b.idx),
      tolti: Math.round(conti.reduce((t, c) => t + c.tolti, 0) * 10) / 10,
      tagli: conti.reduce((t, c) => t + c.tagli, 0),
      guardate: lotto.length,
      rimaste,
      trascritte: scritte,
    });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (salva | ai | versioni | metti_da_parte | usa | scarta | buchi)" }, { status: 400 });
}
