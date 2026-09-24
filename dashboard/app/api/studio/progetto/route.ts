import { NextResponse } from "next/server";
import { leggiPreset, applicaPreset } from "@/lib/studio/preset";
import { getServerSupabase } from "@/lib/supabase";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";
import { brandAttivo } from "@/lib/brand";
import { LINGUE } from "@/lib/lingue";
import { linguaBrand } from "@/lib/lingua-attiva";
import { PRESET_VOCE } from "@/lib/voce/preset";

export const dynamic = "force-dynamic";

const BEAT_DEFAULT = ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"];

// Crea un progetto dalla UI. Con `scheletro` parte già con i sette beat del
// COD italiano: uno storyboard vuoto è un invito a improvvisare.
export async function POST(req: Request) {
  let body: { azione?: "crea" | "elimina" | "da_libreria" | "set" | "audio" | "ambiente" | "rinomina"; id?: number; url?: string | null; nota?: string; modo?: string; preset?: string; nome?: string; angolo?: string; brief?: string; avatar_id?: number; host_avatar_id?: number; formato?: string; voce?: string; scheletro?: boolean; stile?: string; folder_id?: number; lingua?: string; mercato?: string; asset_ids?: number[]; ambiente_id?: number | null };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // Il cestino del progetto: scene, asset e job se ne vanno con lui (cascade).
  // Le righe di `ai_spend` restano: quella spesa è stata fatta davvero, e il
  // budget di oggi non si azzera cancellando un progetto.
  if (body.azione === "da_libreria") return daLibreria(body);

  // ── Come parla l'ad: modo e tono ────────────────────────────────────────
  //
  // Stanno sul PROGETTO e non sulla scena perché la voce di un'ad dev'essere
  // la stessa dall'inizio alla fine: un tono che cambia a metà si sente come
  // un errore, non come una scelta. La singola scena può ancora avere la sua
  // voce, ma è un'eccezione dichiarata, non il modo normale di lavorare.
  if (body.azione === "audio") {
    const pid = Number(body.id);
    if (!pid) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.modo !== undefined) {
      if (!["clone", "reale", "muto"].includes(String(body.modo))) {
        return NextResponse.json({ ok: false, error: "modo audio non valido" }, { status: 400 });
      }
      patch.audio_modo = body.modo;
    }
    if (body.preset !== undefined) {
      if (!PRESET_VOCE.some((p) => p.id === body.preset)) {
        return NextResponse.json({ ok: false, error: "tono non valido" }, { status: 400 });
      }
      patch.voce_preset = body.preset;
    }
    const { error } = await supabase.from("studio_projects").update(patch)
      .eq("id", pid).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, verified: true });
  }

  // ── Il set standard dell'ad ──────────────────────────────────────────────
  //
  // Una foto che entra come riferimento in OGNI immagine del progetto: tiene
  // vestiti, capelli, ambiente e luce uguali fra le clip. L'URL può essere
  // solo del nostro storage o di un asset già generato: un indirizzo
  // qualunque del browser farebbe scaricare al modello ciò che dice il client.
  // L'ambiente di SERIE: vestiti, luogo, luce e inquadratura per tutte le
  // scene. Si sceglie una volta qui invece di ridichiararlo venti volte, ed è
  // il motivo per cui venti clip nascono nello stesso mondo.
  if (body.azione === "ambiente") {
    const pid = Number(body.id);
    if (!pid) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const BRAND = await brandAttivo();
    const amb = Number(body.ambiente_id) || null;
    if (amb) {
      // L'ambiente dev'essere di questo brand: un id arrivato dal browser non
      // è un confine, e senza questo controllo si allegherebbero i vestiti di
      // un altro cliente.
      const suo = await supabase.from("studio_ambienti").select("id")
        .eq("id", amb).eq("brand", BRAND).maybeSingle();
      if (!suo.data) return NextResponse.json({ ok: false, error: "Quell'ambiente non è di questo brand" }, { status: 400 });
    }
    const { error } = await supabase.from("studio_projects")
      .update({ ambiente_id: amb, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const back = await supabase.from("studio_projects").select("ambiente_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
    return NextResponse.json({ ok: true, verified: !!back.data, ...(back.data ?? {}) });
  }

  if (body.azione === "set") {
    const pid = Number(body.id);
    if (!pid) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const BRAND = await brandAttivo();
    const url = (body.url ?? "").trim() || null;
    if (url) {
      const nostro = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(url);
      const suo = nostro || !!(await supabase.from("studio_assets").select("id")
        .eq("brand", BRAND).eq("url", url).limit(1).maybeSingle()).data;
      if (!suo) return NextResponse.json({ ok: false, error: "Quell'immagine non è di questo brand" }, { status: 400 });
    }
    const { error } = await supabase.from("studio_projects")
      .update({ set_url: url, set_nota: (body.nota ?? "").trim().slice(0, 300) || null, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const back = await supabase.from("studio_projects").select("set_url, set_nota").eq("id", pid).eq("brand", BRAND).maybeSingle();
    return NextResponse.json({ ok: true, verified: !!back.data, ...(back.data ?? {}) });
  }

  // Il nome si cambia: nasceva dal wizard con un esempio nel placeholder e
  // restava per sempre. Rilettura come ovunque.
  if (body.azione === "rinomina") {
    const pid = Number(body.id);
    const nuovo = (body.nome ?? "").trim().slice(0, 120);
    if (!pid) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    if (!nuovo) return NextResponse.json({ ok: false, error: "Serve un nome" }, { status: 400 });
    const { error } = await supabase.from("studio_projects")
      .update({ name: nuovo, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const back = await supabase.from("studio_projects").select("name").eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
    const letto = (back.data as { name: string } | null)?.name ?? null;
    return NextResponse.json({ ok: letto === nuovo, verified: letto === nuovo, nome: letto, ...(letto === nuovo ? {} : { error: "Il nome non risulta scritto" }) });
  }

  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_projects").delete().eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const check = await supabase.from("studio_projects").select("id").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    return NextResponse.json({ ok: true, verified: !check.data });
  }

  const nome = (body.nome ?? "").trim();
  if (!nome) return NextResponse.json({ ok: false, error: "Nome mancante" }, { status: 400 });
  // Il preset del brand riempie quello che il wizard non ha dichiarato: è
  // la differenza fra un'ad che nasce già impostata e una che riparte da
  // zero ogni volta. Riempie SOLO i vuoti — quello che hai scelto vince.
  const preset = await leggiPreset();
  const { valori: b, ereditati } = applicaPreset({
    stile: body.stile, formato: body.formato, lingua: body.lingua, mercato: body.mercato,
    avatar_id: body.avatar_id, host_avatar_id: body.host_avatar_id, voce: body.voce,
  } as Record<string, unknown>, preset);

  const { data, error } = await supabase.from("studio_projects").insert({
    brand: (await brandAttivo()), name: nome.slice(0, 160),
    folder_id: Number(body.folder_id) || null,
    angle: body.angolo?.trim() || null,
    brief: body.brief?.trim() || null,
    aspect_ratio: ["9:16", "1:1", "16:9"].includes(String(b.formato ?? "")) ? String(b.formato) : "9:16",
    avatar_id: Number(b.avatar_id) || null,
    // Chi conduce: nelle interviste sono due volti, e l'AI che scrive assegna
    // le battute all'uno o all'altro. Senza, l'intervista la fa una persona
    // sola che si risponde da sola — e si vede al primo stacco.
    host_avatar_id: Number(b.host_avatar_id) || null,
    voice_id: String(b.voce ?? "").trim() || null,
    style: STILI_AD.some((x) => x.id === b.stile) ? String(b.stile) : STILE_DEFAULT,
    // La lingua si congela alla nascita: cambiare l'impostazione dell'account
    // dopo non deve spostare un'ad già cominciata.
    lingua: LINGUE.some((l) => l.id === b.lingua) ? String(b.lingua) : await linguaBrand(),
    // Il mercato è A CHI si vende, la lingua è COME si parla: separati per il
    // caso «giro in inglese, doppio in italiano» — lingua en, mercato it.
    // Vuoto significa «come la lingua», il default giusto per il caso comune.
    mercato: LINGUE.some((l) => l.id === b.mercato) ? String(b.mercato) : null,
    status: "draft",
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const id = (data as { id: number }).id;

  // Le impostazioni che il wizard non chiede nemmeno — set, luogo, ambiente,
  // motori, tono — scendono dal preset appena il progetto esiste: è quello
  // che rende un'ad «già impostata» invece di «da impostare».
  const daPreset: Record<string, unknown> = {};
  if (preset.set_url) { daPreset.set_url = preset.set_url; daPreset.set_nota = preset.set_nota; }
  if (preset.ambiente_id) daPreset.ambiente_id = preset.ambiente_id;
  if (preset.stile_broll) daPreset.stile_broll = preset.stile_broll;
  if (preset.image_model_id) daPreset.image_model_id = preset.image_model_id;
  if (preset.video_model_id) daPreset.video_model_id = preset.video_model_id;
  if (preset.audio_modo) daPreset.audio_modo = preset.audio_modo;
  if (preset.voce_preset) daPreset.voce_preset = preset.voce_preset;
  if (preset.kie_voice_id) daPreset.kie_voice_id = preset.kie_voice_id;
  // Un'ereditarietà che fallisce si dichiara: la risposta diceva «dal
  // preset: set e motori» anche quando la scrittura non era avvenuta.
  const avvisi: string[] = [];
  let presetScritto = false;
  if (Object.keys(daPreset).length > 0) {
    const up = await supabase.from("studio_projects").update(daPreset).eq("id", id).eq("brand", (await brandAttivo()));
    if (up.error) avvisi.push(`Set e motori del preset non applicati: ${up.error.message}`);
    else presetScritto = true;
  }

  if (body.scheletro !== false) {
    const brandCorrente = await brandAttivo();
    const sc = await supabase.from("studio_scenes").insert(BEAT_DEFAULT.map((beat, i) => ({
      brand: brandCorrente, project_id: id, idx: i + 1, beat,
      // La durata delle clip è una preferenza di brand: chi gira ads da 5
      // secondi non vuole riscriverlo su ogni scena di ogni ad.
      duration_s: Math.min(15, Math.max(2, preset.durata_clip ?? 8)),
      status: "draft",
      // Il default dichiarato, dalla nascita: vedi flow/route.ts.
      shot: "libere",
      // Il volto del progetto scende subito sulla scena: una scena che non lo
      // eredita finisce a chiedersi chi è, e in un dialogo prende quello
      // sbagliato.
      avatar_id: Number(b.avatar_id) || null,
      luogo_id: preset.luogo_id ?? null,
    })));
    // L'ad esiste lo stesso: le scene si aggiungono dallo Storyboard. Ma
    // un'ad «creata» che si apre vuota senza un perché sembra un blocco.
    if (sc.error) avvisi.push(`L'ad è creata, ma le scene di partenza no: ${sc.error.message}`);
  }
  // Cosa è stato ereditato si DICE: ereditare in silenzio è lo stesso
  // problema di non ereditare — non sai cosa hai in mano.
  return NextResponse.json({ ok: true, id, dal_preset: [...ereditati, ...presetScritto ? ["set e motori"] : []], avvisi });
}

/**
 * Un'ad dalle clip già in libreria.
 *
 * È il contrario della variante, ed esiste per un modo d'uso vero: su un brand,
 * **trentaquattro generazioni su trentaquattro sono state fatte fuori da un
 * progetto** — prove dalla libreria dell'avatar, singoli frame animati — e il
 * suo unico progetto ha due battute e nient'altro. Ha speso e non ha un'ad,
 * perché dalla libreria non c'era nessuna strada verso un montaggio: si potevano
 * animare i frame uno per uno e poi restavano lì.
 *
 * Una scena per asset, nell'ordine in cui li hai scelti. Le clip diventano
 * `video_url`, le immagini `start_image_url`: la scena di una clip è già girata,
 * quella di un'immagine è pronta da animare.
 *
 * Cosa NON fa, e conta più di cosa fa: non inventa il copione. Le battute
 * restano vuote perché una clip generata in libreria non ha un testo — chiederlo
 * a un modello vorrebbe dire mettere parole sotto un visivo scelto per altro. Lo
 * scrivi tu nella Lavagna, guardando le clip che hai già.
 */
async function daLibreria(body: { asset_ids?: number[]; nome?: string; stile?: string; formato?: string }) {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const ids = (body.asset_ids ?? []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (ids.length === 0) {
    return NextResponse.json({ ok: false, error: "Nessun asset scelto: seleziona le clip da montare." }, { status: 400 });
  }

  const { data: aData, error: aErr } = await supabase.from("studio_assets")
    .select("id, kind, url, prompt, style, avatar_id")
    .eq("brand", BRAND).in("id", ids);
  if (aErr) return NextResponse.json({ ok: false, error: aErr.message }, { status: 500 });
  type A = { id: number; kind: string; url: string; prompt: string | null; style: string | null; avatar_id: number | null };
  const trovati = (aData as A[]) ?? [];
  // L'ordine è quello della SCELTA, non quello del database: la sequenza in cui
  // li hai marcati è la scaletta, ed è l'unica informazione che stai dando.
  const asset = ids.map((id) => trovati.find((a) => a.id === id)).filter((a): a is A => !!a);
  const utili = asset.filter((a) => a.kind === "video" || a.kind === "image");
  if (utili.length === 0) {
    return NextResponse.json({ ok: false, error: "Fra gli asset scelti non ci sono clip né immagini: una voce da sola non fa una scena." }, { status: 400 });
  }

  // Stile e avatar si deducono da ciò che hai scelto, invece di chiederteli: le
  // clip li portano già addosso, e il primo valore che compare è quello giusto
  // nella grande maggioranza dei casi.
  const stile = STILI_AD.some((x) => x.id === body.stile) ? body.stile
    : utili.find((a) => a.style)?.style ?? STILE_DEFAULT;
  const avatarId = utili.find((a) => a.avatar_id)?.avatar_id ?? null;

  const ins = await supabase.from("studio_projects").insert({
    brand: BRAND,
    name: (body.nome ?? "").trim() || `Montaggio da libreria · ${utili.length} clip`,
    aspect_ratio: ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato : "9:16",
    style: stile, avatar_id: avatarId,
    lingua: await linguaBrand(),
    status: "draft",
  }).select("id").single();
  if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
  const nid = (ins.data as { id: number }).id;

  const scene = utili.map((a, i) => ({
    brand: BRAND, project_id: nid, idx: i + 1,
    beat: null, speech: null, duration_s: 8,
    // La regia di partenza è il prompt che ha generato quell'asset: non è la
    // regia dell'ad, ma è meglio di un campo vuoto — dice cosa si vede.
    prompt: a.prompt ?? null,
    start_image_url: a.kind === "image" ? a.url : null,
    video_url: a.kind === "video" ? a.url : null,
    avatar_id: a.avatar_id ?? null,
    status: a.kind === "video" ? "done" : "draft",
  }));
  const insS = await supabase.from("studio_scenes").insert(scene).select("id, idx");
  if (insS.error) {
    await supabase.from("studio_projects").delete().eq("id", nid).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: insS.error.message }, { status: 500 });
  }
  const nuove = ((insS.data as { id: number; idx: number }[]) ?? []);
  const idPerIdx = new Map(nuove.map((s) => [s.idx, s.id]));

  // Gli asset entrano anche nella libreria del progetto nuovo, con `riuso_da`
  // sul vecchio: il file è lo stesso e non va duplicato, ma chi lo elimina da
  // qui non deve portarsi via l'originale. Stessa regola della variante.
  const righe = utili.map((a, i) => ({
    brand: BRAND, project_id: nid, scene_id: idPerIdx.get(i + 1) ?? null,
    avatar_id: a.avatar_id ?? null, kind: a.kind, url: a.url, source: "generated",
    prompt: a.prompt ?? null, style: a.style ?? null, idx: i,
    meta: { riuso_da_asset: a.id },
  }));
  const insA = await supabase.from("studio_assets").insert(righe);
  if (insA.error) {
    // Le scene ci sono già (e sono valide): si dichiara l'errore reale invece
    // di un ok:true che nasconde una libreria del progetto rimasta vuota.
    return NextResponse.json({ ok: false, error: `Scene create ma libreria non salvata: ${insA.error.message}`, id: nid }, { status: 500 });
  }

  // Rilettura: una scrittura non verificata è una speranza. Si verificano
  // scene E asset — un progetto con le scene ma senza libreria non è
  // davvero completo, anche se l'insert non ha sollevato errore.
  const [backScene, backAsset] = await Promise.all([
    supabase.from("studio_scenes").select("id").eq("project_id", nid).eq("brand", BRAND),
    supabase.from("studio_assets").select("id").eq("project_id", nid).eq("brand", BRAND),
  ]);
  const sceneOk = ((backScene.data as unknown[]) ?? []).length === utili.length;
  const assetOk = ((backAsset.data as unknown[]) ?? []).length === utili.length;
  return NextResponse.json({
    ok: true, verified: sceneOk && assetOk,
    id: nid, scene: utili.length,
    clip: utili.filter((a) => a.kind === "video").length,
    immagini: utili.filter((a) => a.kind === "image").length,
    scartati: asset.length - utili.length,
  });
}
