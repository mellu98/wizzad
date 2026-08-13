import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// La scelta dopo l'accesso: quale cappello indossi.
//
// Chi entra può essere il gestore di UN brand o il superadmin che li vede
// tutti. Qui si sceglie — e con più tenant questa pagina elencherà solo gli
// account di cui sei membro, col superadmin visibile solo a chi ha il ruolo.
// La rotta è protetta: arrivarci da «Entra» sulla vetrina fa scattare
// l'autenticazione.

type Account = { id: number; brand: string; name: string; plan: string; status: string };

export default async function ScegliPage() {
  const supabase = getServerSupabase();
  const [accRes, superRes] = await Promise.all([
    supabase.from("accounts").select("id, brand, name, plan, status").order("id"),
    supabase.from("account_members").select("id").eq("role", "superadmin").limit(1),
  ]);
  const accounts = (accRes.data as Account[]) ?? [];
  const haSuperadmin = ((superRes.data as { id: number }[]) ?? []).length > 0;

  return (
    <div className="sc">
      <div className="sc-box">
        <div className="sc-logo">◈ Jarvis</div>
        <h1 className="sc-tit">Dove vuoi entrare?</h1>
        <p className="sc-sub">
          I tuoi account e, se ti spetta, la plancia che li vede tutti.
        </p>

        <div className="sc-lista">
          {haSuperadmin && (
            <Link className="sc-card super" href="/admin">
              <span className="sc-ic">👁</span>
              <span className="sc-txt">
                <b>Superadmin</b>
                <em>Tutti i tenant: MRR, fatturato, spesa AI, ultima attività</em>
              </span>
              <span className="sc-vai">→</span>
            </Link>
          )}
          {accounts.map((a) => (
            <Link className="sc-card" key={a.id} href="/panoramica">
              <span className="sc-ic">▣</span>
              <span className="sc-txt">
                <b>{a.name}</b>
                <em>piano {a.plan} · {a.status === "active" ? "attivo" : a.status}</em>
              </span>
              <span className="sc-vai">→</span>
            </Link>
          ))}
        </div>

        <p className="sc-nota">
          Ogni account ha le <b>sue</b> integrazioni, le sue chiavi e i suoi numeri: niente si
          mescola. Il cambio account vive anche in topbar, dal selettore del brand.
        </p>
      </div>
    </div>
  );
}
