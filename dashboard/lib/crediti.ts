import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// I crediti venduti da noi.
//
// Il saldo non è una colonna: si somma dal libro mastro. Un saldo scritto in
// tabella diverge al primo aggiornamento perso, e su un saldo che il cliente
// ha pagato divergere significa dovergli dei soldi o rubarglieli.
//
// Due modi, e cambiano chi paga la generazione:
//
//   kie_diretto → il cliente mette la sua chiave KIE. Paga lui il fornitore,
//                 noi non tocchiamo quei soldi e il suo saldo non esiste.
//   jarvis      → il cliente compra crediti da noi. Le generazioni girano sul
//                 nostro pool e scalano il suo saldo.

export type Modo = "kie_diretto" | "jarvis";

export async function modoCrediti(brand?: string | null): Promise<Modo> {
  try {
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("accounts").select("crediti_modo").eq("brand", b).maybeSingle();
    return (data as { crediti_modo: string } | null)?.crediti_modo === "jarvis" ? "jarvis" : "kie_diretto";
  } catch {
    // In dubbio si sceglie il modo che NON tocca il nostro pool: sbagliare da
    // questa parte costa una generazione rifiutata, dall'altra costa soldi.
    return "kie_diretto";
  }
}

export type Saldo = { accreditato: number; consumato: number; saldo: number };

export async function saldoCrediti(brand?: string | null): Promise<Saldo> {
  try {
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("v_credit_saldo").select("*").eq("brand", b).maybeSingle();
    const r = data as Record<string, unknown> | null;
    return {
      accreditato: Number(r?.accreditato ?? 0),
      consumato: Number(r?.consumato ?? 0),
      saldo: Number(r?.saldo ?? 0),
    };
  } catch {
    return { accreditato: 0, consumato: 0, saldo: 0 };
  }
}

/** Accredita valore generativo. Torna il saldo dopo, riletto. */
export async function accredita(args: {
  brand: string; importo: number; tipo: "acquisto" | "bonus" | "premio" | "rimborso" | "correzione";
  orderId?: number | null; nota?: string; attore?: string | null;
}): Promise<{ ok: boolean; saldo: number; error?: string }> {
  if (!(args.importo > 0)) return { ok: false, saldo: 0, error: "importo non positivo" };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: args.tipo, importo_eur: args.importo,
    order_id: args.orderId ?? null, nota: args.nota ?? null, attore: args.attore ?? null,
  });
  if (error) return { ok: false, saldo: 0, error: error.message };
  const s = await saldoCrediti(args.brand);
  return { ok: true, saldo: s.saldo };
}

/**
 * Toglie valore dal conto di un cliente.
 *
 * È un accredito negativo, non una cancellazione: la riga di prima resta dove
 * sta. Cancellarla toglierebbe la prova che quei soldi sono passati — e la
 * somma tornerebbe uguale, ma nessuno saprebbe più perché.
 *
 * Non serve un motivo obbligatorio per legge, serve perché fra sei mesi
 * l'unica spiegazione di un saldo più basso sarà quella nota.
 */
export async function storna(args: {
  brand: string; importo: number; tipo: "acquisto" | "bonus" | "premio" | "rimborso" | "correzione";
  nota?: string; attore?: string | null;
}): Promise<{ ok: boolean; saldo: number; error?: string }> {
  if (!(args.importo > 0)) return { ok: false, saldo: 0, error: "importo non positivo" };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: args.tipo, importo_eur: -Math.abs(args.importo),
    nota: args.nota ?? "storno manuale", attore: args.attore ?? null,
  });
  if (error) return { ok: false, saldo: 0, error: error.message };
  const s = await saldoCrediti(args.brand);
  return { ok: true, saldo: s.saldo };
}

/**
 * Scala il saldo per una generazione.
 *
 * `spendId` è la chiave di idempotenza, garantita da un indice unico: il
 * polling dei job può rileggere lo stesso job più volte, e senza quel vincolo
 * una clip verrebbe pagata due volte dal cliente.
 *
 * Un doppio inserimento non è un errore da propagare: è la prova che il
 * vincolo ha funzionato.
 */
export async function consumaCrediti(args: {
  brand: string; importo: number; spendId: number; nota?: string;
}): Promise<{ ok: boolean; gia?: boolean; error?: string }> {
  if (!(args.importo > 0)) return { ok: true };
  const supabase = getServerSupabase();
  const { error } = await supabase.from("credit_ledger").insert({
    brand: args.brand, tipo: "consumo", importo_eur: -Math.abs(args.importo),
    spend_id: args.spendId, nota: args.nota ?? null,
  });
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) return { ok: true, gia: true };
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function movimenti(brand: string, limite = 60) {
  const { data } = await getServerSupabase()
    .from("credit_ledger")
    .select("id, tipo, importo_eur, nota, creato_il")
    .eq("brand", brand).order("id", { ascending: false }).limit(limite);
  return ((data as { id: number; tipo: string; importo_eur: number; nota: string | null; creato_il: string }[]) ?? []);
}

/** Il listino: quanto costa e quanto vale ogni pacchetto. */
export async function listinoPacchetti() {
  const { data } = await getServerSupabase()
    .from("credit_packs").select("*").eq("attivo", true).order("sort");
  return ((data as Record<string, unknown>[]) ?? []).map((p) => ({
    slug: String(p.slug), nome: String(p.nome), descrizione: (p.descrizione as string) ?? null,
    prezzo: Number(p.prezzo_eur), valore: Number(p.valore_eur),
    whop: (p.whop_plan_id as string) ?? null,
    // Il regalo dichiarato: quanto valore in più rispetto a quanto paghi.
    bonus: Number(p.valore_eur) - Number(p.prezzo_eur),
  }));
}
