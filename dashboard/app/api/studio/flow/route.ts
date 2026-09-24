import { NextResponse } from "next/server";
import { completaProgetto } from "@/lib/studio/direzione";
import { leggiPreset } from "@/lib/studio/preset";
import { proponiBroll } from "@/lib/studio/broll";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { flowById, sezioneById, sezioneDiScena, sezioniDelFlow } from "@/lib/studio/flows";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import { parolePerDurata, verificaSpeech, durataPerSpeech } from "@/lib/studio/prompting";
import { istruzioneLingua, nomeLingua } from "@/lib/lingue";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { brandAttivo } from "@/lib/brand";
import { sostituisciScene } from "@/lib/studio/sostituisci-scene";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { EMOZIONI } from "@/lib/studio/emozioni";
import { bibbiaFolderDiProgetto } from "@/lib/studio/bibbia-scope";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La lavagna dell'ad: applica un flow vincente, aggiunge o toglie sezioni, e
// fa scrivere all'AI il pezzo che manca.
//
// La differenza rispetto a "scrivimi un'ad" è tutta qui: l'AI non riceve
// "scrivi la scena 4", riceve l'OBIETTIVO di quella posizione nella vendita,
// la REGOLA con cui si scrive, il CONCETTO che deve passare e il budget di
// parole che la durata regge. Con quello in mano non produce riempitivo.

type VarianteAI = { speech?: string; regia?: string; mani?: string; emozione?: string; chi?: string; ripresa?: string };

/** Gli angoli disponibili: quello scritto a mano vince, altrimenti la Bibbia
 *  — quella della cartella del progetto, se ne ha una propria. */
async function angoliDallaBibbia(folderId: number | null): Promise<string[]> {
  const supabase = getServerSupabase();
  let q = supabase.from("bibbia_sections")
    .select("content").eq("brand", (await brandAttivo())).eq("path", "04-strategia/angle");
  q = folderId ? q.eq("folder_id", folderId) : q.is("folder_id", null);
  const { data } = await q.maybeSingle();
  const testo = ((data as { content: string | null } | null)?.content ?? "").trim();
  if (!testo) return [];
  // Gli angoli stanno come elenco: righe che iniziano con -, *, • o un numero.
  const righe = testo.split("\n")
    .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#"));
  return [...new Set(righe)].slice(0, 12);
}

export async function GET() {
  return NextResponse.json({ ok: true, angoli: await angoliDallaBibbia(null) });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: {
    azione?: "applica" | "aggiungi" | "scrivi" | "variante_scegli" | "angoli" | "consiglia_flow";
    progetto_id?: number; scena_id?: number;
    flow?: string; sezione?: string; dopo?: number;
    angolo?: string; varianti?: number; sostituisci?: boolean; indice?: number;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "angoli") {
    return NextResponse.json({ ok: true, angoli: await angoliDallaBibbia(await bibbiaFolderDiProgetto(Number(body.progetto_id) || null)) });
  }

  // ── Consiglia il flow: la scelta dal brief e dalla Bibbia ────────────────
  // Il catalogo dice QUANDO ogni flow funziona («pubblico che ha già provato
  // rimedi sbagliati», «mercato affollato»…): incrociarlo con chi è il
  // cliente è una classificazione, non creatività — una chiamata piccola.
  // Se Claude non è collegato non si finge una scelta: si dice di scegliere
  // a mano, e il selettore resta lì.
  if (body.azione === "consiglia_flow") {
    const { secrets: sC, config: cC } = await resolveCreds("claude");
    if (!sC.api_key) {
      return NextResponse.json({ ok: false, error: "Claude non è collegato: scegli il flow a mano dal selettore." }, { status: 400 });
    }
    const { FLOWS } = await import("@/lib/studio/flows");
    const bib = await supabase.from("bibbia_sections").select("path, content")
      .eq("brand", BRAND).is("folder_id", null).in("path", PERCORSI_BIBBIA);
    // Scegliere un flow non richiede il contorno: bastano i pesi 1 e 2.
    const contestoB = montaContesto((bib.data as { path: string; content: string | null }[]) ?? [],
      { budget: 5000, perSezione: 600, finoA: 2 }).testo;
    const catalogo = FLOWS.map((f) => `- ${f.id}: ${f.nome}. Quando: ${f.quando}`).join("\n");
    const brief = String(body.angolo ?? "").trim();
    type RispostaAI = { content?: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number }; error?: { message?: string } };
    const json = await chiamaClaude<RispostaAI>({
      fonte: "studio-flow-consiglia", apiKey: sC.api_key, brand: BRAND,
      body: {
        model: cC.model || "claude-sonnet-5", max_tokens: 300,
        messages: [{
          role: "user",
          content: `Scegli il flow di vendita più adatto a questo brand e a questo brief.\n\nCATALOGO:\n${catalogo}\n\nBIBBIA DEL BRAND:\n${contestoB || "(vuota)"}\n\nBRIEF/ANGOLO: ${brief || "(nessuno: decidi dalla Bibbia)"}\n\nRispondi SOLO con JSON: {"flow": "<id dal catalogo>", "perche": "<una frase>"}`,
        }],
      },
    });
    if (json.error?.message) return NextResponse.json({ ok: false, error: json.error.message }, { status: 502 });
    const testo = (json.content ?? []).find((c) => c.type === "text")?.text ?? "";
    const m = testo.match(/\{[\s\S]*\}/);
    let scelta: { flow?: string; perche?: string } = {};
    try { scelta = m ? JSON.parse(m[0]) : {}; } catch { /* sotto si valida comunque */ }
    const flowScelto = flowById(scelta.flow);
    if (!flowScelto) return NextResponse.json({ ok: false, error: "L'AI non ha indicato un flow del catalogo: scegli a mano." }, { status: 502 });
    return NextResponse.json({ ok: true, flow: flowScelto.id, nome: flowScelto.nome, perche: String(scelta.perche ?? "").slice(0, 300) });
  }

  // ── Applica un flow: le scene diventano le sue sezioni, in ordine ────────
  if (body.azione === "applica") {
    const pid = Number(body.progetto_id);
    const flow = flowById(body.flow);
    if (!pid || !flow) return NextResponse.json({ ok: false, error: "progetto_id e flow obbligatori" }, { status: 400 });
    const sezioni = sezioniDelFlow(flow.id);

    // Sostituire non cancella più prima di scrivere: le scene vecchie si
    // tolgono solo quando le nuove esistono (`sostituisciScene`).
    const sostituisci = body.sostituisci !== false;
    const base = body.sostituisci === false
      ? ((await supabase.from("studio_scenes").select("idx").eq("brand", BRAND).eq("project_id", pid).order("idx", { ascending: false }).limit(1).maybeSingle()).data as { idx: number } | null)?.idx ?? 0
      : 0;

    // Una sezione profonda diventa più scene in fila: il flow applicato è
    // l'ad COMPLETA, non il suo indice. `section` resta l'id della sezione —
    // è così che `scrivi` ritrova obiettivo, regola e arco — e il beat dice
    // quale battuta è (· 2/3), così la lavagna si legge.
    const brandCorrente = await brandAttivo();
    let idx = base;
    const righe = sezioni.flatMap((s) => {
      const n = s.scene ?? 1;
      return Array.from({ length: n }, (_, k) => ({
        brand: brandCorrente, project_id: pid, idx: ++idx,
        section: s.id, beat: n > 1 ? `${s.label} · ${k + 1}/${n}` : s.label,
        // Le mani dichiarate alla nascita: è il default documentato, e senza
        // il modello ci mette un oggetto a caso — quasi sempre un prodotto
        // che non è il nostro. Lasciarlo vuoto significava 28 scene su 28
        // senza dichiarazione, che è come misurarlo sui dati veri.
        shot: "libere",
        duration_s: s.durata, status: "draft",
      }));
    });
    if (sostituisci) {
      const sost = await sostituisciScene(pid, brandCorrente, righe);
      if (!sost.ok) return NextResponse.json({ ok: false, error: sost.error }, { status: 500 });
    } else {
      const ins = await supabase.from("studio_scenes").insert(righe);
      if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
    }
    await supabase.from("studio_projects").update({ flow: flow.id, updated_at: new Date().toISOString() }).eq("id", pid).eq("brand", (await brandAttivo()));
    // Le scene di un flow nascono vuote per costruzione: la direzione le
    // riempie subito con quello che il progetto già sa.
    await completaProgetto(pid).catch(() => null);

    const back = await supabase.from("studio_scenes").select("id").eq("project_id", pid).eq("brand", (await brandAttivo()));
    return NextResponse.json({ ok: true, n: righe.length, totale: ((back.data as unknown[]) ?? []).length, flow: flow.nome });
  }

  // ── Aggiungi una sezione preimpostata dove serve ─────────────────────────
  if (body.azione === "aggiungi") {
    const pid = Number(body.progetto_id);
    const sez = sezioneById(String(body.sezione ?? ""));
    if (!pid || !sez) return NextResponse.json({ ok: false, error: "progetto_id e sezione obbligatori" }, { status: 400 });

    // Una sezione profonda entra con TUTTE le sue battute: aggiungere il
    // meccanismo e riceverne un terzo non è un'aggiunta, è un moncherino.
    const n = sez.scene ?? 1;
    const dopo = Number(body.dopo) || 0;
    // Fa spazio: tutto ciò che viene dopo scala di n.
    const { data } = await supabase.from("studio_scenes").select("id, idx")
      .eq("project_id", pid).eq("brand", (await brandAttivo())).gt("idx", dopo).order("idx", { ascending: false });
    for (const r of ((data as { id: number; idx: number }[]) ?? [])) {
      const up = await supabase.from("studio_scenes").update({ idx: r.idx + n }).eq("id", r.id).eq("brand", BRAND);
      if (up.error) return NextResponse.json({ ok: false, error: `Non riesco a fare spazio: ${up.error.message}` }, { status: 500 });
    }
    const brandQui = await brandAttivo();
    const ins = await supabase.from("studio_scenes").insert(
      Array.from({ length: n }, (_, k) => ({
        brand: brandQui, project_id: pid, idx: dopo + k + 1,
        section: sez.id, beat: n > 1 ? `${sez.label} · ${k + 1}/${n}` : sez.label,
        shot: "libere",
        duration_s: sez.durata, status: "draft",
      })),
    ).select("id");
    if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
    const ids = ((ins.data as { id: number }[]) ?? []).map((r) => r.id);
    return NextResponse.json({ ok: true, id: ids[0], n, sezione: sez.label });
  }

  // ── Scegli una variante già prodotta ─────────────────────────────────────
  if (body.azione === "variante_scegli") {
    const sid = Number(body.scena_id);
    const i = Number(body.indice);
    if (!sid) return NextResponse.json({ ok: false, error: "scena_id mancante" }, { status: 400 });
    const sel = await supabase.from("studio_scenes").select("variants").eq("id", sid).eq("brand", (await brandAttivo())).maybeSingle();
    const varianti = ((sel.data as { variants: VarianteAI[] } | null)?.variants) ?? [];
    const v = varianti[i];
    if (!v) return NextResponse.json({ ok: false, error: "Variante inesistente" }, { status: 404 });
    const { error } = await supabase.from("studio_scenes")
      .update({
        speech: v.speech ?? null, prompt: v.regia ?? null,
        // La variante porta con sé le sue impostazioni: se la battuta cambia,
        // può cambiare anche cosa fanno le mani.
        ...(["prodotto", "libere"].includes(String(v.mani ?? "")) ? { shot: v.mani } : {}),
        ...(EMOZIONI.some((e) => e.id === v.emozione) ? { mood: v.emozione } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", sid).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Scrivi: l'AI sviluppa una sezione, o tutte quelle vuote ──────────────
  if (body.azione === "scrivi") {
    const pid = Number(body.progetto_id);
    if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

    const pr = await supabase.from("studio_projects")
      .select("id, name, angle, brief, style, flow, reference_transcript, avatar_id, host_avatar_id, mercato")
      .eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
    const prog = pr.data as {
      id: number; name: string; angle: string | null; brief: string | null;
      style: string | null; flow: string | null; reference_transcript: string | null;
      avatar_id: number | null; host_avatar_id: number | null;
      mercato: string | null;
    } | null;
    if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

    // In che lingua parla questa ad: quella del progetto, altrimenti quella
    // del brand. Comanda sia il testo sia il budget di parole — le lingue non
    // hanno lo stesso ritmo, e un tedesco scritto col metro italiano esce
    // tagliato a metà.
    const LING = await linguaProgetto(pid);

    const { secrets, config } = await resolveCreds("claude");
    const apiKey = secrets.api_key;
    if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
    const model = config.model || "claude-sonnet-5";

    // La knowledge base della cartella del progetto, se ne ha una propria.
    const fidBibbia = await bibbiaFolderDiProgetto(pid);

    // L'angolo: quello che scrivi tu vince; se non c'è si parte da quello del
    // progetto; se manca anche quello, si pesca dalla Bibbia. Mai inventato.
    let angolo = (body.angolo ?? "").trim() || (prog.angle ?? "").trim();
    let angoloDa = angolo ? (body.angolo?.trim() ? "scelto adesso" : "del progetto") : "";
    if (!angolo) {
      const dallaBibbia = await angoliDallaBibbia(fidBibbia);
      if (dallaBibbia.length) { angolo = dallaBibbia[0]; angoloDa = "dalla Bibbia (04-strategia/angle)"; }
    }
    if (body.angolo?.trim() && body.angolo.trim() !== (prog.angle ?? "")) {
      await supabase.from("studio_projects").update({ angle: body.angolo.trim() }).eq("id", pid).eq("brand", BRAND);
    }

    // Le scene da scrivere: una sola, oppure tutte quelle senza speech.
    const sq = supabase.from("studio_scenes").select("id, idx, section, beat, speech, prompt, duration_s")
      .eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
    const { data: tutte } = await sq;
    const scene = ((tutte as { id: number; idx: number; section: string | null; beat: string | null; speech: string | null; prompt: string | null; duration_s: number }[]) ?? []);
    const daScrivere = body.scena_id
      ? scene.filter((s) => s.id === Number(body.scena_id))
      : scene.filter((s) => !(s.speech ?? "").trim());
    if (daScrivere.length === 0) {
      return NextResponse.json({ ok: false, error: "Niente da scrivere: tutte le sezioni hanno già il copy. Per rifarne una, aprila e chiedi le varianti." }, { status: 400 });
    }

    const nVarianti = Math.min(Math.max(Number(body.varianti) || 1, 1), 3);
    const stile = await stileEffettivo(prog.style, BRAND);
    const flow = flowById(prog.flow);

    // Il formato a DUE VOCI: un'intervista non è un monologo spezzato in due.
    // Se lo stile lo dichiara e il progetto ha entrambi gli avatar, ogni
    // battuta sa chi la dice — e la scena si porta il volto giusto.
    const due = (stile as { dueVoci?: { conduce: string; risponde: string } }).dueVoci ?? null;
    const nomiAv = due
      ? await supabase.from("studio_avatars").select("id, name").eq("brand", BRAND)
        .in("id", [prog.avatar_id, prog.host_avatar_id].filter((x): x is number => !!x))
      : { data: [] };
    const nomeDi = (id: number | null) =>
      ((nomiAv.data as { id: number; name: string }[]) ?? []).find((a) => a.id === id)?.name ?? "";
    const nomeOspite = nomeDi(prog.avatar_id);
    const nomeHost = nomeDi(prog.host_avatar_id);

    // Chi è il cliente lo dice il TENANT, non il codice: questo prompt diceva
    // «Sei il direttore creativo di ONYX, bite anti-russamento» a ogni brand
    // della piattaforma — il copy di un altro cliente veniva scritto per un
    // prodotto che non è il suo. Cosa vende sta nella Bibbia (01-product),
    // che è già nel contesto.
    const acc = await supabase.from("accounts").select("name, tipo_attivita").eq("brand", BRAND).maybeSingle();
    const nomeBrand = (acc.data as { name: string } | null)?.name ?? BRAND;
    // Che cosa è il brand (e-commerce, infobusiness, personal brand, agenzia):
    // cambia il copy alla radice — un corso non ha unboxing.
    const rigaTipo = istruzioneTipo((acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita);

    // Il contesto di marca ha UNA definizione, in `contesto-bibbia.ts`. Il
    // filtro per prefisso che stava qui escludeva `06-base-dati/dati-canonici`
    // — cioe' i numeri veri del brand — mentre il prompt qui sotto dice «non
    // inventare numeri». Le due cose insieme facevano un'ad senza numeri.
    let bibQ = supabase.from("bibbia_sections").select("path, content")
      .eq("brand", (await brandAttivo())).in("path", PERCORSI_BIBBIA);
    bibQ = fidBibbia ? bibQ.eq("folder_id", fidBibbia) : bibQ.is("folder_id", null);
    const bib = await bibQ;
    const ctxB = montaContesto((bib.data as { path: string; content: string | null }[]) ?? [],
      { budget: 7000, perSezione: 800 });
    const contesto = ctxB.testo;
    // Cosa il modello NON sa, detto in chiaro: una sezione vuota, in silenzio,
    // il modello non la distingue da una sezione che non esiste, e la inventa.
    const buchiBibbia = dichiaraBuchi(ctxB);

    // Le battute di una stessa sezione: scene consecutive con lo stesso
    // `section` sono UNA sezione spezzata in parti, e ogni parte ha il suo
    // compito nell'arco. Si calcola dalle posizioni, non dal beat: il beat è
    // un'etichetta per gli occhi, l'ordine è il fatto.
    const parti = new Map<number, { k: number; n: number }>();
    for (let i = 0; i < scene.length; ) {
      let j = i;
      while (j + 1 < scene.length && scene[j + 1].section != null && scene[j + 1].section === scene[i].section) j++;
      const n = j - i + 1;
      for (let k = 0; k < n; k++) parti.set(scene[i + k].id, { k: k + 1, n });
      i = j + 1;
    }

    // Il briefing per sezione: obiettivo, regola, concetto e budget di parole.
    // È questa lista che rende il risultato utilizzabile invece che generico.
    // Per una battuta dentro una sezione profonda, il compito NON è «continua»:
    // è la voce dell'arco che le spetta — la profondità è sapere cosa deve
    // ottenere ogni pezzo, non parlare più a lungo.
    const briefing = daScrivere.map((s) => {
      const sez = sezioneDiScena(s.section, s.beat);
      const b = parolePerDurata(s.duration_s || 8, LING);
      const p = parti.get(s.id);
      const compito = p && p.n > 1 ? sez?.arco?.[p.k - 1] : undefined;
      return [
        `— SEZIONE ${s.idx}: ${sez?.label ?? s.beat ?? "scena"} (id ${s.id}, ${s.duration_s || 8}s)${p && p.n > 1 ? ` — battuta ${p.k} di ${p.n}` : ""}`,
        sez ? `  obiettivo: ${sez.obiettivo}` : "",
        sez ? `  regola: ${sez.regola}` : "",
        sez ? `  concetto da far passare: ${sez.concetto}` : "",
        compito ? `  compito di QUESTA battuta: ${compito}` : "",
        p && p.n > 1 ? `  legatura: le ${p.n} battute sono UN discorso — questa continua la precedente senza ripartire dall'aggancio né riassumerla, e porge la frase alla successiva.` : "",
        sez ? `  clip consigliata: ${sez.clip}` : "",
        `  budget parole: ${b.min}-${b.max} (la durata non regge di più)`,
      ].filter(Boolean).join("\n");
    }).join("\n\n");

    const contesto_scene = scene
      .map((s) => `${s.idx}. ${sezioneDiScena(s.section, s.beat)?.label ?? s.beat ?? "scena"}${(s.speech ?? "").trim() ? `: «${s.speech!.trim()}»` : " — DA SCRIVERE"}`)
      .join("\n");

    const tool = {
      name: "copy",
      description: "Il copy delle sezioni richieste.",
      input_schema: {
        type: "object",
        properties: {
          sezioni: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "number", description: "L'id della scena, come nel briefing" },
                varianti: {
                  type: "array",
                  description: `Esattamente ${nVarianti} versioni diverse fra loro, non riformulazioni della stessa.`,
                  items: {
                    type: "object",
                    properties: {
                      speech: { type: "string", description: `Parlato in ${nomeLingua(LING)}. Rispetta il budget di parole della sezione.` },
                      regia: { type: "string", description: "IN ENGLISH for the video model: shot, setting, action, light. Never describe the face." },
                      mani: {
                        type: "string", enum: ["prodotto", "libere"],
                        description: "Cosa fanno le mani in questa scena: «prodotto» se chi parla lo tiene e lo mostra, «libere» se gesticola e basta. Va SEMPRE dichiarato: senza, il modello mette in mano qualcosa a caso — spesso un prodotto che non è il nostro.",
                      },
                      emozione: {
                        type: "string", enum: EMOZIONI.map((e) => e.id),
                        description: "Lo stato d'animo visibile addosso a chi parla in questa scena.",
                      },
                      ripresa: {
                        type: "string", enum: ["parlato", "broll"],
                        description: "Come si vede la scena: «parlato» è il personaggio in camera che dice la battuta; «broll» è un INSERTO — prodotto, schermata, dettaglio, metafora visiva — con la battuta in voce fuori campo. Scegli «broll» quando l'argomento si DIMOSTRA meglio di quanto si dica (il prodotto in azione, il prima/dopo, il meccanismo, una prova a schermo): un'ad tutta in camera è un monologo, gli inserti sono il respiro. Non più di un broll ogni 2-3 scene parlate.",
                      },
                      ...(due ? {
                        chi: {
                          type: "string", enum: ["conduce", "risponde"],
                          description: `Chi dice questa battuta: «conduce» è ${due.conduce}${nomeHost ? ` (${nomeHost})` : ""} — fa la domanda, incalza, riassume, e NON vende mai; «risponde» è ${due.risponde}${nomeOspite ? ` (${nomeOspite})` : ""}, che porta il contenuto e l'offerta.`,
                        },
                      } : {}),
                    },
                    required: ["speech", "regia", "mani", "emozione", "ripresa", ...(due ? ["chi"] : [])],
                  },
                },
              },
              required: ["id", "varianti"],
            },
          },
        },
        required: ["sezioni"],
      },
    };

    const system = [
      `Sei il direttore creativo di «${nomeBrand}». Il prodotto, il mercato e il cliente sono descritti nel CONTESTO dalla Bibbia: non inventarli e non confonderli con altri.`,
      rigaTipo,
      "Scrivi il copy di SINGOLE SEZIONI di un'ad, non un'ad intera: ogni sezione ha un obiettivo preciso nella vendita e va scritta per ottenere QUELLO, non per essere carina.",
      // Il metodo, in tre regole — argomento prima delle parole:
      "PRIMA L'ARGOMENTO, POI LE PAROLE: ogni sezione porta chi guarda un passo più vicino alla credenza che deve avere prima dell'offerta. Se una frase non fa avanzare l'argomento, non va scritta meglio: va tolta.",
      "LA LINGUA È QUELLA DEL CLIENTE: dove la Bibbia riporta le parole con cui il cliente descrive il suo problema (avatar, recensioni), usa QUELLE — la lingua del cliente convince, quella da azienda no.",
      "IL MECCANISMO È UNICO: il problema ha un meccanismo preciso e la soluzione pure. «Funziona meglio» non è un argomento; «tiene la mandibola avanti, così la via aerea resta aperta» lo è. Se il meccanismo non sta nel contesto, scrivi la sezione in modo che regga senza inventarlo.",
      "Lo speech è ciò che il pubblico SENTE: parlato vero, frasi corte, nessuna promessa che il prodotto non mantiene. Il visivo può essere estremo, il copy resta sobrio: la metafora è la controfigura della promessa.",
      "IL B-ROLL È UNA DECISIONE, NON UN CASO: quando l'argomento si dimostra meglio di quanto si dica — il prodotto in azione, il meccanismo, una schermata, il prima/dopo — la scena è «broll»: l'inserto si vede, la battuta va in voce fuori campo, e la regia descrive l'INSERTO (mai il personaggio che parla). Il resto resta «parlato» in camera.",
      istruzioneLingua(LING),
      // Lingua e mercato possono divergere di proposito (si gira in inglese e
      // si doppia in italiano): il parlato segue la lingua, ma valuta, prezzi
      // e riferimenti restano del mercato — un'ad in inglese che parla in
      // dollari a un pubblico italiano si tradisce alla prima cifra.
      ...(prog.mercato && prog.mercato !== LING
        ? [`IL MERCATO È ${nomeLingua(prog.mercato).toUpperCase()}: la lingua del parlato è un'altra di proposito (verrà doppiata), ma valuta, prezzi, riferimenti culturali e contesto d'acquisto restano quelli del mercato ${nomeLingua(prog.mercato)}. Non convertire gli euro, non spostare la scena in un altro paese.`]
        : []),
      "Il budget di parole è un vincolo tecnico, non un consiglio: oltre quel numero il modello video accelera il parlato o taglia la frase.",
      "Quando una sezione è spezzata in più battute, ognuna svolge il SUO compito dichiarato nel briefing e le battute insieme sono un discorso solo: chi le ascolta di fila non deve sentire il punto di giuntura.",
      "La regia è per i modelli video e va in INGLESE. Mai descrivere il volto: ci pensano le foto dell'avatar.",
      "Dichiara SEMPRE mani ed emozione di ogni scena: sono impostazioni tecniche senza le quali la clip non parte, e sceglierle è parte dello scrivere la scena — non un dettaglio da rimandare.",
      due
        ? `FORMATO A DUE VOCI (${due.conduce}${nomeHost ? ` = ${nomeHost}` : ""} e ${due.risponde}${nomeOspite ? ` = ${nomeOspite}` : ""}): scrivi un'INTERVISTA vera, non un monologo spezzato a metà. Chi conduce fa domande corte e specifiche, incalza («e questo cosa cambia?»), riassume per il pubblico — e non vende MAI: se lodasse il prodotto smetterebbe di essere credibile, e con lui tutta l'ad. Chi risponde porta il contenuto, il meccanismo e l'offerta. Ogni domanda deve APRIRE la risposta che viene dopo: una domanda che non serve a niente si sente subito. Alterna, ma non a turni fissi — le risposte importanti possono durare più battute.`
        : "",
      "Non inventare MAI numeri, studi, testimonianze o premi: se una sezione li richiede e non li trovi nel contesto, scrivi il copy in modo che funzioni senza dati inventati.",
      buchiBibbia,
      `Formato dell'ad: ${stile.nome} — ${stile.quando}`,
      flow ? `Flow di vendita: ${flow.nome} (${flow.fonte}).` : "",
      angolo ? `ANGOLO da tenere in tutte le sezioni: ${angolo}` : "",
    ].filter(Boolean).join(" ");

    let json: {
      content?: { type: string; name?: string; input?: { sezioni?: { id: number; varianti: VarianteAI[] }[] } }[];
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    };
    try {
      json = await chiamaClaude<typeof json>({
        fonte: "studio-flow-scrivi", ref: pid, apiKey, uscita: { pubblico: LING },
        body: {
          model, max_tokens: 4000, system,
          tools: [tool], tool_choice: { type: "tool", name: "copy" },
          messages: [{
            role: "user",
            content: [
              contesto ? `CONTESTO (dalla Bibbia di ${nomeBrand}):\n${contesto}` : "",
              `L'AD INTERA, per non ripetersi e per attaccarsi a ciò che c'è già:\n${contesto_scene}`,
              prog.reference_transcript?.trim() ? `AD DI RIFERIMENTO (ispirazione, non da tradurre):\n${prog.reference_transcript.trim().slice(0, 3000)}` : "",
              `SEZIONI DA SCRIVERE (${nVarianti} variant${nVarianti === 1 ? "e" : "i"} ciascuna):\n${briefing}`,
            ].filter(Boolean).join("\n\n"),
          }],
        },
      });
      if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }

    const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "copy");
    const out = blocco?.input?.sezioni ?? [];
    if (out.length === 0) return NextResponse.json({ ok: false, error: "Il modello non ha prodotto copy: riprova" }, { status: 502 });

    // Scrittura + rilettura: la prima variante entra nella scena, tutte
    // restano disponibili per il confronto.
    const esito: { id: number; parole: number; stato: string; nota: string }[] = [];
    for (const s of out) {
      const scena = daScrivere.find((x) => x.id === Number(s.id));
      if (!scena) continue;
      const varianti = (s.varianti ?? []).filter((v) => (v.speech ?? "").trim());
      if (varianti.length === 0) continue;
      const prima = varianti[0];
      // Le mani e l'emozione le decide chi scrive la scena, non chi la guarda
      // dopo: erano i due campi che restavano vuoti e fermavano «Genera tutto»
      // («la clip non parte»). Chi ha appena scritto la battuta sa se il
      // prodotto è in mano meglio di chiunque lo apra domani.
      const maniOk = ["prodotto", "libere"].includes(String(prima.mani ?? ""));
      const emoOk = EMOZIONI.some((e) => e.id === prima.emozione);
      // Chi parla porta la sua faccia: senza, l'intervista la fa una persona
      // sola che si risponde da sola — e si vede al primo stacco.
      const avatarScena = due
        ? (prima.chi === "conduce" ? prog.host_avatar_id : prog.avatar_id) ?? null
        : null;
      await supabase.from("studio_scenes").update({
        speech: (prima.speech ?? "").trim(),
        prompt: (prima.regia ?? "").trim(),
        shot: maniOk ? prima.mani : "libere",
        mood: emoOk ? prima.emozione : null,
        // Il b-roll deciso da chi scrive: la clip nasce MUTA (l'inserto si
        // vede, nessuno parla in camera) e la battuta va in voce fuori campo
        // — voce unica o traccia di scena, dal montaggio.
        audio_mode: prima.ripresa === "broll" ? "muta" : "auto",
        ...(avatarScena ? { avatar_id: avatarScena } : {}),
        variants: varianti,
        updated_at: new Date().toISOString(),
      }).eq("id", scena.id).eq("brand", (await brandAttivo()));

      // La durata segue il copy: e' l'unico modo perche' il budget di parole
      // sia rispettato invece che solo segnalato.
      const durataGiusta = durataPerSpeech(prima.speech ?? "");
      if (durataGiusta !== scena.duration_s) {
        await supabase.from("studio_scenes").update({ duration_s: durataGiusta }).eq("id", scena.id);
      }
      const v = verificaSpeech(prima.speech ?? "", durataGiusta);
      esito.push({ id: scena.id, parole: v.parole, stato: v.stato, nota: v.messaggio });
    }

    const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);

    // Scritto il copy, la direzione si chiude da sola: chi parla è appena
    // stato deciso battuta per battuta, ed è il momento in cui volto, voce e
    // luogo vanno sulle scene — non dopo, quando le clip sono già partite.
    const dir = await completaProgetto(pid).catch(() => null);

    // I b-roll, se il brand li vuole sempre: l'unica cosa che il preset può
    // dire qui è «cercali», non «mettili» — dove servono lo decide comunque
    // la regola, e su una battuta emotiva un inserto toglie la faccia di chi
    // parla. Non blocca la risposta: è un di più che arriva o non arriva.
    const pres = await leggiPreset().catch(() => null);
    let brollCreati: number | null = null;
    if (pres?.broll) {
      const r = await proponiBroll(pid, pres.broll_max ?? 4).catch(() => null);
      brollCreati = r?.ok ? r.creati : null;
    }

    return NextResponse.json({
      ok: true, scritte: esito.length, esito, tokens,
      angolo: angolo || null, angolo_da: angoloDa || null,
      fuori_budget: esito.filter((e) => e.stato === "lungo").length,
      direzione: dir ? { completate: dir.scritte, resta: dir.resta, bloccanti: dir.bloccanti } : null,
      broll: brollCreati,
    });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
