import KbElenco from "@/components/kb/Elenco";
import ProcedureShell from "@/components/ProcedureShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Procedure" };

// La porta di chi è stato invitato.
//
// La gestione — creare spazi, invitare, importare, il delivery — vive nella
// plancia del superadmin. Questa è solo la stanza in cui si legge, ed è
// l'unico indirizzo che si manda a qualcuno di fuori.
export default async function ProcedurePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <ProcedureShell>
      <div className="kb">
        <div className="tc-head">
          <div className="tc-kicker">PROCEDURE</div>
          <h1 className="tc-title">Come si lavora qui.</h1>
        </div>
        <KbElenco base="/procedure" q={q ?? ""} />
      </div>
    </ProcedureShell>
  );
}
