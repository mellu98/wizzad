import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import Trascrizioni from "@/components/Trascrizioni";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trascrizioni — Delivery" };

// Da una call vera a una riga di manuale.
//
// È il ciclo con cui il manuale è nato — call lette una alla volta, novità
// estratte, conflitti dichiarati invece che risolti a forza — fatto ogni
// volta che arriva una registrazione nuova.
//
// La lettura PROPONE. Le proposte stanno in fondo e le decide una persona:
// un manuale che si riscrive da solo è un manuale di cui nessuno risponde, e
// queste procedure le seguono dei coach su clienti che pagano.

export default async function TrascrizioniPage({ searchParams }: {
  searchParams: Promise<{ apri?: string }>;
}) {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const { apri } = await searchParams;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [tr, integ, st, co] = await Promise.all([
    supabase.from("del_trascrizioni")
      .select("id, titolo, quando, stato, lettura, letto_il, studente_id, coach_id")
      .eq("brand", brand).order("creato_il", { ascending: false }).limit(100),
    supabase.from("del_integrazioni")
      .select("id, fonte, tappe, tipo, cosa, proposta, stato, deciso_da, deciso_il, creato_il")
      .eq("brand", brand).order("creato_il", { ascending: false }).limit(200),
    supabase.from("del_studenti").select("id, nome").eq("brand", brand).order("nome"),
    supabase.from("del_coach").select("id, nome").eq("brand", brand).order("nome"),
  ]);

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link>
          <Link href="/admin/delivery">Delivery</Link><span className="cur">trascrizioni</span>
        </div>
      </div>
      <AdminNav />
      <div>
        <Link className="kb-back" href="/admin/delivery">← delivery</Link>

        <div className="tc-head">
          <div className="tc-kicker">IL MANUALE CHE SI AGGIORNA</div>
          <h1 className="tc-title">Da una call vera a una riga di procedura.</h1>
          <p className="tc-sub">
            Si incolla la trascrizione, la lettura riconosce a che punto del percorso siamo e
            confronta quello che è stato detto con la procedura scritta. Quello che aggiunge
            diventa una proposta; quello che la contraddice diventa un <b>conflitto</b>, non una
            correzione — le trascrizioni dicono cosa è stato fatto, non cosa è giusto.
          </p>
        </div>

        <Trascrizioni
          apri={apri ? Number(apri) : null}
          trascrizioni={(tr.data as never[]) ?? []}
          integrazioni={(integ.data as never[]) ?? []}
          studenti={(st.data as { id: number; nome: string }[]) ?? []}
          coach={(co.data as { id: number; nome: string }[]) ?? []}
        />
      </div>
    </div>
  );
}
