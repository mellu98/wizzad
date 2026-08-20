import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { runAgentOnTask } from "@/lib/agent-run";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { parent_id } — esegue il PROSSIMO sottotask pronto, uno solo.
//
// Una chiamata = uno step. Il client richiama finché `remaining` è zero: così
// nessuna singola richiesta resta appesa abbastanza a lungo da andare in
// timeout, ed è la sequenza a essere lunga, non la chiamata.
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { parent_id?: number; parallel?: boolean };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body.parent_id) return NextResponse.json({ ok: false, error: "parent_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from("hermes_tasks")
    .select("id, title, status, depends_on, metadata")
    .eq("brand", BRAND)
    .eq("parent_task_id", body.parent_id)
    .is("archived_at", null)
    .order("priority");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const subs = (data as { id: number; title: string; status: string; depends_on: number[] | null; metadata: Record<string, unknown> | null }[] | null) ?? [];

  // Lavoro breve: nessuna suddivisione necessaria, quindi il "flusso" è il task
  // stesso. Lo eseguo direttamente invece di rispondere che non c'è nulla da
  // fare — dal punto di vista del CEO il pulsante è lo stesso.
  if (subs.length === 0) {
    const self = await supabase.from("hermes_tasks")
      .select("id, title, status").eq("id", body.parent_id).eq("brand", BRAND).maybeSingle();
    const task = self.data as { id: number; title: string; status: string } | null;
    if (!task) return NextResponse.json({ ok: false, error: "Task inesistente" }, { status: 404 });
    if (task.status === "done" || task.status === "review") {
      return NextResponse.json({ ok: true, finished: true, remaining: 0, message: "Task già completato." });
    }
    const result = await runAgentOnTask(supabase, task.id);
    return NextResponse.json({
      ok: result.ok,
      finished: result.ok,
      step: { id: task.id, title: task.title },
      remaining: result.ok ? 0 : 1,
      error: result.error ?? null,
    });
  }

  const doneIds = new Set(subs.filter((s) => s.status === "done").map((s) => s.id));
  const pending = subs.filter((s) => s.status === "todo" || s.status === "blocked");

  // Il prossimo pronto: tutte le dipendenze completate.
  const ready = pending.find((s) => (s.depends_on ?? []).every((d) => doneIds.has(d)));

  if (!ready) {
    const allDone = pending.length === 0;
    if (allDone) {
      // Tutti i figli hanno finito: il padre può chiudersi.
      const finale = subs.find((s) => s.metadata?.is_final === true) ?? subs[subs.length - 1];
      const out = await supabase.from("hermes_tasks").select("output").eq("id", finale.id).maybeSingle();
      await supabase.from("hermes_tasks").update({
        status: "review",
        output: (out.data as { output: string | null } | null)?.output ?? null,
        updated_at: new Date().toISOString(),
      }).eq("id", body.parent_id).eq("brand", BRAND);
      return NextResponse.json({ ok: true, finished: true, remaining: 0, message: "Tutti gli step completati: il task padre è pronto per la tua revisione." });
    }
    return NextResponse.json({
      ok: false, remaining: pending.length,
      error: "Nessuno step eseguibile: ci sono dipendenze non risolte o step falliti.",
    });
  }

  // Modalita parallela: tutti gli step PRONTI e indipendenti partono insieme,
  // ognuno con la propria chiamata breve. Tetto a 3 per non saturare i limiti
  // di frequenza dell'API (che sono per organizzazione, non per chiave).
  if (body.parallel) {
    const readyAll = pending
      .filter((s) => (s.depends_on ?? []).every((d) => doneIds.has(d)))
      .slice(0, 3);
    const results = await Promise.all(readyAll.map(async (s) => {
      const r = await runAgentOnTask(supabase, s.id);
      return { id: s.id, title: s.title, ok: r.ok, error: r.error ?? null };
    }));
    const okCount = results.filter((r) => r.ok).length;
    return NextResponse.json({
      ok: okCount > 0,
      finished: false,
      steps: results,
      remaining: pending.length - okCount,
    });
  }

  const result = await runAgentOnTask(supabase, ready.id);
  const remaining = pending.length - (result.ok ? 1 : 0);

  return NextResponse.json({
    ok: result.ok,
    finished: false,
    step: { id: ready.id, title: ready.title },
    remaining,
    error: result.error ?? null,
  });
}
