import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { linguaBrand } from "@/lib/lingua-attiva";
import { Suspense } from "react";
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

  // I luoghi già bloccati del brand: riusarne uno è la strada più corta alla
  // coerenza fra due ads girate «nello stesso posto».
  const { data: luoghi } = await supabase.from("studio_luoghi")
    .select("id, name, reference_urls, angolazioni").eq("brand", BRAND).order("id", { ascending: false }).limit(30);

  // Qui si PAGA prima del copione: il set, i due look, le due inquadrature.
  // Cinque immagini messe insieme senza che nessuna dicesse quanto costa.
  const [costoImg, costoClip, linguaDelBrand] = await Promise.all([
    stimaCosto("image"), stimaCosto("video"), linguaBrand(BRAND),
  ]);

  // Suspense perché il guidato legge ?modo= dalla query: è il confine che
  // Next chiede per useSearchParams, e senza il build lo dichiara.
  return (
    <Suspense fallback={null}>
    <PodcastGuidato
      avatars={(data as { id: number; name: string; reference_urls: string[] | null; voice_id: string | null }[]) ?? []}
      luoghi={((luoghi as { id: number; name: string; reference_urls: string[] | null }[]) ?? [])
        .map((l) => ({ id: l.id, name: l.name, reference_urls: l.reference_urls ?? [] }))}
      costoImg={costoImg} costoClip={costoClip}
      linguaBrand={linguaDelBrand}
    />
    </Suspense>
  );
}
