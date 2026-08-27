import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { utenteCorrente } from "@/lib/auth";
import { apriStudente } from "@/lib/delivery";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import StudentePercorso from "@/components/StudentePercorso";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await apriStudente(Number(id));
  return { title: s ? `${s.studente.nome} — Delivery` : "Studente" };
}

export default async function StudentePage({ params }: { params: Promise<{ id: string }> }) {
  const io = await utenteCorrente();
  if (io && io.ruolo !== "owner" && io.ruolo !== "superadmin") redirect("/panoramica");

  const { id } = await params;
  const dati = await apriStudente(Number(id));
  if (!dati) notFound();

  const brand = await brandAttivo();
  const supabase = getServerSupabase();
  const [tp, co] = await Promise.all([
    supabase.from("del_tappe").select("id, codice, nome, tipo, settimana_da, settimana_a, criteri, pagina_id")
      .eq("brand", brand).order("ordine"),
    supabase.from("del_coach").select("id, nome").eq("brand", brand).eq("stato", "attivo").order("nome"),
  ]);

  return (
    <div className="shell">
      <Sidebar active="Delivery" />
      <main className="main">
        <Link className="kb-back" href="/delivery">← delivery</Link>

        <StudentePercorso
          studente={dati.studente}
          call={dati.call}
          trascrizioni={dati.trascrizioni}
          tappe={(tp.data as { id: number; codice: string; nome: string; tipo: string; settimana_da: number | null; settimana_a: number | null; criteri: string | null; pagina_id: number | null }[]) ?? []}
          coach={(co.data as { id: number; nome: string }[]) ?? []}
        />
      </main>
    </div>
  );
}
