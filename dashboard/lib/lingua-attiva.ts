import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { LINGUA_DEFAULT, lingua, istruzioneLingua } from "@/lib/lingue";

// In che lingua esce il contenuto, adesso.
//
// Due livelli e nient'altro: il brand ha la sua lingua di casa, e il singolo
// progetto può uscirne. Un brand italiano che testa la Germania non cambia le
// impostazioni di tutto: apre un progetto in tedesco.
//
// Se il database non risponde si scrive in italiano invece di fallire: una
// generazione che si ferma perché non sa in che lingua parlare è peggio di una
// generazione nella lingua di casa.

export async function linguaBrand(brand?: string | null): Promise<string> {
  try {
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("accounts").select("lingua").eq("brand", b).maybeSingle();
    return (data as { lingua: string | null } | null)?.lingua || LINGUA_DEFAULT;
  } catch {
    return LINGUA_DEFAULT;
  }
}

/** La lingua di un progetto: la sua, altrimenti quella del brand. */
export async function linguaProgetto(progettoId: number | null | undefined, brand?: string | null): Promise<string> {
  if (!progettoId) return linguaBrand(brand);
  try {
    // Il brand nella query, non solo nel fallback: un id di progetto altrui
    // restituiva la SUA lingua invece di quella di casa.
    const b = brand ?? (await brandAttivo());
    const { data } = await getServerSupabase()
      .from("studio_projects").select("lingua").eq("id", progettoId).eq("brand", b).maybeSingle();
    const l = (data as { lingua: string | null } | null)?.lingua;
    return l || (await linguaBrand(brand));
  } catch {
    return linguaBrand(brand);
  }
}

/** Il blocco pronto da infilare in un system prompt. */
export async function bloccoLingua(progettoId?: number | null, brand?: string | null): Promise<string> {
  return istruzioneLingua(await linguaProgetto(progettoId ?? null, brand));
}

export { lingua, istruzioneLingua };
