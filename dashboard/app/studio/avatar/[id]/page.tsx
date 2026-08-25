import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import AvatarProfilo from "@/components/AvatarProfilo";

export const dynamic = "force-dynamic";

// La pagina di un avatar: un personaggio ricorrente non è una riga di una
// lista, è un profilo — con la sua barra di generazione in cima e tutto
// quello che ha già fatto sotto.
export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [avRes, asRes] = await Promise.all([
    supabase.from("studio_avatars")
      .select("id, name, description, reference_urls, voice_id, kie_voice_id")
      .eq("id", Number(id)).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_assets")
      .select("id, kind, url, prompt, style, created_at")
      .eq("brand", BRAND).eq("avatar_id", Number(id))
      .order("id", { ascending: false }).limit(120),
  ]);
  if (!avRes.data) notFound();

  const av = avRes.data as { id: number; name: string; description: string | null; reference_urls: string[] | null; voice_id: string | null; kie_voice_id: string | null };
  return (
    <AvatarProfilo
      avatar={{ ...av, reference_urls: av.reference_urls ?? [] }}
      assets={(asRes.data as { id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string }[]) ?? []}
    />
  );
}
