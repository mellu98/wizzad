import { NextResponse } from "next/server";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { callTool } from "@/lib/agents";
import { chiaveClaude } from "@/lib/studio/statiche";
import { interpretaCopy } from "@/lib/studio/copy-interprete";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { avviaImmagine } from "@/lib/studio/jobs";
import { scriviRegie } from "@/lib/studio/regia-ai";
import {
  interpretaCopione, creaScenePodcast, promptLuogo, promptInquadratura,
} from "@/lib/studio/podcast";

export const dynamic = "force-dynamic";
// Le regie sono una chiamata di testo su tutto il copione: costa millesimi ma
// non è istantanea, e morire a metà lascerebbe scene senza regia senza dire
// perché.
export const maxDuration = 180;

// Il framework guidato «conversazione podcast»: le quattro azioni del
// percorso, nell'ordine in cui si fanno. Il materiale prima delle parole —
// luogo, poi le due inquadrature, poi il copione — perché la continuità di
// un'intervista si perde nel montaggio e si paga in clip già generate.
export async function POST(req: Request) {
  let body: {
    // copione da riferimento / raw, e bozza
    url?: string; passo?: number; stato?: Record<string, unknown>; finalizza?: boolean; nome?: string; lingua?: string; mercato?: string; percorso?: string;
    azione?: string;
    // interpreta
    testo?: string; conduce?: string; ospite?: string; progetto_id?: number;
    // genera_luogo / genera_inquadratura
    descrizione?: string; formato?: string; luogo_url?: string; aspetto?: string; look_url?: string;
    /** le foto scelte per QUESTA ad: vincono su tutte quelle dell'avatar */
    foto?: string[];
    ruolo?: "conduce" | "ospite"; avatar_id?: number;
    // applica
    battute?: { ruolo?: string; speech?: string; durata?: number; indicazione?: string | null }[];
    avatar_conduce?: number; avatar_ospite?: number; modo?: string;
    /** la voce fuori campo, quando chi conduce non e' un avatar (modo singolo) */
    voce_conduce?: string;
    frame_conduce?: string; frame_ospite?: string; luogo_id?: number;
    sostituisci?: boolean;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const formato = ["9:16", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";

  // ── Chi parla, battuta per battuta ────────────────────────────────────
  if (body.azione === "interpreta") {
    const testo = String(body.testo ?? "").trim();
    if (!testo) return NextResponse.json({ ok: false, error: "Incolla il copione: è vuoto." }, { status: 400 });
    const esito = await interpretaCopione({
      testo, conduce: body.conduce ?? null, ospite: body.ospite ?? null,
      progettoId: body.progetto_id ?? null, singolo: body.modo === "singolo",
    });
    if (esito.battute.length === 0) {
      return NextResponse.json({ ok: false, error: esito.error ?? "Nessun turno riconosciuto.", avvisi: esito.avvisi }, { status: 400 });
    }
    return NextResponse.json({
      ok: true, via: esito.via, battute: esito.battute, nomi: esito.nomi,
      avvisi: esito.avvisi, durata_totale: esito.durataTotale,
    });
  }

  // ── Il luogo: una foto del set vuoto, che entrerà in ogni generazione ──
  if (body.azione === "genera_luogo") {
    const r = await avviaImmagine({
      prompt: promptLuogo(String(body.descrizione ?? ""), formato),
      aspectRatio: formato, projectId: body.progetto_id ?? null,
      op: "podcast-luogo",
    });
    return r.ok
      ? NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima })
      : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }

  // Le foto da allegare: quelle scelte per QUESTA ad vincono su tutte quelle
  // dell'avatar. Con sei ritratti allegati il modello ne fa una media e la
  // faccia si ammorbidisce; sceglierne una o due è il modo di dire «questa
  // angolazione, questa luce» invece di «questa persona, più o meno».
  const scelte = (body.foto ?? []).map(String).filter((u) => u.startsWith("http")).slice(0, 3);

  // ── Il look: come è vestito, come referenza e non come frase ──────────
  //
  // «Maglione blu» scritto nel prompt è un'intenzione: ogni generazione lo
  // interpreta a modo suo e alla terza clip il blu è un altro blu. Una FOTO
  // del look invece si ri-allega identica, ed è l'unica cosa che tiene il
  // vestiario fra due generazioni che non si ricordano fra loro.
  if (body.azione === "genera_look") {
    const ruolo = body.ruolo === "conduce" ? "conduce" : "ospite";
    const avatarId = Number(body.avatar_id) || null;
    let foto: string[] = [];
    let nome = ruolo === "conduce" ? "the host" : "the guest";
    if (avatarId) {
      const { data } = await supabase.from("studio_avatars")
        .select("name, reference_urls").eq("id", avatarId).eq("brand", BRAND).maybeSingle();
      const a = data as { name: string; reference_urls: string[] | null } | null;
      if (a) { nome = a.name; foto = scelte.length ? scelte : (a.reference_urls ?? []).slice(0, 4); }
    }
    if (foto.length === 0) {
      return NextResponse.json({ ok: false, error: "Questo avatar non ha foto di riferimento: senza, il look nascerebbe su un volto inventato." }, { status: 400 });
    }
    const aspetto = String(body.aspetto ?? "").trim();
    const r = await avviaImmagine({
      prompt: [
        `Photorealistic upper-body portrait of ${nome} against a plain neutral background.`,
        aspetto ? `Wardrobe: ${aspetto}.` : "Wardrobe: a simple, well-fitting outfit suitable for a filmed interview.",
        "Standing straight, arms relaxed, neutral expression, even soft studio light.",
        "The purpose of this image is to LOCK the wardrobe: garment, colour and details must be clearly visible.",
        "No text, no logos, no watermarks.",
      ].join(" "),
      aspectRatio: formato,
      riferimenti: foto,
      riferimentiEtichettati: foto.map((u) => ({ url: u, ruolo: "avatar", etichetta: `the face of ${nome}` })),
      op: `podcast-look-${ruolo}`,
    });
    return r.ok
      ? NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima })
      : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }

  // ── Le due inquadrature: la persona seduta in QUEL luogo ──────────────
  if (body.azione === "genera_inquadratura") {
    const ruolo = body.ruolo === "conduce" ? "conduce" : "ospite";
    const avatarId = Number(body.avatar_id) || null;
    // Le foto dell'avatar tengono il volto, il luogo tiene la stanza: vanno
    // allegati insieme, o l'inquadratura nasce con la faccia giusta in
    // un'altra stanza (o viceversa).
    let foto: string[] = [];
    let nome = ruolo === "conduce" ? "HOST" : "OSPITE";
    if (avatarId) {
      const { data } = await supabase.from("studio_avatars")
        .select("name, reference_urls").eq("id", avatarId).eq("brand", BRAND).maybeSingle();
      const a = data as { name: string; reference_urls: string[] | null } | null;
      if (a) { nome = a.name; foto = scelte.length ? scelte : (a.reference_urls ?? []).slice(0, 4); }
    }
    const luogoUrl = String(body.luogo_url ?? "").startsWith("http") ? String(body.luogo_url) : null;
    if (!luogoUrl) {
      return NextResponse.json({ ok: false, error: "Prima il luogo: senza il set allegato le due camere finiscono in due stanze diverse." }, { status: 400 });
    }
    // Il look, quando c'è, è il terzo riferimento: volto dalle foto, stanza
    // dal set, VESTITI da qui. Sono tre cose diverse e vanno etichettate,
    // altrimenti il modello le fonde in una media di tutte e tre.
    const lookUrl = String(body.look_url ?? "").startsWith("http") ? String(body.look_url) : null;
    const r = await avviaImmagine({
      prompt: promptInquadratura(
        { ruolo, avatarId, nome, aspetto: String(body.aspetto ?? "") },
        String(body.descrizione ?? ""), formato,
      ),
      aspectRatio: formato,
      riferimenti: [luogoUrl, ...(lookUrl ? [lookUrl] : []), ...foto],
      riferimentiEtichettati: [
        { url: luogoUrl, ruolo: "luogo", etichetta: "the room: keep walls, furniture and lighting identical" },
        ...(lookUrl ? [{ url: lookUrl, ruolo: "look", etichetta: `the exact wardrobe of ${nome}: same garment, same colour` }] : []),
        ...foto.map((u) => ({ url: u, ruolo: "avatar", etichetta: `the face of ${nome}` })),
      ],
      projectId: body.progetto_id ?? null,
      // NON si aggancia all'avatar: un'inquadratura è il fotogramma di una
      // scena, non un ritratto — finire fra le foto di riferimento bloccate
      // dell'avatar cambierebbe la sua identità in tutte le altre ads.
      op: `podcast-inquadratura-${ruolo}`,
    });
    return r.ok
      ? NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima })
      : NextResponse.json({ ok: false, error: r.error }, { status: 400 });
  }


  // ── Il copione da un'AD DI RIFERIMENTO ───────────────────────────────────
  //
  // Si carica l'ad che funziona (anche di un altro settore), si trascrive con
  // Scribe — lo stesso passo caro del Clipping — e Claude fa due cose tenute
  // separate: LEGGE la struttura (cosa fa ogni parte, e perche') e la
  // RIPROPONE per il brand come dialogo a due voci, pescando prodotto, avatar
  // e linguaggio dalla Bibbia. Il testo che torna rientra dalla stessa porta
  // di un copione scritto a mano — `interpretaCopione` — cosi' durate,
  // spezzamenti e avvisi restano quelli della funzione pura.
  if (body.azione === "riferimento") {
    const url = String(body.url ?? "").trim();
    if (!url.startsWith("http")) return NextResponse.json({ ok: false, error: "Carica prima il video dell'ad di riferimento." }, { status: 400 });
    const k = await chiaveClaude();
    if (!k.ok) return NextResponse.json({ ok: false, error: k.error }, { status: 400 });

    const tr = await trascrivi(url);
    if (!tr.ok) return NextResponse.json({ ok: false, error: `Trascrizione non riuscita: ${tr.error}` }, { status: 400 });
    const trascritto = (tr.testo ?? "").trim();
    if (!trascritto) return NextResponse.json({ ok: false, error: "La trascrizione e' vuota: nel video non si sente parlare." }, { status: 400 });

    const { data: bib } = await supabase.from("bibbia_sections")
      .select("path, content").eq("brand", BRAND).in("path", PERCORSI_BIBBIA);
    const ctx = montaContesto((bib as { path: string; content: string | null }[] | null) ?? [], { budget: 7000, perSezione: 1800 });
    const conduce = String(body.conduce ?? "").trim() || "CONDUCE";
    const ospite = String(body.ospite ?? "").trim() || "OSPITE";

    const r = await callTool({
      apiKey: k.apiKey, model: "claude-sonnet-5", maxTokens: 4000,
      fonte: "podcast-riferimento", brand: BRAND,
      uscita: { pubblico: (typeof body.lingua === "string" && body.lingua.trim()) || await linguaBrand(BRAND) },
      system: [
        "Sei un analista di direct response e uno sceneggiatore di interviste.",
        "Ricevi la TRASCRIZIONE di un'ad che funziona. Non ti interessa il suo prodotto: ti interessa COME e' costruita.",
        "Lavori in due tempi, separati:",
        "1) STRUTTURA — leggi l'ad parte per parte: cosa fa ogni parte (apre, nomina il problema, chiude le alternative, spiega il meccanismo, prova, offerta), in che ordine, con che peso.",
        body.modo === "singolo"
          ? "2) RIPROPOSTA — riscrivi la STESSA architettura per il brand nel contesto come MONOLOGO di chi risponde (l'esperto, l'unica persona in campo). Chi conduce esiste solo come voce fuori campo: al massimo domande brevissime, una riga, marcate col suo nome."
          : "2) RIPROPOSTA — riscrivi la STESSA architettura come dialogo a due voci per il brand nel contesto: chi conduce fa le domande e apre/chiude, chi risponde e' l'esperto. Ogni parte diventa uno o piu' scambi, nello stesso ordine e con lo stesso peso, ma ogni parola, dettaglio e claim sono del brand. Niente che venga dalla trascrizione resta: stessa architettura, casa nostra.",
        "Il dialogo va scritto UNA battuta per riga, nel formato «Nome: battuta», con i nomi dati. Battute parlate, di 5-15 secondi. Niente indicazioni di regia dentro le battute.",
        "Se un dato del brand non e' nel contesto non lo inventi: lasci la battuta generica e lo dichiari negli avvisi.",
        ctx.testo ? `\n## CONTESTO BRAND (dalla Bibbia — usalo come verita')\n${ctx.testo}` : "",
        dichiaraBuchi(ctx),
      ].filter(Boolean).join("\n"),
      userMsg: `Chi conduce: ${conduce}. Chi risponde: ${ospite}.\n\nTRASCRIZIONE DELL'AD DI RIFERIMENTO:\n${trascritto.slice(0, 12000)}`,
      tool: {
        name: "riproposta",
        description: "La struttura letta e il dialogo riproposto per il brand.",
        input_schema: {
          type: "object",
          properties: {
            struttura: {
              type: "array", description: "Le parti dell'ad di riferimento, in ordine.",
              items: {
                type: "object",
                properties: {
                  parte: { type: "string", description: "nome breve della parte (apertura, problema, alternative fallite, meccanismo, prova, offerta…)" },
                  cosa_fa: { type: "string", description: "cosa ottiene su chi guarda, in una riga" },
                  come: { type: "string", description: "il congegno usato, generico rispetto al prodotto" },
                  peso: { type: "string", description: "«breve», «media» o «lunga»" },
                },
                required: ["parte", "cosa_fa"],
              },
            },
            dialogo: { type: "string", description: "Il dialogo per il brand, una battuta per riga nel formato «Nome: battuta»." },
            avvisi: { type: "array", items: { type: "string" }, description: "Cosa manca nella Bibbia o non si e' potuto adattare." },
          },
          required: ["struttura", "dialogo"],
        },
      },
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "Claude non ha risposto" }, { status: 502 });
    const out = (r.input ?? {}) as { struttura?: unknown[]; dialogo?: string; avvisi?: string[] };
    const dialogo = String(out.dialogo ?? "").trim();
    if (!dialogo) return NextResponse.json({ ok: false, error: "Nessun dialogo prodotto." }, { status: 502 });

    const letto = await interpretaCopione({ testo: dialogo, conduce, ospite, singolo: body.modo === "singolo" });
    return NextResponse.json({
      ok: true, battute: letto.battute, via: letto.via,
      avvisi: [...(letto.avvisi ?? []), ...(out.avvisi ?? [])],
      struttura: out.struttura ?? [], dialogo, trascrizione: trascritto,
    });
  }

  // ── Il copione RAW, con indicazioni e scene ──────────────────────────────
  //
  // Un copione vero e' pieno di regia senza forma: «(mostra il bite)», «tono
  // stanco», «B-ROLL: la confezione». `interpretaCopy` separa cio' che si
  // sente da cio' che si vede; qui il visto diventa l'`indicazione` della
  // battuta, e il parlato resta VERBATIM. Poi il dialogo rientra dalla porta
  // del lettore puro, come tutto il resto.
  if (body.azione === "interpreta_raw") {
    const testo = String(body.testo ?? "").trim();
    if (!testo) return NextResponse.json({ ok: false, error: "Il copione e' vuoto." }, { status: 400 });
    const conduce = String(body.conduce ?? "").trim() || "CONDUCE";
    const ospite = String(body.ospite ?? "").trim() || "OSPITE";
    const letto = await interpretaCopy({
      testo,
      lingua: (typeof body.lingua === "string" && body.lingua.trim()) || await linguaBrand(BRAND),
      contesto: { dueVoci: true, personaggio: `${conduce} (conduce, fa le domande) e ${ospite} (risponde, e' l'esperto)` },
    });
    if (!letto.ok) return NextResponse.json({ ok: false, error: letto.error ?? "Copione non letto." }, { status: 400 });
    // Alternanza come ripiego solo dove il modello non ha detto chi parla:
    // il primo turno apre, quindi e' di chi conduce.
    let ultimo: "conduce" | "ospite" = "ospite";
    const righe = letto.scene.filter((sc) => sc.speech.trim()).map((sc) => {
      const chi = sc.chi ?? (ultimo === "conduce" ? "ospite" : "conduce");
      ultimo = chi;
      return { chi, speech: sc.speech.trim(), indicazione: sc.indicazione };
    });
    const dialogo = righe.map((r) => `${r.chi === "conduce" ? conduce : ospite}: ${r.speech}`).join("\n");
    const rilettura = await interpretaCopione({ testo: dialogo, conduce, ospite, singolo: body.modo === "singolo" });
    // Le indicazioni tornano sulle battute, nell'ordine: sono cio' che il
    // b-roll usera' per sapere cosa far vedere.
    const battute = rilettura.battute.map((b, i) => ({ ...b, indicazione: righe[i]?.indicazione ?? null }));
    return NextResponse.json({ ok: true, battute, via: rilettura.via, avvisi: [...(rilettura.avvisi ?? []), ...(letto.avvisi ?? [])] });
  }

  // ── La bozza: il punto a cui si era arrivati, come progetto in draft ─────
  //
  // Lo stato del percorso viveva solo nel browser: chiudere la scheda a meta'
  // buttava set e inquadrature GIA' PAGATI. La bozza e' un progetto vero in
  // `draft` con dentro lo stato, e compare sotto «Le tue ads» col bottone che
  // riporta al passo lasciato. `finalizza` la chiude: quando l'ad viene
  // creata, lo stesso progetto smette di essere una bozza.
  if (body.azione === "bozza_salva") {
    const st = ((body.stato && typeof body.stato === "object") ? body.stato : {}) as Record<string, unknown>;
    const pid = Number(body.progetto_id) || null;
    // Vale per tutti e quattro i percorsi: cambia solo cosa il progetto porta
    // con se'. Il podcast ha due persone e un set; gli altri una persona sola
    // (o nessuna: «auto» può restare senza volto — vince quello che c'è nello
    // stato salvato).
    const percorso = ["podcast", "autority", "voiceover", "auto"].includes(String(body.percorso)) ? String(body.percorso) : "podcast";
    const patch: Record<string, unknown> = {
      aspect_ratio: typeof st.formato === "string" ? st.formato : "9:16",
      avatar_id: Number(st.idOspite ?? st.idAvatar) || null,
      host_avatar_id: percorso === "podcast" ? Number(st.idConduce) || null : null,
      set_url: typeof st.luogoUrl === "string" ? st.luogoUrl : null,
      updated_at: new Date().toISOString(),
    };
    if (percorso !== "podcast" && typeof st.stile === "string" && st.stile) patch.style = st.stile;
    if (body.finalizza) { patch.bozza = null; patch.bozza_percorso = null; }
    else { patch.bozza = { ...st, passo: Number(body.passo) || 1 }; patch.bozza_percorso = percorso; }
    if (body.nome) patch.name = String(body.nome).slice(0, 120);
    // Lingua e mercato dell'ad: arrivano all'ultimo passo, e vanno sul
    // progetto che gia' esiste — non su un secondo progetto.
    if (typeof body.lingua === "string" && body.lingua.trim()) patch.lingua = body.lingua.trim();
    if (typeof body.mercato === "string" && body.mercato.trim()) patch.mercato = body.mercato.trim();

    let id = pid;
    if (id) {
      const { error } = await supabase.from("studio_projects").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    } else {
      const { data, error } = await supabase.from("studio_projects").insert({
        brand: BRAND, name: String(body.nome ?? "").trim() || `Bozza ${percorso}`,
        style: percorso === "podcast" ? "podcast" : (typeof st.stile === "string" && st.stile ? st.stile : "ugc"),
        status: "draft", ...patch,
      }).select("id").single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      id = (data as { id: number }).id;
    }
    const { data: dopo } = await supabase.from("studio_projects").select("id").eq("id", id).eq("brand", BRAND).maybeSingle();
    if (!dopo) return NextResponse.json({ ok: false, error: "La rilettura non trova la bozza." }, { status: 500 });
    return NextResponse.json({ ok: true, id, verified: true });
  }

  if (body.azione === "bozza_leggi") {
    const pid = Number(body.progetto_id);
    if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const { data } = await supabase.from("studio_projects")
      .select("id, name, bozza, bozza_percorso").eq("id", pid).eq("brand", BRAND).maybeSingle();
    const pr = data as { id: number; name: string; bozza: Record<string, unknown> | null } | null;
    if (!pr?.bozza) return NextResponse.json({ ok: false, error: "Questa ad non e' una bozza di percorso." }, { status: 404 });
    return NextResponse.json({ ok: true, id: pr.id, nome: pr.name, stato: pr.bozza });
  }

  // ── Le scene: il copione diventa l'ad, già coerente ────────────────────
  if (body.azione === "applica") {
    const pid = Number(body.progetto_id);
    if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
    const pr = await supabase.from("studio_projects")
      .select("id, avatar_id, host_avatar_id").eq("id", pid).eq("brand", BRAND).maybeSingle();
    if (!pr.data) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
    const prog = pr.data as { avatar_id: number | null; host_avatar_id: number | null };

    const battute = (body.battute ?? [])
      .map((b) => ({
        ruolo: b.ruolo === "conduce" ? "conduce" as const : "ospite" as const,
        speech: String(b.speech ?? "").trim(),
        durata: Math.min(15, Math.max(2, Number(b.durata) || 5)),
        indicazione: b.indicazione ? String(b.indicazione) : null,
      }))
      .filter((b) => b.speech);
    if (battute.length === 0) return NextResponse.json({ ok: false, error: "Nessuna battuta da scrivere." }, { status: 400 });

    // Le scene che ci sono già: si sostituiscono solo se non c'è materiale
    // pagato. Un frame o una clip valgono soldi veri e non si buttano da soli.
    const { data: esistenti } = await supabase.from("studio_scenes")
      .select("id, speech, start_image_url, video_url").eq("project_id", pid).eq("brand", BRAND);
    const gia = (esistenti as { speech: string | null; start_image_url: string | null; video_url: string | null }[]) ?? [];
    if (gia.some((s) => s.start_image_url || s.video_url)) {
      return NextResponse.json({ ok: false, error: "Questa ad ha già frame o clip generate: crea una nuova ad invece di sovrascrivere materiale pagato." }, { status: 409 });
    }
    if (gia.some((s) => (s.speech ?? "").trim()) && body.sostituisci !== true) {
      return NextResponse.json({ ok: false, serve_conferma: true, error: "L'ad ha già un copione: confermi la sostituzione?" }, { status: 409 });
    }
    // Le scene vecchie le toglie `creaScenePodcast`, e solo dopo aver scritto
    // le nuove: cancellarle qui lasciava l'ad vuota se la scrittura falliva.

    const avatarConduce = Number(body.avatar_conduce) || prog.host_avatar_id;
    const avatarOspite = Number(body.avatar_ospite) || prog.avatar_id;
    // Il cast vocale: due persone, due voci. Con una voce sola l'intervista
    // la fa qualcuno che si risponde da solo, e si sente al primo stacco.
    const voci = new Map<number, string | null>();
    const ids = [avatarConduce, avatarOspite].filter((x): x is number => !!x);
    if (ids.length) {
      const { data } = await supabase.from("studio_avatars").select("id, voice_id").in("id", ids).eq("brand", BRAND);
      for (const a of (data as { id: number; voice_id: string | null }[]) ?? []) voci.set(a.id, a.voice_id);
    }

    const modo = ["singolo", "conversazione", "conversazione_broll"].includes(String(body.modo))
      ? (body.modo as "singolo" | "conversazione" | "conversazione_broll")
      : "conversazione";
    const esito = await creaScenePodcast({
      progettoId: pid, modo, battute,
      avatarConduce, avatarOspite,
      frameConduce: String(body.frame_conduce ?? "").startsWith("http") ? String(body.frame_conduce) : null,
      frameOspite: String(body.frame_ospite ?? "").startsWith("http") ? String(body.frame_ospite) : null,
      // Nel modo singolo chi conduce non e' una persona: e' una voce fuori
      // campo scelta direttamente, senza avatar. Vince su quella dell'avatar.
      voceConduce: (typeof body.voce_conduce === "string" && body.voce_conduce.trim())
        ? body.voce_conduce.trim()
        : (avatarConduce ? voci.get(avatarConduce) ?? null : null),
      voceOspite: avatarOspite ? voci.get(avatarOspite) ?? null : null,
      luogoId: Number(body.luogo_id) || null,
    });
    if (!esito.ok) return NextResponse.json({ ok: false, error: esito.error }, { status: 500 });

    // Le regie, subito: la battuta è del copywriter e non si tocca — quello
    // che manca è la traduzione visiva. Se Claude non è collegato l'ad resta
    // comunque, con l'errore vero in mano.
    const { data: nuove } = await supabase.from("studio_scenes")
      .select("id, idx").eq("project_id", pid).eq("brand", BRAND).order("idx");
    // L'indicazione per la regia si rilegge dalla scena, non dall'indice
    // della battuta: in modalità b-roll le scene sono più delle battute, e
    // l'indice si sposta.
    const { data: perRegia } = await supabase.from("studio_scenes")
      .select("id, direttive").eq("project_id", pid).eq("brand", BRAND).order("idx");
    const regie = await scriviRegie(pid, ((perRegia as { id: number; direttive: string | null }[]) ?? []).map((s) => ({
      id: s.id, indicazione: s.direttive,
    })));

    return NextResponse.json({
      ok: true, scene: esito.scene,
      regie: regie.ok ? { scritte: regie.scritte } : { errore: regie.error },
    });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}
