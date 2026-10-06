import Sidebar from "@/components/Sidebar";
import SystemGraph3D from "@/components/SystemGraph3D";
import { getAgentSnapshot } from "@/lib/agent-activity";
import { perimetroChiuso } from "@/lib/perimetro";

export const dynamic = "force-dynamic";

export const metadata = { title: "Grafo — wizzadd.ai" };

// Il grafo del sistema, nella plancia del superadmin.
//
// La pagina `/graph` sta fuori dal perimetro (mostra agenti e attività di
// Hermes) e a perimetro chiuso rimanda allo Studio, per tutti. Qui vive dentro
// `/admin`, che il middleware riserva al superadmin: si guarda il grafo senza
// riaprire il resto del sistema ai clienti. A perimetro chiuso i link verso le
// aree (P&L, ordini, agenti) si spengono, perché porterebbero a pagine chiuse.
export default async function GrafoAdmin() {
  const snapshot = await getAgentSnapshot();
  return (
    <div className="shell immersive-shell">
      <Sidebar active="Explore Graph" />
      <main className="main immersive-main">
        <SystemGraph3D
          activities={snapshot.activities}
          agents={snapshot.agents}
          mode="explore"
          collegamenti={!perimetroChiuso()}
        />
      </main>
    </div>
  );
}
