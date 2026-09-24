import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { diagnosiStudio } from "@/lib/studio/diagnosi";
import { perimetroChiuso } from "@/lib/perimetro";

export const dynamic = "force-dynamic";

// Centro notifiche della topbar: cosa richiede l'attenzione del CEO adesso.
// - approvazioni in attesa (proposte per la Bibbia)  → azione richiesta
// - task in review                                    → azione richiesta
// - task bloccati / run in errore recenti             → problemi da vedere
// Restituisce anche il consumo token del mese, mostrato come credito.
export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  // A perimetro chiuso Hermes non esiste: task, esecuzioni e token degli
  // agenti non si leggono nemmeno (lib/perimetro.ts).
  const hermes = !perimetroChiuso();
  const vuoto = Promise.resolve({ data: [] as unknown[] });
  const [proposalsRes, reviewRes, blockedRes, errorsRes, hermesTokRes, agentTokRes, toolTokRes] = await Promise.all([
    supabase.from("bibbia_proposals")
      .select("id, section_path, title, source_agent, created_at")
      .eq("brand", BRAND).eq("status", "pending").order("created_at", { ascending: false }).limit(20),
    !hermes ? vuoto : supabase.from("hermes_tasks")
      .select("id, title, agent, updated_at")
      .eq("brand", BRAND).is("archived_at", null).eq("status", "review").order("updated_at", { ascending: false }).limit(10),
    !hermes ? vuoto : supabase.from("hermes_tasks")
      .select("id, title, agent, updated_at")
      .eq("brand", BRAND).is("archived_at", null).eq("status", "blocked").order("updated_at", { ascending: false }).limit(10),
    !hermes ? vuoto : supabase.from("agent_runs")
      .select("id, agent, error, started_at")
      .eq("brand", BRAND).eq("status", "error").gte("started_at", since).order("started_at", { ascending: false }).limit(5),
    !hermes ? vuoto : supabase.from("hermes_runs").select("total_tokens").eq("brand", BRAND).gte("started_at", monthStart.toISOString()),
    !hermes ? vuoto : supabase.from("agent_runs").select("tokens").eq("brand", BRAND).gte("started_at", monthStart.toISOString()),
    supabase.from("tool_runs").select("input_tokens, output_tokens").eq("brand", BRAND).gte("started_at", monthStart.toISOString()),
  ]);

  const proposals = (proposalsRes.data as { id: number; section_path: string; title: string; source_agent: string | null; created_at: string }[] | null) ?? [];
  const review = (reviewRes.data as { id: number; title: string; agent: string | null; updated_at: string }[] | null) ?? [];
  const blocked = (blockedRes.data as { id: number; title: string; agent: string | null; updated_at: string }[] | null) ?? [];
  const errors = (errorsRes.data as { id: number; agent: string; error: string | null; started_at: string }[] | null) ?? [];

  const sum = (xs: (number | null | undefined)[]) => xs.reduce((a: number, b) => a + Number(b ?? 0), 0);
  const tokens =
    sum(((hermesTokRes.data as { total_tokens: number | null }[] | null) ?? []).map((r) => r.total_tokens)) +
    sum(((agentTokRes.data as { tokens: number | null }[] | null) ?? []).map((r) => r.tokens)) +
    sum(((toolTokRes.data as { input_tokens: number | null; output_tokens: number | null }[] | null) ?? []).flatMap((r) => [r.input_tokens, r.output_tokens]));

  // "Azione richiesta" = cose che aspettano una decisione del CEO.
  // La diagnosi dello Studio vive QUI, non in un pannello della home: la
  // home mostra il lavoro, la campanella mostra ciò che manca. Un guasto
  // della diagnosi non spegne le notifiche.
  let studio: { titolo: string; motivo: string; azione: string; gravita: string; href: string | null }[] = [];
  try {
    const diag = await diagnosiStudio();
    studio = diag.blocchi.map((b) => ({
      titolo: b.titolo, motivo: b.motivo, azione: b.azione,
      gravita: b.gravita, href: b.href ?? null,
    }));
  } catch { /* la campanella vive anche senza diagnosi */ }

  const actionCount = proposals.length + review.length + studio.filter((x) => x.gravita === "ferma").length;

  return NextResponse.json({
    ok: true,
    actionCount,
    totalCount: actionCount + blocked.length + errors.length + studio.filter((x) => x.gravita !== "ferma").length,
    studio,
    tokensMonth: tokens,
    hermes,
    proposals,
    review,
    blocked,
    errors,
  });
}
