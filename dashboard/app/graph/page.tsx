import Sidebar from "@/components/Sidebar";
import SystemGraph3D from "@/components/SystemGraph3D";
import { getAgentSnapshot } from "@/lib/agent-activity";

export const dynamic = "force-dynamic";

export default async function GraphPage() {
  const snapshot = await getAgentSnapshot();

  return (
    <div className="shell immersive-shell">
      <Sidebar active="Explore Graph" />
      <main className="main immersive-main">
        <SystemGraph3D
          activities={snapshot.activities}
          agents={snapshot.agents}
          mode="explore"
        />
      </main>
    </div>
  );
}
