import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import TeamElenco from "@/components/TeamElenco";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team — Superadmin" };

// Il team: chi fa girare il servizio.
//
// Coach, head coach, editor, chi esegue i DFY. Il meccanismo che serve loro è
// lo stesso — una cosa da fare, la procedura che dice come farla, una prova
// che è stata fatta — quindi stanno in una lista sola invece che in tre
// pagine che si somigliano.
//
// Per ognuno tre cose: se entra, cosa ha in mano, quanto gli devi. E il
// posto da cui gli metti una cosa da fare, che è il gesto che questa pagina
// deve rendere immediato.

export default async function TeamPage() {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const brand = await brandAttivo();
  const supabase = getServerSupabase();
  const [co, st, cm, lv, tk] = await Promise.all([
    supabase.from("del_coach").select("*").eq("brand", brand).order("mansione").order("nome"),
    supabase.from("del_studenti").select("id, nome, coach_id, stato").eq("brand", brand).order("nome"),
    supabase.from("v_del_compenso_mese").select("coach_id, residuo").eq("brand", brand),
    supabase.from("v_del_livello").select("coach_id, livello, call_alte, soglia_call, mancanti").eq("brand", brand),
    supabase.from("team_task").select("id, coach_id, titolo, fonte, scadenza, stato, studente_id")
      .eq("brand", brand).eq("stato", "aperta").order("scadenza", { nullsFirst: false }),
  ]);

  const studenti = ((st.data as { id: number; nome: string; coach_id: number | null; stato: string }[]) ?? []);
  const task = ((tk.data as { id: number; coach_id: number; titolo: string; fonte: string; scadenza: string | null; stato: string; studente_id: number | null }[]) ?? []);

  const residui = new Map<number, number>();
  for (const r of ((cm.data as { coach_id: number; residuo: number }[]) ?? [])) {
    residui.set(r.coach_id, (residui.get(r.coach_id) ?? 0) + Number(r.residuo ?? 0));
  }
  const livelli = new Map(((lv.data as { coach_id: number; livello: number; call_alte: number; soglia_call: number; mancanti: number }[]) ?? [])
    .map((x) => [x.coach_id, x]));

  const oggi = new Date().toISOString().slice(0, 10);
  const righe = ((co.data as { id: number; nome: string; email: string; mansione: string; livello: string; stato: string; accesso: boolean }[]) ?? [])
    .map((c) => {
      const sue = task.filter((t) => t.coach_id === c.id);
      return {
        ...c,
        studenti: studenti.filter((s) => s.coach_id === c.id && s.stato === "attivo").length,
        residuo: residui.get(c.id) ?? 0,
        lv: livelli.get(c.id) ?? null,
        task: sue.length,
        // In ritardo è l'unico numero che vale la pena vedere da fuori: il
        // resto è il suo lavoro, questo è un segnale.
        inRitardo: sue.filter((t) => t.scadenza && t.scadenza < oggi).length,
      };
    });

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb"><span>⌂</span><Link href="/admin">Superadmin</Link><span className="cur">Team</span></div>
      </div>
      <AdminNav />

      <div className="dt-testa">
        <div>
          <h1 className="tc-title">Team</h1>
          <p className="tc-sub">
            Chi fa girare il servizio. Per ognuno: se entra, cosa ha in mano, quanto gli devi —
            e da qui gli metti una cosa da fare.
          </p>
        </div>
        <nav className="dt-link">
          <Link href="/admin/delivery">clienti</Link>
          <Link href="/admin/procedure">procedure</Link>
        </nav>
      </div>

      <TeamElenco
        righe={righe}
        studenti={studenti.filter((s) => s.stato === "attivo")}
      />
    </div>
  );
}
