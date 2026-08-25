import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import StudioFlusso from "@/components/StudioFlusso";

export const dynamic = "force-dynamic";

// La vista Flusso: l'ad come canvas a nodi. La pagina carica lo stato e
// basta — pan, zoom, azioni e polling vivono nel componente client.
export default async function FlussoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  if (!pid) notFound();

  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("id, name, aspect_ratio").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("id, idx, beat, speech, duration_s, status, start_image_url, video_url, audio_url, voice_id, mood, shot")
      .eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { id: number; name: string; aspect_ratio: string } | null;
  if (!prog) notFound();

  return (
    <StudioFlusso
      progettoId={prog.id}
      nome={prog.name}
      formato={prog.aspect_ratio ?? "9:16"}
      scene={(sRes.data as never[]) ?? []}
    />
  );
}
