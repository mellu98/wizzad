import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { avviaImmagine, avviaVideo } from "@/lib/studio/jobs";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { descriviPersonaggio, etichettaRiferimenti, TRE_LIVELLI } from "@/lib/studio/formati";
import { promptImmagine, testoMani, type Mani } from "@/lib/studio/prompting";
import { promptEmozione } from "@/lib/studio/emozioni";
import { sintetizzaVoce } from "@/lib/studio/elevenlabs";
import { brandAttivo } from "@/lib/brand";
import { lingua } from "@/lib/lingue";
import { linguaProgetto } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// La libreria dello Studio: riordino manuale, cestino, e i verbi che
// trasformano un'immagine ferma in materiale utilizzabile —
//
//   pulisci → toglie i sottotitoli, il personaggio, o isola il soggetto su verde
//   rifai   → stessa composizione, altro avatar, altro stile (immagine → immagine)
//   anima   → l'immagine diventa clip (immagine → video)
//
// Un frame preso da un'ad del competitor passa di qui e diventa nostro.
//
// Ogni risultato conserva `parent_id` e `op`: da quale immagine nasce e con
// quale operazione. È così che si torna indietro invece di ritrovarsi venti
// file sciolti in libreria — e `chosen_id` dice quale versione vale.

// Le pulizie. Sono modifiche chirurgiche: il modello riceve SOLO
// l'immagine di partenza (nessun riferimento avatar, altrimenti cambia la
// persona) e l'istruzione di non toccare nient'altro.
const PULIZIE: Record<string, { op: string; label: string; prompt: string }> = {
  // Il caso classico delle ads UGC-anatomiche: il presentatore in greenscreen
  // incollato in un angolo SOPRA la scena. Va via lui e vanno via le scritte,
  // ma il soggetto principale resta esattamente com'è.
  angolo: {
    op: "no_overlay",
    label: "senza figura nell'angolo",
    prompt: "This image contains a small overlaid presenter figure — a picture-in-picture person, typically chroma-keyed, pasted over a corner of the frame ON TOP of the main scene. Remove ONLY that overlaid corner figure and faithfully reconstruct the scene that was behind it. Also remove every burned-in text element: subtitles, captions, emojis, watermarks, stickers and on-screen graphics. The MAIN subject of the scene is NOT the overlay and must stay exactly as it is: same face, same pose, same composition, same colors, same lighting, same grain. Do not restyle, do not upscale, do not crop.",
  },
  sottotitoli: {
    op: "no_subs",
    label: "senza sottotitoli",
    prompt: "Remove every burned-in text element from this image: subtitles, captions, watermarks, logos, on-screen graphics, arrows and stickers. Faithfully reconstruct whatever was behind them. Everything else must stay identical: same subject, same face, same pose, same composition, same colors, same lighting, same grain. Do not restyle, do not upscale, do not crop.",
  },
  personaggio: {
    op: "no_person",
    label: "senza personaggio",
    prompt: "Remove the person completely from this image and reconstruct the environment behind them, so the scene looks natural and empty — as if nobody had ever been there. Keep the exact same camera angle, framing, perspective, lighting and colors. Also remove every burned-in text, caption and watermark. The result is a clean background plate.",
  },
  greenscreen: {
    op: "greenscreen",
    label: "su greenscreen",
    prompt: "Keep only the person, exactly as they are: same face, same pose, same expression, same clothes, same lighting on the body. Replace the entire background with a uniform flat chroma-key green (#00B140), edge to edge. Clean, precise edges around hair, hands and body. No shadows on the green, no text anywhere, no other objects.",
  },
};

/** Da URL pubblico di Supabase Storage al path dentro il bucket, se è nostro. */
function pathNelBucket(url: string): string | null {
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/studio\/(.+?)(?:\?|$)/);
  return m ? decodeURIComponent(m[1]) : null;
}

type Asset = {
  id: number; url: string; kind: string; project_id: number | null;
  avatar_id: number | null; prompt: string | null; style: string | null; parent_id: number | null;
};

// La galleria da cui pescare il visual di una scena: immagini E clip, quelle
// del progetto prima (sono il suo mondo visivo), poi il resto del brand. Le
// immagini diventano lo start frame; una clip già fatta si può mettere
// direttamente come video della scena.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const pid = Number(url.searchParams.get("progetto_id")) || null;
  const supabase = getServerSupabase();
  const brand = await brandAttivo();

  // ── La scheda di una generazione: input e impostazioni usate ─────────────
  // L'asset porta il collegamento al job in meta.job_id: lì stanno prompt
  // intero, modello, provider, costo stimato e reale, durata e date. Un
  // risultato senza la sua scheda non si può giudicare né rifare uguale.
  const schedaId = Number(url.searchParams.get("scheda")) || null;
  if (schedaId) {
    const sel = await supabase.from("studio_assets")
      .select("id, url, kind, project_id, avatar_id, prompt, style, op, source, meta, created_at")
      .eq("id", schedaId).eq("brand", brand).maybeSingle();
    const a = sel.data as (Asset & { op: string | null; source: string; meta: { job_id?: number; voice_id?: string } | null; created_at: string; kind: string }) | null;
    if (!a) return NextResponse.json({ ok: false, error: "Asset inesistente" }, { status: 404 });

    let job: Record<string, unknown> | null = null;
    const jobId = a.meta?.job_id;
    if (jobId) {
      const js = await supabase.from("studio_jobs")
        .select("id, provider, model, kind, status, error, input, cost_estimate, cost_actual, created_at, finished_at")
        .eq("id", jobId).eq("brand", brand).maybeSingle();
      job = (js.data as Record<string, unknown> | null) ?? null;
    }
    // Da dove si è partiti: il genitore in libreria (rifai/pulisci/anima
    // lavorano su un asset) — l'immagine di partenza del job sta già in
    // input (immagine_iniziale / image_url / video_url).
    let parentUrl: string | null = null;
    if (a.parent_id) {
      const ps = await supabase.from("studio_assets").select("url").eq("id", a.parent_id).eq("brand", brand).maybeSingle();
      parentUrl = (ps.data as { url: string } | null)?.url ?? null;
    }
    return NextResponse.json({ ok: true, asset: a, job, parent_url: parentUrl });
  }

  const { data } = await supabase.from("studio_assets")
    .select("id, url, kind, project_id, prompt, style, op, created_at")
    .eq("brand", brand).in("kind", ["image", "frame", "video"])
    .order("id", { ascending: false }).limit(300);
  const tutti = (data as { id: number; url: string; kind: string; project_id: number | null; prompt: string | null; style: string | null; op: string | null; created_at: string }[]) ?? [];

  return NextResponse.json({
    ok: true,
    progetto: pid ? tutti.filter((a) => a.project_id === pid) : [],
    altri: pid ? tutti.filter((a) => a.project_id !== pid) : tutti,
  });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "riordina" | "elimina" | "anima" | "rifai" | "pulisci" | "scegli";
    id?: number; ids?: number[]; url?: string; scelto_id?: number | null; modo?: string; istruzione?: string;
    progetto_id?: number; avatar_id?: number | null;
    prompt?: string; speech?: string; stile?: string; formato?: string; durata?: number;
    mani?: string; emozione?: string; voice_id?: string; lingua?: string;
    /** immagini da allegare oltre al frame di partenza: il pack, un logo */
    riferimenti?: string[];
    /** clip muta: nessuno parla, la bocca resta chiusa */
    muta?: boolean;
    /** false = la scena si rifà SENZA il prodotto: non tutte le scene lo mostrano */
    prodotto?: boolean;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // ── Ordine manuale (il drag dei frame) ────────────────────────────────────
  // L'ordine arriva come lista di id: la posizione nella lista È l'indice.
  if (body.azione === "riordina") {
    const ids = (body.ids ?? []).map(Number).filter(Boolean);
    if (ids.length === 0) return NextResponse.json({ ok: false, error: "Nessun id da riordinare" }, { status: 400 });
    for (let i = 0; i < ids.length; i++) {
      const { error } = await supabase.from("studio_assets").update({ idx: i + 1 }).eq("id", ids[i]).eq("brand", (await brandAttivo()));
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    // Rilettura: l'ordine dichiarato dev'essere l'ordine scritto.
    const { data } = await supabase.from("studio_assets").select("id").eq("brand", BRAND).in("id", ids).order("idx");
    return NextResponse.json({ ok: true, ordine: ((data as { id: number }[]) ?? []).map((r) => r.id) });
  }

  // ── La versione che vale ──────────────────────────────────────────────────
  // Il frame resta com'è: cambia solo quale dei suoi figli si mostra. Passare
  // scelto_id nullo torna all'originale — è il "torna indietro".
  if (body.azione === "scegli") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const scelto = body.scelto_id ? Number(body.scelto_id) : null;
    if (scelto) {
      const f = await supabase.from("studio_assets").select("id, parent_id").eq("id", scelto).eq("brand", (await brandAttivo())).maybeSingle();
      const figlio = f.data as { id: number; parent_id: number | null } | null;
      if (!figlio) return NextResponse.json({ ok: false, error: "Versione inesistente" }, { status: 404 });
      if (figlio.parent_id !== body.id) {
        return NextResponse.json({ ok: false, error: "Quella versione non nasce da questo frame" }, { status: 400 });
      }
    }
    const { error } = await supabase.from("studio_assets").update({ chosen_id: scelto }).eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const back = await supabase.from("studio_assets").select("chosen_id").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    return NextResponse.json({ ok: true, chosen_id: (back.data as { chosen_id: number | null } | null)?.chosen_id ?? null });
  }

  // ── Cestino ───────────────────────────────────────────────────────────────
  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const sel = await supabase.from("studio_assets").select("id, url, project_id").eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    const a = sel.data as { id: number; url: string; project_id: number | null } | null;
    if (!a) return NextResponse.json({ ok: false, error: "Asset inesistente" }, { status: 404 });

    // Se una scena usa questo file, va sganciata prima: un riferimento morto
    // fa fallire la generazione della clip con un errore incomprensibile.
    //
    // Sganciata SOLO nel suo progetto. Da quando esistono le varianti lo stesso
    // URL vive in due progetti — la variante riusa il materiale già pagato — e
    // uno sgancio su tutto il brand svuoterebbe le scene dell'ad originale
    // eliminando un'immagine dalla variante.
    for (const campo of ["start_image_url", "end_image_url", "video_url"] as const) {
      let q = supabase.from("studio_scenes").update({ [campo]: null })
        .eq("brand", (await brandAttivo())).eq(campo, a.url);
      q = a.project_id ? q.eq("project_id", a.project_id) : q;
      await q;
    }

    const { error } = await supabase.from("studio_assets").delete().eq("id", a.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

    // Il file dello storage si cancella solo se è nostro E se nessun altro lo
    // usa: gli URL dei provider scadono da soli e non ci appartengono, e un
    // file ancora referenziato da un'altra riga o da una scena di un altro
    // progetto va lasciato dov'è. Cancellarlo lascerebbe la variante con dei
    // buchi neri al posto delle clip, scoperti in montaggio.
    const path = pathNelBucket(a.url);
    let altri = 0;
    if (path) {
      // Tre conteggi separati e non un `.or()`: un URL contiene virgole e
      // parentesi, e il parser dei filtri le leggerebbe come sintassi.
      const b = await brandAttivo();
      const [righe, frame, clip] = await Promise.all([
        supabase.from("studio_assets").select("id", { count: "exact", head: true }).eq("brand", b).eq("url", a.url),
        supabase.from("studio_scenes").select("id", { count: "exact", head: true }).eq("brand", b).eq("start_image_url", a.url),
        supabase.from("studio_scenes").select("id", { count: "exact", head: true }).eq("brand", b).eq("video_url", a.url),
      ]);
      altri = (righe.count ?? 0) + (frame.count ?? 0) + (clip.count ?? 0);
      if (altri === 0) await supabase.storage.from("studio").remove([path]);
    }
    return NextResponse.json({ ok: true, file_rimosso: !!path && altri === 0, ancora_in_uso: altri });
  }

  // Le due azioni generative partono da un'immagine: id in libreria oppure URL.
  let sorgente: Asset | null = null;
  let urlSorgente = (body.url ?? "").trim();
  if (body.id) {
    const sel = await supabase.from("studio_assets")
      .select("id, url, kind, project_id, avatar_id, prompt, style, parent_id")
      .eq("id", body.id).eq("brand", (await brandAttivo())).maybeSingle();
    sorgente = sel.data as Asset | null;
    if (!sorgente) return NextResponse.json({ ok: false, error: "Asset inesistente" }, { status: 404 });
    urlSorgente = sorgente.url;
  }
  if (!urlSorgente) return NextResponse.json({ ok: false, error: "Serve un'immagine di partenza (id o url)" }, { status: 400 });

  const progettoId = Number(body.progetto_id) || sorgente?.project_id || null;
  const LING = await linguaProgetto(progettoId, BRAND);

  // La parentela è volutamente piatta: se pulisci un frame e poi animi la
  // versione pulita, la clip resta figlia del FRAME, non della versione. Serve
  // a questo — aprire un frame e vedere tutto ciò che ne è uscito in una lista
  // sola, invece di scavare in un albero.
  const radice = sorgente ? (sorgente.parent_id ?? sorgente.id) : null;

  // Avatar: quello chiesto esplicitamente, altrimenti quello del progetto.
  let avatarId: number | null = body.avatar_id === undefined ? (sorgente?.avatar_id ?? null) : (Number(body.avatar_id) || null);
  let avatarRefs: string[] = [];
  let formato = ["9:16", "1:1", "16:9"].includes(body.formato ?? "") ? body.formato! : "9:16";
  let stileId = body.stile ?? sorgente?.style ?? null;

  if (progettoId) {
    const pr = await supabase.from("studio_projects").select("aspect_ratio, avatar_id, style").eq("id", progettoId).eq("brand", (await brandAttivo())).maybeSingle();
    const p = pr.data as { aspect_ratio: string; avatar_id: number | null; style: string | null } | null;
    if (p) {
      if (!body.formato) formato = p.aspect_ratio || formato;
      if (body.avatar_id === undefined && avatarId == null) avatarId = p.avatar_id;
      if (!stileId) stileId = p.style;
    }
  }
  let chiE = "";
  if (avatarId) {
    const av = await supabase.from("studio_avatars").select("reference_urls, name, description, vestiario").eq("id", avatarId).eq("brand", (await brandAttivo())).maybeSingle();
    const a = av.data as { reference_urls: string[]; name: string; description: string | null ; vestiario?: string | null } | null;
    avatarRefs = a?.reference_urls ?? [];
    if (avatarRefs.length) chiE = descriviPersonaggio(a?.name ?? "the character", a?.description ?? null, "foto", a?.vestiario ?? null);
  }
  const stile = await stileEffettivo(stileId, BRAND);

  // ── Pulisci: sottotitoli via, personaggio via, oppure soggetto su verde ──
  if (body.azione === "pulisci") {
    // «libero»: l'istruzione la scrivi tu. Resta una modifica chirurgica —
    // stessi paletti delle pulizie fisse, perché il punto è cambiare UNA cosa
    // senza che il modello ne rifaccia altre due per conto suo.
    const libero = String(body.modo ?? "") === "libero";
    const istruzione = String(body.istruzione ?? "").trim();
    if (libero && !istruzione) {
      return NextResponse.json({ ok: false, error: "Scrivi cosa vuoi cambiare." }, { status: 400 });
    }
    const p = libero
      ? {
          op: "ritocco",
          label: istruzione.slice(0, 60),
          prompt:
            `Apply this change to the image: ${istruzione.slice(0, 600)}. ` +
            "Change ONLY what is described. Everything else must stay identical: " +
            "same subject, same face, same pose, same composition, same colors, " +
            "same lighting, same grain, same framing. Do not restyle, do not " +
            "upscale, do not crop, do not add text or watermarks.",
        }
      : PULIZIE[String(body.modo ?? "")];
    if (!p) return NextResponse.json({ ok: false, error: `modo non valido (${Object.keys(PULIZIE).join(" | ")} | libero)` }, { status: 400 });
    const r = await avviaImmagine({
      prompt: p.prompt, aspectRatio: formato,
      riferimenti: [urlSorgente],
      // Una pulizia non entra nella libreria dell'avatar: togliere il
      // personaggio o i sottotitoli non è una scena «fatta con lui».
      projectId: progettoId, avatarId: null,
      ancora: false, stile: null,
      parentId: radice, op: p.op,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, versione: p.label });
  }

  // ── Rifai: stessa inquadratura, la nostra persona, il nostro stile ────────
  if (body.azione === "rifai") {
    if (avatarId && avatarRefs.length === 0) {
      return NextResponse.json({ ok: false, error: "L'avatar scelto non ha foto di riferimento: senza, il volto cambia a ogni generazione." }, { status: 400 });
    }
    const idea = (body.prompt ?? "").trim();
    // Il prodotto è una scelta di scena, non un automatismo: l'hook lo mostra,
    // la scena di sonno no. Spento, va detto in negativo — il modello un
    // prodotto ce lo mette comunque, spesso uno che non è il nostro.
    const conProdotto = body.prodotto !== false;
    // Il prodotto vero dalla Bibbia: «rifai» sostituisce il prodotto della
    // reference col nostro, e senza la foto reale il nostro è inventato.
    // A prodotto spento le foto NON si allegano: un riferimento allegato
    // finisce nell'immagine anche se il testo dice di no.
    const refProdotto = conProdotto ? await fotoProdotto(1) : [];
    // Brand-neutro: il prodotto lo dice la FOTO allegata dalla Bibbia, non un
    // nome cablato — questo codice lavora per ogni tenant. Senza foto, la
    // frase non promette un allegato che non c'è.
    const nostroProdotto = refProdotto.length
      ? "OUR product — the one shown in the attached product reference photo"
      : "OUR product";
    const fraseProdotto = conProdotto
      ? (idea ? `If a product appears, replace it with ${nostroProdotto}.` : `Replace the product with ${nostroProdotto}.`)
      : "Do NOT include any product in this scene: no product, no box, no packaging — nothing in the mouth or in the hands. If the reference shot contains a product, omit it and reconstruct the scene naturally without it.";
    // Lo stile NON si ripete qui: promptImmagine lo mette già in testa, e
    // duplicato pesa il doppio confondendo la gerarchia del prompt.
    const prompt = idea
      ? `${idea}\n\nKeep the composition, framing and lighting of the reference image.${avatarRefs.length ? " The person must be the character from the other reference images: same face, same age, same build." : ""} ${fraseProdotto}\nRemove every burned-in text, caption and subtitle.`
      : `Faithfully recreate this exact shot: same composition, same layout, same lighting.${avatarRefs.length ? " Replace the person with the character from the other reference images: same face, same age, same build." : ""} ${fraseProdotto} Remove every burned-in text, caption and subtitle.`;

    // Le etichette: image 1 è la composizione da tenere, poi il volto, poi il
    // prodotto. Senza dirlo, il modello le fonde e il risultato è un ibrido.
    const etichette = etichettaRiferimenti([
      { url: urlSorgente, cosa: "the shot to recreate (keep its composition, framing and lighting)" },
      ...avatarRefs.map(() => ({ url: "", cosa: "a reference photo of the character" })),
      ...refProdotto.map(() => ({ url: "", cosa: "a reference photo of the REAL product — the product in the recreated shot must match it exactly" })),
    ]);
    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine, scena: prompt, camera: stile.camera,
        riferimenti: etichette, personaggio: chiE || null, fisicita: stile.fisicita,
        testoDiegetico: !!stile.testoInScena,
      }),
      aspectRatio: formato,
      riferimenti: [urlSorgente, ...avatarRefs, ...refProdotto].slice(0, 6),
      // La libreria dell'avatar raccoglie tutto ciò che è stato fatto CON lui,
      // dentro o fuori da un progetto. Prima veniva azzerata appena c'era un
      // progetto — cioè sempre — e la directory dell'avatar restava vuota.
      projectId: progettoId, avatarId: avatarRefs.length ? avatarId : null,
      ancora: false, stile: stile.id,
      parentId: radice, op: "rifai",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  // ── Anima: l'immagine diventa una clip ───────────────────────────────────
  if (body.azione === "anima") {
    const idea = (body.prompt ?? "").trim();
    // Muta è una scelta, non l'assenza di una battuta: senza dirlo il modello
    // ci mette comunque una bocca che si muove, e in montaggio la clip non si
    // può usare sotto una voce fuori campo.
    const muta = body.muta === true;
    const speech = muta ? "" : (body.speech ?? "").trim();
    // Le immagini che il modello non può inventare: il pack, un logo, la foto
    // vera del prodotto. Allegarle è l'unico modo di averle uguali — descrverle
    // nel prompt produce un oggetto somigliante che non è il tuo.
    const riferimenti = (Array.isArray(body.riferimenti) ? body.riferimenti : [])
      .map(String).map((u) => u.trim()).filter((u) => u.startsWith("http")).slice(0, 4);
    // La lingua di destinazione: quella scelta nel popup vince su quella del
    // progetto — un'ad per il mercato tedesco non deve parlare la lingua di
    // casa. `lingua()` valida: un id ignoto ricade sul default, mai su vuoto.
    const linguaScelta = (body.lingua ?? "").trim() || LING;
    // Regia in inglese (i modelli la seguono meglio), battuta nella lingua del
    // progetto: è quella che il pubblico sente, e il lip-sync si aggancia alle
    // parole esatte — dirgli la lingua sbagliata produce una bocca che non
    // combacia.
    const prompt = [
      idea || "Bring this still image to life with natural, subtle motion. Keep the subject's identity, framing, lighting and background exactly as in the image.",
      etichettaRiferimenti([
        { url: urlSorgente, cosa: "the start frame of this clip" },
        ...riferimenti.map((u) => ({ url: u, cosa: "an attached reference: this exact object must appear as it is, same shape, same label, same colours" })),
      ]),
      chiE || "",
      // Le stesse leve della card scena: mani dichiarate ed emozione come
      // espressione + corpo. Dal popup «Anima» arrivano da qui.
      //
      // Le mani entrano solo dove c'è qualcuno in campo, e senza «mentre parla
      // alla camera» se la clip è muta: stessa regola di `promptVideo`, perché
      // qui si anima anche una foto di prodotto, dove una mano è inventata.
      chiE ? testoMani(body.mani as Mani | undefined, muta) : "",
      promptEmozione(body.emozione) ?? "",
      TRE_LIVELLI,
      speech ? `The person in the scene speaks ${lingua(linguaScelta).nativo.toUpperCase()} and says, in a natural conversational tone: "${speech}". Accurate lip-sync. No burned-in subtitles or captions.` : "",
      muta ? "Silent clip: nobody speaks, the mouth stays closed and still — the voice-over is laid over in the edit." : "",
      stile.video,
    ].filter(Boolean).join("\n\n");

    const durata = Math.min(Math.max(Number(body.durata) || 8, 2), 30);
    const r = await avviaVideo({
      prompt, immagineIniziale: urlSorgente, aspectRatio: formato, durata,
      riferimenti,
      // Una clip muta non parla nemmeno se ha una battuta: quella battuta è
      // la voce fuori campo, e il secondo di respiro che serve a un TTS qui
      // sarebbe un secondo di invenzione in più.
      parla: !muta && !!speech,
      // Muta o senza battuta: l'audio nativo non serve e non si paga.
      audioNativo: !!speech && !muta,
      projectId: progettoId, avatarId,
      stile: stile.id, parentId: radice, op: "anima",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });

    // La voce scelta nel popup: traccia ElevenLabs generata insieme alla clip
    // e registrata in libreria accanto (stesso parent), pronta per il
    // montaggio. Se fallisce non blocca la clip — l'errore reale va in
    // risposta, mai inghiottito.
    let voceUrl: string | null = null;
    let voceErrore: string | null = null;
    const voiceId = String(body.voice_id ?? "").trim();
    if (voiceId && speech) {
      const sv = await sintetizzaVoce({ testo: speech, voiceId, lingua: linguaScelta });
      if (sv.ok) {
        const ins = await supabase.from("studio_assets").insert({
          brand: BRAND, project_id: progettoId, avatar_id: avatarId,
          kind: "audio", url: sv.url, source: "generated", prompt: speech,
          parent_id: radice, meta: { voice_id: sv.voiceId, op: "anima-voce" },
        }).select("id").maybeSingle();
        // La voce ElevenLabs è già stata pagata: `voce_url` torna solo se la
        // riga in libreria esiste davvero, altrimenti si dichiara il motivo
        // invece di far credere che la traccia sia salvata.
        if (ins.error || !ins.data) {
          voceErrore = `Voce generata (${sv.url}, già pagata) ma non salvata in libreria: ${ins.error?.message ?? "riga non confermata"}`;
        } else {
          voceUrl = sv.url;
        }
      } else {
        voceErrore = sv.error;
      }
    }

    return NextResponse.json({
      ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, durata,
      voce_url: voceUrl, voce_errore: voceErrore,
    });
  }

  return NextResponse.json({ ok: false, error: "azione non valida (riordina | elimina | anima | rifai)" }, { status: 400 });
}
