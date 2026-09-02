// I vestiari standard: come si veste il personaggio, scritto nella forma
// che il prompt vuole.
//
// Un avatar tiene il volto con le foto; i vestiti li tiene solo se qualcuno
// li scrive, e in un'ad a più clip un maglione che cambia colore fra la
// scena 3 e la 4 si scopre in montaggio. Questi sono punti di partenza —
// una riga da scegliere o da correggere — non una regola: il campo resta
// testo libero e vince sempre quello scritto a mano.
//
// Solo dati: attraversa il confine client/server.

export type Vestiario = {
  id: string;
  nome: string;
  /** per chi è pensato, detto a chi sceglie */
  quando: string;
  /** la riga che entra nel prompt (inglese: è per il modello) */
  prompt: string;
};

export const VESTIARI: Vestiario[] = [
  { id: "casual_pulito", nome: "Casual pulito", quando: "UGC e racconto: una persona come chi guarda.",
    prompt: "plain crew-neck t-shirt in a solid muted colour (no logos, no prints), dark jeans; hair tidy but natural" },
  { id: "smart_casual", nome: "Smart casual", quando: "Podcast e interviste: credibile senza giacca.",
    prompt: "fitted knit sweater in a solid neutral tone over a plain shirt collar, dark chinos; no logos, no patterns" },
  { id: "elegante", nome: "Elegante", quando: "Autorità, finanza, consulenza: chi sa quello che dice.",
    prompt: "tailored dark blazer over a plain white shirt, no tie, minimal watch; clean lines, no visible brands" },
  { id: "camice", nome: "Camice bianco", quando: "Dottore, farmacista, specialista: la prova indossata.",
    prompt: "clean white lab coat over a plain shirt, name badge without readable text; neat professional look" },
  { id: "sportivo", nome: "Sportivo", quando: "Fitness, integratori, energia.",
    prompt: "fitted technical training top in a solid dark colour, athletic build visible, no logos" },
  { id: "casa", nome: "A casa, comodo", quando: "Sonno, benessere, routine della sera.",
    prompt: "soft oversized cotton sweatshirt in a light neutral tone, relaxed at-home look, bare face, no accessories" },
  { id: "artigiano", nome: "Da lavoro / artigiano", quando: "Officina, cucina, laboratorio: le mani che fanno.",
    prompt: "plain work apron over a solid dark t-shirt, sleeves rolled up, practical and slightly worn; no logos" },
  { id: "creativo", nome: "Creativo urbano", quando: "Infobusiness, marketing, contenuti: giovane e sveglio.",
    prompt: "plain black t-shirt, light overshirt open, simple silver chain; clean modern look, no logos, no prints" },
];

export const vestiarioById = (id: string | null | undefined): Vestiario | null =>
  VESTIARI.find((v) => v.id === id) ?? null;

/** La riga di prompt per il vestiario di un personaggio: vuota se non c'è. */
export function promptVestiario(testo: string | null | undefined): string {
  const t = (testo ?? "").trim();
  if (!t) return "";
  return `Wardrobe, identical in every shot: ${t}. Same garments, same colours, same fit — never change the clothes between clips.`;
}
