import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { scriviRegie } from "@/lib/studio/regia-ai";
import { pianoVoiceover, promptScenaVoce, type ModoVoce } from "@/lib/studio/voiceover";
import { pianoLibreria, pianoConScelte, codiceClip, type Media } from "@/lib/studio/libreria";
import { stimaCosto } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

// Il formato «voce fuori campo».
//
// Due azioni sole, perché il formato è semplice per costruzione: si guarda il
// piano (quante clip, quanto durano, quanto costa) e si creano le scene.
//
// La regola che governa tutto il resto: **le clip sono MUTE**. La voce è una,
// incisa dopo sul copione intero dalla tab Presentatore, e sopra ci vanno le
// clip. Una bocca che si muove su una voce fuori campo butta l'ad, quindi qui
// nessuna scena riceve un `speech`: il testo del racconto vive nelle
// direttive, che è dove serve — a scrivere la regia — e non nel campo che il
// lip-sync andrebbe a leggere.
export async function POST(req: Request) {
  let body: {
    azione?: string; progetto_id?: number;
    modo?: ModoVoce; testo?: string; lingua?: string;
    ogni_quante?: number; avatar_id?: number; luogo?: string;
    /** Pescare dalla libreria quello che c'è già invece di rigenerarlo. */
    usa_libreria?: boolean; formato?: string; stile?: string;
    /** Le decisioni di chi monta, per scena: un id di libreria o "genera". */
    scelte?: Record<string, number | "genera">;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const modo: ModoVoce = body.modo === "racconto" ? "racconto" : "broll";
  const piano = pianoVoiceover(String(body.testo ?? ""), {
    modo, lingua: body.lingua, ogniQuante: Number(body.ogni_quante) || 2,
  });

  // ── La libreria: cosa di questa VSL è già girato ───────────────────────
  //
  // Si guarda PRIMA di creare le scene, perché è il numero che cambia la
  // decisione: un'ad da venti clip in cui dodici esistono già costa un terzo.
  // La lettura è la stessa funzione pura della ricerca (`pianoLibreria`), e
  // qui non si scrive niente — guardare il piano resta gratis.
  //
  // Il filtro non negoziabile è `voceFuoriCampo`: sotto una voce narrante non
  // entra nessuna clip che parla, e «non sappiamo se parla» vale come no.
  //
  // Solo le scene SENZA volto: nel «racconto» le scene col protagonista sono
  // sue, e una clip di prodotto presa dalla libreria le avrebbe sostituite in
  // silenzio — l'ad sarebbe uscita senza la persona a cui la storia succede.
  //
  // Il costo di una scena da generare è frame + clip: il piano diceva «solo
  // la clip» mentre il conto in cima alla pagina diceva «frame + clip», e i
  // due numeri non tornavano fra loro.
  async function controLibreria() {
    const { data } = await supabase.from("studio_assets")
      .select("id, url, kind, titolo, prompt, tag, note, durata_s, larghezza, altezza, parlato, style, diritti, archiviata, source, project_id, tipologia, luogo, soggetto, angolo, copione")
      .eq("brand", BRAND).eq("kind", "video").eq("archiviata", false).limit(500);
    const usi = await supabase.from("v_media_usi").select("asset_id, ads").eq("brand", BRAND);
    const mappa = new Map<number, number>(
      (((usi.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]),
    );
    const libreria = (((data as unknown as Media[]) ?? [])).map((m) => ({ ...m, usi: mappa.get(m.id) ?? 0 }));
    const opz = {
      formato: (["9:16", "1:1", "16:9"].includes(String(body.formato)) ? body.formato : null) as "9:16" | "1:1" | "16:9" | null,
      stile: body.stile ?? null,
      voceFuoriCampo: true,
      costoClip: (await stimaCosto("image")) + (await stimaCosto("video")),
    };
    const piano0 = pianoLibreria(
      piano.scene.filter((s) => !s.conVolto).map((s) => ({ idx: s.idx, testo: s.testo, secondi: s.durata })),
      libreria, opz,
    );
    const scelte: Record<number, number | "genera"> = {};
    for (const [k, v] of Object.entries(body.scelte ?? {})) {
      const idx = Number(k);
      if (Number.isFinite(idx) && (v === "genera" || Number.isFinite(Number(v)))) scelte[idx] = v === "genera" ? "genera" : Number(v);
    }
    return pianoConScelte(piano0, scelte, libreria, opz);
  }

  /** Il piano leggero per la pagina: la clip col suo codice, niente prompt da mille caratteri. */
  function perPagina(p: Awaited<ReturnType<typeof controLibreria>>) {
    const corta = (m: Media) => ({ id: m.id, codice: codiceClip(m.id), url: m.url, titolo: m.titolo ?? null, durata_s: m.durata_s ?? null, source: m.source ?? null });
    return {
      ...p,
      voci: p.voci.map((v) => v.esito === "riuso"
        ? { idx: v.idx, esito: v.esito, testo: v.testo, secondi: v.secondi, media: corta(v.media), alternative: v.alternative.map(corta), punteggio: Math.round(v.punteggio * 100) }
        : { idx: v.idx, esito: v.esito, testo: v.testo, secondi: v.secondi, motivo: v.motivo, vicine: v.vicine.map((c) => ({ ...corta(c.media), punteggio: Math.round(c.punteggio * 100), copre: c.copre })) }),
    };
  }

  // Guardare il piano non costa e non scrive: si può rifare quante volte si
  // vuole prima di premere, ed è il momento in cui il conto si dichiara.
  if (body.azione === "piano") {
    const libreria = body.usa_libreria === false ? null : await controLibreria();
    return NextResponse.json({ ok: true, ...piano, libreria: libreria ? perPagina(libreria) : null });
  }

  if (body.azione !== "applica") {
    return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
  }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  if (piano.scene.length === 0) {
    return NextResponse.json({ ok: false, error: "Il copione è vuoto: senza parole non c'è niente da cronometrare." }, { status: 400 });
  }

  const pr = await supabase.from("studio_projects")
    .select("id, avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
  if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

  // Materiale già pagato non si sovrascrive: si crea un'ad nuova.
  const { data: esistenti } = await supabase.from("studio_scenes")
    .select("id, start_image_url, video_url").eq("project_id", pid).eq("brand", BRAND);
  const gia = (esistenti as { start_image_url: string | null; video_url: string | null }[]) ?? [];
  if (gia.some((s) => s.start_image_url || s.video_url)) {
    return NextResponse.json({ ok: false, error: "Questa ad ha già frame o clip: crea un'ad nuova invece di sovrascrivere materiale pagato." }, { status: 409 });
  }
  if (gia.length > 0) await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);

  const avatarId = Number(body.avatar_id) || (pr.data as { avatar_id: number | null }).avatar_id;

  // Cosa la libreria copre davvero. Si ricalcola QUI invece di fidarsi del
  // piano rimandato dal browser: stessa regola della variante — il piano che
  // torna indietro può essere di dieci minuti fa, e nel frattempo una clip
  // può essere stata archiviata o usata da un'altra ad.
  const daLibreria = body.usa_libreria ? await controLibreria() : null;
  const riuso = new Map<number, Media>();
  for (const v of daLibreria?.voci ?? []) if (v.esito === "riuso") riuso.set(v.idx, v.media);

  const righe = piano.scene.map((s) => ({
    brand: BRAND, project_id: pid, idx: s.idx,
    beat: s.conVolto ? "Racconto" : "B-roll",
    // Niente `speech`: è il campo a cui si aggancia il lip-sync, e qui non
    // deve agganciarsi niente. Il testo del racconto guida la regia.
    speech: null,
    duration_s: s.durata,
    shot: "libere",
    audio_mode: "muta",
    // Il volto entra solo dove il piano lo prevede: allegare i riferimenti a
    // una clip senza persone ci mette dentro una persona.
    avatar_id: s.conVolto ? avatarId : null,
    direttive: promptScenaVoce({
      modo, conVolto: s.conVolto, cosaSiVede: s.testo, luogo: body.luogo ?? null,
    }),
    // Una scena che ha già il suo girato nasce FATTA: la clip è quella della
    // libreria, e non c'è niente da generare né da pagare. Le altre nascono
    // in bozza come sempre — la differenza fra le due è tutto il senso della
    // libreria, e si vede nello Storyboard senza spiegazioni.
    video_url: riuso.get(s.idx)?.url ?? null,
    status: riuso.has(s.idx) ? "done" : "draft",
    // Su una scena ripresa la «regia» è la descrizione della clip che c'è:
    // è quello che la regia delle scene NUOVE legge come «già girata», così
    // le clip che si creano stanno nello stesso mondo di quelle riprese.
    prompt: riuso.has(s.idx)
      ? ([riuso.get(s.idx)!.prompt, riuso.get(s.idx)!.titolo, riuso.get(s.idx)!.note].find((x) => (x ?? "").trim()) ?? null)
      : null,
  }));
  const { error } = await supabase.from("studio_scenes").insert(righe);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // La voce è UNA per l'ad intera, e le clip non hanno audio proprio: sul
  // progetto questo si dichiara con `muto`.
  //
  // Attenzione al nome: nel catalogo dei formati lo stesso concetto si chiama
  // «voce_unica», ma quella è l'etichetta del formato — la COLONNA accetta
  // solo clone/reale/muto, e scriverci l'altra parola fa fallire l'update.
  // L'errore si guarda invece di ignorarlo: un progetto che resta col modo
  // audio sbagliato genera clip parlate sotto una voce fuori campo, ed è
  // esattamente il difetto che questo formato esiste per evitare.
  const { error: eAudio } = await supabase.from("studio_projects")
    // Solo il modo audio. La tentazione era lasciare un promemoria nel
    // `brief` del progetto — ma quel campo entra nei PROMPT («Prodotto: …»):
    // una nota operativa lì dentro diventerebbe la descrizione del prodotto
    // nelle generazioni dei b-roll. Il promemoria sta nella pagina, e
    // `audio_modo = muto` è già l'informazione che lo Storyboard legge.
    .update({ audio_modo: "muto", updated_at: new Date().toISOString() })
    .eq("id", pid).eq("brand", BRAND);
  if (eAudio) {
    return NextResponse.json({
      ok: false,
      error: `Scene create, ma il progetto non è passato a voce fuori campo: ${eAudio.message}. Mettilo a mano dalla Direzione prima di generare.`,
    }, { status: 500 });
  }

  const { data: tutte } = await supabase.from("studio_scenes")
    .select("id, idx, direttive").eq("project_id", pid).eq("brand", BRAND).order("idx");
  // La regia serve solo a chi si genera: una scena ripresa dalla libreria ha
  // già la sua clip, e scriverle la regia era pagare testo per niente.
  const regie = await scriviRegie(pid, ((tutte as { id: number; idx: number; direttive: string | null }[]) ?? [])
    .filter((s) => !riuso.has(s.idx))
    .map((s) => ({ id: s.id, indicazione: s.direttive })));

  // Le righe di libreria riusate si clonano nella nuova ad con `riuso_da`:
  // stessa regola della variante — l'ad dev'essere completa da sola, e il
  // file resta uno solo perché è già stato pagato una volta.
  if (riuso.size > 0) {
    // L'aggancio è sull'`idx`, non sulla posizione nell'array: due liste
    // ordinate allo stesso modo sembrano accoppiarsi da sole finché una
    // scena non viene saltata, e allora ogni clip finisce sulla battuta
    // sbagliata — senza nessun errore.
    const perIdx = new Map<number, number>(
      (((tutte as { id: number; idx: number }[]) ?? []).map((s) => [s.idx, s.id])),
    );
    const cloni = [...riuso.entries()].map(([idx, m]) => ({
      brand: BRAND, project_id: pid, scene_id: perIdx.get(idx) ?? null,
      kind: "video", url: m.url, source: m.source ?? "generated",
      prompt: m.prompt ?? null, style: m.style ?? null,
      titolo: m.titolo ?? null, durata_s: m.durata_s ?? null,
      larghezza: m.larghezza ?? null, altezza: m.altezza ?? null,
      parlato: m.parlato ?? null, tag: m.tag ?? [],
      meta: { riuso_da: m.id, origine: "ripreso dalla libreria" },
    }));
    const { error: eClone } = await supabase.from("studio_assets").insert(cloni);
    // Un clone mancato non invalida l'ad: la scena ha già la sua clip. Si
    // dichiara, invece di tacere e far sembrare la libreria più vuota di
    // quanto sia quando qualcuno guarderà gli usi.
    if (eClone) piano.avvisi.push(`Le clip riusate non sono state registrate in libreria: ${eClone.message}`);
  }

  return NextResponse.json({
    ok: true, scene: righe.length, secondi: piano.secondi,
    con_volto: righe.filter((r) => r.avatar_id).length,
    regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    avvisi: piano.avvisi,
    libreria: daLibreria
      ? {
          riusate: daLibreria.riusate,
          da_generare: daLibreria.daGenerare,
          avvisi: daLibreria.avvisi,
          risparmio: Math.round((daLibreria.costoSenzaLibreria - daLibreria.costo) * 100) / 100,
        }
      : null,
  });
}
