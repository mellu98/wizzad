import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { stileById } from "@/lib/studio/styles";
import { parolePerDurata, verificaSpeech, durataPerSpeech } from "@/lib/studio/prompting";
import { istruzioneLingua, nomeLingua } from "@/lib/lingue";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { brandAttivo } from "@/lib/brand";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { bibbiaFolderDiProgetto } from "@/lib/studio/bibbia-scope";
import { componiRegia, type LayoutScena } from "@/lib/studio/composizione";
import { deduciMani } from "@/lib/studio/mani";
import { EMOZIONI } from "@/lib/studio/emozioni";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// L'adattatore: dal transcript dell'ad di riferimento (di solito inglese)
// allo storyboard italiano di ONYX.
//
// Non è una traduzione: un'ad americana tradotta letteralmente suona
// americana. È un adattamento — stessi beat che funzionano, riferimenti
// culturali nostri, e il prodotto è il nostro.
//
// Due lingue, due destinatari: lo SPEECH in italiano (lo sente il pubblico),
// la REGIA in inglese (la leggono i modelli video, che la seguono meglio).

type SplitOut = { sinistra?: string; destra?: string; personaggio_sinistra?: string; personaggio_destra?: string; disposizione?: string; stato_sinistra?: string; stato_destra?: string };
type SceneOut = { beat?: string; speech?: string; regia?: string; durata?: number; split?: SplitOut };

// La scena a due mondi si riconosce dal contenuto («stacco tra i due»,
// confronto, prima/dopo): quando l'AI la vede, compila `split` e la scena
// nasce GIÀ composta — layout salvato e regia scritta dallo stesso
// compositore deterministico del popup, non da una descrizione libera.
const SPLIT_SCHEMA = {
  type: "object",
  description: "SOLO se la scena mostra DUE mondi o stati CONTEMPORANEAMENTE (confronto, stacco fra due, prima/dopo, oppure il sogno/desiderio sullo sfondo). Altrimenti va omessa.",
  properties: {
    disposizione: { type: "string", enum: ["affiancati", "profondita"], description: "affiancati = split-screen a due metà (mondi separati). profondita = STESSO spazio: davanti chi vive il problema, sullo sfondo la situazione desiderata o il contrasto." },
    sinistra: { type: "string", description: "IN ENGLISH: metà sinistra (affiancati) oppure il PRIMO PIANO (profondita): ambiente, azione, luce" },
    destra: { type: "string", description: "IN ENGLISH: metà destra (affiancati) oppure lo SFONDO (profondita)" },
    personaggio_sinistra: { type: "string", description: "Il NOME del personaggio a sinistra / in primo piano, se c'è (es. 'Marco')" },
    personaggio_destra: { type: "string", description: "Il NOME del personaggio a destra / sullo sfondo, se c'è" },
    stato_sinistra: { type: "string", enum: EMOZIONI.map((e) => e.id), description: "Lo stato d'animo del personaggio a sinistra / in primo piano, se evidente dal copy (es. 'esausto')" },
    stato_destra: { type: "string", enum: EMOZIONI.map((e) => e.id), description: "Lo stato d'animo del personaggio a destra / sullo sfondo, se evidente (es. 'sereno')" },
  },
  required: ["sinistra", "destra"],
};

/** Il personaggio nominato dall'AI → l'avatar reale, per nome (o niente). */
function abbinaAvatar(nome: string | undefined, avatars: { id: number; name: string }[]): number | null {
  const n = (nome ?? "").trim().toLowerCase();
  if (!n) return null;
  const hit = avatars.find((a) => a.name.toLowerCase().includes(n) || n.includes(a.name.toLowerCase()));
  return hit?.id ?? null;
}

/** Da `split` dell'AI alla struttura del compositore + regia composta. */
function layoutDaSplit(split: SplitOut, avatars: { id: number; name: string }[]): { layout: LayoutScena; regia: string } {
  const layout: LayoutScena = {
    tipo: split.disposizione === "profondita" ? "profondita" : "split",
    divisorio: 50,
    sinistra: { avatar_id: abbinaAvatar(split.personaggio_sinistra, avatars), descrizione: (split.sinistra ?? "").trim(), mood: EMOZIONI.some((e) => e.id === split.stato_sinistra) ? split.stato_sinistra : null },
    destra: { avatar_id: abbinaAvatar(split.personaggio_destra, avatars), descrizione: (split.destra ?? "").trim(), mood: EMOZIONI.some((e) => e.id === split.stato_destra) ? split.stato_destra : null },
    posizioni: { davanti: { x: 35, y: 62 }, dietro: { x: 70, y: 32 } },
    elementi: [],
  };
  const nomi = Object.fromEntries(avatars.map((a) => [a.id, a.name]));
  return { layout, regia: componiRegia(layout, nomi) };
}

export async function POST(req: Request) {
  let body: {
    progetto_id?: number; azione?: string; testo?: string; secondi?: number;
    scena_id?: number; forza?: boolean;
    /**
     * L'idea creativa da INTEGRARE nella regia esistente.
     *
     * Non sostituisce la regia e non è una direttiva appesa al prompt: viene
     * tradotta nel linguaggio visivo di quella scena, e il risultato è testo
     * che puoi rileggere e correggere prima di pagare un frame. È la
     * differenza fra dirigere e sperare.
     */
    idea?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects")
    .select("id, name, angle, brief, style, reference_transcript")
    .eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
  const prog = pr.data as { id: number; name: string; angle: string | null; brief: string | null; style: string | null; reference_transcript: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  // La fonte può essere il transcript del riferimento OPPURE un copione
  // scritto da zero e passato qui per l'adattamento: stessa macchina.
  const transcript = (String(body.testo ?? "").trim() || (prog.reference_transcript ?? "")).trim();

  // In che lingua esce: quella del progetto, altrimenti quella del brand.
  const LING = await linguaProgetto(pid);

  // La durata clip scelta comanda il budget parole di ogni scena.
  const secondiScena = Math.min(Math.max(Number(body.secondi) || 8, 2), 15);

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";

  // Le regie delle scene già divise: il copione è stato spezzato parola per
  // parola, e ogni pezzo deve avere la sua scena di riferimento. Una chiamata
  // sola per tutte — l'AI legge la sequenza intera e scrive regie che si
  // seguono, invece di sette inquadrature scollegate.
  if (body.azione === "regie") {
    const stileR = stileById(prog.style);
    const scRes = await supabase.from("studio_scenes")
      .select("id, idx, speech, prompt, duration_s, avatar_id, luogo_id, mood, beat, layout, shot")
      .eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx");
    const tutte = (scRes.data as { id: number; idx: number; speech: string | null; prompt: string | null; duration_s: number; avatar_id: number | null; luogo_id: number | null; mood: string | null; beat: string | null; layout: unknown; shot: string | null }[]) ?? [];
    // Le mani le decide chi scrive la regia, non un menu a parte: il regista
    // sa se in quell'inquadratura il prodotto è in mano. Per un infobusiness
    // non c'è un prodotto, e la risposta è sempre «libere».
    const accMani = await supabase.from("accounts").select("tipo_attivita").eq("brand", (await brandAttivo())).maybeSingle();
    const tipoAttivita = (accMani.data as { tipo_attivita: string | null } | null)?.tipo_attivita ?? null;
    const infobusiness = String(tipoAttivita ?? "").toLowerCase() === "infobusiness";
    const conCopy = tutte.filter((s) => (s.speech ?? "").trim());
    // Tre modi: default = solo le scene senza regia; forza = riscrive anche
    // quelle che ce l'hanno (il copy è cambiato); scena_id = una sola.
    const soloId = Number(body.scena_id) || null;
    // L'idea creativa vale su UNA scena: integrarla in tutte significherebbe
    // la stessa trovata ripetuta otto volte, che è il contrario di un'idea.
    const idea = soloId ? String(body.idea ?? "").trim().slice(0, 600) : "";
    const daFare = conCopy.filter((s) =>
      soloId ? s.id === soloId : (body.forza === true || !(s.prompt ?? "").trim()));
    if (daFare.length === 0) return NextResponse.json({ ok: true, n: 0, nota: "Tutte le scene con copy hanno già la regia" });

    // Il cast e i set REALI del brand: l'AI sceglie da qui per nome (enum),
    // così «Marco» diventa l'avatar Marco e «ristorante 1» il luogo vero —
    // mai un nome inventato.
    const brandR = await brandAttivo();
    const [avResR, luResR] = await Promise.all([
      supabase.from("studio_avatars").select("id, name, description").eq("brand", brandR),
      supabase.from("studio_luoghi").select("id, name, description").eq("brand", brandR),
    ]);
    const avatars = (avResR.data as { id: number; name: string; description: string | null }[]) ?? [];
    const luoghi = (luResR.data as { id: number; name: string; description: string | null }[]) ?? [];

    const toolRegie = {
      name: "regie",
      description: "Una regia per ogni scena indicata, con il suo assetto.",
      input_schema: {
        type: "object",
        properties: {
          regie: {
            type: "array",
            items: {
              type: "object",
              properties: {
                idx: { type: "number", description: "L'indice della scena, esattamente come fornito" },
                regia: { type: "string", description: "IN ENGLISH, for the video model, in THIS order: [SHOT] what we see → how it is framed → the action → the light. Never describe the face (the avatar reference handles it). One camera move per scene. Reuse the established setting when the copy stays in the same place." },
                ...(avatars.length ? { personaggio: { type: "string", enum: avatars.map((a) => a.name), description: "Chi compare in scena, SOLO se il copy lo dice o lo implica chiaramente. Ometti se non c'è nessuno o è ambiguo." } } : {}),
                ...(luoghi.length ? { luogo: { type: "string", enum: luoghi.map((l) => l.name), description: "Il luogo ricorrente dove la scena si svolge, SOLO se il copy lo dice o lo implica. Ometti se non è uno dei luoghi." } } : {}),
                emozione: { type: "string", enum: EMOZIONI.map((e) => e.id), description: "Lo stato d'animo dominante della scena, se evidente dal copy. Ometti se neutro." },
                ...(infobusiness ? {} : { mani: { type: "string", enum: ["prodotto", "libere"], description: "Cosa fanno le mani in QUESTA inquadratura: «prodotto» solo se il copy o la regia lo mostrano in mano; altrimenti «libere» (nessun oggetto)." } }),
                beat: { type: "string", enum: ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"], description: "Il ruolo di questa scena nella vendita, dedotto dal copy." },
                split: SPLIT_SCHEMA,
              },
              required: ["idx", "regia"],
            },
          },
        },
        required: ["regie"],
      },
    };
    let jsonR: { content?: { type: string; name?: string; input?: { regie?: { idx?: number; regia?: string }[] } }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    try {
      jsonR = await chiamaClaude<typeof jsonR>({
        fonte: "studio-regie", ref: pid, apiKey, uscita: "motore",
        body: {
          model, max_tokens: 4000,
          // Brand-NEUTRO: questo regista lavora per ogni tenant. Il prodotto
          // lo dicono progetto, angolo e copy — non un nome cablato nel codice.
          system:
            `Sei il regista di ads a risposta diretta. Progetto: «${prog.name}». Ricevi lo speech di ogni scena, in sequenza, e scrivi la REGIA di ognuna: in INGLESE, per i modelli video, in QUEST'ORDINE — cosa si vede, come è inquadrato, l'azione, la luce. Mai descrivere il volto (lo tengono le foto di riferimento). Una mossa di camera per scena. Le regie devono LEGARSI: stessa ambientazione finché il copy resta nello stesso posto, progressione visiva che segue la vendita, e ogni regia deve reggere come singolo fotogramma forte. ` +
            "Oltre alla regia dichiari l'ASSETTO della scena: se il copy nomina o implica un personaggio o un luogo del cast disponibile, mettilo in `personaggio` e `luogo` (mai nomi fuori elenco); lo stato d'animo dominante in `emozione`. " +
            "Se una scena mostra DUE mondi o personaggi contemporaneamente (confronto, stacco fra due, prima/dopo) compila anche `split`: la scena verrà composta come split-screen in automatico. " +
            (idea
              ? "Per la scena marcata riceverai la REGIA ATTUALE e un'IDEA CREATIVA del regista: il tuo lavoro è integrare l'idea in quella regia, non riscriverla da zero. Conserva ambiente, luce, palette, inquadratura e personaggi; cambia solo ciò che l'idea richiede, e traducila in cose che si vedono. "
              : "") +
            `Formato dell'ad: ${stileR.nome} — ${stileR.quando}` + (prog.angle ? ` Angolo: ${prog.angle}.` : ""),
          tools: [toolRegie], tool_choice: { type: "tool", name: "regie" },
          messages: [{
            role: "user",
            // Il modello vede TUTTA la sequenza (per legare le regie), ma
            // scrive solo per le scene marcate: le altre sono contesto.
            content:
              (avatars.length ? `PERSONAGGI DISPONIBILI: ${avatars.map((a) => `${a.name}${a.description ? ` — ${a.description.slice(0, 90)}` : ""}`).join("; ")}\n` : "") +
              (luoghi.length ? `LUOGHI DISPONIBILI: ${luoghi.map((l) => `${l.name}${l.description ? ` — ${l.description.slice(0, 90)}` : ""}`).join("; ")}\n` : "") +
              "\nLA SEQUENZA COMPLETA (contesto):\n" +
              conCopy.map((s) => {
                const daScrivere = daFare.some((d) => d.id === s.id);
                const marca = daScrivere ? " [SCRIVI LA REGIA]" : "";
                // Con un'idea creativa la regia della scena target si passa
                // INTERA: è la base da integrare, non un contesto da evitare.
                // Senza idea resta nascosta, così il modello la riscrive da
                // capo sul copy invece di ricopiarla.
                const regiaEsistente = (s.prompt ?? "").trim()
                  ? (daScrivere && idea
                      ? `\n   REGIA ATTUALE, da conservare e integrare:\n   ${(s.prompt as string).trim()}`
                      : !daScrivere ? ` — regia esistente: ${(s.prompt as string).slice(0, 120)}` : "")
                  : "";
                return `Scena ${s.idx} · ${s.duration_s}s${marca} — SPEECH: "${(s.speech as string).trim()}"${regiaEsistente}`;
              }).join("\n") +
              `\n\nScrivi la regia SOLO per le scene marcate [SCRIVI LA REGIA] (${daFare.map((d) => d.idx).join(", ")}), coerente con le regie esistenti attorno.` +
              (idea
                ? `\n\nIDEA CREATIVA DEL REGISTA, da integrare nella regia attuale: «${idea}»\n` +
                  "Parti dalla REGIA ATTUALE e tienila: ambiente, luce, palette, inquadratura e personaggi restano quelli. " +
                  "Aggiungi o modifica SOLO ciò che serve per realizzare l'idea, tradotta in cose che si vedono — un'azione, un oggetto, un movimento di camera, un cambio di luce. " +
                  "Se l'idea contraddice il copy della scena, vince il copy: l'idea si realizza nel modo che non lo smentisce. " +
                  "Non aggiungere testo o scritte in scena, e non descrivere il volto."
                : ""),
          }],
        },
      });
      if (jsonR.error) throw new Error(jsonR.error.message ?? "Errore API Claude");
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
    const bloccoR = (jsonR.content ?? []).find((b) => b.type === "tool_use" && b.name === "regie");
    const regie = ((bloccoR?.input?.regie ?? []) as { idx?: number; regia?: string; personaggio?: string; luogo?: string; emozione?: string; beat?: string; mani?: string; split?: SplitOut }[])
      .filter((r) => typeof r.idx === "number" && (r.regia ?? "").trim());

    // L'assetto si SISTEMA, non si prepotenzia: volto, luogo ed emozione
    // vengono compilati solo dove sono vuoti — una scelta fatta a mano non
    // si sovrascrive. I secondi invece si correggono quando il copy non ci
    // sta (il caso dell'avviso rosso): la durata giusta è deterministica,
    // dalla tabella parole→secondi, non un'opinione del modello.
    let scritte = 0; let splitAuto = 0; let volti = 0; let luoghiSet = 0; let emozioni = 0; let durate = 0; let blocchi = 0;
    for (const r of regie) {
      const scena = daFare.find((s) => s.idx === r.idx);
      if (!scena) continue;
      // Split riconosciuto → la scena nasce già composta: layout + regia dallo
      // stesso compositore del popup. Altrimenti la regia libera, e il layout
      // segue: una regia riscritta senza split torna standard.
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (r.split?.sinistra && r.split?.destra) {
        const { layout, regia } = layoutDaSplit(r.split, avatars);
        patch.layout = layout; patch.prompt = regia; splitAuto += 1;
      } else if (idea && scena.layout) {
        // Integrando un'idea in una scena GIÀ composta, il layout non si
        // tocca. Azzerarlo staccherebbe in silenzio le foto del secondo
        // personaggio (è il layout che le allega etichettate per lato), e la
        // regia split-screen verrebbe generata con un volto solo — un danno
        // che si scopre guardando il frame.
        patch.prompt = (r.regia as string).trim();
      } else {
        patch.prompt = (r.regia as string).trim(); patch.layout = null;
      }
      if (!scena.avatar_id && r.personaggio) {
        const hit = abbinaAvatar(r.personaggio, avatars);
        if (hit) { patch.avatar_id = hit; volti += 1; }
      }
      if (!scena.luogo_id && r.luogo) {
        const hit = luoghi.find((l) => l.name.toLowerCase() === r.luogo!.trim().toLowerCase())
          ?? luoghi.find((l) => l.name.toLowerCase().includes(r.luogo!.trim().toLowerCase()));
        if (hit) { patch.luogo_id = hit.id; luoghiSet += 1; }
      }
      if (!scena.mood && r.emozione && EMOZIONI.some((e) => e.id === r.emozione)) {
        patch.mood = r.emozione; emozioni += 1;
      }
      // Le mani: una scelta fatta a mano resta; dove non c'era, si scrive
      // quella dedotta (dal regista, o dalla regola pura come ripiego).
      const sceltaMani = String(scena.shot ?? "");
      if (sceltaMani !== "prodotto" && sceltaMani !== "libere") {
        patch.shot = deduciMani({
          scelta: r.mani === "prodotto" || r.mani === "libere" ? r.mani : null,
          speech: scena.speech, regia: String(patch.prompt ?? r.regia ?? ""),
          tipoAttivita, prodottoComeVolto: !!stileR.prodottoComeVolto,
        }).mani;
      }
      // Il tipo di blocco: la scena senza etichetta prende il suo ruolo
      // nella vendita, dedotto dal copy. Un'etichetta gia' scelta resta.
      if (!(scena.beat ?? "").trim() && (r.beat ?? "").trim()) {
        patch.beat = String(r.beat).trim().toLowerCase(); blocchi += 1;
      }
      const speechS = (scena.speech ?? "").trim();
      if (speechS && verificaSpeech(speechS, scena.duration_s || 8, LING).stato === "lungo") {
        patch.duration_s = Math.min(15, Math.max(2, durataPerSpeech(speechS, LING)));
        durate += 1;
      }
      const up = await supabase.from("studio_scenes").update(patch)
        .eq("id", scena.id).eq("brand", (await brandAttivo()));
      if (!up.error) scritte += 1;
    }
    const tokensR = (jsonR.usage?.input_tokens ?? 0) + (jsonR.usage?.output_tokens ?? 0);
    return NextResponse.json({
      ok: true, n: scritte, split: splitAuto, tokens: tokensR,
      assetto: { volti, luoghi: luoghiSet, emozioni, durate, blocchi },
    });
  }

  if (!transcript) return NextResponse.json({ ok: false, error: "Nessun testo: carica il riferimento nel tab Riferimento, o scrivi il copione nella Lavagna" }, { status: 400 });

  // Il copy completo rifatto: dal transcript del riferimento (o da un testo
  // passato) esce UN testo continuo adattato per ONYX — non scene, non regie.
  // Va nella textarea del copione, si legge, si corregge, si approva. La
  // divisione è il passo dopo, e parte dal testo approvato.
  if (body.azione === "riscrivi") {
    const stileR = stileById(prog.style);
    let jsonS: { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    try {
      jsonS = await chiamaClaude<typeof jsonS>({
        fonte: "studio-riscrivi", ref: pid, apiKey, uscita: { pubblico: LING },
        body: {
          model, max_tokens: 4000,
          system:
            `Sei il direttore creativo del brand (progetto: «${prog.name}»). ` +
            "Ricevi il transcript di un'ad vincente e lo RISCRIVI per intero per il tuo prodotto e il tuo mercato: un testo continuo, parlato, dall'hook alla CTA. " +
            "Stessi beat che funzionano, ma NON tradurre — riscrivi come parlerebbe una persona di quel mercato. " +
            "Frasi corte (si spezzerà in clip), zero claim medici assoluti. " +
            istruzioneLingua(LING) + " " +
            `Formato dell'ad: ${stileR.nome}.` + (prog.angle ? ` Angolo: ${prog.angle}.` : "") +
            " Rispondi SOLO col copione riscritto, senza titoli né commenti.",
          messages: [{ role: "user", content: transcript.slice(0, 8000) }],
        },
      });
      if (jsonS.error) throw new Error(jsonS.error.message ?? "Errore API Claude");
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
    const testoR = ((jsonS.content ?? []).find((b) => b.type === "text")?.text ?? "").trim();
    if (!testoR) return NextResponse.json({ ok: false, error: "Riscrittura vuota: riprova" }, { status: 502 });
    const tokensS = (jsonS.usage?.input_tokens ?? 0) + (jsonS.usage?.output_tokens ?? 0);
    return NextResponse.json({ ok: true, testo: testoR, tokens: tokensS });
  }

  // La traduzione fedele: per CAPIRE cosa dice l'ad prima di decidere cosa
  // tenerne. È un'altra cosa dall'adattamento, che riscrive — qui si traduce
  // e basta, e il risultato resta salvato sul progetto.
  if (body.azione === "traduci") {
    let jsonT: { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    try {
      jsonT = await chiamaClaude<typeof jsonT>({
        fonte: "studio-traduci", ref: pid, apiKey, uscita: { pubblico: LING },
        body: {
          model, max_tokens: 3000,
          system:
            // La traduzione la legge il CEO, non il pubblico: resta in
            // italiano anche quando l'ad uscirà in tedesco.
            "Traduci fedelmente in italiano il transcript di questa pubblicità. Fedele significa: stesso contenuto, stesso tono, stesse promesse — niente adattamenti, niente tagli, niente aggiunte. Serve a capire esattamente cosa dice l'originale. Rispondi SOLO con la traduzione, senza premesse né commenti.",
          messages: [{ role: "user", content: transcript.slice(0, 8000) }],
        },
      });
      if (jsonT.error) throw new Error(jsonT.error.message ?? "Errore API Claude");
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
    const traduzione = ((jsonT.content ?? []).find((b) => b.type === "text")?.text ?? "").trim();
    if (!traduzione) return NextResponse.json({ ok: false, error: "Traduzione vuota: riprova" }, { status: 502 });

    const up = await supabase.from("studio_projects")
      .update({ reference_translation: traduzione, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", (await brandAttivo()));
    if (up.error) return NextResponse.json({ ok: false, error: up.error.message }, { status: 500 });

    const tokensT = (jsonT.usage?.input_tokens ?? 0) + (jsonT.usage?.output_tokens ?? 0);
    return NextResponse.json({ ok: true, traduzione, tokens: tokensT });
  }

  // Lo script già scritto: tempi, descrizioni di scena, battute. Non è un
  // copione da dividere — è un'ad già progettata che va SMONTATA nei suoi
  // pezzi: le battute restano parola per parola (sono lo speech approvato),
  // le descrizioni visive diventano la regia in inglese, i timestamp le
  // durate. L'AI qui fa il parser, non l'autore.
  if (body.azione === "importa") {
    const stileI = stileById(prog.style);
    const toolImporta = {
      name: "script",
      description: "Lo script smontato in scene.",
      input_schema: {
        type: "object",
        properties: {
          scene: {
            type: "array",
            description: "Le scene nell'ordine dello script, TUTTE.",
            items: {
              type: "object",
              properties: {
                beat: { type: "string", description: "Etichetta breve della scena se lo script la dà (es. 'Marco', 'Il confronto', 'CTA'), altrimenti vuota." },
                speech: { type: "string", description: "SOLO il parlato, PAROLA PER PAROLA come nello script (le parti tra virgolette o chiaramente dette). MAI riscritto, mai riassunto. Vuoto se la scena è muta." },
                regia: { type: "string", description: "IN ENGLISH for the video model, translated from the scene's visual description: shot, setting, action, light. Never describe the face." },
                durata: { type: "number", description: "Secondi, dai timestamp dello script quando ci sono (es. (8-15) = 7). Altrimenti stimata dalle parole." },
                split: SPLIT_SCHEMA,
              },
              required: ["speech", "regia", "durata"],
            },
          },
        },
        required: ["scene"],
      },
    };
    let jsonI: { content?: { type: string; name?: string; input?: { scene?: (SceneOut & { beat?: string })[] } }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    try {
      jsonI = await chiamaClaude<typeof jsonI>({
        fonte: "studio-importa", ref: pid, apiKey, uscita: { pubblico: LING },
        body: {
          model, max_tokens: 8000,
          system:
            "Sei il parser di script pubblicitari dello Studio. Ricevi uno script GIÀ SCRITTO E APPROVATO, con eventuali timestamp, etichette di scena, descrizioni visive e battute. " +
            "Il tuo lavoro è SMONTARLO, non riscriverlo: lo speech resta parola per parola com'è nello script — è il testo approvato dal CEO, cambiarlo è un errore. " +
            "Se una scena dello script mostra DUE mondi o personaggi contemporaneamente (stacco fra due, confronto affiancato) compila anche `split`: verrà composta come split-screen in automatico. " +
            "Le descrizioni visive diventano la regia in inglese per i modelli video (mai descrivere il volto: lo tengono le foto di riferimento). I timestamp danno le durate. " +
            `Formato dell'ad: ${stileI.nome}.`,
          tools: [toolImporta], tool_choice: { type: "tool", name: "script" },
          messages: [{ role: "user", content: `LO SCRIPT:\n${transcript.slice(0, 8000)}\n\nSmontalo in scene.` }],
        },
      });
      if (jsonI.error) throw new Error(jsonI.error.message ?? "Errore API Claude");
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
    const bloccoI = (jsonI.content ?? []).find((b) => b.type === "tool_use" && b.name === "script");
    const sceneI = (bloccoI?.input?.scene ?? []).filter((s) => (s.regia ?? "").trim()).slice(0, 30);
    if (sceneI.length === 0) return NextResponse.json({ ok: false, error: "Nessuna scena riconosciuta nello script: controlla il formato o usa «Dividi»" }, { status: 502 });

    const brandCorrenteI = await brandAttivo();
    const avResI = await supabase.from("studio_avatars").select("id, name").eq("brand", brandCorrenteI);
    const avatarsI = (avResI.data as { id: number; name: string }[]) ?? [];
    await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", brandCorrenteI);
    const insI = await supabase.from("studio_scenes").insert(sceneI.map((s, i) => {
      // Lo split riconosciuto nello script: la scena nasce già composta.
      const conSplit = s.split?.sinistra && s.split?.destra ? layoutDaSplit(s.split, avatarsI) : null;
      return {
        brand: brandCorrenteI, project_id: pid, idx: i + 1,
        beat: (s.beat ?? "").trim() || null,
        speech: (s.speech ?? "").trim() || null,
        prompt: conSplit ? conSplit.regia : (s.regia ?? "").trim(),
        layout: conSplit ? conSplit.layout : null,
        duration_s: Math.min(Math.max(Number(s.durata) || secondiScena, 2), 30),
        status: "draft",
      };
    }));
    if (insI.error) return NextResponse.json({ ok: false, error: insI.error.message }, { status: 500 });
    await supabase.from("studio_projects").update({ status: "producing", updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", brandCorrenteI);

    const tokensI = (jsonI.usage?.input_tokens ?? 0) + (jsonI.usage?.output_tokens ?? 0);
    return NextResponse.json({
      ok: true, n: sceneI.length,
      totale_s: sceneI.reduce((t, s) => t + (Number(s.durata) || secondiScena), 0),
      tokens: tokensI,
    });
  }

  const stile = stileById(prog.style);

  // Il contesto brand: le sezioni compilate di posizionamento/prodotto/avatar,
  // tagliate — servono i fatti, non un romanzo nel prompt.
  const fidBibbia = await bibbiaFolderDiProgetto(pid);
  let bibQ = supabase.from("bibbia_sections").select("path, content").eq("brand", (await brandAttivo()));
  bibQ = fidBibbia ? bibQ.eq("folder_id", fidBibbia) : bibQ.is("folder_id", null);
  const bib = await bibQ;
  const contesto = (((bib.data as { path: string; content: string | null }[]) ?? [])
    .filter((s) => /^0[012]-/.test(s.path) && (s.content ?? "").trim())
    .map((s) => `## ${s.path}\n${(s.content ?? "").slice(0, 900)}`)
    .join("\n\n")).slice(0, 6000);

  // Che cosa è il brand: l'adattamento di un'ad da e-commerce a infobusiness
  // (o personal brand) cambia proprio le cose che il transcript dà per
  // scontate — il pacco, il prodotto in mano, la voce.
  const accTipo = await supabase.from("accounts").select("tipo_attivita").eq("brand", (await brandAttivo())).maybeSingle();
  const rigaTipo = istruzioneTipo((accTipo.data as { tipo_attivita: string | null } | null)?.tipo_attivita);

  const tool = {
    name: "storyboard",
    description: "Lo storyboard adattato per il nostro brand.",
    input_schema: {
      type: "object",
      properties: {
        scene: {
          type: "array",
          description: "Le scene, in ordine. QUANTE NE SERVONO per coprire TUTTO lo script: un'ad lunga produce più scene, mai comprimere o tagliare contenuto per stare in un numero. Tipicamente una scena ogni ~8 secondi di parlato.",
          items: {
            type: "object",
            properties: {
              beat: { type: "string", enum: ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"] },
              speech: { type: "string", description: `Parlato colloquiale in ${nomeLingua(LING)}. Max ~${parolePerDurata(secondiScena, LING).max} parole per scena da ${secondiScena} secondi. Adattato, non tradotto. Se un beat regge meno parole, la scena può essere più corta.` },
              regia: { type: "string", description: "IN ENGLISH, for the video model: shot, setting, action, light. Never describe the face (the avatar reference handles it)." },
              durata: { type: "number", description: `Secondi, default ${secondiScena}. Più corta se lo speech è breve.` },
              split: SPLIT_SCHEMA,
            },
            required: ["beat", "speech", "regia"],
          },
        },
      },
      required: ["scene"],
    },
  };

  const system =
    `Sei il direttore creativo del brand (progetto: «${prog.name}»). Il prodotto e il contesto sono quelli della Bibbia allegata. ` +
    (rigaTipo ? `${rigaTipo} ` : "") +
    "Ricevi il transcript di un'ad vincente di un competitor e lo ADATTI per il tuo prodotto e il tuo mercato: stessi beat che funzionano, ma NON tradurre letteralmente — riscrivi come parlerebbe una persona di quel mercato. " +
    "Lo speech è quello che il pubblico SENTE: colloquiale, frasi corte, zero claim medici assoluti (niente 'cura', 'elimina per sempre'). " +
    istruzioneLingua(LING) + " " +
    "La regia è per i modelli video e va in INGLESE: inquadratura, ambiente, azione, luce. Mai descrivere il volto. " +
    `Formato dell'ad: ${stile.nome} — ${stile.quando}` +
    (prog.angle ? ` Angolo scelto: ${prog.angle}.` : "");

  let json: { content?: { type: string; name?: string; input?: { scene?: SceneOut[] } }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-adatta", ref: pid, apiKey, uscita: { pubblico: LING },
      body: {
        // 8000: un'ad lunga produce tante scene, e 3000 token troncavano
        // l'output proprio sugli script che ne avevano più bisogno.
        model, max_tokens: 8000, system,
        tools: [tool], tool_choice: { type: "tool", name: "storyboard" },
        messages: [{
          role: "user",
          content:
            (contesto ? `CONTESTO DEL BRAND (dalla Bibbia):\n${contesto}\n\n` : "") +
            `TRANSCRIPT DELL'AD DI RIFERIMENTO:\n${transcript.slice(0, 8000)}\n\n` +
            "Adatta questo script per il nostro brand nello storyboard.",
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "storyboard");
  // Nessun tetto a 8: se il copy è più lungo dell'ad di riferimento, le scene
  // sono di più. Il limite a 30 è solo una rete contro output degenerati.
  const scene = (blocco?.input?.scene ?? []).filter((s) => (s.speech ?? "").trim() && (s.regia ?? "").trim()).slice(0, 30);
  if (scene.length === 0) return NextResponse.json({ ok: false, error: "Il modello non ha prodotto scene: riprova" }, { status: 502 });

  // Sostituisce lo storyboard (la UI chiede conferma prima). Le clip già
  // generate non si perdono: restano nella libreria del progetto.
  const brandCorrente = await brandAttivo();
  const avResA = await supabase.from("studio_avatars").select("id, name").eq("brand", brandCorrente);
  const avatarsA = (avResA.data as { id: number; name: string }[]) ?? [];
  await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", brandCorrente);
  const ins = await supabase.from("studio_scenes").insert(scene.map((s, i) => {
    const conSplit = s.split?.sinistra && s.split?.destra ? layoutDaSplit(s.split, avatarsA) : null;
    return {
      brand: brandCorrente, project_id: pid, idx: i + 1,
      beat: s.beat ?? null,
      speech: (s.speech ?? "").trim(),
      prompt: conSplit ? conSplit.regia : (s.regia ?? "").trim(),
      layout: conSplit ? conSplit.layout : null,
      duration_s: Math.min(Math.max(Number(s.durata) || secondiScena, 2), 30),
      status: "draft",
    };
  }));
  if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
  await supabase.from("studio_projects").update({ status: "producing", updated_at: new Date().toISOString() }).eq("id", pid);

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);

  return NextResponse.json({
    ok: true,
    scene: scene.map((s) => ({ beat: s.beat, speech: s.speech })),
    n: scene.length,
    tokens,
  });
}
