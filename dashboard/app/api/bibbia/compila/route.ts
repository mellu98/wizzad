import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua } from "@/lib/lingue";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La Bibbia compilata dalla landing.
//
// Il posto dove un brand racconta il suo prodotto meglio che altrove è la
// pagina che l'ha già venduto: benefici, caratteristiche, a chi parla, che
// leva usa. Qui si incolla l'URL, il server legge la pagina, e UNA chiamata
// AI la scompone nelle sezioni della Bibbia.
//
// Regole ferme, le stesse di ogni scrittura in Bibbia:
//   - niente invenzioni: si scrive SOLO ciò che sta nella pagina, e una
//     sezione senza materiale resta vuota invece di riempirsi di plausibile;
//   - prima di toccare contenuto esistente si registra un backup;
//   - una sezione bloccata non si scrive: si deposita una proposta.

const SEZIONI_LANDING: { chiave: string; path: string; descrizione: string }[] = [
  { chiave: "brand_core", path: "00-brand-core/brand-core", descrizione: "Identità e posizionamento del brand COME EMERGONO DALLA PAGINA: che promessa fa, con che tono parla, cosa lo distingue." },
  { chiave: "caratteristiche", path: "01-product/caratteristiche", descrizione: "Le caratteristiche CONCRETE del prodotto dichiarate nella pagina: materiali, misure, funzionamento, contenuto della confezione." },
  { chiave: "benefici", path: "01-product/benefici", descrizione: "I benefici promessi nella pagina, ognuno come lo vive il cliente. Solo quelli scritti, senza aggiungerne." },
  { chiave: "avatar", path: "02-avatar/avatar", descrizione: "A chi parla la pagina: età, situazione, contesto di vita del cliente tipo, per come la pagina lo ritrae o gli si rivolge." },
  { chiave: "pain_points", path: "02-avatar/pain-points", descrizione: "I problemi e i fastidi che la pagina nomina o mostra: le scene di dolore quotidiano usate per farsi riconoscere." },
  { chiave: "gap_emotivo", path: "02-avatar/gap-emotivo", descrizione: "La distanza emotiva fra il prima e il dopo che la pagina racconta: da che stato si parte, a che stato si promette di arrivare." },
  { chiave: "angle", path: "04-strategia/angle", descrizione: "Gli angoli di comunicazione usati dalla pagina, come elenco puntato: ogni leva distinta con cui la pagina attacca (una per riga, con -)." },
  { chiave: "landing", path: "04-strategia/landing", descrizione: "La struttura della pagina: in che ordine arrivano le sezioni (hook, prova, offerta…), che offerta fa, che garanzie e che CTA usa. Più l'URL." },
];

/** L'HTML ridotto a testo leggibile: via script, stili e tag, spazi compressi. */
function estraiTesto(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    // alt e meta description portano contenuto vero: si tengono come testo
    .replace(/<img[^>]*alt="([^"]{4,200})"[^>]*>/gi, " [$1] ")
    .replace(/<meta[^>]*(?:name="description"|property="og:description")[^>]*content="([^"]+)"[^>]*>/gi, " $1 ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { url?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const url = String(body.url ?? "").trim();
  if (!/^https?:\/\/[^\s]+$/i.test(url)) {
    return NextResponse.json({ ok: false, error: "Serve l'URL completo della landing (https://…)" }, { status: 400 });
  }

  // ── 1. La pagina, letta davvero ───────────────────────────────────────────
  let testo = "";
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; JarvisBibbia/1.0)", accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return NextResponse.json({ ok: false, error: `La pagina risponde ${res.status}: controlla l'URL` }, { status: 400 });
    testo = estraiTesto(await res.text()).slice(0, 18_000);
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Pagina non raggiungibile: ${e instanceof Error ? e.message : String(e)}` }, { status: 400 });
  }
  if (testo.length < 300) {
    return NextResponse.json({ ok: false, error: "La pagina ha troppo poco testo leggibile (è renderizzata via JavaScript?): la Bibbia non si compila da un guscio vuoto" }, { status: 400 });
  }

  // ── 2. Una chiamata, output strutturato ───────────────────────────────────
  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";
  const LING = lingua(await linguaBrand(BRAND));

  const tool = {
    name: "bibbia",
    description: "Le sezioni della Bibbia del brand compilate DAL TESTO DELLA PAGINA. Ometti ogni campo per cui la pagina non dà materiale sufficiente: un campo omesso è giusto, un campo inventato è un danno.",
    input_schema: {
      type: "object",
      properties: Object.fromEntries(SEZIONI_LANDING.map((s) => [s.chiave, { type: "string", description: s.descrizione }])),
      required: [],
    },
  };

  let out: Record<string, string> = {};
  let tokens = 0;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model, max_tokens: 4000,
        tools: [tool], tool_choice: { type: "tool", name: "bibbia" },
        system:
          `Sei il compilatore della Bibbia di un brand e-commerce. Ricevi il testo della landing page del prodotto e lo scomponi nelle sezioni della Bibbia.\n` +
          `Regole assolute: 1) scrivi SOLO ciò che il testo sostiene — niente inventato, niente "plausibile"; 2) se una sezione non ha materiale nella pagina, OMETTI il campo; 3) scrivi in ${LING.nome} (${LING.id}); 4) testo asciutto e operativo, elenchi puntati dove aiutano; 5) mai claim medici che la pagina non fa.`,
        messages: [{ role: "user", content: `URL: ${url}\n\nTESTO DELLA PAGINA:\n${testo}` }],
      }),
    });
    const j = await res.json() as { content?: { type: string; name?: string; input?: Record<string, string> }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    if (j.error) return NextResponse.json({ ok: false, error: `Claude: ${j.error.message}` }, { status: 400 });
    const uso = j.content?.find((c) => c.type === "tool_use" && c.name === "bibbia");
    out = (uso?.input as Record<string, string>) ?? {};
    tokens = (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0);
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Chiamata AI fallita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }

  const supabase = getServerSupabase();
  await supabase.from("ai_usage").insert({ provider: "claude", action: "bibbia-landing", model, tokens });

  // ── 3. Scrittura verificata, sezione per sezione ──────────────────────────
  const scritte: string[] = [];
  const proposte: string[] = [];
  const vuote: string[] = [];
  const timbro = `— ${new Date().toLocaleDateString("it-IT")} · dalla landing ${url}`;

  for (const s of SEZIONI_LANDING) {
    const contenuto = String(out[s.chiave] ?? "").trim();
    if (!contenuto) { vuote.push(s.path); continue; }

    const sel = await supabase.from("bibbia_sections")
      .select("id, content, locked, title").eq("brand", BRAND).eq("path", s.path).is("folder_id", null).maybeSingle();
    const sec = sel.data as { id: number; content: string | null; locked: boolean; title: string } | null;
    if (!sec) { vuote.push(s.path); continue; }

    const corpo = `${contenuto}\n\n${timbro}`;

    if (sec.locked) {
      await supabase.from("bibbia_proposals").insert({
        brand: BRAND, section_path: s.path, section_title: sec.title,
        title: "Compilazione dalla landing", proposed_content: corpo,
        rationale: `Estratto automaticamente da ${url}: la sezione è bloccata e richiede approvazione.`,
        source_agent: "bibbia-landing",
      });
      proposte.push(s.path);
      continue;
    }

    const prev = (sec.content ?? "").trim();
    if (prev) {
      // Il backup prima di toccare: la Bibbia non perde mai un pezzo in silenzio.
      await supabase.from("hermes_events").insert({
        brand: BRAND, kind: "info",
        title: `Backup Bibbia ${s.path} (pre-compilazione dalla landing)`, body: prev.slice(0, 4000),
      });
    }
    const next = prev ? `${prev}\n\n${corpo}` : corpo;
    const w = await supabase.from("bibbia_sections").update({ content: next }).eq("id", sec.id).eq("brand", BRAND);
    if (w.error) { vuote.push(s.path); continue; }
    // Rilettura: una scrittura non verificata non è una scrittura.
    const v = await supabase.from("bibbia_sections").select("id").eq("id", sec.id).eq("brand", BRAND).maybeSingle();
    if (v.data) scritte.push(s.path);
  }

  return NextResponse.json({
    ok: true, verified: true, url,
    scritte, proposte, senza_materiale: vuote,
    caratteri_pagina: testo.length, tokens,
  });
}
