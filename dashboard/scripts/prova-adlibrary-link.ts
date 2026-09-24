// Prove di `lib/adlibrary/link.ts`: leggere e costruire i link dell'Ad
// Library di Meta.
//
// `npx tsx scripts/prova-adlibrary-link.ts` dalla cartella dashboard.

import { leggiLinkLibreria, linkRicerca, linkPagina, linkAd } from "../lib/adlibrary/link";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

console.log("\nLEGGERE UN LINK");
{
  const p = leggiLinkLibreria("https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=IT&view_all_page_id=104512345678901&search_type=page&media_type=all");
  prova("la pagina di un concorrente → il page id", p?.tipo === "pagina" && p.pageId === "104512345678901");
  prova("…e il paese", p?.tipo === "pagina" && p.paese === "IT");
  const a = leggiLinkLibreria("https://www.facebook.com/ads/library/?id=1234567890123");
  prova("una singola ad → l'id dell'ad, non un page id", a?.tipo === "ad" && a.adId === "1234567890123");
  const r = leggiLinkLibreria("https://www.facebook.com/ads/library/?country=it&q=bite%20russare");
  prova("una ricerca → la parola", r?.tipo === "ricerca" && r.parola === "bite russare");
  prova("il paese si normalizza in maiuscolo", r?.paese === "IT");
  prova("un id nudo vale come page id", leggiLinkLibreria(" 104512345678901 ")?.tipo === "pagina");
  prova("senza https davanti si legge lo stesso",
    leggiLinkLibreria("facebook.com/ads/library/?view_all_page_id=104512345678901")?.tipo === "pagina");
  prova("m.facebook.com va bene", leggiLinkLibreria("https://m.facebook.com/ads/library/?id=1234567890123")?.tipo === "ad");
  prova("un post di Facebook NON è un link dell'archivio", leggiLinkLibreria("https://www.facebook.com/brand/posts/123456789") === null);
  prova("un sito che imita il dominio non passa", leggiLinkLibreria("https://facebook.com.truffa.it/ads/library/?id=1234567890123") === null);
  prova("un page id con lettere dentro non è un page id", leggiLinkLibreria("https://www.facebook.com/ads/library/?view_all_page_id=12ab34") === null);
  prova("testo qualunque → null", leggiLinkLibreria("ciao") === null && leggiLinkLibreria("") === null);
}

console.log("\nCOSTRUIRE UN LINK");
{
  const s = linkRicerca("  bite russare ", "it");
  prova("la ricerca apre l'archivio", s.startsWith("https://www.facebook.com/ads/library/?"));
  prova("sulla parola, codificata", s.includes("q=bite+russare"));
  prova("sulle sole ads attive, nel paese scelto", s.includes("active_status=active") && s.includes("country=IT"));
  prova("il link costruito si rilegge uguale", leggiLinkLibreria(s)?.tipo === "ricerca");
  const p = linkPagina("104512345678901");
  prova("la pagina si rilegge col suo id", (() => { const l = leggiLinkLibreria(p); return l?.tipo === "pagina" && l.pageId === "104512345678901"; })());
  prova("una singola ad si rilegge", leggiLinkLibreria(linkAd("1234567890123"))?.tipo === "ad");
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
