import Sidebar from "@/components/Sidebar";
import Autopilot from "@/components/Autopilot";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

export default async function AutopilotPage() {
  const supabase = getServerSupabase();
  // piani attivi recenti, per riprendere l'esecuzione
  const plansRes = await supabase
    .from("hermes_plans")
    .select("id, name, description, status")
    .eq("brand", BRAND)
    .order("id", { ascending: false })
    .limit(6);
  const plans = (plansRes.data as { id: number; name: string; description: string | null; status: string }[]) ?? [];

  return (
    <div className="shell">
      <Sidebar active="Autopilot" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Autopilot</span></div>
        </div>
        <Autopilot recentPlans={plans} />
      </main>
    </div>
  );
}
