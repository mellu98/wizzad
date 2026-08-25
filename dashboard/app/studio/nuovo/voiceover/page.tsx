import VoiceoverGuidato from "@/components/VoiceoverGuidato";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Voce fuori campo — Studio" };

export default async function VoiceoverPage() {
  const { data } = await getServerSupabase()
    .from("studio_avatars").select("id, name, reference_urls")
    .eq("brand", await brandAttivo()).order("id", { ascending: false });
  return <VoiceoverGuidato avatars={(data as { id: number; name: string; reference_urls: string[] | null }[]) ?? []} />;
}
