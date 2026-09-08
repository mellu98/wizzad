import AutoGuidato from "@/components/AutoGuidato";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";
import { linguaBrand } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";
export const metadata = { title: "Metti solo il copy — Studio" };

export default async function Pagina() {
  const BRAND = await brandAttivo();
  const [{ data }, costoImg, costoClip, linguaDelBrand] = await Promise.all([
    getServerSupabase().from("studio_avatars")
      .select("id, name, reference_urls").eq("brand", BRAND).order("id", { ascending: false }).limit(50),
    stimaCosto("image"),
    stimaCosto("video"),
    linguaBrand(BRAND),
  ]);
  return (
    <AutoGuidato
      avatars={(data as { id: number; name: string; reference_urls: string[] | null }[]) ?? []}
      costoImg={costoImg} costoClip={costoClip}
      linguaBrand={linguaDelBrand}
    />
  );
}
