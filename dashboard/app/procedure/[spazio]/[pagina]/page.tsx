import KbPagina from "@/components/kb/Pagina";
import ProcedureShell from "@/components/ProcedureShell";
import { apriPagina } from "@/lib/kb";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio, pagina } = await params;
  const p = await apriPagina(spazio, pagina);
  return { title: p ? p.pagina.titolo : "Procedure" };
}

export default async function PaginaPage({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio, pagina } = await params;
  return (
    <ProcedureShell>
      <div className="kb kb-pagina"><KbPagina slugSpazio={spazio} slugPagina={pagina} base="/procedure" /></div>
    </ProcedureShell>
  );
}
