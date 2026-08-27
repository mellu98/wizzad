import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import KbSpazio from "@/components/kb/Spazio";
import { apriSpazio } from "@/lib/kb";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio } = await params;
  const aperto = await apriSpazio(spazio);
  return { title: aperto ? `${aperto.spazio.nome} — Procedure` : "Procedure" };
}

export default async function AdminSpazioPage({ params }: { params: Promise<{ spazio: string }> }) {
  const { spazio } = await params;
  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link>
          <Link href="/admin/procedure">Procedure</Link><span className="cur">spazio</span>
        </div>
      </div>
      <AdminNav />
      <div className="kb"><KbSpazio slugSpazio={spazio} base="/admin/procedure" /></div>
    </div>
  );
}
