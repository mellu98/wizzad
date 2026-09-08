import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { callTool } from "@/lib/agents";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua, istruzioneLingua } from "@/lib/lingue";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { chiaveClaude, contestoMarca } from "@/lib/studio/statiche";
import { avviaImmagine, aggiornaJobInCorso } from "@/lib/studio/jobs";
import { etichettaRiferimenti } from "@/lib/studio/formati";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { bloccoLetteraNativa, controlla, type Specifica, type Rilievo } from "@/lib/studio/native-lettera";
import { cartellaPerNome, CARTELLA_NATIVE } from "@/lib/studio/cartelle";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

// Le native: una foto che sembra vera e un copy lungo che vende.
//
// Tre ingressi, una macchina:
//   - «clona»: si incolla il copy di una native che gira e si carica la sua
//     foto. Prima si SMONTA (specifica: struttura, narratore, voce, arco,
//     dove entra il prodotto, prove, chiusura, parole) — senza riscrivere —
//     poi si scrive la nostra con la stessa architettura, e la foto si rifà
//     con lo stesso «sembra vera» ma la nostra scena;
//   - «concetto»: si scrive un'idea (narratore, angolo, situazione) e il
//     copy nasce dalla dottrina e dalla Bibbia;
//   - «copy per una statica»: si carica un'immagine e si scrivono i testi
//     del post che la accompagnano.
//
// Il risultato si salva come lotto di statiche di tipo `nativa`: stessa
// libreria, stessa revisione (tenuta/scartata), stesso download.

type Body = {
  azione?: "analizza" | "scrivi" | "foto" | "copy_statica" | "stato" | "salva" | "leggi";
  id?: number; narratori?: string[];
  copy?: string; foto_url?: string; specifica?: Specifica; lettura_foto?: string;
  concetto?: string; narratore?: string; angolo?: string; alternative?: string; lingua?: string;
  formato?: string; modello?: string; prodotto?: boolean; job_id?: number;
  nome?: string; hook_varianti?: string[]; asset_id?: number; url?: string; titolo?: string; descrizione?: string;
  rilievi?: Rilievo[];
};

const SPEC_SCHEMA = {
  type: "object" as const,
  properties: {
    hook: { type: "string", description: "Cosa fa l'hook e come apre il buco (in italiano, non il testo)" },
    narratore: { type: "string", description: "Chi racconta: età, ruolo, situazione, a chi assomiglia" },
    voce: { type: "string", description: "Come parla: registro, ritmo, lunghezza delle frasi" },
    arco_emotivo: { type: "array", items: { type: "string" }, description: "Le emozioni in sequenza" },
    struttura: { type: "array", items: { type: "object", properties: { beat: { type: "string" }, cosa_fa: { type: "string" }, quota: { type: "number", description: "quota del testo, 0-1" } }, required: ["beat", "cosa_fa", "quota"] }, description: "I beat nell'ordine, con la loro quota" },
    ingresso_prodotto: { type: "number", description: "A che punto del testo entra il prodotto, 0-1" },
    prove: { type: "array", items: { type: "string" }, description: "Che tipo di prove usa (non i dati)" },
    chiusura: { type: "string", description: "Come chiude" },
    parole: { type: "number", description: "Quante parole ha" },
    alternative_screditate: { type: "array", items: { type: "string" }, description: "Le soluzioni che il testo scarta" },
    foto: { type: "string", description: "IN ENGLISH: what makes the photo look native — subject, framing, light, imperfections; what to keep, no brand, no text" },
  },
  required: ["hook", "narratore", "voce", "struttura", "ingresso_prodotto", "chiusura", "parole"],
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── Stato di una foto in generazione ────────────────────────────────────
  if (body.azione === "stato") {
    const id = Number(body.job_id);
    if (!id) return NextResponse.json({ ok: false, error: "job_id mancante" }, { status: 400 });
    await aggiornaJobInCorso(10).catch(() => null);
    const { data } = await supabase.from("studio_jobs").select("id, status, output, error").eq("id", id).eq("brand", BRAND).maybeSingle();
    const j = data as { status: string; output: { urls?: string[] } | null; error: string | null } | null;
    if (!j) return NextResponse.json({ ok: false, error: "Job non trovato" }, { status: 404 });
    const { data: a } = j.status === "done"
      ? await supabase.from("studio_assets").select("id").eq("brand", BRAND).contains("meta", { job_id: id }).maybeSingle()
      : { data: null };
    return NextResponse.json({ ok: true, status: j.status, url: j.output?.urls?.[0] ?? null, asset_id: (a as { id: number } | null)?.id ?? null, error: j.error });
  }

  // ── Salvare: un progetto di tipo «nativa» nella cartella Native ─────────
  //
  // Sta fra «Le tue ads», dove si cerca quello che si è fatto, e non in un
  // lotto a parte: la card mostra la foto, si riapre nella sua pagina con
  // copy, specifica e hook, e si ri-salva sopra (stesso id, mai un doppione).
  if (body.azione === "salva") {
    const copy = String(body.copy ?? "").trim();
    if (!copy) return NextResponse.json({ ok: false, error: "Manca il copy." }, { status: 400 });
    const nome = (String(body.nome ?? "").trim() || copy.split(/\n/)[0] || "Native").slice(0, 120);
    const ling = String(body.lingua ?? "").trim() || await linguaBrand(BRAND);
    const formato = ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "1:1";
    const foto = String(body.foto_url ?? body.url ?? "").trim() || null;
    const bozza = {
      native: {
        specifica: body.specifica ?? null, hook_varianti: body.hook_varianti ?? [], narratori: body.narratori ?? [],
        titolo: body.titolo ?? null, descrizione: body.descrizione ?? null, foto_url: foto, asset_id: Number(body.asset_id) || null,
        concetto: String(body.concetto ?? "").trim() || null, rilievi: body.rilievi ?? [],
      },
    };
    const patch = {
      name: nome, tipo: "nativa", testo: copy, lingua: ling, aspect_ratio: formato,
      angle: String(body.angolo ?? "").trim() || null, brief: String(body.concetto ?? "").trim() || null,
      bozza, updated_at: new Date().toISOString(),
    };
    let pid = Number(body.id) || 0;
    if (pid) {
      const { error } = await supabase.from("studio_projects").update(patch).eq("id", pid).eq("brand", BRAND).eq("tipo", "nativa");
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    } else {
      const folder = await cartellaPerNome(BRAND, CARTELLA_NATIVE);
      const { data: p, error } = await supabase.from("studio_projects").insert({
        brand: BRAND, status: "draft", audio_modo: "muto", folder_id: folder, ...patch,
      }).select("id").single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      pid = (p as { id: number }).id;
    }
    // La copertina: la foto come frame della prima scena, così la card la
    // mostra come per ogni ad. Una scena sola, senza battuta: la lettera
    // sta in `testo`, non nello Storyboard.
    const { data: sc } = await supabase.from("studio_scenes").select("id").eq("project_id", pid).eq("brand", BRAND).eq("idx", 1).maybeSingle();
    const sid = (sc as { id: number } | null)?.id;
    if (sid) {
      const upd = await supabase.from("studio_scenes").update({ start_image_url: foto, updated_at: new Date().toISOString() }).eq("id", sid).eq("brand", BRAND);
      if (upd.error) return NextResponse.json({ ok: false, error: `Native salvata (id ${pid}) ma copertina non aggiornata: ${upd.error.message}`, id: pid }, { status: 500 });
    } else {
      const ins = await supabase.from("studio_scenes").insert({
        brand: BRAND, project_id: pid, idx: 1, beat: "nativa", speech: null, prompt: null, duration_s: 8,
        start_image_url: foto, status: "done", audio_mode: "muta", shot: "libere", variants: [], ref_urls: [],
      });
      if (ins.error) return NextResponse.json({ ok: false, error: `Native salvata (id ${pid}) ma copertina non creata: ${ins.error.message}`, id: pid }, { status: 500 });
    }
    // Rilettura: un salvataggio non verificato non è un salvataggio — si
    // verificano il progetto E la scena-copertina, non solo il progetto.
    const [{ data: v }, { data: sceneBack }] = await Promise.all([
      supabase.from("studio_projects").select("id, folder_id").eq("id", pid).eq("brand", BRAND).maybeSingle(),
      supabase.from("studio_scenes").select("id, start_image_url").eq("project_id", pid).eq("brand", BRAND).eq("idx", 1).maybeSingle(),
    ]);
    const sceneOk = !!sceneBack && (sceneBack as { start_image_url: string | null }).start_image_url === foto;
    if (!v || !sceneOk) return NextResponse.json({ ok: false, error: "Salvataggio non verificato.", id: pid }, { status: 500 });
    return NextResponse.json({ ok: true, id: pid, folder_id: (v as { folder_id: number | null }).folder_id });
  }

  // ── Riaprire una native salvata ─────────────────────────────────────────
  if (body.azione === "leggi") {
    const pid = Number(body.id);
    if (!pid) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { data } = await supabase.from("studio_projects").select("id, name, testo, lingua, aspect_ratio, angle, brief, bozza").eq("id", pid).eq("brand", BRAND).eq("tipo", "nativa").maybeSingle();
    if (!data) return NextResponse.json({ ok: false, error: "Native non trovata." }, { status: 404 });
    return NextResponse.json({ ok: true, progetto: data });
  }

  const k = await chiaveClaude();
  if (!k.ok) return NextResponse.json({ ok: false, error: k.error }, { status: 400 });
  const ling = String(body.lingua ?? "").trim() || await linguaBrand(BRAND);

  // ── Smontare una native che gira ────────────────────────────────────────
  if (body.azione === "analizza") {
    const copy = String(body.copy ?? "").trim();
    const foto = String(body.foto_url ?? "").trim();
    if (!copy && !foto) return NextResponse.json({ ok: false, error: "Incolla il copy della native, o carica la sua foto." }, { status: 400 });
    const r = await callTool({
      apiKey: k.apiKey, model: "claude-sonnet-5", maxTokens: 2500, fonte: "native-analizza", brand: BRAND,
      immagini: foto ? [foto] : undefined,
      system: [
        "Smonti una native che gira: una foto che sembra vera e un copy lungo in prima persona che vende.",
        "Il tuo output è una SPECIFICA riusabile: come è costruita, non cosa dice. Non riscrivere, non migliorare, non giudicare il prodotto.",
        "Della foto dici cosa la fa sembrare vera (soggetto, inquadratura, luce, imperfezioni) e cosa va tenuto: mai la marca, mai il testo.",
        bloccoLetteraNativa(),
      ].join(" "),
      userMsg: copy ? `COPY DELLA NATIVE:\n${copy.slice(0, 16000)}` : "Leggi solo la foto: il copy non c'è.",
      tool: { name: "specifica", description: "La specifica della native.", input_schema: SPEC_SCHEMA },
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "analisi fallita" }, { status: 502 });
    return NextResponse.json({ ok: true, specifica: r.input ?? {} });
  }

  // ── Scrivere la nostra ──────────────────────────────────────────────────
  if (body.azione === "scrivi") {
    const spec = body.specifica ?? null;
    const concetto = String(body.concetto ?? "").trim();
    if (!spec && !concetto) return NextResponse.json({ ok: false, error: "Serve una specifica (da «analizza») o un concetto." }, { status: 400 });
    const [ctx, acc] = await Promise.all([
      contestoMarca(BRAND),
      supabase.from("accounts").select("name, tipo_attivita").eq("brand", BRAND).maybeSingle(),
    ]);
    const a = acc.data as { name: string; tipo_attivita: string | null } | null;
    const l = lingua(ling);
    const r = await callTool({
      apiKey: k.apiKey, model: k.model, maxTokens: 6000, fonte: "native-scrivi", brand: BRAND, uscita: { pubblico: ling },
      system: [
        `Scrivi una lettera nativa per ${a?.name ?? BRAND}: un post in prima persona che vende col testo.`,
        istruzioneTipo(a?.tipo_attivita),
        spec ? "Ricevi la SPECIFICA di una native che gira: stessa architettura, stesso arco, stesso punto d'ingresso del prodotto, stessa voce, stessa lunghezza (±10%). Il contenuto è tutto nostro: niente della native di partenza resta." : "Ricevi un CONCETTO: narratore, angolo, situazione. Da lì costruisci la lettera intera.",
        "Il narratore ha nome, età, città e lavoro, e l'età è quella del nostro pubblico. Le alternative che il pubblico ha già provato vanno nominate e scartate col meccanismo, con garbo.",
        "Niente prove inventate: numeri, studi, recensioni solo se stanno nel contesto di marca. Nessun claim medico assoluto.",
        "Oltre al copy scrivi 4 hook alternativi (ognuno entro 125 caratteri, senza prodotto né marca, che aprano un buco diverso) e 2 narratori alternativi (una riga ciascuno: chi, età, situazione) per le varianti.",
        bloccoLetteraNativa(),
        istruzioneLingua(ling),
      ].filter(Boolean).join(" "),
      userMsg: JSON.stringify({
        specifica: spec, concetto: concetto || null, narratore: String(body.narratore ?? "").trim() || null,
        angolo: String(body.angolo ?? "").trim() || null,
        alternative_da_scartare: String(body.alternative ?? "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
        contesto_di_marca: ctx.slice(0, 6000) || null, lingua: `${l.nome} (${l.nativo})`,
      }, null, 2),
      tool: {
        name: "lettera",
        description: "La lettera nativa, gli hook e i narratori alternativi.",
        input_schema: {
          type: "object",
          properties: {
            copy: { type: "string", description: `Il copy intero, in ${l.nativo}: prima riga = hook, poi paragrafi corti separati da riga vuota. Etichette dei beat NON nel testo.` },
            beats: { type: "array", items: { type: "object", properties: { beat: { type: "string" }, da: { type: "string", description: "le prime parole del paragrafo in cui inizia" } }, required: ["beat", "da"] } },
            hook_varianti: { type: "array", items: { type: "string" }, description: "4 hook alternativi, ≤125 caratteri" },
            narratori: { type: "array", items: { type: "string" }, description: "2 narratori alternativi" },
            prodotto: { type: "string", description: "il nome del prodotto come compare nel copy" },
            alternative: { type: "array", items: { type: "string" }, description: "le alternative nominate e scartate" },
            titolo: { type: "string", description: "titolo Meta, ≤30 caratteri" },
            nota: { type: "string", description: "in italiano: cosa hai dovuto omettere perché mancava nel contesto" },
          },
          required: ["copy", "hook_varianti"],
        },
      },
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "scrittura fallita" }, { status: 502 });
    const out = (r.input ?? {}) as { copy?: string; hook_varianti?: string[]; narratori?: string[]; prodotto?: string; alternative?: string[]; titolo?: string; nota?: string; beats?: unknown };
    const copy = String(out.copy ?? "").trim();
    const rilievi = controlla(copy, {
      prodotto: out.prodotto ?? null, marca: a?.name ?? null,
      paroleRiferimento: spec?.parole ?? null, alternative: out.alternative ?? [],
    });
    const hookRilievi = (out.hook_varianti ?? []).map((h) => h.length > 125 ? `«${h.slice(0, 40)}…» ha ${h.length} caratteri: oltre 125.` : null).filter(Boolean);
    return NextResponse.json({ ok: true, copy, hook_varianti: out.hook_varianti ?? [], narratori: out.narratori ?? [], titolo: out.titolo ?? null, nota: out.nota ?? null, beats: out.beats ?? null, rilievi, hook_rilievi: hookRilievi, parole: copy.split(/\s+/).filter(Boolean).length });
  }

  // ── La foto: sembra vera, niente scritte ─────────────────────────────────
  if (body.azione === "foto") {
    const lettura = String(body.lettura_foto ?? "").trim();
    const concetto = String(body.concetto ?? "").trim();
    const refFoto = String(body.foto_url ?? "").trim();
    const refProdotto = body.prodotto !== false ? await fotoProdotto(1).catch(() => [] as string[]) : [];
    const prompt = [
      "A casual, real-looking photo as if taken on a phone by an ordinary person, not an advertisement.",
      lettura ? `Keep this look: ${lettura}` : "",
      concetto ? `The scene: ${concetto}` : "",
      refProdotto.length ? "If the product appears, it is exactly the one in the product reference photo, used naturally (in a hand, on a table), never posed like a packshot." : "No product packshot.",
      "Slightly imperfect framing, natural light, everyday setting, a little odd or intriguing so the eye stops. Absolutely no text, no captions, no logos, no watermarks.",
      etichettaRiferimenti([
        ...(refFoto ? [{ url: refFoto, cosa: "the reference photo: copy ONLY its casual look, framing and light — not its subject's identity, brand or text" }] : []),
        ...refProdotto.map(() => ({ url: "", cosa: "a reference photo of the REAL product: it must match exactly" })),
      ]),
    ].filter(Boolean).join(" ");
    const r = await avviaImmagine({
      prompt, aspectRatio: ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "1:1",
      riferimenti: [...(refFoto ? [refFoto] : []), ...refProdotto].slice(0, 4),
      projectId: null, ancora: false, op: "nativa", modello: String(body.modello ?? "").trim() || null,
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, job_id: r.job_id, stima: r.stima, residuo: r.residuo, prompt });
  }

  // ── Il copy di una statica che c'è già ──────────────────────────────────
  if (body.azione === "copy_statica") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Carica l'immagine della statica." }, { status: 400 });
    const [ctx, acc] = await Promise.all([contestoMarca(BRAND), supabase.from("accounts").select("name, tipo_attivita").eq("brand", BRAND).maybeSingle()]);
    const a = acc.data as { name: string; tipo_attivita: string | null } | null;
    const l = lingua(ling);
    const r = await callTool({
      apiKey: k.apiKey, model: k.model, maxTokens: 2500, fonte: "native-copy-statica", brand: BRAND, uscita: { pubblico: ling },
      immagini: [url],
      system: [
        `Scrivi i testi del post Meta che accompagna questa ad statica di ${a?.name ?? BRAND}.`,
        istruzioneTipo(a?.tipo_attivita),
        "Leggi l'immagine: cosa promette, a chi parla, che prova mostra. Il testo primario continua quello che l'immagine ha iniziato, non lo ripete.",
        "Testo primario: prima riga entro 125 caratteri che apre un buco; poi 3-6 paragrafi corti, in prima persona o in seconda, e una chiusura morbida. Titolo Meta ≤30 caratteri. Descrizione ≤40.",
        "Niente prove inventate, nessun claim medico assoluto.",
        istruzioneLingua(ling),
      ].filter(Boolean).join(" "),
      userMsg: JSON.stringify({ contesto_di_marca: ctx.slice(0, 5000) || null, lingua: `${l.nome} (${l.nativo})`, angolo: String(body.angolo ?? "").trim() || null }, null, 2),
      tool: {
        name: "testi",
        description: "I testi del post.",
        input_schema: {
          type: "object",
          properties: {
            lettura: { type: "string", description: "in italiano: cosa dice l'immagine (promessa, pubblico, prova)" },
            primario: { type: "string", description: `il testo primario, in ${l.nativo}` },
            titolo: { type: "string", description: "titolo Meta ≤30 caratteri" },
            descrizione: { type: "string", description: "descrizione ≤40 caratteri" },
            hook_varianti: { type: "array", items: { type: "string" }, description: "3 prime righe alternative, ≤125 caratteri" },
          },
          required: ["lettura", "primario", "titolo"],
        },
      },
    });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "scrittura fallita" }, { status: 502 });
    return NextResponse.json({ ok: true, ...(r.input ?? {}) });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}
