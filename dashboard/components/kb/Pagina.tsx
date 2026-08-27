import Link from "next/link";
import { notFound } from "next/navigation";
import { apriPagina, apriSpazio, templateDi, versioniDi } from "@/lib/kb";
import { inOrdine } from "@/lib/kb-conti";
import ProcedurePagina from "@/components/ProcedurePagina";
import ProcedureTemplate from "@/components/ProcedureTemplate";
import ProcedureVisita from "@/components/ProcedureVisita";
import ProcedureVersioni from "@/components/ProcedureVersioni";

export default async function KbPagina({ slugSpazio, slugPagina, base }: {
  slugSpazio: string; slugPagina: string; base: string;
}) {
  const aperta = await apriPagina(slugSpazio, slugPagina);
  if (!aperta) notFound();

  // Prima e dopo: in un percorso «la prossima» è metà del valore, e cercarla
  // nell'indice a ogni pagina è il modo di smettere di seguirlo.
  const spazio = await apriSpazio(slugSpazio);
  const ordine = spazio ? inOrdine(spazio.indice) : [];
  const i = ordine.findIndex((p) => p.id === aperta.pagina.id);
  const prima = i > 0 ? ordine[i - 1] : null;
  const dopo = i >= 0 && i < ordine.length - 1 ? ordine[i + 1] : null;
  const dentro = `${base}/${aperta.spazio.slug}`;
  const template = await templateDi(aperta.spazio.id, aperta.pagina.id);
  const versioni = await versioniDi(slugSpazio, aperta.pagina.id);

  return (
    <>
      <ProcedureVisita spazio={aperta.spazio.slug} paginaId={aperta.pagina.id} />
      <Link className="kb-back" href={dentro}>← {aperta.spazio.nome}</Link>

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

      {versioni && versioni.length > 0 && (
        <ProcedureVersioni spazio={aperta.spazio.slug} paginaId={aperta.pagina.id} versioni={versioni} />
      )}

      <nav className="kb-passi">
        {prima ? <Link className="kb-passo" href={`${dentro}/${prima.slug}`}>← {prima.titolo}</Link> : <span />}
        {dopo && <Link className="kb-passo avanti" href={`${dentro}/${dopo.slug}`}>{dopo.titolo} →</Link>}
      </nav>
    </>
  );
}
