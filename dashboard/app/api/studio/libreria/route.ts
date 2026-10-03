import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { cerca, cosaManca, orientamento, tagDedotti, type Media } from "@/lib/studio/libreria";
import { schedaClip } from "@/lib/studio/scheda-ai";
import { codiceClip, parlaDaTipologia, TIPOLOGIE } from "@/lib/studio/libreria";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { classificaClip } from "@/lib/studio/classifica-ai";
import { indiceCsv, nomeSicuro, pacchetto, tipologiaDaScena, type ScenaDiClip, type VoceLibreria } from "@/lib/studio/cartelle-libreria";

// La scheda automatica legge decine di clip con Claude, e l'upload trascrive
// con Scribe: senza un tempo dichiarato la piattaforma taglia la richiesta a
// metà e il browser riceve una pagina di timeout invece di una risposta.
export const maxDuration = 300;

export const dynamic = "force-dynamic";

// La libreria b-roll: il magazzino del girato, non un secondo posto dove
// salvare i file.
//
// Le righe sono quelle di `studio_assets` — le stesse che lo Studio scrive a
// ogni generazione. Qui si aggiunge solo ciò che serve a RITROVARLE: durata,
// misure, se qualcuno parla, tag, diritti. Un file caricato dal computer
// entra nella stessa tabella con `source = 'upload'`: per chi monta, un pezzo
// girato col telefono e una clip generata sono la stessa cosa, e tenerli in
// due posti diversi è il modo di non trovarli in nessuno dei due.

const COLONNE =
  "id, url, kind, titolo, prompt, tag, note, durata_s, larghezza, altezza, parlato, style, diritti, archiviata, source, project_id, scene_id, created_at, meta, tipologia, girata_il, luogo, soggetto, angolo, copione, qualita, stato";

type Riga = Media & { created_at: string; scene_id: number | null; meta: Record<string, unknown> };

/** Una cella CSV: le virgolette raddoppiate, non tolte. Un copione contiene
 *  virgole e a capo, e un export che li perde è un export da rifare. */
const cella = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** La riga del foglio, nelle colonne che il CEO usa già. */
const INTESTAZIONI = [
  "ID Clip", "Nome Clip", "Data Registrazione", "Tipologia Clip",
  "Ambientazione / Location", "Soggetto / Chi appare", "Angolo / Topic",
  "Copy / Script", "Durata (sec)", "Formato", "Qualità Video", "Stato", "Note", "URL",
];

function rigaFoglio(r: Riga & { id: number }): string {
  const tip = TIPOLOGIE.find((t) => t.id === r.tipologia)?.label ?? r.tipologia ?? "";
  const o = orientamento(r.larghezza, r.altezza);
  const formato = o === "9:16" ? "9:16 Verticale" : o === "16:9" ? "16:9 Orizzontale" : o === "1:1" ? "1:1 Quadrato" : "";
  return [
    codiceClip(r.id), r.titolo ?? "", r.girata_il ?? "", tip,
    r.luogo ?? "", r.soggetto ?? "", r.angolo ?? "",
    r.copione ?? "",
    r.durata_s != null ? Number(r.durata_s).toFixed(1) : "",
    formato, r.qualita ?? "", r.stato ?? "", r.note ?? "", r.url,
  ].map(cella).join(",");
}

/** La card come la legge chi monta: coi buchi della scheda dichiarati. */
function scheda(r: Riga, usi: number) {
  return {
    ...r,
    codice: codiceClip(r.id),
    usi,
    orientamento: orientamento(r.larghezza, r.altezza),
    manca: cosaManca({ ...r, usi }),
    durata_fonte: (r.meta?.durata_fonte as string) ?? null,
  };
}

export async function GET(req: Request) {
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const q = new URL(req.url).searchParams;

  // ── Il pacchetto per chi compra il brand ───────────────────────────────
  //
  // Tutta la libreria — clip, immagini, audio — già divisa per uso: uno
  // script che la ricrea in cartelle sul computer di chi la riceve, oppure il
  // solo indice. Le cartelle si calcolano dalla scheda in
  // `cartelle-libreria.ts`, la stessa funzione che disegna la pagina: un
  // archivio esportato diverso da quello che si vede sarebbe due archivi.
  if (q.get("pacchetto") === "1" || q.get("indice") === "1") {
    const tutte: VoceLibreria[] = [];
    for (let da = 0; da < 20_000; da += 1000) {
      const { data, error } = await supabase.from("studio_assets")
        .select(`${COLONNE}, op, avatar_id`).eq("brand", brand).eq("archiviata", false)
        .order("id", { ascending: true }).range(da, da + 999);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      tutte.push(...((data as unknown as VoceLibreria[]) ?? []));
      if (!data || data.length < 1000) break;
    }
    const usiP = await supabase.from("v_media_usi").select("asset_id, ads").eq("brand", brand);
    const usiMap = new Map<number, number>(
      (((usiP.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]),
    );
    const conUsi = tutte.map((m) => ({ ...m, usi: usiMap.get(m.id) ?? 0 }));
    const data = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    const nome = nomeSicuro(`${brand} libreria ${data}`).replace(/\s+/g, "-");
    if (q.get("indice") === "1") {
      return new Response(`﻿${indiceCsv(conUsi)}`, {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.csv"` },
      });
    }
    return new Response(pacchetto(conUsi, { brand, data }), {
      headers: { "Content-Type": "text/javascript; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.mjs"` },
    });
  }

  let sel = supabase.from("studio_assets").select(COLONNE).eq("brand", brand);
  // Il default è «le clip che posso usare»: la libreria serve a montare, e
  // aprirla su mille immagini di frame intermedi è aprirla su niente.
  sel = sel.eq("kind", q.get("tipo") ?? "video");
  if (q.get("archiviate") !== "1") sel = sel.eq("archiviata", false);
  if (q.get("muta") === "1") sel = sel.eq("parlato", false);
  if (q.get("tag")) sel = sel.contains("tag", [String(q.get("tag"))]);

  const { data, error } = await sel.order("created_at", { ascending: false }).limit(500);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const righe = (data as unknown as Riga[]) ?? [];

  // Dove è già stata usata: dalla view, non da un contatore sulla riga.
  const usi = await supabase.from("v_media_usi").select("asset_id, ads").eq("brand", brand);
  const mappa = new Map<number, number>(
    (((usi.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]),
  );

  const schede = righe.map((r) => scheda(r, mappa.get(r.id) ?? 0));

  // L'archivio esce come foglio, nelle colonne che il CEO usa già: un
  // magazzino che non si può guardare in un foglio è un magazzino che vive
  // solo dentro la nostra pagina, e il primo giorno che serve altrove si
  // ricopia a mano.
  if (q.get("csv") === "1") {
    const corpo = [INTESTAZIONI.map(cella).join(","), ...righe.map((r) => rigaFoglio(r as Riga & { id: number }))].join("\n");
    return new Response(`\uFEFF${corpo}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="libreria-${brand}.csv"`,
      },
    });
  }

  // La ricerca testuale passa dalla stessa funzione pura del piano: due modi
  // di cercare nella stessa libreria darebbero due risposte diverse alla
  // stessa domanda, e quella sbagliata sarebbe sempre l'altra.
  const testo = (q.get("q") ?? "").trim();
  const trovate = testo
    ? cerca(schede as Media[], { testo, voceFuoriCampo: false, pubblica: false }).map((c) => ({
        ...(c.media as ReturnType<typeof scheda>), punteggio: Math.round(c.punteggio * 100),
      }))
    : schede;

  return NextResponse.json({
    ok: true,
    media: trovate,
    totale: schede.length,
    // Il conto che serve prima di pianificare una VSL: quante clip sono
    // davvero utilizzabili sotto una voce narrante.
    mute: schede.filter((s) => s.parlato === false).length,
    da_schedare: schede.filter((s) => s.manca.length > 0).length,
  });
}

export async function POST(req: Request) {
  let body: {
    azione?: "aggiorna" | "misura" | "registra_video" | "archivia" | "tag_dedotti" | "scheda_auto" | "classifica" | "tipologie_dalle_scene";
    /** classifica: i fotogrammi estratti nel browser, JPEG in base64 */
    fotogrammi?: string[];
    /** registra_video: il titolo è il nome del file, non una scelta */
    titolo_da_file?: boolean;
    max?: number;
    id?: number; ids?: number[];
    titolo?: string; tag?: string[]; note?: string;
    parlato?: boolean | null; diritti?: string; archiviata?: boolean;
    durata_s?: number; larghezza?: number; altezza?: number;
    path?: string; url?: string;
    // La scheda del montatore
    tipologia?: string; girata_il?: string; luogo?: string; soggetto?: string;
    angolo?: string; copione?: string; qualita?: string; stato?: string;
    /** Trascrivere il parlato: su un talking head è cosa dice, non un extra. */
    trascrivi?: boolean;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();
  const brand = await brandAttivo();

  // ── Un video girato da te entra in libreria ────────────────────────────
  //
  // Stessa tabella delle generate, `source = 'upload'`. Le misure e la durata
  // le manda il browser: le ha lette dal tag <video> prima di spedire il
  // file, che è l'unico posto dove si possono leggere davvero — il server non
  // esegue ffprobe e inventarle sarebbe peggio che non averle.
  if (body.azione === "registra_video") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "url mancante" }, { status: 400 });
    const riga = {
      brand, project_id: null, scene_id: null, kind: "video", url,
      source: "upload", prompt: null,
      titolo: (body.titolo ?? "").trim() || null,
      durata_s: body.durata_s ?? null,
      larghezza: body.larghezza ?? null,
      altezza: body.altezza ?? null,
      // Di un girato vero NON si indovina se qualcuno parla — ma se la
      // tipologia lo dice, chiederlo è chiedere una cosa che si sa già: un
      // talking head parla, un b-roll no. Dove la tipologia non decide resta
      // null, e la card continua a chiederlo perché lì il dubbio è reale.
      parlato: typeof body.parlato === "boolean" ? body.parlato : parlaDaTipologia(body.tipologia),
      tag: body.tag ?? [],
      note: (body.note ?? "").trim() || null,
      tipologia: body.tipologia ?? null,
      girata_il: body.girata_il || null,
      luogo: (body.luogo ?? "").trim() || null,
      soggetto: (body.soggetto ?? "").trim() || null,
      angolo: (body.angolo ?? "").trim() || null,
      copione: (body.copione ?? "").trim() || null,
      qualita: body.qualita ?? "grezza",
      stato: body.stato ?? "da_usare",
      meta: {
        origine: "caricato dal computer", durata_fonte: body.durata_s != null ? "misurata" : null,
        // «IMG_4412» non è un titolo che qualcuno ha scelto: la
        // classificazione lo può sostituire, un titolo scritto a mano no.
        titolo_da_file: body.titolo_da_file === true,
      },
    };
    const { data, error } = await supabase.from("studio_assets").insert(riga).select(COLONNE).single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const nuova = data as unknown as Riga & { id: number };

    // ── Cosa dice, trascritto dal file ─────────────────────────────────────
    //
    // Su un parlato il copione è il campo che lo ritrova: si cerca per la
    // frase che pronuncia, non per il nome del file. E NON si scrive a
    // memoria — una battuta ricordata è un'altra battuta, e un archivio che
    // cita male non si può montare. Lo dice Scribe, dal file.
    //
    // Se la trascrizione non riesce la clip resta: è già in libreria, e il
    // motivo vero torna indietro invece di far sembrare muto un parlato.
    let avviso: string | null = null;
    if (body.trascrivi) {
      const tr = await trascrivi(url);
      if (tr.ok && (tr.testo ?? "").trim()) {
        const up = await supabase.from("studio_assets")
          .update({ copione: tr.testo!.trim(), parlato: true })
          .eq("id", nuova.id).eq("brand", brand).select(COLONNE).single();
        if (!up.error) return NextResponse.json({ ok: true, media: scheda(up.data as unknown as Riga, 0), trascritta: true });
        avviso = `Trascritta, ma non salvata: ${up.error.message}`;
      } else {
        avviso = `Non trascritta: ${tr.error ?? "Scribe non ha risposto"}. Il copione si incolla a mano nella scheda.`;
      }
    }
    return NextResponse.json({ ok: true, media: scheda(nuova, 0), avviso });
  }

  // ── Le misure vere, lette dal browser ──────────────────────────────────
  //
  // La durata dedotta dalla scena è quella CHIESTA al motore, non quella
  // uscita: i motori che accettano solo certe durate (Wan: 5/10/15) l'hanno
  // arrotondata, e un montaggio costruito sul numero chiesto lascia un buco
  // o un silenzio. Questa azione scrive la misura vera e dichiara che è tale.
  if (body.azione === "misura") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (body.durata_s != null) patch.durata_s = Math.round(Number(body.durata_s) * 100) / 100;
    if (body.larghezza != null) patch.larghezza = Math.round(Number(body.larghezza));
    if (body.altezza != null) patch.altezza = Math.round(Number(body.altezza));
    if (Object.keys(patch).length === 0) return NextResponse.json({ ok: false, error: "niente da misurare" }, { status: 400 });

    const pre = await supabase.from("studio_assets").select("meta").eq("id", body.id).eq("brand", brand).maybeSingle();
    patch.meta = { ...(((pre.data as { meta: Record<string, unknown> } | null)?.meta) ?? {}), durata_fonte: "misurata" };

    const { data, error } = await supabase.from("studio_assets")
      .update(patch).eq("id", body.id).eq("brand", brand).select(COLONNE).single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, media: scheda(data as unknown as Riga, 0) });
  }

  if (body.azione === "aggiorna") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (body.titolo !== undefined) patch.titolo = String(body.titolo).trim() || null;
    if (body.note !== undefined) patch.note = String(body.note).trim() || null;
    if (body.tag !== undefined) {
      patch.tag = [...new Set((body.tag ?? []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
    }
    if (body.parlato !== undefined) patch.parlato = body.parlato === null ? null : !!body.parlato;
    if (body.diritti !== undefined) {
      if (!["pubblicabile", "solo_studio"].includes(String(body.diritti))) {
        return NextResponse.json({ ok: false, error: "diritti: pubblicabile oppure solo_studio" }, { status: 400 });
      }
      patch.diritti = body.diritti;
    }
    if (body.archiviata !== undefined) patch.archiviata = !!body.archiviata;
    // La scheda del montatore: testo libero dove il valore è del brand
    // (luogo, chi appare, angolo), vocabolario dove serve confrontare.
    for (const campo of ["tipologia", "luogo", "soggetto", "angolo", "copione"] as const) {
      if (body[campo] !== undefined) patch[campo] = String(body[campo]).trim() || null;
    }
    if (body.girata_il !== undefined) patch.girata_il = body.girata_il || null;
    if (body.qualita !== undefined) {
      if (!["grezza", "montata", "pronta"].includes(String(body.qualita))) {
        return NextResponse.json({ ok: false, error: "qualità: grezza, montata o pronta" }, { status: 400 });
      }
      patch.qualita = body.qualita;
    }
    if (body.stato !== undefined) {
      if (!["da_usare", "in_uso", "usata", "scartata"].includes(String(body.stato))) {
        return NextResponse.json({ ok: false, error: "stato: da_usare, in_uso, usata o scartata" }, { status: 400 });
      }
      patch.stato = body.stato;
    }
    if (Object.keys(patch).length === 0) return NextResponse.json({ ok: false, error: "niente da aggiornare" }, { status: 400 });

    const { data, error } = await supabase.from("studio_assets")
      .update(patch).eq("id", body.id).eq("brand", brand).select(COLONNE).single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // La scrittura si rilegge e torna indietro: la card mostra quello che c'è
    // nel database, non quello che il browser credeva di aver scritto.
    return NextResponse.json({ ok: true, media: scheda(data as unknown as Riga, 0) });
  }

  // I tag che si deducono dai dati, su tutta la libreria o su una riga sola.
  // Non toccano i tag scritti a mano: si UNISCONO, perché una deduzione non
  // ha l'autorità di cancellare quello che una persona ha scritto.
  if (body.azione === "tag_dedotti") {
    const sel = supabase.from("studio_assets")
      .select("id, tag, parlato, style, source, larghezza, altezza, scene_id")
      .eq("brand", brand).eq("kind", "video");
    const { data, error } = body.id ? await sel.eq("id", body.id) : await sel.limit(500);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    const righe = (data as (Media & { scene_id: number | null })[]) ?? [];
    const idScene = righe.map((r) => r.scene_id).filter(Boolean) as number[];
    const sc = idScene.length
      ? await supabase.from("studio_scenes").select("id, shot, beat").eq("brand", brand).in("id", idScene)
      : { data: [] };
    const mappa = new Map<number, { shot: string | null; beat: string | null }>(
      (((sc.data as { id: number; shot: string | null; beat: string | null }[]) ?? [])).map((s) => [s.id, s]),
    );

    let scritte = 0;
    for (const r of righe) {
      const s = r.scene_id ? mappa.get(r.scene_id) : undefined;
      const dedotti = tagDedotti({ ...r, shot: s?.shot ?? null, beat: s?.beat ?? null });
      const uniti = [...new Set([...(r.tag ?? []), ...dedotti])];
      if (uniti.length === (r.tag ?? []).length) continue;
      const up = await supabase.from("studio_assets").update({ tag: uniti }).eq("id", r.id).eq("brand", brand);
      if (!up.error) scritte++;
    }
    return NextResponse.json({ ok: true, scritte, lette: righe.length });
  }

  // Il titolo italiano: il passo senza cui la libreria non è pescabile.
  //
  // Misurato sulle righe vere del brand: una VSL italiana cercata contro clip
  // schedate solo dal loro prompt inglese riusa ZERO clip; le stesse, con un
  // titolo in italiano, le riusa tutte. Costa millesimi ed è testo, e si paga
  // una volta per clip.
  // ── Una clip caricata si classifica da sola ─────────────────────────────
  //
  // I fotogrammi li guarda un modello (titolo, tag, tipo, chi, dove), se
  // qualcuno parla lo dice la trascrizione del file. Solo i buchi: quello
  // che una persona ha scritto resta. Regole in `classifica-clip.ts`.
  if (body.azione === "classifica") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const r = await classificaClip(Number(body.id), body.fotogrammi ?? []);
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: r.status });
    const { data } = await supabase.from("studio_assets").select(COLONNE).eq("id", body.id).eq("brand", brand).single();
    return NextResponse.json({ ok: true, scritti: r.scritti, trascritta: r.trascritta, avviso: r.avviso, media: data ? scheda(data as unknown as Riga, 0) : null });
  }

  // Le clip GENERATE si classificano dalla scena che le ha prodotte: la scena
  // dichiara già se è un inserto, se ha un volto, se parla. Solo i buchi —
  // una tipologia scritta a mano non si tocca (condizione anche nell'update).
  if (body.azione === "tipologie_dalle_scene") {
    const { data, error } = await supabase.from("studio_assets")
      .select("id, scene_id, parlato, soggetto")
      .eq("brand", brand).eq("kind", "video").eq("archiviata", false)
      .is("tipologia", null).not("scene_id", "is", null)
      .limit(1000);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const righe = (data as { id: number; scene_id: number; parlato: boolean | null; soggetto: string | null }[]) ?? [];
    if (righe.length === 0) return NextResponse.json({ ok: true, scritte: 0, lette: 0, restano: 0 });

    const idScene = [...new Set(righe.map((r) => r.scene_id))];
    const scene = new Map<number, ScenaDiClip>();
    for (let i = 0; i < idScene.length; i += 200) {
      const sc = await supabase.from("studio_scenes")
        .select("id, parent_scene_id, audio_mode, avatar_id, speech, shot")
        .eq("brand", brand).in("id", idScene.slice(i, i + 200));
      if (sc.error) return NextResponse.json({ ok: false, error: sc.error.message }, { status: 500 });
      for (const s of (sc.data as (ScenaDiClip & { id: number })[]) ?? []) scene.set(s.id, s);
    }
    const idAvatar = [...new Set([...scene.values()].map((s) => s.avatar_id).filter((x): x is number => x != null))];
    const av = idAvatar.length
      ? await supabase.from("studio_avatars").select("id, name").eq("brand", brand).in("id", idAvatar)
      : { data: [] };
    const nomi = new Map<number, string>(((av.data as { id: number; name: string | null }[]) ?? []).map((a) => [a.id, a.name ?? ""]));

    let scritte = 0;
    for (const r of righe) {
      const s = scene.get(r.scene_id);
      const d = tipologiaDaScena(s);
      if (!d) continue;
      const patch: Record<string, unknown> = { tipologia: d.tipologia };
      if (r.parlato == null && d.parlato != null) patch.parlato = d.parlato;
      // Chi appare lo dice l'avatar della scena: è il primo filtro dei talking head.
      const nome = s?.avatar_id != null ? nomi.get(s.avatar_id)?.trim() : "";
      if (!r.soggetto?.trim() && nome && d.tipologia !== "broll") patch.soggetto = nome;
      const up = await supabase.from("studio_assets").update(patch)
        .eq("id", r.id).eq("brand", brand).is("tipologia", null).select("id");
      if (!up.error && (up.data?.length ?? 0) > 0) scritte++;
    }
    return NextResponse.json({ ok: true, scritte, lette: righe.length, restano: righe.length - scritte });
  }

  if (body.azione === "scheda_auto") {
    const r = await schedaClip({ ids: body.ids, max: body.max });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ scritte: r.scritte, lette: r.lette, ok: true });
  }

  return NextResponse.json({ ok: false, error: "azione sconosciuta" }, { status: 400 });
}
