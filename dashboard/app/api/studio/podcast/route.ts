import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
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
      progettoId: body.progetto_id ?? null,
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
    if (gia.length > 0) {
      await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", BRAND);
    }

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
      voceConduce: avatarConduce ? voci.get(avatarConduce) ?? null : null,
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
