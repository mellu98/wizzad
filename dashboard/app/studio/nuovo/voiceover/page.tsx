import VoiceoverGuidato from "@/components/VoiceoverGuidato";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { stimaCosto } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";
export const metadata = { title: "Voce fuori campo — Studio" };

export default async function VoiceoverPage() {
  // Il costo si dichiara prima: è la cifra che decide se questa ad si fa
  // adesso o si accorcia.
  const [{ data }, costoImg, costoClip] = await Promise.all([
    getServerSupabase().from("studio_avatars").select("id, name, reference_urls")
      .eq("brand", await brandAttivo()).order("id", { ascending: false }),
    stimaCosto("image"),
    stimaCosto("video"),
  ]);
  return (
    <VoiceoverGuidato
      avatars={(data as { id: number; name: string; reference_urls: string[] | null }[]) ?? []}
      costoImg={costoImg} costoClip={costoClip}
    />
  );
}
