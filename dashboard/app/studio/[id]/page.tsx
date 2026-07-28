import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import StudioBoard from "@/components/StudioBoard";
import { getServerSupabase } from "@/lib/supabase";
import { kieConfig } from "@/lib/studio/providers";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

type Progetto = {
  id: number; name: string; angle: string | null; brief: string | null;
  aspect_ratio: string; avatar_id: number | null; voice_id: string | null; status: string;
};

export default async function StudioProgettoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  if (!pid) notFound();

  const supabase = getServerSupabase();
  const [pRes, sRes, aRes, bRes, cfg] = await Promise.all([
    supabase.from("studio_projects").select("*").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes").select("*").eq("project_id", pid).eq("brand", BRAND).order("idx"),
    supabase.from("studio_assets").select("id, kind, url, prompt, created_at, scene_id").eq("project_id", pid).order("id", { ascending: false }).limit(60),
    supabase.from("v_ai_budget_today").select("daily_cap, residuo, speso").eq("brand", BRAND).maybeSingle(),
    kieConfig(),
  ]);
  const progetto = pRes.data as Progetto | null;
  if (!progetto) notFound();

  let avatarPronto = false;
  let avatarNome: string | null = null;
  if (progetto.avatar_id) {
    const av = await supabase.from("studio_avatars").select("name, reference_urls").eq("id", progetto.avatar_id).maybeSingle();
    const a = av.data as { name: string; reference_urls: string[] } | null;
    avatarNome = a?.name ?? null;
    avatarPronto = (a?.reference_urls?.length ?? 0) > 0;
  }

  return (
    <div className="shell">
      <Sidebar active="Studio" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <Link className="day-link" href="/studio">Studio</Link>
            <span>/</span><span className="cur">{progetto.name}</span>
          </div>
          <div className="sb-meta">
            {progetto.angle && <span className="sb-meta-angle">{progetto.angle}</span>}
            <span className="sb-meta-chip">{progetto.aspect_ratio}</span>
            {avatarNome && <span className="sb-meta-chip">👤 {avatarNome}{!avatarPronto && " ⚠"}</span>}
          </div>
        </div>

        <StudioBoard
          progettoId={progetto.id}
          formato={progetto.aspect_ratio}
          voceProgetto={progetto.voice_id}
          scene={(sRes.data as never[]) ?? []}
          assets={(aRes.data as never[]) ?? []}
          budget={(bRes.data as never) ?? null}
          stimaImmagine={cfg?.stimaImage ?? 0.05}
          stimaVideo={cfg?.stimaVideo ?? 0.5}
          avatarPronto={avatarPronto}
        />
      </main>
    </div>
  );
}
