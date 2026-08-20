import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { shotIdentitaPerTipo } from "./prodotto";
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
  const brand = await brandAttivo();
  // Quali foto siano «l'identità» dipende da cosa vende il brand: per un
  // e-commerce è il prodotto, per un digitale la schermata mentre lavora.
  const acc = await supabase.from("accounts").select("tipo_attivita").eq("brand", brand).maybeSingle();
  const identita = shotIdentitaPerTipo((acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita);
  if (identita.length === 0) return [];
  const { data } = await supabase.from("product_shots")
    .select("shot_id, url").eq("brand", brand)
    .in("shot_id", [...identita])
    .order("id", { ascending: false });
  const righe = (data as { shot_id: string; url: string }[] | null) ?? [];
  const out: string[] = [];
  for (const shot of identita) {
    const r = righe.find((x) => x.shot_id === shot);
    if (r) out.push(r.url);
    if (out.length >= max) break;
  }
  return out;
}
