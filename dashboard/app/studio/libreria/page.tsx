import StudioLibreria from "@/components/StudioLibreria";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

// Tutte le generazioni dello Studio in un posto solo, attraverso i progetti.
// La pagina non calcola niente: legge studio_assets e i job ancora in corsa,
// il filtro sta nel client.
export default async function StudioLibreriaPage() {
  const supabase = getServerSupabase();
  const [assetRes, progRes, avRes, jobRes] = await Promise.all([
    supabase.from("studio_assets")
      .select("id, project_id, avatar_id, kind, url, prompt, style, model, source, created_at")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(400),
    supabase.from("studio_projects").select("id, name").eq("brand", BRAND),
    supabase.from("studio_avatars").select("id, name").eq("brand", BRAND),
    supabase.from("studio_jobs")
      .select("id, kind, project_id, cost_estimate, created_at")
      .eq("brand", BRAND).in("status", ["queued", "running"]).order("id", { ascending: false }),
  ]);

  type Riga = { id: number; name: string };
  const progetti = Object.fromEntries((((progRes.data as Riga[]) ?? [])).map((p) => [p.id, p.name]));
  const avatars = Object.fromEntries((((avRes.data as Riga[]) ?? [])).map((a) => [a.id, a.name]));

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">Ogni immagine, clip e voce mai generata</div>
        <h1 className="hm-titolo">Libreria</h1>
        <p className="hm-sub">
          Tutto il materiale dello Studio, attraverso i progetti: si filtra per tipo e per progetto,
          si riguarda, si <b>scarica finché gli URL dei provider sono vivi</b>. Ogni card dice da
          dove viene e ci porta.
        </p>
      </div>

      <section style={{ marginBottom: 24 }}>
        <StudioLibreria
          assets={(assetRes.data as Parameters<typeof StudioLibreria>[0]["assets"]) ?? []}
          progetti={progetti}
          avatars={avatars}
          jobAttivi={(jobRes.data as Parameters<typeof StudioLibreria>[0]["jobAttivi"]) ?? []}
        />
      </section>
    </>
  );
}
