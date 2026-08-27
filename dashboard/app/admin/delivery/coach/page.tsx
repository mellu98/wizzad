import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import { utenteCorrente } from "@/lib/auth";
import { brandAttivo } from "@/lib/brand";
import { getServerSupabase } from "@/lib/supabase";
import CoachElenco from "@/components/CoachElenco";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coach — Delivery" };

// I coach, in una lista.
//
// Tre cose per riga: chi è, se entra, quanto gli devi. Il resto sta nella
// sua scheda — contratto, livello, mese per mese — perché sono cose che si
// guardano una volta al mese, non ogni giorno.

export default async function CoachIndexPage() {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "superadmin") redirect("/panoramica");

  const brand = await brandAttivo();
  const supabase = getServerSupabase();
  const [co, st, cm, lv] = await Promise.all([
    supabase.from("del_coach").select("*").eq("brand", brand).order("nome"),
    supabase.from("del_studenti").select("id, coach_id, stato").eq("brand", brand),
    supabase.from("v_del_compenso_mese").select("coach_id, residuo").eq("brand", brand),
    supabase.from("v_del_livello").select("coach_id, livello, call_alte, soglia_call, mancanti").eq("brand", brand),
  ]);

  const studenti = ((st.data as { id: number; coach_id: number | null; stato: string }[]) ?? []);
  const residui = new Map<number, number>();
  for (const r of ((cm.data as { coach_id: number; residuo: number }[]) ?? [])) {
    residui.set(r.coach_id, (residui.get(r.coach_id) ?? 0) + Number(r.residuo ?? 0));
  }
  const livelli = new Map(((lv.data as { coach_id: number; livello: number; call_alte: number; soglia_call: number; mancanti: number }[]) ?? [])
    .map((x) => [x.coach_id, x]));

  const righe = ((co.data as { id: number; nome: string; email: string; livello: string; stato: string; accesso: boolean }[]) ?? [])
    .map((c) => ({
      ...c,
      studenti: studenti.filter((s) => s.coach_id === c.id && s.stato === "attivo").length,
      residuo: residui.get(c.id) ?? 0,
      lv: livelli.get(c.id) ?? null,
    }));

  return (
    <div className="adm">
      <div className="topbar">
        <div className="breadcrumb">
          <span>⌂</span><Link href="/admin">Superadmin</Link>
          <Link href="/admin/delivery">Delivery</Link><span className="cur">coach</span>
        </div>
      </div>
      <AdminNav />

      <div className="dt-testa">
        <div>
          <h1 className="tc-title">Coach</h1>
          <p className="tc-sub">
            Chi segue chi, chi entra, quanto gli devi. L&apos;interruttore dell&apos;accesso è la
            prima cosa: acceso, entra da <code>/coach</code> e vede solo i suoi studenti.
          </p>
        </div>
      </div>

      <CoachElenco righe={righe} />
    </div>
  );
}
