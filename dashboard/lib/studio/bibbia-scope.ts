import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// La knowledge base segue la cartella.
//
// Una cartella con Bibbia PROPRIA isola i suoi progetti: l'AI legge solo le
// sezioni di quella cartella, non quelle del brand — è il senso di avere un
// prodotto o un test staccato. Tutto il resto legge la Bibbia del brand,
// che vive nelle righe con folder_id nullo.

/** L'id della Bibbia di cartella per questo progetto, o null (= Bibbia del brand). */
export async function bibbiaFolderDiProgetto(progettoId?: number | null): Promise<number | null> {
  if (!progettoId) return null;
  const supabase = getServerSupabase();
  const brand = await brandAttivo();
  const p = await supabase.from("studio_projects").select("folder_id").eq("id", progettoId).eq("brand", brand).maybeSingle();
  const fid = (p.data as { folder_id: number | null } | null)?.folder_id ?? null;
  if (!fid) return null;
  const f = await supabase.from("studio_folders").select("bibbia_mode").eq("id", fid).eq("brand", brand).maybeSingle();
  return (f.data as { bibbia_mode: string } | null)?.bibbia_mode === "propria" ? fid : null;
}
