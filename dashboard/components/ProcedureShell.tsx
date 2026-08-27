import Sidebar from "@/components/Sidebar";
import { utenteCorrente } from "@/lib/auth";

// La cornice delle procedure, che cambia con chi guarda.
//
// Per chi lavora qui sono una stanza in più della plancia, e portano la
// navigazione come tutte le altre. Per un ospite invitato sono TUTTO il
// software che vede: una sidebar piena di link che rimbalzano gli
// racconterebbe un prodotto a cui non è entrato — e chiamerebbe `/api/brand`,
// che al suo ruolo risponde 403.
export default async function ProcedureShell({ children }: { children: React.ReactNode }) {
  const io = await utenteCorrente();
  if (io?.ruolo === "ospite") return <main className="main kb-solo">{children}</main>;
  return (
    <div className="shell">
      <Sidebar active="Procedure" />
      <main className="main">{children}</main>
    </div>
  );
}
