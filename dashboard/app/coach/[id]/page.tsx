import { notFound } from "next/navigation";
import { mieTask, mioStudente } from "@/lib/coach";
import { templateDi } from "@/lib/kb";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import CoachBarra from "@/components/CoachBarra";
import CoachStudente from "@/components/CoachStudente";
import CoachTask from "@/components/CoachTask";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await mioStudente(Number(id));
  return { title: d ? d.s.nome : "Studente" };
}

export default async function CoachStudentePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await mioStudente(Number(id));
  // `null` copre due casi — non esiste, e non è tuo — e la risposta giusta è
  // la stessa: un 403 direbbe comunque che quello studente c'è.
  if (!d) notFound();

  // I materiali della prossima call: la procedura più i suoi template. È
  // quello che il coach apre dieci minuti prima, ed è l'unico posto in cui
  // deve trovarlo.
  const brand = await brandAttivo();
  const riga = d.s.prossima.tappa ? d.tappe.find((t) => t.codice === d.s.prossima.tappa!.codice) : null;
  let template: Awaited<ReturnType<typeof templateDi>> = [];
  let spazioSlug = "";
  if (riga?.pagina_id) {
    const { data } = await getServerSupabase().from("kb_pagine")
      .select("spazio_id, kb_spazi(slug)").eq("brand", brand).eq("id", riga.pagina_id).maybeSingle();
    const p = data as { spazio_id: number; kb_spazi: { slug: string } | { slug: string }[] | null } | null;
    if (p) {
      spazioSlug = (Array.isArray(p.kb_spazi) ? p.kb_spazi[0]?.slug : p.kb_spazi?.slug) ?? "";
      template = await templateDi(p.spazio_id, riga.pagina_id);
    }
  }

  // Quello che devi a QUESTO studente, sulla sua pagina. Sta in agenda per
  // data; qui sta per persona — ed è la domanda che ci si fa aprendo la sua
  // scheda dieci minuti prima della call.
  const task = (await mieTask()).filter((t) => t.studente_id === d.s.id);

  return (
    <>
      <CoachBarra nome={d.io.nome} />
      <main className="main co-solo">
        {task.length > 0 && (
          <section className="del-blocco">
            <h2>Gli devi <span className="tk-muted">{task.length}</span></h2>
            <CoachTask task={task} compatto />
          </section>
        )}

        <CoachStudente
          s={d.s}
          tappe={d.tappe}
          procedura={d.procedura}
          proceduraHref={d.procedura && spazioSlug ? `/procedure/${spazioSlug}/${d.procedura.slug}` : null}
          spazio={spazioSlug}
          template={template}
        />
      </main>
    </>
  );
}
