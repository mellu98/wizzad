import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { sezioniPerTipo, gruppoDi, type SezioneBibbia } from "./struttura";

// Le righe della Bibbia seguono il tipo di attività.
//
// Il trigger su `brands` (migration 0095) semina il TRONCO: le sezioni che
// valgono per chiunque. I rami — il metodo di un infobusiness, la storia di un
// personal brand, le licenze di un prodotto digitale, la ricerca profonda
// sull'avatar — nascono qui, quando servono davvero.
//
// Perché non una migration: il tipo di attività si cambia dalla Bibbia, e una
// struttura che si aggiorna solo al deploy vorrebbe dire scegliere
// «Infobusiness» e non vedere comparire niente. Idempotente per costruzione:
// si inserisce solo ciò che manca, e nessun contenuto viene mai toccato.
//
// Le sezioni che NON appartengono più al tipo scelto non si cancellano: se un
// e-commerce diventa infobusiness, «Caratteristiche» resta con quello che ci
// aveva scritto. Sparisce dall'elenco delle cose da compilare, non dalla
// storia — cancellare il lavoro di qualcuno per un cambio di etichetta non è
// un riordino.

export async function assicuraStrutturaBibbia(
  brand: string,
  tipo: string | null | undefined,
): Promise<{ create: string[] }> {
  const supabase = getServerSupabase();
  const previste = sezioniPerTipo(tipo);

  const { data } = await supabase.from("bibbia_sections")
    .select("path").eq("brand", brand).is("folder_id", null);
  const gia = new Set(((data as { path: string }[]) ?? []).map((r) => r.path));

  const mancanti = previste.filter((s) => !gia.has(s.path));
  if (mancanti.length === 0) return { create: [] };

  const righe = mancanti.map((s: SezioneBibbia) => ({
    brand, section_group: gruppoDi(s.path), path: s.path,
    title: s.titolo, hint: s.hint, locked: false, content: "",
  }));
  const ins = await supabase.from("bibbia_sections").insert(righe).select("path");
  if (ins.error) return { create: [] };
  return { create: ((ins.data as { path: string }[]) ?? []).map((r) => r.path) };
}
