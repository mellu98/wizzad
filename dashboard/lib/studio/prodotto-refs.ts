import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { SHOT_IDENTITA } from "./prodotto";
import { brandAttivo } from "@/lib/brand";


/**
 * Le foto del prodotto da allegare a una generazione: una per shot
 * d'identità, la più recente, nell'ordine fronte → tre quarti → in mano.
 *
 * Massimo `max` (i modelli hanno un tetto di riferimenti, e le foto
 * dell'avatar hanno la precedenza sul volto): meglio due referenze buone che
 * cinque che si contendono l'attenzione del modello.
 */
export async function fotoProdotto(max = 2): Promise<string[]> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("product_shots")
    .select("shot_id, url").eq("brand", (await brandAttivo()))
    .in("shot_id", [...SHOT_IDENTITA])
    .order("id", { ascending: false });
  const righe = (data as { shot_id: string; url: string }[] | null) ?? [];
  const out: string[] = [];
  for (const shot of SHOT_IDENTITA) {
    const r = righe.find((x) => x.shot_id === shot);
    if (r) out.push(r.url);
    if (out.length >= max) break;
  }
  return out;
}
