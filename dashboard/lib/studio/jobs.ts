import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { consolida, prenota, rilascia } from "./budget";
import { generaImmagine, generaVideo, statoTask, stimaCosto, type Generazione } from "./providers";
import { risolviModello } from "./models";

// La coda. Ogni generazione è un job: si prenota il budget, si crea il task
// dal provider, e l'attesa avviene fuori dalla richiesta HTTP.
//
// Nessuna generazione parte senza prenotazione andata a buon fine, e nessun
// fallimento consuma il tetto.

const BRAND = "onyx";

export type JobRow = {
  id: number;
  project_id: number | null;
  scene_id: number | null;
  provider: string;
  kind: string;
  model: string | null;
  external_id: string | null;
  status: string;
  progress: number;
  output: { urls?: string[] } | null;
  error: string | null;
  cost_estimate: number;
  cost_actual: number | null;
  spend_id: number | null;
  created_at: string;
};

export type AvvioJob =
  | { ok: true; job_id: number; external_id: string; stima: number; residuo: number; modello: string; provider: string }
  | { ok: false; error: string };

async function avvia(
  kind: "image" | "video",
  input: Record<string, unknown>,
  ctx: { projectId?: number | null; sceneId?: number | null; avatarId?: number | null; modello?: string | number | null },
  lancia: () => Promise<Generazione>
): Promise<AvvioJob> {
  const supabase = getServerSupabase();

  // Il modello si risolve PRIMA di toccare il budget: la stima da prenotare è
  // la sua, e un modello caro deve dichiararsi caro prima di partire.
  const scelta = await risolviModello({ kind, richiesto: ctx.modello, progettoId: ctx.projectId });
  if (!scelta.ok) return { ok: false, error: scelta.error };
  const m = scelta.modello;
  const stima = await stimaCosto(kind, m.id, ctx.projectId);

  // 1) Prima i soldi. Se non c'è capienza il provider non viene nemmeno chiamato.
  const p = await prenota(stima, { provider: m.provider, kind, note: `studio ${kind} ${m.model_id}` });
  if (!p.ok) return { ok: false, error: p.error };

  // 2) Poi il provider.
  const task = await lancia();
  if (!task.ok) {
    await rilascia(p.spendId, task.error);
    return { ok: false, error: task.error };
  }

  const { data, error } = await supabase.from("studio_jobs").insert({
    brand: BRAND,
    project_id: ctx.projectId ?? null,
    scene_id: ctx.sceneId ?? null,
    avatar_id: ctx.avatarId ?? null,
    provider: m.provider,
    model_ref: m.id,
    kind,
    model: task.model,
    input,
    external_id: task.externalId,
    status: "running",
    cost_estimate: stima,
    spend_id: p.spendId,
    started_at: new Date().toISOString(),
  }).select("id").single();

  if (error) {
    await rilascia(p.spendId, error.message);
    return { ok: false, error: error.message };
  }

  await supabase.from("ai_spend").update({ ref: String(task.externalId) }).eq("id", p.spendId);

  return {
    ok: true, job_id: (data as { id: number }).id, external_id: task.externalId,
    stima, residuo: p.residuoDopo, modello: m.label, provider: m.provider,
  };
}

export async function avviaImmagine(opts: {
  prompt: string; aspectRatio?: string; riferimenti?: string[];
  projectId?: number | null; sceneId?: number | null; avatarId?: number | null; slot?: "start" | "end";
  /** true solo per i ritratti: il risultato diventa un riferimento bloccato dell'avatar */
  ancora?: boolean;
  stile?: string | null;
  /** da quale asset nasce, e con che operazione: serve a tornare indietro */
  parentId?: number | null;
  op?: string | null;
  /** id numerico del catalogo o model_id testuale; vuoto = progetto → predefinito */
  modello?: string | number | null;
}): Promise<AvvioJob> {
  return avvia(
    "image",
    {
      prompt: opts.prompt, aspect_ratio: opts.aspectRatio, riferimenti: opts.riferimenti ?? [],
      slot: opts.slot ?? "start", ancora: opts.ancora === true, style: opts.stile ?? null,
      parent_id: opts.parentId ?? null, op: opts.op ?? null,
    },
    { projectId: opts.projectId, sceneId: opts.sceneId, avatarId: opts.avatarId, modello: opts.modello },
    () => generaImmagine({
      prompt: opts.prompt, aspectRatio: opts.aspectRatio, riferimenti: opts.riferimenti,
      modello: opts.modello, progettoId: opts.projectId,
    })
  );
}

export async function avviaVideo(opts: {
  prompt: string; immagineIniziale?: string; aspectRatio?: string; durata?: number;
  projectId?: number | null; sceneId?: number | null; avatarId?: number | null; stile?: string | null;
  parentId?: number | null; op?: string | null;
  modello?: string | number | null;
}): Promise<AvvioJob> {
  return avvia(
    "video",
    {
      prompt: opts.prompt, immagine_iniziale: opts.immagineIniziale,
      aspect_ratio: opts.aspectRatio, durata: opts.durata, style: opts.stile ?? null,
      parent_id: opts.parentId ?? null, op: opts.op ?? null,
    },
    { projectId: opts.projectId, sceneId: opts.sceneId, avatarId: opts.avatarId, modello: opts.modello },
    () => generaVideo({
      prompt: opts.prompt, immagineIniziale: opts.immagineIniziale,
      aspectRatio: opts.aspectRatio, durata: opts.durata,
      modello: opts.modello, progettoId: opts.projectId,
    })
  );
}

/**
 * Aggiorna i job in corso interrogando il provider. Idempotente: chiamarla due
 * volte non riconsolida due volte il budget, perché lo stato cambia solo la
 * prima. La chiama sia l'interfaccia sia l'MCP quando si chiede lo stato.
 */
export async function aggiornaJobInCorso(limite = 20): Promise<{ aggiornati: number; completati: number; falliti: number }> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_jobs")
    .select("id, external_id, kind, scene_id, project_id, avatar_id, spend_id, input, status, provider")
    .eq("brand", BRAND).in("status", ["queued", "running"])
    .not("external_id", "is", null)
    .order("created_at", { ascending: true }).limit(limite);

  const jobs = (data as (JobRow & { input: Record<string, unknown>; avatar_id: number | null })[] | null) ?? [];
  let completati = 0, falliti = 0, aggiornati = 0;

  for (const job of jobs) {
    // Ogni job sa da quale app viene: si interroga quella, non "il provider".
    const st = await statoTask(job.provider ?? "kie", job.external_id as string);
    aggiornati += 1;

    if (st.stato === "in_corso") {
      await supabase.from("studio_jobs").update({ progress: st.progresso ?? 0 }).eq("id", job.id);
      continue;
    }

    if (st.stato === "fallito") {
      falliti += 1;
      if (job.spend_id) await rilascia(job.spend_id, st.error);
      await supabase.from("studio_jobs").update({
        status: "error", error: st.error ?? "fallito", finished_at: new Date().toISOString(), cost_actual: 0,
      }).eq("id", job.id);
      if (job.scene_id) {
        await supabase.from("studio_scenes").update({ status: "error", error: st.error ?? "fallito" }).eq("id", job.scene_id);
      }
      continue;
    }

    // completato
    completati += 1;
    const urls = st.urls ?? [];
    if (job.spend_id) await consolida(job.spend_id, st.costo ?? null);
    await supabase.from("studio_jobs").update({
      status: "done", progress: 100, output: { urls },
      cost_actual: st.costo ?? null, finished_at: new Date().toISOString(),
    }).eq("id", job.id);

    const input = (job.input as Record<string, unknown>) ?? {};

    // Solo i RITRATTI diventano riferimenti bloccati: sono le foto che tengono
    // il volto. Una scena generata con lo stesso avatar entra invece nella sua
    // libreria — altrimenti ogni clip inquinerebbe l'identità del personaggio.
    if (urls[0] && job.avatar_id && input.ancora === true) {
      const av = await supabase.from("studio_avatars").select("reference_urls").eq("id", job.avatar_id).maybeSingle();
      const refs = [...(((av.data as { reference_urls: string[] } | null)?.reference_urls) ?? []), urls[0]].slice(0, 6);
      await supabase.from("studio_avatars").update({ reference_urls: refs, updated_at: new Date().toISOString() }).eq("id", job.avatar_id);
    }

    // L'asset entra in libreria con prompt e modello: senza, una cosa venuta
    // bene non si può rifare.
    if (urls[0]) {
      await supabase.from("studio_assets").insert({
        brand: BRAND, project_id: job.project_id, scene_id: job.scene_id,
        avatar_id: job.avatar_id, style: (input.style as string) ?? null,
        parent_id: (input.parent_id as number) ?? null, op: (input.op as string) ?? null,
        kind: job.kind === "video" ? "video" : "image",
        url: urls[0], source: "generated",
        prompt: String(input.prompt ?? ""),
        model: null, meta: { job_id: job.id, urls },
      });

      if (job.scene_id) {
        const slot = String(input.slot ?? "start");
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (job.kind === "video") { patch.video_url = urls[0]; patch.status = "done"; }
        else if (slot === "end") patch.end_image_url = urls[0];
        else patch.start_image_url = urls[0];
        await supabase.from("studio_scenes").update(patch).eq("id", job.scene_id);
      }
    }
  }

  return { aggiornati, completati, falliti };
}
