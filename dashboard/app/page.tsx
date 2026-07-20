import Sidebar from "@/components/Sidebar";
import SystemGraph3D from "@/components/SystemGraph3D";
import { getAgentSnapshot } from "@/lib/agent-activity";

export const dynamic = "force-dynamic";

export default async function Home() {
  const snapshot = await getAgentSnapshot();

  return (
    <div className="shell immersive-shell">
      <Sidebar active="Home" />
      <main className="main immersive-main">
        <SystemGraph3D
          activities={snapshot.activities}
          agents={snapshot.agents}
          mode="home"
        />
      </main>
    </div>
  );
}
