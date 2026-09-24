// Estrae contenuto leggibile da un link, così Hermes può studiarlo da solo.
// - YouTube  -> trascrizione (captionTracks) se disponibile
// - pagina   -> testo ripulito dall'HTML
// Best-effort: in caso di errore ritorna null, il chiamante prosegue col testo che ha.

import { fetchPubblico } from "@/lib/url-sicuro";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36";

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ",
};
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, (m) => HTML_ENTITIES[m.toLowerCase()] ?? m);
}

export function extractUrls(text: string): string[] {
  return [...(text.match(/https?:\/\/[^\s)\]"']+/g) ?? [])];
}

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim();
}

async function timedFetch(url: string, ms = 20_000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    // Solo indirizzi pubblici, ricontrollati a ogni redirect (lib/url-sicuro).
    return await fetchPubblico(url, { headers: { "user-agent": UA, "accept-language": "it,en" }, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function youtubeTranscript(videoId: string): Promise<string | null> {
  try {
    const page = await (await timedFetch(`https://www.youtube.com/watch?v=${videoId}&hl=it`)).text();
    const m = page.match(/"captionTracks":(\[.*?\])/);
    if (!m) return null;
    let tracks: { baseUrl: string; languageCode?: string; kind?: string }[];
    try {
      tracks = JSON.parse(m[1].replace(/\\u0026/g, "&"));
    } catch {
      return null;
    }
    if (!tracks.length) return null;
    // preferisci trascrizione manuale, lingua it poi en, altrimenti la prima
    const manual = tracks.filter((t) => t.kind !== "asr");
    const pool = manual.length ? manual : tracks;
    const pick = pool.find((t) => t.languageCode === "it") ?? pool.find((t) => t.languageCode === "en") ?? pool[0];
    const xml = await (await timedFetch(pick.baseUrl.replace(/\\u0026/g, "&"))).text();
    const parts = [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((x) => decodeEntities(x[1]));
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    return text.length > 40 ? text : null;
  } catch {
    return null;
  }
}

export type FetchedContent = { text: string; source: string; url: string };

export async function fetchReadable(url: string): Promise<FetchedContent | null> {
  try {
    const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/);
    if (yt) {
      const t = await youtubeTranscript(yt[1]);
      if (t) return { text: t.slice(0, 80_000), source: "youtube-transcript", url };
      // YouTube spesso blocca i server (consent wall): NON ripiegare sulla
      // pagina (darebbe HTML inutile). Meglio null: chi analizza sa che
      // serve incollare il transcript.
      return null;
    }
    const res = await timedFetch(url);
    const ct = res.headers.get("content-type") ?? "";
    if (!/text|html|json|xml/.test(ct)) return null;
    const body = await res.text();
    const text = /html/.test(ct) ? htmlToText(body) : body;
    return text.length > 40 ? { text: text.slice(0, 80_000), source: "web", url } : null;
  } catch {
    return null;
  }
}
