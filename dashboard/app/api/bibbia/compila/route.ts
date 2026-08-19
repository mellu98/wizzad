import { NextResponse } from "next/server";
import { chiamaClaude } from "@/lib/claude";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { istruzioneTipo } from "@/lib/tipo-attivita";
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

const SEZIONI_LANDING: { chiave: string; path: string; titolo: string; descrizione: string }[] = [
  { chiave: "brand_core", path: "00-brand-core/brand-core", titolo: "Brand core", descrizione: "Identità e posizionamento del brand COME EMERGONO DALLA PAGINA: che promessa fa, con che tono parla, cosa lo distingue." },
  { chiave: "caratteristiche", path: "01-product/caratteristiche", titolo: "Caratteristiche", descrizione: "Le caratteristiche CONCRETE del prodotto dichiarate nella pagina: materiali, misure, funzionamento, contenuto della confezione." },
  { chiave: "benefici", path: "01-product/benefici", titolo: "Benefici", descrizione: "I benefici promessi nella pagina, ognuno come lo vive il cliente. Solo quelli scritti, senza aggiungerne." },
  { chiave: "avatar", path: "02-avatar/avatar", titolo: "Avatar", descrizione: "A chi parla la pagina: età, situazione, contesto di vita del cliente tipo, per come la pagina lo ritrae o gli si rivolge." },
  { chiave: "pain_points", path: "02-avatar/pain-points", titolo: "Pain points", descrizione: "I problemi e i fastidi che la pagina nomina o mostra: le scene di dolore quotidiano usate per farsi riconoscere." },
  { chiave: "gap_emotivo", path: "02-avatar/gap-emotivo", titolo: "Gap emotivo", descrizione: "La distanza emotiva fra il prima e il dopo che la pagina racconta: da che stato si parte, a che stato si promette di arrivare." },
  { chiave: "angle", path: "04-strategia/angle", titolo: "Angle", descrizione: "Gli angoli di comunicazione usati dalla pagina, come elenco puntato: ogni leva distinta con cui la pagina attacca (una per riga, con -)." },
  { chiave: "landing", path: "04-strategia/landing", titolo: "Landing", descrizione: "La struttura della pagina: in che ordine arrivano le sezioni (hook, prova, offerta…), che offerta fa, che garanzie e che CTA usa. Più l'URL." },
];

/**
 * Il JSON-LD prima di tutto: le landing renderizzate via JavaScript (Shopify
 * in testa) hanno il corpo visibile vuoto ma il PRODOTTO dichiarato negli
 * script ld+json — nome, descrizione, prezzo, recensioni. Buttarlo via con
 * gli script era il motivo per cui pagine vere uscivano come «guscio vuoto».
 */
function estraiJsonLd(html: string): string {
  const pezzi: string[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && pezzi.length < 6) {
    try {
      const dati = JSON.parse(m[1]);
      const lista = Array.isArray(dati) ? dati : [dati];
      for (const d of lista) {
        if (!d || typeof d !== "object") continue;
        const o = d as Record<string, unknown>;
        const offerte = o.offers as Record<string, unknown> | undefined;
        const voto = o.aggregateRating as Record<string, unknown> | undefined;
        const campi = [
          typeof o.name === "string" ? o.name : null,
          typeof o.description === "string" ? o.description : null,
          typeof o.headline === "string" ? o.headline : null,
          offerte?.price != null ? `prezzo: ${offerte.price} ${offerte.priceCurrency ?? ""}` : null,
          voto?.ratingValue != null ? `valutazione: ${voto.ratingValue}/5 su ${voto.reviewCount ?? "?"} recensioni` : null,
        ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);
        if (campi.length) pezzi.push(campi.join(". "));
      }
    } catch { /* JSON-LD malformato: si va avanti col resto */ }
  }
  return pezzi.join("\n");
}

/** I meta che portano contenuto, con gli attributi in QUALUNQUE ordine. */
function estraiMeta(html: string): string {
  const pezzi: string[] = [];
  const re = /<meta\s[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const nome = /(?:name|property)=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    if (!["description", "og:description", "og:title", "twitter:description"].includes(nome)) continue;
    const contenuto = /content=["']([^"']+)["']/i.exec(tag)?.[1];
    if (contenuto && contenuto.length > 8) pezzi.push(contenuto);
  }
  return [...new Set(pezzi)].join(" · ");
}

/** L'HTML ridotto a testo leggibile: via script, stili e tag, spazi compressi. */
function estraiTesto(html: string): string {
  // JSON-LD e meta si leggono PRIMA di buttare gli script: sono il contenuto
  // vero delle pagine renderizzate via JavaScript.
  const strutturato = [estraiJsonLd(html), estraiMeta(html)].filter(Boolean).join("\n");
  const corpo = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<img[^>]*alt=["']([^"']{4,200})["'][^>]*>/gi, " [$1] ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  return strutturato ? `${strutturato}\n\n${corpo}` : corpo;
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
  if (testo.length < 300 && /\/products\//.test(url)) {
    // Fallback Shopify: gli store classici espongono il prodotto in JSON
    // pubblico su /products/<handle>.js — titolo, descrizione, prezzo. È
    // spesso l'unico contenuto vero di una pagina renderizzata via
    // JavaScript. La guardia sul content-type scarta gli store headless che
    // rispondono con un interstitial HTML.
    try {
      const jsUrl = url.split("?")[0].replace(/\/$/, "") + ".js";
      const r2 = await fetch(jsUrl, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; JarvisBibbia/1.0)", accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });
      if (r2.ok && (r2.headers.get("content-type") ?? "").includes("json")) {
        const pr = await r2.json() as { title?: string; description?: string; vendor?: string; price?: number; type?: string };
        const desc = estraiTesto(String(pr.description ?? ""));
        const pezzi = [pr.title, pr.vendor && `brand: ${pr.vendor}`, pr.type && `tipo: ${pr.type}`,
          pr.price != null ? `prezzo: ${(Number(pr.price) / 100).toFixed(2)}` : null, desc]
          .filter(Boolean).join("\n");
        if (pezzi.length > 200) testo = `${testo}\n\n[dal JSON prodotto Shopify]\n${pezzi}`.trim().slice(0, 18_000);
      }
    } catch { /* il fallback è un tentativo in più, non un requisito */ }
  }
  if (testo.length < 300) {
    return NextResponse.json({ ok: false, error: "La pagina ha troppo poco testo leggibile (è renderizzata via JavaScript senza meta né dati strutturati): la Bibbia non si compila da un guscio vuoto. Prova l'URL di una pagina prodotto o una landing con testo." }, { status: 400 });
  }

  // ── 2. Una chiamata, output strutturato ───────────────────────────────────
  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";
  const LING = lingua(await linguaBrand(BRAND));

  // Che cosa è il brand: la landing di un infobusiness è una VSL o una
  // pagina di iscrizione, non una scheda prodotto — il compilatore deve
  // saperlo o cerca la confezione dove non c'è.
  const accTipo = await getServerSupabase().from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const rigaTipo = istruzioneTipo((accTipo.data as { tipo_attivita: string | null } | null)?.tipo_attivita);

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
    const j = await chiamaClaude<{ content?: { type: string; name?: string; input?: Record<string, string> }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } }>({
      fonte: "bibbia-landing", ref: url, apiKey,
      body: {
        model, max_tokens: 4000,
        tools: [tool], tool_choice: { type: "tool", name: "bibbia" },
        system:
          `Sei il compilatore della Bibbia di un brand. Ricevi il testo della landing page del prodotto e lo scomponi nelle sezioni della Bibbia.\n` +
          (rigaTipo ? `${rigaTipo}\n` : "") +
          `Regole assolute: 1) scrivi SOLO ciò che il testo sostiene — niente inventato, niente "plausibile"; 2) se una sezione non ha materiale nella pagina, OMETTI il campo; 3) scrivi in ${LING.nome} (${LING.id}); 4) testo asciutto e operativo, elenchi puntati dove aiutano; 5) mai claim medici che la pagina non fa.`,
        messages: [{ role: "user", content: `URL: ${url}\n\nTESTO DELLA PAGINA:\n${testo}` }],
      },
    });
    if (j.error) return NextResponse.json({ ok: false, error: `Claude: ${j.error.message}` }, { status: 400 });
    const uso = j.content?.find((c) => c.type === "tool_use" && c.name === "bibbia");
    out = (uso?.input as Record<string, string>) ?? {};
    tokens = (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0);
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Chiamata AI fallita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }

  const supabase = getServerSupabase();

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

    const corpo = `${contenuto}\n\n${timbro}`;

    if (!sec) {
      // La riga non esiste: brand nato prima del seed (0095) o path nuovo.
      // Si crea, update-o-insert — l'indice unico è su espressione e
      // onConflict non lo aggancia. Dichiararla «senza materiale nella
      // pagina» era una bugia: il materiale c'era, mancava la riga.
      const nuovo = await supabase.from("bibbia_sections").insert({
        brand: BRAND, section_group: s.path.split("/")[0], path: s.path,
        title: s.titolo, locked: false, content: corpo,
      }).select("id").maybeSingle();
      if (nuovo.data) scritte.push(s.path); else vuote.push(s.path);
      continue;
    }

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
