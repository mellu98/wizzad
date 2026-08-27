import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import KbPagina from "@/components/kb/Pagina";
import { apriPagina } from "@/lib/kb";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio, pagina } = await params;
  const p = await apriPagina(spazio, pagina);
  return { title: p ? `${p.pagina.titolo} — ${p.spazio.nome}` : "Procedure" };
}

export default async function AdminPaginaPage({ params }: { params: Promise<{ spazio: string; pagina: string }> }) {
  const { spazio, pagina } = await params;
  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link>
          <Link href="/admin/procedure">Procedure</Link><span className="cur">pagina</span>
        </div>
      </div>
      <AdminNav />
      <div className="kb kb-pagina"><KbPagina slugSpazio={spazio} slugPagina={pagina} base="/admin/procedure" /></div>
    </div>
  );
}
