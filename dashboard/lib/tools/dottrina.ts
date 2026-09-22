import { LIVELLI, STADI } from "@/lib/studio/consapevolezza";
import { RELAZIONI } from "@/lib/studio/reftracker-conti";
import { BEATS, PAROLE_MIN, PAROLE_MAX, TESTIMONI } from "@/lib/studio/advertorial";
import { PAROLE_MIN as NAT_MIN, PAROLE_MAX as NAT_MAX, BLOCCO_MAX, TITOLO_META_MAX } from "@/lib/studio/nativa";

// I blocchi di dottrina che entrano nei prompt dei tool.
//
// Sono COSTRUITI dai moduli puri, non ricopiati a mano. È la differenza fra
// un catalogo di prompt che resta vero e uno che diverge: se domani la soglia
// dei testimoni passa da 5 a 6, il prompt che la chiede cambia da solo — e
// non resta a chiedere una cosa diversa da quella che il controllore verifica.

export function bloccoConsapevolezza(): string {
  const liv = LIVELLI.map((l) =>
    `${l.n}. ${l.nome} — chi è: ${l.chi} Lavoro dell'ad: ${l.lavoro} Apre: ${l.apre} `
    + `Prova che regge: ${l.prova} Errore: ${l.errore} (volume ${l.volume}, intenzione ${l.intento})`,
  ).join("\n");
  const st = STADI.map((s) =>
    `Stadio ${s.n} — ${s.nome}. Ha già sentito: ${s.sentito} Mossa: ${s.mossa} Errore: ${s.errore}`,
  ).join("\n");

  return [
    "",
    "## LE DUE COORDINATE (usale, non spiegarle)",
    "",
    "La CONSAPEVOLEZZA è del lettore e decide il LAVORO dell'ad.",
    liv,
    "",
    "La SOFISTICAZIONE è del MERCATO e decide QUANTO devi differenziarti. Non la scegli tu: la leggi da cosa stanno già dicendo i concorrenti.",
    st,
    "",
    "Sono indipendenti e si sommano: più il lettore è lontano dall'acquisto e più il mercato è stanco, più lungo e caro deve essere il pezzo. Un'ad scritta al livello sbagliato non fallisce con un errore: gira, spende e non converte.",
  ].join("\n");
}

export function bloccoAdvertorial(): string {
  const beats = BEATS.map((b) =>
    `${b.n}. ${b.nome.toUpperCase()} (${Math.round(b.peso[0] * 100)}-${Math.round(b.peso[1] * 100)}% del pezzo)\n`
    + `   Obiettivo: ${b.obiettivo}\n   Regola: ${b.regola}\n   Errore da evitare: ${b.errore}`,
  ).join("\n");

  return [
    "",
    "## I 10 BEAT DELL'ADVERTORIAL (in quest'ordine, etichettati nell'output)",
    beats,
    "",
    `Lunghezza: fra ${PAROLE_MIN} e ${PAROLE_MAX} parole. Testimonianze nel beat 7: ${TESTIMONI}, da persone visibilmente diverse fra loro.`,
    "",
    "## LE TRE COSE CHE FANNO CROLLARE LA PAGINA (sono verificate, non consigliate)",
    "1. La colpa addosso al lettore nel beat 4. La causa serve a TOGLIERGLI la colpa: non era pigro, nessuno gliel'aveva detto.",
    "2. La trasformazione risolta dal primo giorno nel beat 6. Chi non crede a questo non crede più nemmeno a quello che ha letto prima: la storia è graduale, settimana per settimana.",
    "3. Il nostro prezzo scritto prima dell'ancoraggio nel beat 8. Prima si impila quanto costano tutte le alternative fallite, POI si mette il nostro accanto. Una volta letto, un prezzo non si può più ancorare.",
  ].join("\n");
}

export function bloccoNativa(): string {
  return [
    "",
    "## L'AD NATIVA NON È UN ADVERTORIAL (regole opposte, verificate)",
    `Lunghezza ${NAT_MIN}-${NAT_MAX} parole. Blocchi di massimo ${BLOCCO_MAX} righe: su un telefono un blocco più alto è un muro.`,
    `Titolo Meta: massimo ${TITOLO_META_MAX} caratteri, o sul feed mobile si taglia.`,
    "VIETATI in un'ad nativa: prezzo, offerta, garanzia, urgenza, CTA dura. Deve leggersi come un post di una persona vera, con al massimo un accenno finale a dove l'ha trovato.",
    "L'advertorial è la pagina dove si atterra e lì quelle cose sono obbligatorie. Confonderli rovina entrambi.",
  ].join("\n");
}

/**
 * Che rapporto ha con te il brand da cui stai prendendo — ed è il blocco che
 * decide COSA si porta via.
 *
 * Le tre relazioni e la loro lettura vivono in `reftracker-conti.ts`, dove le
 * usa il Brandtracker: qui si citano, non si riscrivono. Un'ad di un diretto e
 * una di un indiretto si smontano allo stesso modo e si riusano in due modi
 * opposti, e confonderli produce l'errore più caro del formato — un'ad
 * identica a quella di chi ha già l'offerta migliore.
 */
export function bloccoArena(): string {
  const rel = RELAZIONI.map((r) => `- **${r.nome}** — ${r.cosa} ${r.serve}`).join("\n");
  return [
    "",
    "## CHE RAPPORTO HA CON TE (decide cosa si porta via)",
    rel,
    "",
    "Sul terreno di un DIRETTO si può trasportare il formato, mai l'argomento: lì lo scontro lo vince chi ha "
    + "l'offerta migliore, non chi ha l'ad migliore. Di un INDIRETTO la cosa di valore è proprio l'argomento — "
    + "il cliente lo ha già in testa e nella nostra categoria non lo dice nessuno.",
    "",
    "## COSA NON ATTRAVERSA MAI (non è stile: è ciò che non puoi sostenere)",
    "Il nome del suo meccanismo, i suoi numeri, i suoi studi, i suoi testimoni, i termini della sua garanzia, "
    + "le sue certificazioni. Sono suoi e non li puoi dimostrare: un claim che non puoi sostenere è un claim che "
    + "non puoi mandare in onda. Ogni affermazione della riscrittura viene dal contesto brand; dove non c'è, "
    + "scrivi `[MANCA: cosa servirebbe]` e vai avanti — un dato inventato è peggio di un buco dichiarato.",
  ].join("\n");
}

export function dottrinaPer(id: string | string[] | undefined): string {
  if (Array.isArray(id)) return id.map((x) => dottrinaPer(x)).join("");
  if (id === "consapevolezza") return bloccoConsapevolezza();
  if (id === "advertorial") return bloccoAdvertorial();
  if (id === "nativa") return bloccoNativa();
  if (id === "arena") return bloccoArena();
  return "";
}
