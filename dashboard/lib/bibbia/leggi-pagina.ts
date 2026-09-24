import "server-only";
import { fetchPubblico } from "@/lib/url-sicuro";

// Leggere una pagina vera e ricavarne testo utilizzabile.
//
// Vive qui e non dentro una rotta perché ora la usano in tre: la landing del
// prodotto, il sito del brand e ogni competitor. Le regole sono le stesse per
// tutti, e una regola copiata in tre posti è una regola che fra un mese vale
// in due.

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
export function estraiTesto(html: string): string {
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

export type Lettura =
  | { ok: true; testo: string; caratteri: number }
  | { ok: false; error: string };

/** Una pagina, letta davvero. Il fallback Shopify vale solo per i prodotti. */
export async function leggiPagina(url: string, maxCaratteri = 18_000): Promise<Lettura> {
  let testo = "";
  try {
    // Solo indirizzi pubblici, ricontrollati a ogni redirect (lib/url-sicuro).
    const res = await fetchPubblico(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; JarvisBibbia/1.0)", accept: "text/html" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return { ok: false, error: `risponde ${res.status}` };
    testo = estraiTesto(await res.text()).slice(0, maxCaratteri);
  } catch (e) {
    return { ok: false, error: `non raggiungibile (${e instanceof Error ? e.message : String(e)})` };
  }

  if (testo.length < 300 && /\/products\//.test(url)) {
    // Fallback Shopify: gli store classici espongono il prodotto in JSON
    // pubblico su /products/<handle>.js — titolo, descrizione, prezzo. È
    // spesso l'unico contenuto vero di una pagina renderizzata via
    // JavaScript. La guardia sul content-type scarta gli store headless che
    // rispondono con un interstitial HTML.
    try {
      const jsUrl = url.split("?")[0].replace(/\/$/, "") + ".js";
      const r2 = await fetchPubblico(jsUrl, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; JarvisBibbia/1.0)", accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });
      if (r2.ok && (r2.headers.get("content-type") ?? "").includes("json")) {
        const pr = await r2.json() as { title?: string; description?: string; vendor?: string; price?: number; type?: string };
        const desc = estraiTesto(String(pr.description ?? ""));
        const pezzi = [pr.title, pr.vendor && `brand: ${pr.vendor}`, pr.type && `tipo: ${pr.type}`,
          pr.price != null ? `prezzo: ${(Number(pr.price) / 100).toFixed(2)}` : null, desc]
          .filter(Boolean).join("\n");
        if (pezzi.length > 200) testo = `${testo}\n\n[dal JSON prodotto Shopify]\n${pezzi}`.trim().slice(0, maxCaratteri);
      }
    } catch { /* il fallback è un tentativo in più, non un requisito */ }
  }

  if (testo.length < 300) {
    return { ok: false, error: "troppo poco testo leggibile (pagina renderizzata via JavaScript senza meta né dati strutturati)" };
  }
  return { ok: true, testo, caratteri: testo.length };
}
