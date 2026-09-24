// Il riquadro in cima alla home: «da cosa parti?», e dove ti porta.
//
// File PURO — prove in `scripts/prova-partenza.ts`.
//
// Chi apre lo Studio ha quasi sempre qualcosa in mano: un testo (suo o di un
// concorrente), il link di un video, il nome di un brand da studiare. La home
// non chiede di scegliere prima uno strumento: prende quella cosa e propone
// dove portarla, col percorso giusto in cima. Le regole di instradamento
// stanno qui e non nel componente perché «un copione da 300 parole va nella
// VSL o nell'ad breve?» non è una scelta di interfaccia: è la stessa soglia
// che usa il formato lungo, e deve restare una.

import { durataTesto } from "./lungo";
import { leggiLinkLibreria, linkRicerca, linkPagina, linkAd } from "@/lib/adlibrary/link";
import type { Collegamento } from "./prontezza-conti";

export type Destino = {
  id: string;
  etichetta: string;
  /** perché proprio lì, in una riga: si legge sotto il bottone */
  perche: string;
  href: string;
  serve: Collegamento[];
  /** apre fuori da Jarvis (l'archivio di Meta), in un'altra scheda */
  esterno?: boolean;
  /** il testo viaggia col passamano: la pagina d'arrivo lo trova incollato */
  portaTesto?: boolean;
};

/**
 * Oltre questa durata un copione non è un'ad a clip: è un parlato continuo,
 * e spezzarlo in venti clip è venti lip-sync e venti occasioni perché il
 * volto derivi. La soglia è in secondi di parlato, calcolati come li calcola
 * il formato lungo — due stime dello stesso testo vorrebbero dire che una
 * delle due pagine mente.
 */
export const SECONDI_VSL = 75;

/** Sotto questo il testo non è un copione: è una frase, e non si instrada. */
export const PAROLE_MINIME = 8;

export const parole = (t: string): number => (t ?? "").trim().split(/\s+/).filter(Boolean).length;

/** Dove portare un testo. Il primo è il consiglio, gli altri le alternative. */
export function destiniTesto(testo: string, mio: boolean, lingua = "it"): Destino[] {
  if (parole(testo) < PAROLE_MINIME) return [];
  if (!mio) {
    return [{
      id: "riadatta", etichetta: "Riadattalo al mio prodotto",
      perche: "Tiene la struttura, cambia prodotto e prove: i suoi numeri non passano",
      href: "/studio/strumenti/riadatta", serve: ["claude"], portaTesto: true,
    }];
  }
  const lungo = durataTesto(testo, lingua) > SECONDI_VSL;
  const vsl: Destino = {
    id: "lungo", etichetta: "Fanne una VSL con un presentatore",
    perche: "Una clip sola da minuti, voce e labbra già attaccate",
    href: "/studio/nuovo/lungo", serve: ["heygen"], portaTesto: true,
  };
  const ad: Destino = {
    id: "auto", etichetta: "Fanne un'ad",
    perche: "Formato, volto e stile scelti per te, e la prima scena prima di pagare",
    href: "/studio/nuovo/auto", serve: ["kie"], portaTesto: true,
  };
  const voce: Destino = {
    id: "voiceover", etichetta: "Voce fuori campo sulle immagini",
    perche: "Nessuna clip parla: il formato che costa meno",
    href: "/studio/nuovo/voiceover", serve: ["kie", "elevenlabs"], portaTesto: true,
  };
  return lungo ? [vsl, ad, voce] : [ad, voce, vsl];
}

/** Un link: se è l'archivio di Meta si studia, se è un video si lavora. */
export function destiniLink(link: string): Destino[] {
  const t = (link ?? "").trim();
  const libreria = leggiLinkLibreria(t);
  if (libreria) {
    return [{
      id: "archivio", etichetta: "Aprilo nell'archivio di Meta",
      perche: "È un link dell'Ad Library: per seguirlo nel tempo aggiungi il brand al Brandtracker",
      href: libreria.tipo === "pagina" ? linkPagina(libreria.pageId, libreria.paese ?? "IT")
        : libreria.tipo === "ad" ? linkAd(libreria.adId)
        : linkRicerca(libreria.parola, libreria.paese ?? "IT"),
      serve: [], esterno: true,
    }, {
      id: "brandtracker", etichetta: "Seguilo nel Brandtracker",
      perche: "Da quanto gira ogni ad è il segnale che conta",
      href: "/studio/brandtracker", serve: [],
    }];
  }
  if (!/^https:\/\/\S+\.\S+/i.test(t)) return [];
  const q = `?link=${encodeURIComponent(t)}`;
  return [{
    id: "riadatta", etichetta: "Riadattalo al mio prodotto",
    perche: "Lo trascrive e lo riscrive per te, con i controlli sui claim",
    href: `/studio/strumenti/riadatta${q}`, serve: ["claude", "elevenlabs"],
  }, {
    id: "trascrivi", etichetta: "Trascrivilo e basta",
    perche: "Testo, chi parla, tempi, sottotitoli SRT e VTT",
    href: `/studio/strumenti/trascrivi${q}`, serve: ["elevenlabs"],
  }];
}

/** Un concorrente: un nome o una parola apre l'archivio già filtrato. */
export function destinoConcorrente(cosa: string, paese = "IT"): Destino | null {
  const t = (cosa ?? "").trim();
  if (t.length < 2) return null;
  const l = leggiLinkLibreria(t);
  const href = l?.tipo === "pagina" ? linkPagina(l.pageId, l.paese ?? paese)
    : l?.tipo === "ad" ? linkAd(l.adId)
    : l?.tipo === "ricerca" ? linkRicerca(l.parola, l.paese ?? paese)
    : linkRicerca(t, paese);
  return {
    id: "archivio", etichetta: "Guarda le sue ads attive",
    perche: "Si apre l'archivio pubblico di Meta: niente token, niente scraping",
    href, serve: [], esterno: true,
  };
}

/** I paesi dove l'archivio espone le ads commerciali (UE e Regno Unito). */
export const PAESI_ARCHIVIO: { id: string; nome: string }[] = [
  { id: "IT", nome: "Italia" }, { id: "ES", nome: "Spagna" }, { id: "FR", nome: "Francia" },
  { id: "DE", nome: "Germania" }, { id: "PT", nome: "Portogallo" }, { id: "NL", nome: "Paesi Bassi" },
  { id: "BE", nome: "Belgio" }, { id: "AT", nome: "Austria" }, { id: "GB", nome: "Regno Unito" },
];
