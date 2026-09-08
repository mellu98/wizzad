import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { linguaBrand } from "@/lib/lingua-attiva";
import AutorityGuidato from "@/components/AutorityGuidato";

export const dynamic = "force-dynamic";

// Il secondo framework guidato: un volto che spiega, e sotto la prova.
export default async function Pagina() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // Il costo si dichiara PRIMA, come ovunque nel sistema: qui il percorso
  // guidato non genera clip, ma chi preme «crea» deve sapere quanto costerà
  // generarla tutta — è l'unica cifra che cambia la decisione.
  const [{ data }, costoImg, costoClip, linguaDelBrand] = await Promise.all([
    supabase.from("studio_avatars")
      .select("id, name, reference_urls, voice_id")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(50),
    stimaCosto("image"),
    stimaCosto("video"),
    linguaBrand(BRAND),
  ]);
  return (
    <AutorityGuidato
      avatars={(data as { id: number; name: string; reference_urls: string[] | null; voice_id: string | null }[]) ?? []}
      costoImg={costoImg} costoClip={costoClip}
      linguaBrand={linguaDelBrand}
    />
  );
}
