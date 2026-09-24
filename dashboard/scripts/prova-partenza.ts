// Prove di `lib/studio/partenza.ts`: dove porta quello che incolli in cima
// alla home.
//
// `npx tsx scripts/prova-partenza.ts` dalla cartella dashboard.

import { destiniTesto, destiniLink, destinoConcorrente, SECONDI_VSL, PAROLE_MINIME, PAESI_ARCHIVIO } from "../lib/studio/partenza";
import { durataTesto } from "../lib/studio/lungo";
import { leggiLinkLibreria } from "../lib/adlibrary/link";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };

const breve = "Russavi ogni notte e tua moglie dormiva sul divano. Poi hai provato questo bite: dopo tre notti il silenzio. Provalo trenta giorni, se non funziona ti ridiamo i soldi.";
const lungo = Array.from({ length: 30 }, () => "Ogni notte la stessa scena, lei che ti scuote e tu che non ricordi niente di quello che è successo.").join(" ");

console.log("\nUN TESTO");
{
  prova("una frase non è un copione: nessun destino", destiniTesto("ciao a tutti", true).length === 0);
  prova(`la soglia minima è di ${PAROLE_MINIME} parole`, destiniTesto("uno due tre quattro cinque sei sette otto", true).length > 0);
  const mio = destiniTesto(breve, true);
  prova("mio e breve → prima un'ad a clip", mio[0].id === "auto");
  prova("…con la voce fuori campo e la VSL come alternative", mio.map((d) => d.id).join(",") === "auto,voiceover,lungo");
  prova("il testo breve sta sotto la soglia della VSL", durataTesto(breve) <= SECONDI_VSL);
  const lng = destiniTesto(lungo, true);
  prova("il testo lungo supera la soglia, misurato come lo misura il formato lungo", durataTesto(lungo) > SECONDI_VSL);
  prova("mio e lungo → prima la VSL con un presentatore", lng[0].id === "lungo");
  prova("…ma l'ad a clip resta a un clic", lng.some((d) => d.id === "auto"));
  const altrui = destiniTesto(breve, false);
  prova("di un altro → solo riadatta: un testo altrui non va in onda così com'è", altrui.length === 1 && altrui[0].id === "riadatta");
  prova("riadatta dichiara Claude", altrui[0].serve.includes("claude"));
  prova("ogni destino di un testo porta il testo con sé", [...mio, ...lng, ...altrui].every((d) => d.portaTesto === true));
  prova("la VSL dichiara HeyGen, la voce fuori campo ElevenLabs",
    mio.find((d) => d.id === "lungo")!.serve.includes("heygen") && mio.find((d) => d.id === "voiceover")!.serve.includes("elevenlabs"));
}

console.log("\nUN LINK");
{
  const v = destiniLink("https://www.tiktok.com/@brand/video/7412345678901234567");
  prova("un video → riadatta, poi trascrivi", v.map((d) => d.id).join(",") === "riadatta,trascrivi");
  prova("il link viaggia nell'indirizzo, codificato", v[0].href.startsWith("/studio/strumenti/riadatta?link=https%3A%2F%2F"));
  prova("riadattare un video chiede anche ElevenLabs (prima si trascrive)", v[0].serve.includes("elevenlabs"));
  prova("un link http non passa: il fornitore scarica solo https", destiniLink("http://esempio.it/video.mp4").length === 0);
  prova("testo che non è un link → niente", destiniLink("guarda che bello").length === 0);
  const a = destiniLink("https://www.facebook.com/ads/library/?view_all_page_id=104512345678901&country=ES");
  prova("un link dell'archivio non si trascrive: si apre e si segue", a[0].id === "archivio" && a[0].esterno === true);
  prova("…nel paese del link", (() => { const l = leggiLinkLibreria(a[0].href); return l?.tipo === "pagina" && l.paese === "ES"; })());
  prova("…e c'è il Brandtracker per seguirlo nel tempo", a.some((d) => d.href === "/studio/brandtracker"));
}

console.log("\nUN CONCORRENTE");
{
  prova("una lettera sola non è una ricerca", destinoConcorrente("a") === null);
  const c = destinoConcorrente("bite russare", "FR");
  prova("una parola apre la ricerca dell'archivio, in un'altra scheda", !!c && c.esterno === true);
  prova("…sulla parola e nel paese scelto", (() => { const l = leggiLinkLibreria(c!.href); return l?.tipo === "ricerca" && l.parola === "bite russare" && l.paese === "FR"; })());
  const p = destinoConcorrente("https://www.facebook.com/ads/library/?view_all_page_id=104512345678901");
  prova("un link di pagina resta quella pagina, non diventa una ricerca", leggiLinkLibreria(p!.href)?.tipo === "pagina");
  prova("un id nudo vale come pagina", leggiLinkLibreria(destinoConcorrente("104512345678901")!.href)?.tipo === "pagina");
  prova("l'archivio non chiede collegamenti: funziona senza token", c!.serve.length === 0);
  prova("i paesi sono quelli dove l'archivio espone le ads commerciali (UE + UK), e l'Italia è il primo",
    PAESI_ARCHIVIO[0].id === "IT" && !PAESI_ARCHIVIO.some((x) => x.id === "US"));
}

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
