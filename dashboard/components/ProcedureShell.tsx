import Link from "next/link";
import { redirect } from "next/navigation";
import { utenteCorrente } from "@/lib/auth";
import CoachBarra from "@/components/CoachBarra";

// La cornice di chi è stato invitato.
//
// Qui NON c'è la navigazione dell'app — la mette il layout, che per un ospite
// disegna una barra con dentro due cose: chi sei e come si esce. Non è una
// scelta estetica: chi entra da questo indirizzo è stato invitato a delle
// procedure, non al software, e una sidebar piena di link che rimbalzano gli
// racconterebbe un prodotto a cui non è entrato.
//
// Il superadmin passa perché deve poter aprire il link che ha mandato e
// vedere quello che vede l'invitato. Gestisce da /admin/procedure, che è
// un'altra stanza — e il link per tornarci sta qui, perché scoprire di essere
// nella vista sbagliata e non avere una porta è il modo di riscrivere l'URL
// a mano ogni volta.
export default async function ProcedureShell({ children }: { children: React.ReactNode }) {
  const io = await utenteCorrente();
  // Il coach passa: il manuale è lo strumento con cui conduce, e senza
  // sarebbe un rimbalzo fra due pagine — il middleware lo rimanderebbe a
  // /coach e lui riproverebbe da qui.
  const puo = ["ospite", "coach", "superadmin"];
  if (io && !puo.includes(io.ruolo ?? "")) redirect("/panoramica");

  return (
    <>
      {io?.ruolo === "coach" && <CoachBarra nome={io.email} />}
      <main className="main kb-solo">
      {io?.ruolo === "superadmin" && (
        <div className="kb-vista-ospite">
          Stai guardando la vista dell&apos;invitato.
          <Link href="/admin/procedure">gestisci nella plancia →</Link>
        </div>
      )}
      {children}
      </main>
    </>
  );
}
