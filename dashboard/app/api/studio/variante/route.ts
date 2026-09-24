import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { risolviModello } from "@/lib/studio/models";
import { durataPerSpeech } from "@/lib/studio/prompting";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { allinea, battute, stima, type Passo } from "@/lib/studio/variante";
import { scriviRegie, type Richiesta } from "@/lib/studio/regia-ai";
import { MODELLO_LIPSYNC } from "@/lib/studio/modelli-input";

export const dynamic = "force-dynamic";
// La regia delle scene nuove è una chiamata di testo: costa millesimi ma non è
// istantanea. Senza questo margine la variante nascerebbe e il passo della
// regia morirebbe a metà, lasciando scene vuote senza dire perché.
export const maxDuration = 120;

// La variante di un'ad che esiste già.
//
// Il gesto è: incolli il copy nuovo e il sistema capisce **cosa cambia e cosa
// no**. Le scene con la stessa battuta arrivano nella variante col loro
// materiale — frame e clip già generati, già pagati; quelle con una battuta
// nuova arrivano vuote, da rigenerare.
//
// Il numero che conta è il risparmio, e va detto PRIMA: se cambi solo
// l'apertura, una variante costa una clip invece di nove. Se invece rigenera
// tutto, non è una variante — è un'altra ad col nome simile, e tanto vale
// saperlo prima di premere.
//
// Due azioni, e la separazione è il punto: `confronta` non scrive niente e non
// chiama nessun modello (l'allineamento è deterministico, `lib/studio/
// variante.ts`), quindi si può guardare il piano quante volte si vuole a costo
// zero. `crea` ricalcola lo stesso allineamento dagli stessi input invece di
// fidarsi del piano rimandato dal browser: un client può mentire, una funzione
// pura no.

type Scena = {
  id: number; idx: number; beat: string | null; section: string | null;
  speech: string | null; prompt: string | null; duration_s: number;
  start_image_url: string | null; end_image_url: string | null; video_url: string | null;
  audio_url: string | null; voice_id: string | null; model: string | null;
  shot: string | null; mood: string | null; audio_mode: string | null;
  direttive: string | null; luogo_id: number | null; avatar_id: number | null;
  /** jsonb, e NOT NULL con default `[]`: scriverci null fa fallire l'insert */
  ref_urls: unknown; layout: string | null;
  vo_start: number | null; vo_end: number | null; vo_words: unknown;
};

type Progetto = {
  id: number; name: string; angle: string | null; brief: string | null;
  aspect_ratio: string; avatar_id: number | null; voice_id: string | null;
  kie_voice_id: string | null; style: string | null; flow: string | null;
  image_model_id: number | null; video_model_id: number | null;
  folder_id: number | null; lingua: string | null;
  reference_video_url: string | null; reference_transcript: string | null;
  reference_translation: string | null; reference_words: unknown;
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  let body: { azione?: "confronta" | "crea"; progetto_id?: number; copy?: string; taglia?: boolean; nome?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  const azione = body.azione ?? "confronta";
  const taglia = body.taglia === true;
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const nuove = battute(String(body.copy ?? ""));
  if (nuove.length === 0) {
    return NextResponse.json({ ok: false, error: "Il copy è vuoto: incolla le battute della variante, una per riga." }, { status: 400 });
  }

  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("*").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes").select("*").eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as Progetto | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const scene = ((sRes.data as Scena[]) ?? []);
  const perIdx = new Map(scene.map((s) => [s.idx, s]));

  const piano = allinea(scene.map((s) => s.speech ?? ""), nuove);

  // Le stime del motore VERO di questo progetto: un risparmio calcolato su una
  // media non è il suo risparmio.
  const [mImg, mVid] = await Promise.all([
    risolviModello({ kind: "image", progettoId: pid }),
    risolviModello({ kind: "video", progettoId: pid }),
  ]);
  const stimaFrame = mImg.ok ? mImg.modello.stima : 0.05;
  const stimaClip = mVid.ok ? mVid.modello.stima : 0.5;
  // Il prezzo del ridoppio è quello del lip-sync vero, non una media: è il
  // numero che rende il ritocco conveniente e va preso dal catalogo.
  const mLip = await risolviModello({ kind: "video", richiesto: MODELLO_LIPSYNC });
  const stimaRidoppio = mLip.ok ? mLip.modello.stima : 0.1;
  const conti = stima(
    piano.passi,
    scene.map((s) => ({ idx: s.idx, conFrame: !!s.start_image_url, conClip: !!s.video_url })),
    stimaFrame, stimaClip, taglia, stimaRidoppio,
  );

  // Il piano leggibile: una riga per scena, con cosa succede e perché.
  const righe = piano.passi.map((p) => {
    const orig = "originale" in p ? perIdx.get(p.originale.idx) ?? null : null;
    return {
      tipo: p.tipo,
      da: "originale" in p ? p.originale.idx : null,
      testo: p.tipo === "fuori" ? p.originale.testo : p.nuovo.testo,
      testoPrima: p.tipo === "cambiata" || p.tipo === "ritocco" ? p.originale.testo : null,
      sezione: orig?.beat ?? null,
      sim: "sim" in p ? Math.round(p.sim * 100) : null,
      conClip: !!orig?.video_url,
      conFrame: !!orig?.start_image_url,
    };
  });

  if (azione === "confronta") {
    return NextResponse.json({
      ok: true, piano: righe,
      uguali: piano.uguali, ritocchi: piano.ritocchi,
      cambiate: piano.cambiate, aggiunte: piano.aggiunte, fuori: piano.fuori,
      stima: conti, stimaFrame, stimaClip, stimaRidoppio,
      nome: `${prog.name} — variante`,
      scene: scene.length,
    });
  }

  // ── Crea ────────────────────────────────────────────────────────────────
  const nome = (body.nome ?? "").trim() || `${prog.name} — variante`;
  const ins = await supabase.from("studio_projects").insert({
    brand: BRAND, name: nome,
    // Tutto ciò che definisce il mondo visivo dell'ad viene copiato: una
    // variante che cambia stile o avatar non è una variante.
    angle: prog.angle, brief: prog.brief, aspect_ratio: prog.aspect_ratio,
    avatar_id: prog.avatar_id, voice_id: prog.voice_id, kie_voice_id: prog.kie_voice_id,
    style: prog.style, flow: prog.flow,
    image_model_id: prog.image_model_id, video_model_id: prog.video_model_id,
    folder_id: prog.folder_id, lingua: prog.lingua,
    reference_video_url: prog.reference_video_url,
    reference_transcript: prog.reference_transcript,
    reference_translation: prog.reference_translation,
    reference_words: prog.reference_words ?? null,
    status: "draft",
    // La voce unica NON si copia: è cronometrata sul copione di prima, e con
    // una battuta cambiata i tempi non tornano più. Va rifatta.
  }).select("id").single();
  if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
  const nid = (ins.data as { id: number }).id;

  const LING = await linguaProgetto(pid);
  const righeScene: Record<string, unknown>[] = [];
  // Le scene riusate: da quale scena originale arriva ognuna, per portarsi
  // dietro anche le righe della libreria.
  const riuso: { idx: number; da: Scena }[] = [];
  // Le scene con una battuta nuova: sono quelle di cui va scritta la regia.
  // La regia di prima viaggia qui e non nella riga della scena — salvarla
  // sulla battuta nuova la farebbe sembrare già fatta, e nessuno la
  // riguarderebbe.
  const daRegia: { idx: number; regiaPrima: string | null }[] = [];
  // La scena da cui prendere la FORMA (non il contenuto) per le scene aggiunte.
  // Se il progetto non ha scene siamo nel caso «tutto nuovo», e allora tutte le
  // righe hanno la stessa forma minima: il problema dell'unione non esiste.
  const modello: Scena | null = scene[0] ?? null;
  let i = 0;

  const nuovaDa = (p: Passo): Record<string, unknown> | null => {
    i++;
    if (p.tipo === "fuori") {
      if (taglia) { i--; return null; }
      const o = perIdx.get(p.originale.idx);
      if (!o) { i--; return null; }
      riuso.push({ idx: i, da: o });
      return clona(o, nid, BRAND, i);
    }
    if (p.tipo === "uguale") {
      const o = perIdx.get(p.originale.idx);
      if (!o) { i--; return null; }
      riuso.push({ idx: i, da: o });
      return clona(o, nid, BRAND, i);
    }
    // ── Ritocco: il visivo è lo stesso, cambiano le parole ──────────────────
    //
    // Frame, regia e clip restano; l'audio no. La clip esistente pronuncia la
    // battuta di prima, quindi va RIDOPPIATA col lip-sync — dieci centesimi
    // invece dei sessanta di una clip nuova, e senza rivedere un frame.
    //
    // Lo stato è `ritocco` e non `done`, ed è la cosa più importante di questo
    // ramo: una scena che sembra finita con una clip che dice un'altra frase è
    // un'ad in cui l'audio non c'entra col copione, e te ne accorgi in
    // montaggio. `ritocco` significa «il materiale c'è, la voce va rifatta».
    if (p.tipo === "ritocco") {
      const o = perIdx.get(p.originale.idx);
      if (!o) { i--; return null; }
      // Senza clip da ridoppiare non c'è nessun ritocco da fare: si ricade nel
      // caso normale, e la scena si rigenera come una cambiata.
      if (!o.video_url) {
        daRegia.push({ idx: i, regiaPrima: o.prompt });
        return {
          ...svuota(clona(o, nid, BRAND, i)),
          beat: o.beat, section: o.section, shot: o.shot, mood: o.mood,
          luogo_id: o.luogo_id, avatar_id: o.avatar_id,
          speech: p.nuovo.testo, duration_s: durataPerSpeech(p.nuovo.testo, LING),
          status: "draft", variants: [],
        };
      }
      riuso.push({ idx: i, da: o });
      return {
        ...clona(o, nid, BRAND, i),
        speech: p.nuovo.testo,
        duration_s: durataPerSpeech(p.nuovo.testo, LING),
        // La traccia audio di prima legge la battuta di prima: si butta.
        audio_url: null,
        // Le varianti di copy erano alternative della battuta vecchia.
        variants: [],
        status: "ritocco",
      };
    }
    // Cambiata o aggiunta: resta lo SLOT (sezione, inquadratura, luogo, umore)
    // ma il materiale no. Un frame vecchio sotto una battuta nuova è un'ad in
    // cui il visivo non c'entra con quello che si sente — e la regia si
    // riscrive per lo stesso motivo, perché è la traduzione visiva della frase.
    const o = "originale" in p ? perIdx.get(p.originale.idx) ?? null : null;
    daRegia.push({ idx: i, regiaPrima: o?.prompt ?? null });
    // Una scena AGGIUNTA non ha un originale da cui nascere, ma la sua riga
    // deve avere le stesse colonne delle altre (vedi `normalizza` più sotto):
    // si parte da una scena qualsiasi del progetto, svuotata. Una riga vera
    // rispetta già ogni vincolo della tabella, quindi la sua copia vuota lo fa
    // per definizione — e nessun default va indovinato a mano.
    const base = o ?? modello;
    return {
      ...(base ? svuota(clona(base, nid, BRAND, i)) : { brand: BRAND, project_id: nid, idx: i, beat: "nuova" }),
      ...(o ? { beat: o.beat, section: o.section, shot: o.shot, mood: o.mood, luogo_id: o.luogo_id, avatar_id: o.avatar_id } : {}),
      speech: p.nuovo.testo,
      duration_s: durataPerSpeech(p.nuovo.testo, LING),
      prompt: null, start_image_url: null, end_image_url: null, video_url: null,
      audio_url: null, status: "draft",
      // Le varianti di copy erano le alternative della battuta VECCHIA: sotto
      // una battuta nuova sarebbero suggerimenti per un'altra ad. `[]` e non
      // null: la colonna è NOT NULL con default.
      variants: [],
    };
  };

  for (const p of piano.passi) {
    const r = nuovaDa(p);
    if (r) righeScene.push(r);
  }

  if (righeScene.length === 0) {
    await supabase.from("studio_projects").delete().eq("id", nid).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: "La variante sarebbe vuota: nessuna scena da creare." }, { status: 400 });
  }

  // audit-tenant: ok — le righe nascono da `clona()`, che scrive `r.brand = brand`.
  const insS = await supabase.from("studio_scenes").insert(normalizza(righeScene)).select("id, idx");
  if (insS.error) {
    await supabase.from("studio_projects").delete().eq("id", nid).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: insS.error.message }, { status: 500 });
  }
  const nuoveScene = ((insS.data as { id: number; idx: number }[]) ?? []);
  const idPerIdx = new Map(nuoveScene.map((s) => [s.idx, s.id]));

  // ── La regia delle scene nuove, scritta subito ───────────────────────────
  //
  // Il copy l'hai scritto tu e non si tocca; la regia è la traduzione visiva di
  // quella frase e la scrive l'AI, col contesto dell'ad intera — comprese le
  // regie delle scene riusate, perché una variante monta insieme clip vecchie e
  // nuove e uno stacco fra due mondi visivi si vede.
  //
  // Immagini e clip NON partono: le riguardi prima. È l'unico passo del flusso
  // in cui una revisione costa zero e salta un conto.
  //
  // Se Claude non è collegato o la chiamata fallisce, la variante resta: un
  // passo di testo non deve portarsi via un progetto già creato. Lo si dice, e
  // la regia si scrive a mano nello Storyboard.
  const richieste: Richiesta[] = daRegia
    .map((r) => ({ id: idPerIdx.get(r.idx) ?? 0, regiaPrima: r.regiaPrima }))
    .filter((r) => r.id > 0);
  const regia = await scriviRegie(nid, richieste);

  // La libreria della variante: le righe delle scene riusate vengono clonate
  // così la variante è completa da sola (le tab Immagini, Clip e Consegna
  // leggono da qui). `meta.riuso_da` dice che il file NON è suo: chi lo
  // elimina non deve portarsi via il file dell'ad originale.
  let assetClonati = 0;
  if (riuso.length > 0) {
    const daClonare = await supabase.from("studio_assets")
      .select("scene_id, kind, url, source, prompt, model, meta, idx, style, avatar_id, op")
      .eq("brand", BRAND).eq("project_id", pid)
      .in("scene_id", riuso.map((r) => r.da.id));
    const rows = ((daClonare.data as Record<string, unknown>[]) ?? []).map((a) => {
      const r = riuso.find((x) => x.da.id === Number(a.scene_id));
      return {
        ...a,
        // Il brand, che qui MANCAVA — e non lasciava un buco, lasciava una riga
        // nel tenant sbagliato. `studio_assets.brand` è NOT NULL con default
        // `'onyx'`: nessuna riga dichiarava la colonna, quindi PostgREST la
        // ometteva e il default si applicava a tutte. Con l'unico tenant che ha
        // fatto varianti fin qui — onyx — il default indovinava la risposta
        // giusta e il bug non si vedeva; la prima variante di un altro cliente
        // avrebbe messo la sua libreria dentro quella di onyx.
        //
        // È il rovescio della trappola del NULL: lì il default non arrivava
        // dove serviva, qui arriva dove non deve. In entrambi i casi la cura è
        // la stessa — la colonna si dichiara, non si spera.
        brand: BRAND,
        project_id: nid,
        scene_id: r ? idPerIdx.get(r.idx) ?? null : null,
        meta: { ...(a.meta as Record<string, unknown> ?? {}), riuso_da: pid },
      };
    });
    if (rows.length > 0) {
      const insA = await supabase.from("studio_assets").insert(rows);
      if (!insA.error) assetClonati = rows.length;
    }
  }

  // Rilettura: una scrittura non verificata è una speranza.
  const back = await supabase.from("studio_scenes")
    .select("id, speech, video_url, status").eq("project_id", nid).eq("brand", BRAND);
  const create = ((back.data as { id: number; speech: string | null; video_url: string | null; status: string }[]) ?? []);

  return NextResponse.json({
    ok: true, verified: create.length === righeScene.length,
    id: nid, nome, scene: create.length,
    clipRiusate: create.filter((s) => s.video_url).length,
    uguali: piano.uguali, ritocchi: piano.ritocchi,
    cambiate: piano.cambiate, aggiunte: piano.aggiunte,
    fuori: taglia ? piano.fuori : 0, tenute: taglia ? 0 : piano.fuori,
    // Le scene che aspettano un ridoppio: la variante NON è pronta finché
    // pronunciano le parole di prima.
    daRidoppiare: create.filter((s) => s.status === "ritocco").length,
    stima: conti, asset: assetClonati,
    // La regia: quante scene nuove ce l'hanno adesso, e su quante servivano.
    regia: { scritte: regia.scritte, richieste: richieste.length, errore: regia.error ?? null },
  });
}

/**
 * La stessa riga, svuotata di tutto ciò che è contenuto.
 *
 * Serve alle scene AGGIUNTE, che non hanno un originale: la forma la prendono
 * da una scena esistente, i valori no. Le chiavi strutturali (brand,
 * project_id, idx) le ha già messe `clona`.
 */
function svuota(r: Record<string, unknown>): Record<string, unknown> {
  const fuori = ["speech", "prompt", "beat", "section", "start_image_url", "end_image_url",
    "video_url", "audio_url", "direttive", "layout", "mood", "shot", "luogo_id",
    "avatar_id", "voice_id", "model", "error"];
  const out = { ...r };
  for (const k of fuori) if (k in out) out[k] = null;
  out.beat = "nuova";
  return out;
}

/**
 * Tutte le righe con le STESSE colonne, o l'insert fallisce.
 *
 * PostgREST costruisce un solo INSERT con l'unione delle colonne di tutte le
 * righe, e una riga che non dichiara una chiave riceve **NULL — non il default
 * della tabella**. È la causa vera di due errori di fila su questa funzione
 * (`ref_urls`, poi `variants`): le righe clonate portavano trenta colonne, le
 * righe aggiunte quattro, e le aggiunte si prendevano NULL su tutto il resto.
 *
 * Correggere le due colonne una alla volta era rincorrere i sintomi. Qui si
 * chiude la classe: si allineano le chiavi, e il valore che riempie un buco
 * viene da un'altra riga che quella colonna ce l'ha — quindi è un valore che la
 * tabella accetta già.
 */
function normalizza(righe: Record<string, unknown>[]): Record<string, unknown>[] {
  const chiavi = [...new Set(righe.flatMap((r) => Object.keys(r)))];
  // Per ogni colonna, un valore di riempimento preso da chi la dichiara: se
  // nessuno la dichiara con un valore non nullo resta null, ed è corretto —
  // significa che la colonna è nullable oppure ha un default che nessuno tocca.
  const tappo: Record<string, unknown> = {};
  for (const k of chiavi) {
    const con = righe.find((r) => k in r && r[k] !== null && r[k] !== undefined);
    // Solo per i contenitori (array e oggetti) il riempimento è la loro forma
    // vuota: copiare il valore di un'altra scena metterebbe il suo contenuto
    // in una riga a cui non appartiene.
    const v = con?.[k];
    tappo[k] = Array.isArray(v) ? [] : typeof v === "object" && v !== null ? null : v ?? null;
  }
  return righe.map((r) => {
    const out: Record<string, unknown> = {};
    for (const k of chiavi) out[k] = k in r ? r[k] : tappo[k];
    return out;
  });
}

/**
 * Una scena riusata arriva intera: battuta, regia e materiale già pagato.
 *
 * Si parte dalla RIGA VERA e si toglie solo ciò che deve cambiare, invece di
 * elencare le colonne una per una. Elencandole ne sono sfuggite due alla prima
 * versione — `ref_urls` e `audio_mode` sono NOT NULL con default, e scriverci
 * `null` faceva fallire l'insert intero: la variante non nasceva affatto.
 *
 * Copiando la riga il problema non c'è più per costruzione, ed è una garanzia e
 * non una speranza: la riga di partenza rispetta già ogni vincolo della
 * tabella, quindi la copia lo fa per definizione. Una colonna aggiunta domani
 * viaggia da sola, e nessun default viene azzerato per distrazione.
 */
function clona(o: Scena, nid: number, brand: string, idx: number): Record<string, unknown> {
  const r = { ...(o as unknown as Record<string, unknown>) };
  // L'identità della riga nuova.
  delete r.id; delete r.created_at; delete r.updated_at;
  r.brand = brand; r.project_id = nid; r.idx = idx;
  // I tempi della voce unica NON si copiano: erano cronometrati sulla presa del
  // progetto di prima, e la variante ne farà una sua.
  r.vo_start = null; r.vo_end = null; r.vo_words = null;
  // Un errore vecchio non è un errore della variante.
  r.error = null;
  r.status = o.video_url ? "done" : "draft";
  return r;
}
