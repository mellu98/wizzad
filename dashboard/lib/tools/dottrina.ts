import { LIVELLI, STADI } from "@/lib/studio/consapevolezza";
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

export function dottrinaPer(id: string | undefined): string {
  if (id === "consapevolezza") return bloccoConsapevolezza();
  if (id === "advertorial") return bloccoAdvertorial();
  if (id === "nativa") return bloccoNativa();
  return "";
}
