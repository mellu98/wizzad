import "server-only";
import { getServerSupabase } from "@/lib/supabase";

// Le cartelle che nascono da sole.
//
// Native e traduzioni finiscono fra «Le tue ads» dentro una cartella loro:
// chi cerca una native la cerca lì, non fra le clip. La cartella si crea
// alla prima cosa che ci entra, per brand — mai una riga vuota in anticipo.
export async function cartellaPerNome(brand: string, nome: string): Promise<number | null> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_folders").select("id").eq("brand", brand).eq("name", nome).limit(1).maybeSingle();
  const gia = (data as { id: number } | null)?.id;
  if (gia) return gia;
  const { data: nuova, error } = await supabase.from("studio_folders").insert({ brand, name: nome, bibbia_mode: "brand" }).select("id").maybeSingle();
  if (error) {
    // Due salvataggi insieme: la seconda insert perde e rilegge.
    const { data: r } = await supabase.from("studio_folders").select("id").eq("brand", brand).eq("name", nome).limit(1).maybeSingle();
    return (r as { id: number } | null)?.id ?? null;
  }
  return (nuova as { id: number } | null)?.id ?? null;
}

export const CARTELLA_NATIVE = "Native";
export const CARTELLA_TRADUZIONI = "Traduzioni";
