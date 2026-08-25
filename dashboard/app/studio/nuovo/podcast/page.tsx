import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import PodcastGuidato from "@/components/PodcastGuidato";

export const dynamic = "force-dynamic";

// Il primo framework guidato: la conversazione podcast. Vive fuori dal wizard
// normale perché non è una variante di quello — è un percorso che prepara il
// MATERIALE prima del copione, e quell'ordine è tutto il valore.
export default async function Pagina() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_avatars")
    .select("id, name, reference_urls, voice_id")
    .eq("brand", BRAND)
    // Nessun filtro sullo stato: in tabella gli avatar vivi sono «active», e
    // filtrare su un valore che non esiste svuota la lista senza dirlo.
    .order("id", { ascending: false }).limit(50);

  return <PodcastGuidato avatars={(data as { id: number; name: string; reference_urls: string[] | null; voice_id: string | null }[]) ?? []} />;
}
