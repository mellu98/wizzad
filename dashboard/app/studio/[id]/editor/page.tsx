import StudioEditor from "@/components/StudioEditor";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { normalizzaMontaggio, type Montaggio, type ScenaPerMontaggio } from "@/lib/studio/montaggio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Montaggio — Studio" };

// L'editor di montaggio di un'ad: la pagina è solo il carico dei dati, la
// decisione vive nel componente e il documento in `studio_projects.montaggio`.
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("id, name, aspect_ratio, montaggio, vo_url").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("id, idx, beat, speech, duration_s, video_url, start_image_url, audio_url, vo_start, vo_end")
      .eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { id: number; name: string; aspect_ratio: string | null; montaggio: unknown; vo_url: string | null } | null;
  if (!prog) return <div className="error-box" style={{ margin: 24 }}>Progetto inesistente.</div>;
  const scene = ((sRes.data as ScenaPerMontaggio[]) ?? []);

  // Il montaggio salvato si normalizza QUI, contro le scene di adesso: un
  // segmento su una scena eliminata non deve arrivare al browser.
  const montaggio: Montaggio | null = prog.montaggio
    ? normalizzaMontaggio(prog.montaggio, scene).montaggio
    : null;

  return (
    <StudioEditor
      progettoId={prog.id}
      nome={prog.name}
      formato={prog.aspect_ratio ?? "9:16"}
      scene={scene}
      montaggioIniziale={montaggio}
      voceUnica={!!prog.vo_url}
    />
  );
}
