import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { prezzoValido, costoDaCrediti, type PrezzoUnitario } from "@/lib/costi-conti";

/**
 * Il listino dei fornitori: quanto costa un'unità, e da quando.
 *
 * Prima il tasso crediti→euro era uno scalare nella configurazione
 * dell'integrazione KIE (`eur_per_credito`). Un solo numero significa che il
 * giorno in cui il fornitore ritocca il listino TUTTA la storia si ri-prezza
 * al tasso nuovo: il costo di marzo cambia in agosto, e il margine su cui
 * avevi deciso un prezzo non è più quello. È la stessa ragione per cui i
 * costi del P&L stanno in `cost_rules` con `valid_from`.
 *
 * Perché `llm_prezzi` invece non è versionato, e va bene così: il costo di una
 * chiamata a Claude viene calcolato al momento e SCRITTO in `ai_usage.cost_eur`.
 * La storia è già congelata riga per riga. Per KIE no — il costo in euro non
 * veniva scritto, e i crediti da soli non sono un prezzo. Versionare serve
 * dove la storia si ricalcola.
 */

export type Unita = "credito" | "carattere" | "secondo";

type Voce = { fornitore: string; unita: string; prezzo_eur: number; valid_from: string; valid_to: string | null };

let cache: Voce[] | null = null;
let letto = 0;
const TTL = 5 * 60_000;

async function leggi(): Promise<Voce[]> {
  if (cache && Date.now() - letto < TTL) return cache;
  const { data } = await getServerSupabase()
    .from("listino_fornitori")
    .select("fornitore, unita, prezzo_eur, valid_from, valid_to");
  cache = ((data as Voce[]) ?? []).map((v) => ({ ...v, prezzo_eur: Number(v.prezzo_eur) }));
  letto = Date.now();
  return cache;
}

/** Svuota la cache: la chiama chi scrive un prezzo, o il listino resta vecchio per cinque minuti. */
export function scordaListino(): void { cache = null; letto = 0; }

/**
 * Il prezzo di un'unità nel giorno indicato. `null` quando non è dichiarato —
 * mai un default, mai uno zero: senza prezzo il costo non si sa, e dirlo è
 * l'unica risposta onesta.
 */
export async function prezzoUnitario(
  fornitore: string,
  unita: Unita,
  giorno: string,
): Promise<number | null> {
  const righe: PrezzoUnitario[] = (await leggi())
    .filter((v) => v.fornitore === fornitore && v.unita === unita)
    .map((v) => ({ prezzo_eur: v.prezzo_eur, valid_from: v.valid_from, valid_to: v.valid_to }));
  return prezzoValido(righe, giorno);
}

export type CostoReale = {
  /** euro, `null` quando il costo vero non è ricostruibile */
  eur: number | null;
  fonte: "fornitore" | "listino" | "ignoto";
  nota: string | null;
};

/**
 * Il costo reale di una generazione, dalle due cose che il provider risponde.
 *
 * L'ordine non è casuale: se il provider dà direttamente gli euro, quelli
 * vincono. Altrimenti i **crediti** sono l'unità che ha dichiarato davvero, e
 * moltiplicati per un prezzo con validità danno un numero che si verifica
 * contro la fattura. Senza prezzo a listino il costo resta ignoto e lo si
 * scrive: una stima ricopiata dentro `actual` diventa indistinguibile da una
 * conferma il giorno dopo — è successo, ed è il motivo per cui questa
 * funzione esiste.
 */
export async function costoReale(args: {
  provider: string;
  giorno: string;
  euroDalProvider: number | null;
  crediti: number | null;
}): Promise<CostoReale> {
  if (args.euroDalProvider != null && args.euroDalProvider > 0) {
    return { eur: args.euroDalProvider, fonte: "fornitore", nota: null };
  }
  if (args.crediti != null && args.crediti > 0) {
    const p = await prezzoUnitario(args.provider, "credito", args.giorno);
    const eur = costoDaCrediti(args.crediti, p);
    if (eur != null) {
      return { eur, fonte: "listino", nota: `${args.crediti} crediti × ${p} €` };
    }
    return {
      eur: null,
      fonte: "ignoto",
      nota: `${args.crediti} crediti, ma nessun prezzo a listino per «${args.provider}» al ${args.giorno}: aggiungilo in Superadmin → Costi.`,
    };
  }
  return { eur: null, fonte: "ignoto", nota: "il fornitore non ha dichiarato né euro né crediti" };
}
