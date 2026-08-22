import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { avviaImmagine, avviaVideo, avviaVideoParlante, avviaLipSync } from "@/lib/studio/jobs";
import { sintetizzaVoce } from "@/lib/studio/elevenlabs";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { risolviModello, slotRiferimenti } from "@/lib/studio/models";
import { allocaSlot, perderebbeIlVolto, contestoEffettivo, descriviAmbiente, cartaTesto, ancoraIdentita } from "@/lib/studio/coerenza";
import type { Riferimento, CartaIdentita, Ambiente } from "@/lib/studio/coerenza";
import { promptImmagine, promptVideo, promptVideoDettaglio, verificaSpeech } from "@/lib/studio/prompting";
import { descriviPersonaggio, etichettaRiferimenti } from "@/lib/studio/formati";
import { brandAttivo } from "@/lib/brand";
import { promptEmozione } from "@/lib/studio/emozioni";
import { capienzaFornitore } from "@/lib/studio/saldo";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Le tre generazioni di una scena: immagine (KIE, budget prenotato), clip
// (KIE image-to-video, budget prenotato), voce (ElevenLabs, abbonamento flat).
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    scena_id?: number; tipo?: "immagine" | "video" | "voce" | "ricrea" | "lipsync" | "capienza";
    prompt?: string; slot?: "start" | "end";
    progetto_id?: number; frame_url?: string;
    /** solo per `capienza`: cosa e quante generazioni sta per chiedere il batch */
    quante?: number; per?: "immagine" | "video";
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // ── Capienza del fornitore, PRIMA del batch ───────────────────────────────
  // Non genera niente: legge il saldo in crediti di KIE e il consumo tipico
  // misurato sulla storia di questo brand, e dice quante generazioni copre. È
  // il controllo che «Genera tutto» fa prima di partire, così un conto a secco
  // si scopre una volta invece di ventotto.
  if (body.tipo === "capienza") {
    const quale: "image" | "video" = body.per === "immagine" ? "image" : "video";
    const pid = Number(body.progetto_id) || null;
    const m = await risolviModello({ kind: quale, progettoId: pid });
    const cap = await capienzaFornitore({
      kind: quale,
      model: m.ok ? m.modello.model_id : null,
      chieste: Math.max(1, Number(body.quante) || 1),
    });
    return NextResponse.json({ ok: true, capienza: cap });
  }

  // "Ricrea con AI": il Banana Clone. Un frame del riferimento viene rigenerato
  // con la stessa composizione, nello stile del progetto e col nostro prodotto.
  if (body.tipo === "ricrea") {
    const pid = Number(body.progetto_id);
    const frame = String(body.frame_url ?? "").trim();
    if (!pid || !frame) return NextResponse.json({ ok: false, error: "progetto_id e frame_url obbligatori" }, { status: 400 });
    const pr = await supabase.from("studio_projects").select("style, aspect_ratio, avatar_id").eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
    const prog = pr.data as { style: string; aspect_ratio: string; avatar_id: number | null } | null;
    if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    const stile = await stileEffettivo(prog.style, BRAND);
    let avatarRefs: string[] = [];
    if (prog.avatar_id) {
      const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", prog.avatar_id).maybeSingle();
      avatarRefs = ((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? [];
    }
    const scena = (body.prompt?.trim()) ||
      "Faithfully recreate this exact shot: same composition, same layout, same lighting. Replace the product with OUR product (the one in the product reference photo, when attached) and the person with the character from the reference images. Remove every burned-in text, caption and subtitle.";
    const r = await avviaImmagine({
      prompt: promptImmagine({ stile: stile.immagine, scena, camera: stile.camera, fisicita: stile.fisicita }),
      aspectRatio: prog.aspect_ratio ?? "9:16",
      riferimenti: [frame, ...avatarRefs].slice(0, 5),
      projectId: pid,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo });
  }

  const sid = Number(body.scena_id);
  if (!sid) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
  const { data } = await supabase.from("studio_scenes")
    .select("id, project_id, prompt, speech, duration_s, start_image_url, video_url, audio_url, voice_id, shot, avatar_id, luogo_id, ambiente_id, ref_urls, layout, mood, audio_mode, direttive, studio_projects(aspect_ratio, avatar_id, ambiente_id, voice_id, style, kie_voice_id, set_url, set_nota)")
    .eq("id", sid).eq("brand", (await brandAttivo())).maybeSingle();
  const sc = data as (Record<string, unknown> & {
    studio_projects?: { aspect_ratio: string; avatar_id: number | null; voice_id: string | null; style: string | null; kie_voice_id: string | null };
  }) | null;
  if (!sc) return NextResponse.json({ ok: false, error: "Scena inesistente" }, { status: 404 });
  // Lo stile del progetto entra in OGNI generazione: è il pacchetto di regole
  // che tiene le sette scene nello stesso mondo visivo.
  const stile = await stileEffettivo(sc.studio_projects?.style, BRAND);

  // La catena di coerenza della voce: scena (scelta esplicita) → AVATAR della
  // scena → progetto. La voce è identità del personaggio quanto il volto:
  // lo stesso avatar deve suonare uguale in ogni clip. La voce NARRANTE
  // fuoricampo resta invece del progetto (voce unica): non è un personaggio.
  async function vociAvatar(): Promise<{ voice_id: string | null; kie_voice_id: string | null }> {
    const avId = (sc!.avatar_id as number | null) ?? sc!.studio_projects?.avatar_id ?? null;
    if (!avId) return { voice_id: null, kie_voice_id: null };
    const r = await supabase.from("studio_avatars")
      .select("voice_id, kie_voice_id").eq("id", avId).eq("brand", BRAND).maybeSingle();
    return (r.data as { voice_id: string | null; kie_voice_id: string | null } | null)
      ?? { voice_id: null, kie_voice_id: null };
  }

  if (body.tipo === "voce") {
    const vAv = await vociAvatar();
    const r = await sintetizzaVoce({
      testo: String(sc.speech ?? ""),
      voiceId: (sc.voice_id as string | null) ?? vAv.voice_id ?? sc.studio_projects?.voice_id ?? null,
      sceneId: sid,
      lingua: await linguaProgetto(Number(sc.project_id), BRAND),
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, audio_url: r.url, caratteri: r.caratteri });
  }

  // ── Adatta lip-sync: la clip esistente si ridoppia con Kling (KIE) ────────
  // Le labbra si rifanno sull'audio nuovo e la voce si sostituisce. La voce
  // preferita è quella KIE tracciata sul progetto (più naturale di una TTS
  // piatta); in mancanza, si sincronizza sulla traccia ElevenLabs della scena.
  if (body.tipo === "lipsync") {
    // L'oggetto parlante non si ridoppia: Kling aggancia le labbra di un
    // VOLTO UMANO, e sulla bocca di un oggetto fallisce o inventa una faccia.
    if (stile.prodottoComeVolto) {
      return NextResponse.json({ ok: false, error: "Con l'oggetto parlante il lip-sync Kling non funziona: lavora su volti umani. La bocca dell'oggetto la anima il dialogo nativo del modello video — audio «parlata»." }, { status: 400 });
    }
    const videoUrl = String(sc.video_url ?? "").trim();
    if (!videoUrl) return NextResponse.json({ ok: false, error: "La scena non ha ancora una clip: il lip-sync ridoppia una clip esistente." }, { status: 400 });
    const speechL = String(sc.speech ?? "").trim();
    // La voce KIE del personaggio vince su quella del progetto: coerenza
    // prima di tutto — lo stesso avatar, la stessa voce, in ogni clip.
    const vAvL = await vociAvatar();
    const voceKie = (vAvL.kie_voice_id ?? sc.studio_projects?.kie_voice_id ?? "").trim();
    const audioScena = String(sc.audio_url ?? "").trim();
    if (voceKie && !speechL) {
      return NextResponse.json({ ok: false, error: "Con la voce KIE serve lo speech: è il testo che la voce legge." }, { status: 400 });
    }
    if (!voceKie && !audioScena) {
      return NextResponse.json({ ok: false, error: "Serve una voce: imposta l'id della voce KIE nella barra Motori, oppure genera prima la voce della scena (♪) per sincronizzare su quella." }, { status: 400 });
    }
    // La lingua della voce KIE: dal codice progetto ("pt-BR" → "pt").
    const lingId = await linguaProgetto(Number(sc.project_id), BRAND);
    const rl = await avviaLipSync({
      videoUrl,
      ...(voceKie ? { testo: speechL, voiceId: voceKie, linguaVoce: lingId.split("-")[0] } : { audioUrl: audioScena }),
      projectId: Number(sc.project_id), sceneId: sid,
      avatarId: (sc.avatar_id as number | null) ?? sc.studio_projects?.avatar_id ?? null,
      stile: stile.id,
    });
    if (!rl.ok) return NextResponse.json({ ok: false, error: rl.error }, { status: 400 });
    await supabase.from("studio_scenes").update({ status: "generating" }).eq("id", sid);
    return NextResponse.json({
      ok: true, job_id: rl.job_id, stima: rl.stima, residuo: rl.residuo,
      modello: rl.modello, modo: voceKie ? "voce_kie" : "audio_scena",
    });
  }

  const prompt = (body.prompt ?? String(sc.prompt ?? "")).trim();
  if (!prompt) return NextResponse.json({ ok: false, error: "La scena non ha una regia: scrivi il prompt prima di generare" }, { status: 400 });

  if (body.tipo === "immagine") {
    let riferimenti: string[] = [];
    let chiE = "";
    let seedAvatar: string | null = null;
    let etichetteVolti: { url: string; cosa: string }[] = [];
    // La composizione split porta DUE personaggi: le foto di entrambi entrano,
    // etichettate per lato — senza dire quale volto è di chi, il modello li fonde.
    const layout = sc.layout as { tipo?: string; sinistra?: { avatar_id?: number | null }; destra?: { avatar_id?: number | null } } | null;
    // Il LUOGO della scena: le sue immagini ancorano il dove (il ristorante 1
    // resta il ristorante 1), e il suo avatar «di casa» entra nella catena
    // del volto. Catena: scena → luogo → progetto.
    let luogoRefs: string[] = [];
    let luogoNome = "";
    let luogoAvatarId: number | null = null;
    if (sc.luogo_id) {
      const luR = await supabase.from("studio_luoghi").select("name, reference_urls, avatar_id")
        .eq("id", Number(sc.luogo_id)).eq("brand", BRAND).maybeSingle();
      const lu = luR.data as { name: string; reference_urls: string[]; avatar_id: number | null } | null;
      // Niente taglio qui: quanti ne entrano lo decide l'allocatore in fondo,
      // guardando la capienza vera del modello. Tagliare due volte, in due
      // punti diversi, è come si perdevano gli slot del contesto.
      luogoRefs = lu?.reference_urls ?? [];
      luogoNome = lu?.name ?? "";
      luogoAvatarId = lu?.avatar_id ?? null;
    }

    // L'AMBIENTE: vestiti + luogo + luce + inquadratura salvati insieme.
    // È la cosa che tiene coerenti venti clip: cambiarne uno solo fra due
    // riprese si vede, e sono i quattro che si dimenticano.
    // Catena: scena → progetto, come per l'avatar.
    let ambiente: Ambiente | null = null;
    let ambienteRefs: string[] = [];
    const ambienteId = (sc.ambiente_id as number | null)
      ?? ((sc.studio_projects as { ambiente_id?: number | null } | undefined)?.ambiente_id ?? null);
    if (ambienteId) {
      const amR = await supabase.from("studio_ambienti")
        .select("name, outfit, luce, inquadratura, reference_urls, studio_luoghi(name, reference_urls)")
        .eq("id", Number(ambienteId)).eq("brand", BRAND).maybeSingle();
      const am = amR.data as {
        name: string; outfit: string | null; luce: string | null; inquadratura: string | null;
        reference_urls: string[]; studio_luoghi?: { name: string; reference_urls: string[] } | null;
      } | null;
      if (am) {
        ambiente = {
          nome: am.name, outfit: am.outfit, luce: am.luce, inquadratura: am.inquadratura,
          luogo: am.studio_luoghi?.name ?? luogoNome ?? null,
        };
        ambienteRefs = am.reference_urls ?? [];
        // Il luogo dell'ambiente vale come quello della scena quando la scena
        // non ne dichiara uno suo: così una serie non deve ripeterlo ogni volta.
        if (!luogoRefs.length && am.studio_luoghi?.reference_urls?.length) {
          luogoRefs = am.studio_luoghi.reference_urls;
          luogoNome = am.studio_luoghi.name;
        }
      }
    }
    // L'avatar della scena vince su quello del progetto: un'ad con due
    // personaggi (Marco e Luca) non può avere un volto solo.
    const avatarId = (sc.avatar_id as number | null) ?? luogoAvatarId ?? sc.studio_projects?.avatar_id ?? null;
    const eComposta = layout?.tipo === "split" || layout?.tipo === "profondita";
    if (eComposta && (layout?.sinistra?.avatar_id || layout?.destra?.avatar_id)) {
      const nomiLati: [string, number | null | undefined][] = layout!.tipo === "profondita"
        ? [["FOREGROUND", layout!.sinistra?.avatar_id], ["BACKGROUND", layout!.destra?.avatar_id]]
        : [["LEFT half", layout!.sinistra?.avatar_id], ["RIGHT half", layout!.destra?.avatar_id]];
      for (const [latoNome, latoAv] of nomiLati) {
        if (!latoAv) continue;
        const av = await supabase.from("studio_avatars").select("reference_urls, name, description").eq("id", latoAv).maybeSingle();
        const a = av.data as { reference_urls: string[]; name: string; description: string | null } | null;
        const foto = (a?.reference_urls ?? []).slice(0, 2);
        riferimenti = [...riferimenti, ...foto];
        etichetteVolti = [...etichetteVolti, ...foto.map(() => ({
          url: "", cosa: `a reference photo of ${a?.name ?? "the character"} — the character in the ${latoNome}: same face, same age, same build`,
        }))];
      }
    } else if (avatarId && !stile.prodottoComeVolto) {
      const av = await supabase.from("studio_avatars").select("reference_urls, name, description, carta, seed").eq("id", avatarId).maybeSingle();
      const a = av.data as { reference_urls: string[]; name: string; description: string | null; carta: CartaIdentita | null; seed: string | null } | null;
      seedAvatar = a?.seed ?? null;
      riferimenti = a?.reference_urls ?? [];
      // Allegare le foto non basta: il modello non sa quale parte deve tenere.
      // La descrizione va RIPETUTA a ogni generazione (formati.ts, fondamentale 1).
      //
      // La CARTA D'IDENTITÀ vince sulla descrizione libera quando c'è: è
      // scritta sempre con le stesse parole nello stesso ordine, e due
      // parafrasi dello stesso personaggio sono due personaggi.
      const carta = cartaTesto(a?.name ?? "the character", a?.carta ?? null);
      chiE = carta
        ? [carta, ancoraIdentita(riferimenti.length ? "foto" : "testo")].join(" ")
        : (riferimenti.length ? descriviPersonaggio(a?.name ?? "the character", a?.description ?? null) : "");
    }
    // L'oggetto parlante: il personaggio È il prodotto. I volti umani non
    // entrano mai (mescolarli produce ibridi), e le foto del prodotto sono
    // l'identità — obbligatorie come le foto dell'avatar altrove.
    if (stile.prodottoComeVolto) {
      chiE = "The character of this ad is the PRODUCT itself, anthropomorphized with a mouth and nothing else — no eyes, no arms, no human anywhere in the scene.";
    }
    // Il prodotto vero, dalla Bibbia: quando la scena lo tiene in mano — o
    // quando il prodotto È il personaggio — le foto reali entrano come
    // riferimenti etichettati. Senza, il modello inventa un prodotto non tuo.
    let refProdotto: string[] = [];
    if ((sc.shot ?? "") === "prodotto" || stile.prodottoComeVolto) {
      refProdotto = await fotoProdotto(2);
      if (stile.prodottoComeVolto && refProdotto.length === 0) {
        return NextResponse.json({ ok: false, error: "L'oggetto parlante vive sulle foto REALI del prodotto e la Bibbia non ne ha: caricale in Prodotto, o l'oggetto in scena non sarà il tuo." }, { status: 400 });
      }
    }
    // Il set standard del progetto, se impostato.
    const setUrl = (sc.studio_projects as { set_url?: string | null } | null)?.set_url ?? null;
    const setNota = ((sc.studio_projects as { set_nota?: string | null } | null)?.set_nota ?? "").trim().slice(0, 200);

    // I riferimenti della SCENA (un logo, un pack, una grafica): elementi che
    // il modello non può inventare e che devono comparire come sono.
    const refScena = (Array.isArray(sc.ref_urls) ? (sc.ref_urls as string[]) : []).slice(0, 4);
    // Set e ambiente dichiarano le stesse quattro cose. Quando ci sono
    // entrambi vince il fotogramma — una foto è prova, una descrizione è
    // un'intenzione — e l'ambiente tace, foto dell'outfit comprese.
    const contesto = contestoEffettivo(setUrl, ambiente);
    if (setUrl) ambienteRefs = [];
    // Un'unica mappa dei riferimenti: prima il volto, poi il prodotto, poi gli
    // elementi di scena. Due etichettature separate si contraddicono e il
    // modello fonde le immagini.
    // Coppie url+etichetta costruite INSIEME e tagliate insieme: tagliare le
    // immagini senza tagliare le etichette farebbe mentire la mappa al modello.
    const disponibili: Riferimento[] = [
      ...riferimenti.map((u, i) => ({
        url: u, ruolo: "volto" as const,
        etichetta: etichetteVolti[i]?.cosa ?? "a reference photo of the character",
      })),
      // Il SET STANDARD del progetto: il fotogramma che fissa vestiti, capelli,
      // ambiente e luce per tutte le clip. Sta subito dopo il volto perché è la
      // seconda cosa che il modello deve copiare invece di reinventare — ogni
      // generazione è a sé, e «come nella clip di prima» non vuol dire niente.
      ...(setUrl ? [{
        url: setUrl, ruolo: "set" as const,
        etichetta: `the SET of this ad — every shot happens in this exact setup: same wardrobe and clothing colours, same hair, same location and furniture, same lighting and camera position${setNota ? ` (${setNota})` : ""}. Keep it identical across shots; only the framing and the action change`,
      }] : []),
      // I VESTITI dell'ambiente: la seconda cosa che si vede cambiare fra due
      // clip della stessa serie, e la prima che il modello reinventa se non
      // gliela si mostra.
      ...ambienteRefs.map((u) => ({
        url: u, ruolo: "outfit" as const,
        etichetta: `the WARDROBE for this series${contesto?.nome ? ` («${contesto.nome}»)` : ""} — the character wears exactly these garments: same items, same colours, same fit, in every shot`,
      })),
      ...luogoRefs.map((u) => ({
        url: u, ruolo: "luogo" as const,
        etichetta: `the recurring LOCATION of this ad${luogoNome ? ` («${luogoNome}»)` : ""} — the scene takes place in this exact place: same room, same layout, same materials, same light`,
      })),
      ...refProdotto.map((u) => ({
        url: u, ruolo: "prodotto" as const,
        etichetta: stile.prodottoComeVolto
          ? "the REAL product that plays the talking character — keep its exact shape, colour and proportions; only a mouth is added, cut into its surface, made of the same material"
          : "a reference photo of the REAL product — the product in the scene must match it exactly: same shape, same colour, same proportions",
      })),
      ...refScena.map((u) => ({ url: u, ruolo: "scena" as const, etichetta: "a graphic element (logo or asset) that MUST appear in the scene exactly as shown — same shape, same colours, never redrawn" })),
    ];
    // Quanti ne entrano lo dice il MODELLO, non un numero scritto a mano.
    // Prima qui c'era `.slice(0, 8)` mentre Nano Banana 2 ne accetta 14: sei
    // slot buttati, cioè esattamente lo spazio di vestiti, luogo e luce.
    // L'allocatore è deterministico — stessi ingressi, stessa lista, stesso
    // ordine — ed è quella proprietà a far somigliare venti clip fra loro.
    const cap = await slotRiferimenti({ kind: "image", progettoId: Number(sc.project_id) });
    // Un modello che non accetta riferimenti fa uscire una lista vuota anche
    // con sei foto dell'avatar in mano: senza questo controllo la generazione
    // partirebbe con un'altra faccia, e lo scopriresti a clip pagate.
    if (!cap.accetta && perderebbeIlVolto(disponibili, cap.max)) {
      return NextResponse.json({ ok: false, error: `"${cap.label}" non accetta immagini di riferimento: il volto dell'avatar non verrebbe rispettato. Scegli un modello con riferimenti (Integrazioni → Modelli) o togli l'avatar dalla scena.` }, { status: 400 });
    }
    const coppie = allocaSlot(disponibili, cap.max);
    const etichette = etichettaRiferimenti(coppie.map(({ etichetta }) => ({ url: "", cosa: etichetta })));
    const emozione = promptEmozione(sc.mood as string | null);
    const r = await avviaImmagine({
      prompt: promptImmagine({
        stile: stile.immagine,
        // La regia è scritta per la CLIP e porta indicazioni di movimento
        // («slow push-in», «talking to camera»): al modello immagine vanno
        // dichiarate come il primo istante di quell'azione, non come rumore.
        scena: [
          prompt, emozione,
          // L'ambiente subito dopo la regia: luogo, vestiti, luce e
          // inquadratura sono le quattro cose che cambiano fra due clip
          // della stessa serie se nessuno le ridichiara ogni volta.
          descriviAmbiente(contesto),
          "This image is the START FRAME of a video shot: render the very first moment of the described action as one strong still composition. Any camera movement mentioned describes the shot, not this frame.",
        ].filter(Boolean).join("\n"),
        camera: stile.camera, personaggio: [etichette, chiE].filter(Boolean).join(" ") || null,
        fisicita: stile.fisicita,
        testoDiegetico: !!stile.testoInScena,
      }),
      aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
      riferimenti: coppie.map((c) => c.url), projectId: Number(sc.project_id), sceneId: sid,
      // Il seme dell'avatar e la mappa di cosa è stato allegato: senza questo
      // registro, «perché in questa scena la faccia è diversa» non ha risposta.
      seed: seedAvatar,
      riferimentiEtichettati: coppie.map((c) => ({ url: c.url, ruolo: c.ruolo, etichetta: c.etichetta })),
      // L'avatar va segnato anche sull'asset: la sua libreria è «tutto quello
      // che ho fatto con lui», e senza questo restava vuota per sempre perché
      // dentro un progetto si lavora sempre. Non tocca l'identità: solo i
      // ritratti (`ancora: true`) diventano foto di riferimento.
      avatarId: riferimenti.length ? avatarId : null,
      slot: body.slot === "end" ? "end" : "start",
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, avatar: riferimenti.length > 0 });
  }

  if (body.tipo === "video") {
    if (!sc.start_image_url) {
      return NextResponse.json({ ok: false, error: "Manca l'immagine iniziale: è il frame che tiene la coerenza del personaggio. Genera prima quella." }, { status: 400 });
    }
    // Le mani vanno dichiarate, ed è una regola ferma disattesa in 162 clip su
    // 163: con l'opzione neutra in cima al menu, nessuno la cambiava e il
    // modello decideva da solo — spesso mettendo in mano un prodotto che non è
    // il nostro. Un clic contro una clip da rifare.
    //
    // L'oggetto parlante è l'eccezione vera: il personaggio È il prodotto e non
    // ha mani di cui parlare.
    const mani = String(sc.shot ?? "non_specificato");
    if (!stile.prodottoComeVolto && (mani === "non_specificato" || !mani)) {
      return NextResponse.json({
        ok: false,
        error: "Dichiara cosa fanno le mani prima della clip: «prodotto in mano» o «mani libere». Senza, il modello ci mette qualcosa da solo — spesso un prodotto che non è il tuo, e lo scopri dopo aver pagato la clip.",
      }, { status: 400 });
    }
    // Il prompt segue la struttura che i modelli eseguono meglio: cosa si vede,
    // come e' ripreso, cosa fanno le mani, cosa dice parola per parola, stile.
    // Le mani vanno dichiarate: se non lo fai, il modello ci mette un oggetto
    // che non esiste.
    const speech = String(sc.speech ?? "").trim();
    const durata = Number(sc.duration_s) || 8;
    // Chi è il personaggio va ridetto anche qui: la clip parte dal frame, ma
    // il modello video puo' comunque farlo derivare se non glielo ripeti.
    let chiE: string | null = null;
    const avId = (sc.avatar_id as number | null)
      ?? (sc.studio_projects as { avatar_id?: number | null } | undefined)?.avatar_id ?? null;
    if (avId) {
      const av = await supabase.from("studio_avatars").select("name, description").eq("id", avId).maybeSingle();
      const a = av.data as { name: string; description: string | null } | null;
      // «frame» e non «foto»: in image-to-video l'unica immagine allegata è il
      // fotogramma di partenza. Chiedere continuità con foto che non sono
      // allegate insegna al modello a immaginarsele.
      if (a) chiE = descriviPersonaggio(a.name, a.description, "frame");
    }

    // Il limite del prompt è del MODELLO, e va conosciuto prima di montarlo:
    // KIE rifiuta oltre 2500 caratteri, e il rifiuto arriva senza job e senza
    // niente da guardare. Meglio comprimere in modo dichiarato che farsi dire
    // no dal provider.
    const mVid = await risolviModello({ kind: "video", progettoId: Number(sc.project_id) });
    const maxPrompt = mVid.ok ? mVid.modello.prompt_max : null;

    const emozioneV = promptEmozione(sc.mood as string | null);
    // Parla o è muta: due protocolli diversi. Muta significa che la battuta
    // NON entra nel prompt (niente lip-sync) e va detto esplicitamente, o il
    // modello ci mette comunque una bocca che si muove.
    const modoAudio = String(sc.audio_mode ?? "auto");
    const muta = modoAudio === "muta";
    const regiaMuta = muta
      ? "Silent clip: nobody speaks, the mouth stays closed and still — the voice-over is laid over in the edit."
      : null;
    // Le direttive extra della scena: come sviluppare la clip, oltre la regia.
    // Entrano DOPO la regia — sono un'aggiunta, non una sostituzione.
    const direttiveV = String(sc.direttive ?? "").trim()
      ? `Additional development directives for this clip: ${String(sc.direttive).trim()}`
      : null;
    const montato = promptVideoDettaglio({
      max: maxPrompt,
      regia: [prompt, emozioneV, direttiveV, regiaMuta].filter(Boolean).join("\n"),
      speech: muta ? null : speech,
      mani: (sc.shot as "prodotto" | "libere" | null) ?? "non_specificato",
      stileVideo: stile.video,
      selfie: ["ugc", "unboxing", "singing"].includes(stile.id),
      personaggio: chiE,
      riferimenti: etichettaRiferimenti([{ url: "", cosa: "the start frame of this shot" }]),
      movimento: true,
      // La lingua del parlato: quella del progetto, non un «ITALIAN» fisso —
      // detta sbagliata, il modello storpia la pronuncia della battuta.
      lingua: await linguaProgetto(Number(sc.project_id), BRAND),
    });
    const testo = montato.testo;

    // ── Voce standard + lip-sync (audio-driven) ─────────────────────────────
    // I modelli video parlano con una voce loro, diversa a ogni clip: qui la
    // clip nasce invece DALLA voce — ElevenLabs legge lo speech con la voce
    // del progetto, e InfiniTalk anima il frame sincronizzando le labbra
    // sull'audio vero. Stessa voce in tutte le scene, lip-sync incluso.
    if (modoAudio === "voce") {
      // InfiniTalk anima volti umani: su un oggetto con la bocca fallisce o
      // gli disegna una faccia. La strada giusta è il dialogo nativo.
      if (stile.prodottoComeVolto) {
        return NextResponse.json({ ok: false, error: "Con l'oggetto parlante l'audio «voce standard» non funziona: InfiniTalk anima volti umani. Usa audio «parlata» — la bocca la anima il dialogo nativo del modello video (Veo)." }, { status: 400 });
      }
      if (!speech) {
        return NextResponse.json({ ok: false, error: "Con l'audio «voce standard» la clip nasce dallo speech: scrivilo prima." }, { status: 400 });
      }
      // L'audio della scena: quello già generato, altrimenti si fa adesso con
      // la voce della scena (o del progetto). Se ElevenLabs non c'è, l'errore
      // dice cosa manca invece di ripiegare in silenzio sulla voce del modello.
      let audioUrl = String(sc.audio_url ?? "").trim();
      if (!audioUrl) {
        const vAvV = await vociAvatar();
        const sv = await sintetizzaVoce({
          testo: speech,
          voiceId: (sc.voice_id as string | null) ?? vAvV.voice_id ?? sc.studio_projects?.voice_id ?? null,
          sceneId: sid,
          lingua: await linguaProgetto(Number(sc.project_id), BRAND),
        });
        if (!sv.ok) return NextResponse.json({ ok: false, error: sv.error }, { status: 400 });
        audioUrl = sv.url;
      }
      const testoVoce = promptVideo({
        regia: [prompt, emozioneV, direttiveV].filter(Boolean).join("\n"),
        speech: null, // il labiale lo guida l'audio, non il testo nel prompt
        mani: (sc.shot as "prodotto" | "libere" | null) ?? "non_specificato",
        stileVideo: stile.video,
        selfie: ["ugc", "unboxing", "singing"].includes(stile.id),
        personaggio: chiE,
        riferimenti: etichettaRiferimenti([{ url: "", cosa: "the start frame of this shot" }]),
        movimento: true,
      });
      const rv = await avviaVideoParlante({
        imageUrl: String(sc.start_image_url), audioUrl, prompt: testoVoce,
        durataSecondi: durata,
        projectId: Number(sc.project_id), sceneId: sid, avatarId: avId,
        stile: stile.id, op: "clip_voce",
      });
      if (!rv.ok) return NextResponse.json({ ok: false, error: rv.error }, { status: 400 });
      await supabase.from("studio_scenes").update({ status: "generating" }).eq("id", sid);
      return NextResponse.json({ ok: true, job_id: rv.job_id, stima: rv.stima, residuo: rv.residuo, modello: rv.modello, voce: true });
    }

    // Il budget di parole e' un vincolo tecnico: oltre, il modello accelera il
    // parlato o taglia la frase. Meglio saperlo prima di pagare la clip.
    const parole = verificaSpeech(speech, durata);

    const r = await avviaVideo({
      prompt: testo, immagineIniziale: String(sc.start_image_url),
      aspectRatio: sc.studio_projects?.aspect_ratio ?? "9:16",
      durata: Number(sc.duration_s) || 8,
      projectId: Number(sc.project_id), sceneId: sid, avatarId: avId,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    await supabase.from("studio_scenes").update({ status: "generating" }).eq("id", sid);
    return NextResponse.json({
      ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo,
      modello: r.modello, parole: parole.parole, max_parole: parole.max,
      avviso: [
        parole.stato === "lungo" ? parole.messaggio : null,
        // Se il prompt è stato compresso va detto: una clip generata con la
        // regia accorciata non è la clip che hai scritto, e tacerlo fa cercare
        // per mezz'ora un errore che non c'è.
        montato.troncato
          ? `La regia superava il limite di ${maxPrompt} caratteri del modello: è stata accorciata all'ultima frase intera. Accorciala tu per decidere cosa tenere.`
          : montato.tolti.length
            ? `Prompt oltre il limite di ${maxPrompt} caratteri: ho compattato ${montato.tolti.join(", ")}. La battuta e la regia sono intere.`
            : null,
      ].filter(Boolean).join(" ") || null,
    });
  }

  return NextResponse.json({ ok: false, error: "tipo non valido (immagine | video | voce | lipsync)" }, { status: 400 });
}
