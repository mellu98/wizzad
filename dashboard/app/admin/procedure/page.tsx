import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import KbElenco from "@/components/kb/Elenco";

export const dynamic = "force-dynamic";
export const metadata = { title: "Procedure — Superadmin" };

// Le procedure del team, dentro la plancia.
//
// Non sono una stanza del prodotto: sono la cassetta degli attrezzi di chi il
// prodotto lo consegna. Un cliente non le compra e non le vede — le vede chi
// lavora qui, e chi viene invitato a un singolo spazio.
export default async function AdminProcedurePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Procedure</span></div>
      </div>
      <AdminNav />

      <div className="tc-head">
        <div className="tc-kicker">PROCEDURE</div>
        <h1 className="tc-title">Come si lavora qui.</h1>
        <p className="tc-sub">
          Gli spazi sono gruppi di procedure: uno per reparto, uno per l&apos;onboarding di chi
          entra, uno per un percorso di formazione. Ogni spazio si condivide da solo — chi
          invii vede quello e nient&apos;altro, non il resto della piattaforma.
        </p>
      </div>

      <KbElenco base="/admin/procedure" q={q ?? ""} />
    </div>
  );
}
