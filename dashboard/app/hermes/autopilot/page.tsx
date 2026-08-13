import Sidebar from "@/components/Sidebar";
import Autopilot from "@/components/Autopilot";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

export default async function AutopilotPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // piani attivi recenti, per riprendere l'esecuzione
  const [plansRes, cfgRes] = await Promise.all([
    supabase.from("hermes_plans").select("id, name, description, status").eq("brand", BRAND).order("id", { ascending: false }).limit(6),
    supabase.from("hermes_config").select("autonomy").eq("brand", BRAND).maybeSingle(),
  ]);
  const plans = (plansRes.data as { id: number; name: string; description: string | null; status: string }[]) ?? [];
  const autonomy = (cfgRes.data as { autonomy: string } | null)?.autonomy ?? "testing";

  return (
    <div className="shell">
      <Sidebar active="Autopilot" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Autopilot</span></div>
        </div>
        <Autopilot recentPlans={plans} autonomy={autonomy} />
      </main>
    </div>
  );
}
