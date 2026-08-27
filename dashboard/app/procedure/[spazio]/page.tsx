import KbSpazio from "@/components/kb/Spazio";
import ProcedureShell from "@/components/ProcedureShell";
import { apriSpazio } from "@/lib/kb";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio } = await params;
  const aperto = await apriSpazio(spazio);
  return { title: aperto ? aperto.spazio.nome : "Procedure" };
}

export default async function SpazioPage({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio } = await params;
  return (
    <ProcedureShell>
      <div className="kb"><KbSpazio slugSpazio={spazio} base="/procedure" /></div>
    </ProcedureShell>
  );
}
