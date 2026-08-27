import Link from "next/link";
import { notFound } from "next/navigation";
import { apriPagina, apriSpazio, templateDi } from "@/lib/kb";
import { inOrdine } from "@/lib/kb-conti";
import ProcedurePagina from "@/components/ProcedurePagina";
import ProcedureShell from "@/components/ProcedureShell";
import ProcedureTemplate from "@/components/ProcedureTemplate";
import ProcedureVisita from "@/components/ProcedureVisita";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio, pagina } = await params;
  const p = await apriPagina(spazio, pagina);
  return { title: p ? `${p.pagina.titolo} — ${p.spazio.nome}` : "Procedure" };
}

export default async function PaginaPage({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio: slugSpazio, pagina: slugPagina } = await params;
  const aperta = await apriPagina(slugSpazio, slugPagina);
  if (!aperta) notFound();

  // Prima e dopo: in un percorso «la prossima» è metà del valore, e cercarla
  // nell'indice a ogni pagina è il modo di smettere di seguirlo.
  const spazio = await apriSpazio(slugSpazio);
  const ordine = spazio ? inOrdine(spazio.indice) : [];
  const i = ordine.findIndex((p) => p.id === aperta.pagina.id);
  const prima = i > 0 ? ordine[i - 1] : null;
  const dopo = i >= 0 && i < ordine.length - 1 ? ordine[i + 1] : null;
  const base = `/procedure/${aperta.spazio.slug}`;
  const template = await templateDi(aperta.spazio.id, aperta.pagina.id);

  return (
    <ProcedureShell>
      <div className="kb kb-pagina">
      <ProcedureVisita spazio={aperta.spazio.slug} paginaId={aperta.pagina.id} />
      <Link className="kb-back" href={base}>← {aperta.spazio.nome}</Link>

      <ProcedurePagina
        spazio={aperta.spazio.slug}
        pagina={aperta.pagina}
        puoScrivere={aperta.puoScrivere}
        giaLetta={spazio?.lette.has(aperta.pagina.id) ?? false}
      />

      <ProcedureTemplate
        spazio={aperta.spazio.slug}
        paginaId={aperta.pagina.id}
        iniziali={template}
        puoScrivere={aperta.puoScrivere}
      />

      <nav className="kb-passi">
        {prima
          ? <Link className="kb-passo" href={`${base}/${prima.slug}`}>← {prima.titolo}</Link>
          : <span />}
        {dopo && <Link className="kb-passo avanti" href={`${base}/${dopo.slug}`}>{dopo.titolo} →</Link>}
      </nav>
      </div>
    </ProcedureShell>
  );
}
