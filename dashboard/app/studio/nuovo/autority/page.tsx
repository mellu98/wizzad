import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import AutorityGuidato from "@/components/AutorityGuidato";

export const dynamic = "force-dynamic";

// Il secondo framework guidato: un volto che spiega, e sotto la prova.
export default async function Pagina() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_avatars")
    .select("id, name, reference_urls, voice_id")
    .eq("brand", BRAND).order("id", { ascending: false }).limit(50);
  return <AutorityGuidato avatars={(data as { id: number; name: string; reference_urls: string[] | null; voice_id: string | null }[]) ?? []} />;
}
