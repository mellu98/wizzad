import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { deduciMani } from "@/lib/studio/mani";
import { contaParole, parolePerDurata, durataPerSpeech } from "@/lib/studio/prompting";
import { effettoBattuta, type ScenaBattuta } from "@/lib/studio/stato-scena";
import { sostituisciScene } from "@/lib/studio/sostituisci-scene";

export const dynamic = "force-dynamic";

// Modifiche allo storyboard dalla UI: testo delle scene, aggiunta, duplica,
// elimina. Le generazioni passano da /api/studio/genera.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "salva" | "aggiungi" | "duplica" | "elimina" | "salva_transcript" | "dividi" | "sposta";
    scena_id?: number; progetto_id?: number;
    speech?: string; prompt?: string; direttive?: string; beat?: string; durata?: number; shot?: string; section?: string;
    start_image_url?: string; video_url?: string; audio_url?: string; transcript?: string;
    testo?: string; secondi?: number; direzione?: string;
    avatar_id?: number | null; luogo_id?: number | null; ambiente_id?: number | null; ref_urls?: string[]; mood?: string | null; audio_mode?: string; voice_id?: string | null;
    layout?: { tipo?: string } | null;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "salva_transcript") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_projects")
      .update({ reference_transcript: body.transcript ?? "", updated_at: new Date().toISOString() })
      .eq("id", body.progetto_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // Il copione finale si spezza in scene sulla durata clip scelta.
  //
  // Deterministico, senza AI: il testo è GIÀ quello definitivo e va rispettato
  // parola per parola — si taglia sui confini di frase, impacchettando fin
  // dove il budget parole della durata target regge. Se un pezzo resta corto,
  // la sua scena dura meno in automatico (durataPerSpeech); se una frase da
  // sola sfora il budget, prende la durata più lunga che la regge davvero.
  if (body.azione === "dividi") {
    const pid = Number(body.progetto_id);
    const testo = String(body.testo ?? "").trim();
    const target = Math.min(Math.max(Number(body.secondi) || 8, 2), 15);
    if (!pid || !testo) return NextResponse.json({ ok: false, error: "progetto_id e testo obbligatori" }, { status: 400 });

    const frasi = testo.match(/[^.!?…]+[.!?…]+["»'’]?|[^.!?…]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
    if (frasi.length === 0) return NextResponse.json({ ok: false, error: "Nessuna frase nel testo" }, { status: 400 });

    const maxParole = parolePerDurata(target).max;
    const blocchi: string[] = [];
    let corrente = "";
    for (const fr of frasi) {
      const insieme = corrente ? `${corrente} ${fr}` : fr;
      if (contaParole(insieme) <= maxParole) corrente = insieme;
      else { if (corrente) blocchi.push(corrente); corrente = fr; }
    }
    if (corrente) blocchi.push(corrente);

    const scene = blocchi.map((b) => ({
      speech: b,
      durata: Math.min(Math.max(durataPerSpeech(b), 2), 30),
    }));

    const brandCorrente = await brandAttivo();
    // Mai passando da un'ad vuota: si cancellava prima e si scriveva dopo, e
    // un errore in mezzo lasciava il progetto senza copione. `sostituisciScene`
    // scrive le nuove fuori dall'indice, toglie le vecchie solo se le nuove
    // esistono, e poi le rimette al loro posto.
    const sost = await sostituisciScene(pid, brandCorrente, scene.map((s, i) => ({
      idx: i + 1, speech: s.speech, duration_s: s.durata, status: "draft",
    })));
    if (!sost.ok) return NextResponse.json({ ok: false, error: sost.error }, { status: 500 });
    await supabase.from("studio_projects").update({ status: "producing", updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", brandCorrente);

    return NextResponse.json({
      ok: true, n: scene.length,
      durate: scene.map((s) => s.durata),
      totale_s: scene.reduce((t, s) => t + s.durata, 0),
    });
  }

  if (body.azione === "salva") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.speech !== undefined) patch.speech = body.speech || null;
    if (body.prompt !== undefined) patch.prompt = body.prompt || null;
    // Le direttive extra della clip: come svilupparla, oltre la regia.
    if (body.direttive !== undefined) patch.direttive = String(body.direttive ?? "").trim() || null;

    // Su un INSERTO il testo non è un'aggiunta: è tutto quello che l'inserto
    // ha. Un b-roll non ha battuta, quindi «Cosa si vede» è insieme la regia
    // con cui si gira e quello che leggi nel riquadro — i due campi restano
    // uguali qualunque dei due arrivi. Scriverne uno solo è ciò che rendeva
    // l'inserto ingenerabile («la scena non ha una regia») e lo faceva saltare
    // in silenzio da «Genera tutto».
    if (body.prompt !== undefined || body.direttive !== undefined) {
      const testo = String(body.prompt ?? body.direttive ?? "").trim();
      const BR = await brandAttivo();
      const cur = await supabase.from("studio_scenes")
        .select("id, parent_scene_id, shot").eq("id", body.scena_id).eq("brand", BR).maybeSingle();
      const sc = cur.data as { parent_scene_id: number | null; shot: string | null } | null;
      if (sc?.parent_scene_id && testo) {
        patch.prompt = testo;
        patch.direttive = testo;
        // Le mani si rideducono solo se non le ha scelte una persona: la
        // deduzione aiuta chi scrive «la confezione in mano» — senza, le foto
        // vere del prodotto non verrebbero nemmeno allegate — ma non deve
        // ribaltare una scelta esplicita fatta sulla riga dell'inserto.
        if (!sc.shot || sc.shot === "non_specificato") {
          const acc = await supabase.from("accounts").select("tipo_attivita").eq("brand", BR).maybeSingle();
          patch.shot = deduciMani({
            scelta: null, speech: null, regia: testo, inserto: true,
            tipoAttivita: (acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita,
          }).mani;
        }
      }
    }

    // La battuta cambiata su una scena già girata: la clip dice ancora quella
    // di prima (→ «da ridoppiare») e la voce generata sul testo vecchio si
    // stacca, o il montaggio la suonerebbe al posto della clip. Le regole
    // stanno in stato-scena.ts (`effettoBattuta`, puro e provato).
    let avviso: string | null = null;
    if (body.speech !== undefined) {
      const cur = await supabase.from("studio_scenes")
        .select("speech, status, video_url, audio_url, audio_mode, parent_scene_id")
        .eq("id", body.scena_id).eq("brand", BRAND).maybeSingle();
      if (cur.data) {
        const eff = effettoBattuta(cur.data as ScenaBattuta, body.speech || null);
        Object.assign(patch, eff.patch);
        avviso = eff.avviso;
      }
    }

    if (body.beat !== undefined) patch.beat = body.beat || null;
    if (body.section !== undefined) patch.section = body.section || null;
    if (body.shot !== undefined) patch.shot = body.shot === "non_specificato" ? null : body.shot || null;
    if (body.durata !== undefined) patch.duration_s = Math.min(Math.max(Number(body.durata) || 8, 2), 30);
    if (body.start_image_url !== undefined) patch.start_image_url = body.start_image_url || null;
    // Una clip già fatta messa in scena: la scena è «pronta» senza generare.
    if (body.video_url !== undefined) {
      patch.video_url = body.video_url || null;
      patch.status = body.video_url ? "done" : "draft";
    }
    // L'avatar della scena: vuoto = quello del progetto, come la voce.
    if (body.avatar_id !== undefined) patch.avatar_id = Number(body.avatar_id) || null;
    // Il LUOGO della scena: le sue immagini ancorano il dove, il suo avatar
    // «di casa» entra nella catena del volto (scena → luogo → progetto).
    if (body.luogo_id !== undefined) patch.luogo_id = Number(body.luogo_id) || null;
    // L'ambiente della singola scena vince su quello del progetto: una serie
    // ha un assetto solo, ma una scena può cambiare stanza senza rifare tutto.
    if (body.ambiente_id !== undefined) patch.ambiente_id = Number(body.ambiente_id) || null;
    // Lo stato emotivo: vuoto = neutro, nessuna iniezione nel prompt.
    if (body.mood !== undefined) patch.mood = String(body.mood ?? "").trim() || null;
    // L'audio generato si può togliere: la voce si rifà quando serve.
    if (body.audio_url !== undefined) patch.audio_url = body.audio_url || null;
    // La voce della scena: vuoto = quella del progetto. Serve alle scene in
    // cui parla un personaggio diverso dal solito.
    if (body.voice_id !== undefined) patch.voice_id = String(body.voice_id ?? "").trim() || null;
    // La clip parla o è muta: due protocolli di produzione diversi.
    if (body.audio_mode !== undefined) {
      patch.audio_mode = ["auto", "parlata", "muta", "voce"].includes(String(body.audio_mode)) ? body.audio_mode : "auto";
    }
    // I riferimenti della scena (un logo, un pack): max 4 URL http, entrano
    // etichettati nella generazione dell'immagine.
    if (body.ref_urls !== undefined) {
      patch.ref_urls = (Array.isArray(body.ref_urls) ? body.ref_urls : [])
        .map((u) => String(u).trim()).filter((u) => /^https?:\/\//.test(u)).slice(0, 4);
    }
    // La composizione avanzata: null = scena standard; "split" = due metà;
    // "profondita" = davanti/dietro. La regia composta arriva insieme.
    if (body.layout !== undefined) {
      patch.layout = body.layout && ["split", "profondita"].includes(String(body.layout.tipo)) ? body.layout : null;
    }
    // Rilettura: un update che non tocca nessuna riga (scena di un altro
    // brand, id sbagliato) non è un errore per il database — lo è per chi ha
    // appena scritto e vede il campo «salvato».
    const { data: scritta, error } = await supabase.from("studio_scenes").update(patch)
      .eq("id", body.scena_id).eq("brand", BRAND).select("id, status, audio_url");
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    if (!scritta?.length) return NextResponse.json({ ok: false, error: "Scena inesistente: niente è stato salvato" }, { status: 404 });
    const r = scritta[0] as { status: string | null; audio_url: string | null };
    return NextResponse.json({ ok: true, status: r.status, audio_url: r.audio_url, avviso });
  }

  if (body.azione === "aggiungi") {
    if (!body.progetto_id) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const max = await supabase.from("studio_scenes").select("idx").eq("brand", BRAND).eq("project_id", body.progetto_id).order("idx", { ascending: false }).limit(1).maybeSingle();
    const idx = ((max.data as { idx: number } | null)?.idx ?? 0) + 1;
    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: (await brandAttivo()), project_id: body.progetto_id, idx, beat: body.beat ?? null, duration_s: 8, status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  // La copia nasce SOTTO l'originale, non in fondo: si duplica una scena per
  // fare una variante di quel punto dell'ad, e ritrovarsela venti posizioni
  // più giù significa doverla riportare su a mano.
  if (body.azione === "duplica") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const brandCorrente = await brandAttivo();
    const src = await supabase.from("studio_scenes").select("*").eq("id", body.scena_id).eq("brand", brandCorrente).maybeSingle();
    const s = src.data as Record<string, unknown> | null;
    if (!s) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });

    // Fa spazio: tutto ciò che sta sotto scala di uno, dal fondo verso l'alto
    // per non collidere con la unique (project_id, idx).
    const dopo = Number(s.idx);
    const { data: sotto } = await supabase.from("studio_scenes").select("id, idx")
      .eq("project_id", Number(s.project_id)).eq("brand", brandCorrente)
      .gt("idx", dopo).order("idx", { ascending: false });
    for (const r of ((sotto as { id: number; idx: number }[]) ?? [])) {
      const up = await supabase.from("studio_scenes").update({ idx: r.idx + 1 }).eq("id", r.id).eq("brand", brandCorrente);
      // Fermarsi qui lascia un buco, non un doppione: meglio dirlo che
      // proseguire e far fallire l'inserimento con un errore di indice.
      if (up.error) return NextResponse.json({ ok: false, error: `Non riesco a fare spazio: ${up.error.message}` }, { status: 500 });
    }

    // La copia porta con sé TUTTO ciò che descrive la scena — avatar, stato
    // d'animo, mani, riferimenti, composizione — altrimenti «duplica» produce
    // un guscio da ricompilare. Restano fuori solo i risultati (clip, voce).
    const { data, error } = await supabase.from("studio_scenes").insert({
      brand: brandCorrente, project_id: s.project_id, idx: dopo + 1,
      beat: s.beat, section: s.section, speech: s.speech, prompt: s.prompt,
      duration_s: s.duration_s, shot: s.shot, avatar_id: s.avatar_id, luogo_id: s.luogo_id ?? null, ambiente_id: s.ambiente_id ?? null, mood: s.mood, audio_mode: s.audio_mode ?? 'auto', voice_id: s.voice_id,
      ref_urls: s.ref_urls ?? [], layout: s.layout ?? null,
      // Il visual NON si copia: si duplica per fare una VARIANTE, e il frame
      // vecchio la trascinerebbe dov'era. Si sceglie dopo — generandolo,
      // pescandolo dalla libreria, o rifacendone uno come riferimento.
      start_image_url: null, status: "draft",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id, idx: dopo + 1 });
  }

  // Su o giù di un posto: scambio di idx col vicino.
  //
  // Tre cose che la prima versione sbagliava in silenzio:
  // - gli inserti (scene figlie) hanno lo STESSO idx della madre: cercando il
  //   vicino per idx tornavano due righe, `maybeSingle` falliva e la risposta
  //   era «già al bordo» — la scena non si spostava e nessuno lo diceva;
  // - il parcheggio era a idx 0, che i podcast usano per la prima battuta:
  //   lì lo scambio collideva sempre. Si parcheggia a un idx negativo, che
  //   nessuna scena usa;
  // - gli inserti restavano indietro: si spostano con la loro madre.
  if (body.azione === "sposta") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const brandCorrente = await brandAttivo();
    const cur = await supabase.from("studio_scenes").select("id, project_id, idx, parent_scene_id")
      .eq("id", body.scena_id).eq("brand", brandCorrente).maybeSingle();
    const s = cur.data as { id: number; project_id: number; idx: number; parent_scene_id: number | null } | null;
    if (!s) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
    if (s.parent_scene_id) {
      return NextResponse.json({ ok: false, error: "Un inserto segue la sua battuta: sposta la scena a cui è appeso." }, { status: 400 });
    }
    const delta = body.direzione === "su" ? -1 : 1;
    // Il vicino è la madre più vicina in quella direzione, non «idx ± 1»:
    // dopo un'eliminazione gli idx hanno buchi, e un buco non è un bordo.
    const vic = await supabase.from("studio_scenes").select("id, idx")
      .eq("project_id", s.project_id).eq("brand", brandCorrente).is("parent_scene_id", null)
      [delta < 0 ? "lt" : "gt"]("idx", s.idx)
      .order("idx", { ascending: delta > 0 }).limit(1).maybeSingle();
    if (vic.error) return NextResponse.json({ ok: false, error: vic.error.message }, { status: 500 });
    const vicino = vic.data as { id: number; idx: number } | null;
    if (!vicino) return NextResponse.json({ ok: true, nota: "già al bordo" });

    const passi: Array<[number, number]> = [[s.id, -s.id], [vicino.id, s.idx], [s.id, vicino.idx]];
    for (const [id, idx] of passi) {
      const up = await supabase.from("studio_scenes").update({ idx }).eq("id", id).eq("brand", brandCorrente);
      if (up.error) return NextResponse.json({ ok: false, error: `Spostamento interrotto: ${up.error.message}` }, { status: 500 });
    }
    // Gli inserti seguono la loro madre (l'indice unico non li riguarda).
    const f1 = await supabase.from("studio_scenes").update({ idx: vicino.idx })
      .eq("parent_scene_id", s.id).eq("brand", brandCorrente);
    const f2 = await supabase.from("studio_scenes").update({ idx: s.idx })
      .eq("parent_scene_id", vicino.id).eq("brand", brandCorrente);
    const errF = f1.error ?? f2.error;
    if (errF) return NextResponse.json({ ok: false, error: `Scena spostata, ma gli inserti no: ${errF.message}` }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    if (!body.scena_id) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const src = await supabase.from("studio_scenes").select("project_id").eq("id", body.scena_id).eq("brand", (await brandAttivo())).maybeSingle();
    const pid = (src.data as { project_id: number } | null)?.project_id ?? null;
    const { error } = await supabase.from("studio_scenes").delete().eq("id", body.scena_id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    // I numeri non devono restare bucati: finiscono nei nomi dei file che
    // scarichi per il montaggio, e una scaletta 1,2,4,5 si monta male.
    //
    // Si rinumerano SOLO le battute: un inserto porta l'idx della sua madre, e
    // contarlo come una scena gli dava un numero suo — la madre dopo di lui
    // slittava di uno, e ogni inserto finiva appeso al numero sbagliato.
    // L'inserto segue la madre, dopo.
    if (pid) {
      const { data } = await supabase.from("studio_scenes").select("id, idx")
        .eq("project_id", pid).eq("brand", BRAND).is("parent_scene_id", null).order("idx");
      const righe = (data as { id: number; idx: number }[]) ?? [];
      for (let i = 0; i < righe.length; i++) {
        if (righe[i].idx === i + 1) continue;
        const up = await supabase.from("studio_scenes").update({ idx: i + 1 }).eq("id", righe[i].id).eq("brand", BRAND);
        if (up.error) return NextResponse.json({ ok: false, error: `Scena eliminata, ma la numerazione si è fermata: ${up.error.message}` }, { status: 500 });
        const fi = await supabase.from("studio_scenes").update({ idx: i + 1 }).eq("parent_scene_id", righe[i].id).eq("brand", BRAND);
        if (fi.error) return NextResponse.json({ ok: false, error: `Scena eliminata, ma gli inserti non hanno seguito: ${fi.error.message}` }, { status: 500 });
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
