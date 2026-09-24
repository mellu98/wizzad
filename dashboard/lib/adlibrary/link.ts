// I link dell'Ad Library di Meta: leggerli e costruirli.
//
// File PURO — prove in `scripts/prova-adlibrary-link.ts`.
//
// Chi segue un concorrente ha in mano un LINK, non un numero: copia
// l'indirizzo della pagina dell'archivio mentre la guarda. Chiedere «il page
// id (solo numeri)» era chiedere l'unica cosa che nessuno sa dove trovare.
// Qui l'id si legge dal link.
//
// E la ricerca per parola funziona anche senza token: non si raschia niente,
// si apre l'archivio pubblico di Meta già filtrato. Il token serve a misurare
// da quanto gira un'ad nel tempo; guardare cosa gira oggi è un link.

const BASE = "https://www.facebook.com/ads/library/";

export type LinkLetto =
  | { tipo: "pagina"; pageId: string; paese: string | null }
  | { tipo: "ad"; adId: string; paese: string | null }
  | { tipo: "ricerca"; parola: string; paese: string | null };

const soloCifre = (v: string | null): string | null => (v && /^\d{5,25}$/.test(v.trim()) ? v.trim() : null);

/**
 * Cosa c'è in un link dell'archivio. Accetta anche un id nudo (solo cifre):
 * chi lo sa già non deve incollare un indirizzo per forza. `null` quando non
 * è un link dell'Ad Library — un link di un post o di un profilo non contiene
 * il page id, e fingere di averlo trovato farebbe seguire la pagina sbagliata.
 */
export function leggiLinkLibreria(testo: string): LinkLetto | null {
  const t = (testo ?? "").trim();
  if (!t) return null;
  const nudo = soloCifre(t);
  if (nudo) return { tipo: "pagina", pageId: nudo, paese: null };

  let u: URL;
  try { u = new URL(t.startsWith("http") ? t : `https://${t}`); } catch { return null; }
  if (!/(^|\.)facebook\.com$/i.test(u.hostname) || !u.pathname.startsWith("/ads/library")) return null;

  const q = u.searchParams;
  const paeseGrezzo = (q.get("country") ?? "").toUpperCase();
  const paese = /^[A-Z]{2}$/.test(paeseGrezzo) ? paeseGrezzo : null;
  const pagina = soloCifre(q.get("view_all_page_id"));
  if (pagina) return { tipo: "pagina", pageId: pagina, paese };
  const ad = soloCifre(q.get("id"));
  if (ad) return { tipo: "ad", adId: ad, paese };
  const parola = (q.get("q") ?? "").trim();
  if (parola) return { tipo: "ricerca", parola, paese };
  return null;
}

/** L'archivio filtrato su una parola, per paese, sulle sole ads attive. */
export function linkRicerca(parola: string, paese = "IT"): string {
  const q = new URLSearchParams({
    active_status: "active", ad_type: "all", country: paese.toUpperCase(),
    q: parola.trim(), search_type: "keyword_unordered", media_type: "all",
  });
  return `${BASE}?${q.toString()}`;
}

/** Tutte le ads di una pagina, per paese. */
export function linkPagina(pageId: string, paese = "IT"): string {
  const q = new URLSearchParams({
    active_status: "all", ad_type: "all", country: paese.toUpperCase(),
    view_all_page_id: pageId, search_type: "page", media_type: "all",
  });
  return `${BASE}?${q.toString()}`;
}

/** Una singola ad dell'archivio. */
export function linkAd(adId: string): string {
  return `${BASE}?id=${encodeURIComponent(adId)}`;
}
