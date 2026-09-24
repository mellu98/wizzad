import "server-only";
import { leggiConto } from "@/lib/account";
import { copreModulo } from "@/lib/moduli";
import { findCategory } from "@/lib/tools/registry";

/**
 * Un tool del catalogo si esegue solo se il piano del brand ne copre la
 * categoria. La pagina li nascondeva già; l'API no, e i tool della categoria
 * «numeri» e «cod» leggono il P&L e gli esiti di consegna con
 * `leggi_metriche` — un piano solo-Studio, o chiunque a perimetro chiuso, li
 * eseguiva mandando il nome a mano. Se il conto non si legge si nega.
 */
export async function categoriaConcessa(categoryId: string, brand: string): Promise<boolean> {
  const cat = findCategory(categoryId);
  if (!cat) return false;
  try {
    const conto = await leggiConto(brand);
    if (conto.errore) return false;
    return copreModulo(conto.moduli, cat.modulo);
  } catch {
    return false;
  }
}
