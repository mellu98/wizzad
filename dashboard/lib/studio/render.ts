import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { costruisciPacchetto, type ScenaExport } from "@/lib/studio/remotion";
import { scenePerMontaggio } from "@/lib/studio/montaggio-dati";
import { montaggioPerRender, type ScenaPerMontaggio } from "@/lib/studio/montaggio";
import { firmaCaricamento, esiste, percorsoPrivato } from "@/lib/archivio";

/**
 * La coda di render: l'ultimo miglio dell'autoediting.
 *
 * Tutto il resto della fabbrica vive su serverless, ma il render no — tenere
 * occupata una funzione per minuti per ciò che una macchina vera fa gratis è
 * la ragione per cui il pacchetto Remotion esiste. Fin qui però il pacchetto
 * andava scaricato e renderizzato A MANO: per un cliente del piano B/C
 * «autoediting» deve significare premere un bottone e ritrovarsi l'MP4.
 *
 * Il disegno è lo stesso della coda di generazione: una tabella come
 * contratto, una presa atomica, e un WORKER — una macchina qualunque con
 * Node — che gira `scripts/render-worker.mjs`: reclama, renderizza, carica
 * l'MP4 nel nostro storage con un upload firmato, consegna. La piattaforma
 * non renderizza mai: prepara e verifica.
 */

const PRESA_ORFANA_MIN = 30;

export type RenderJob = {
  id: number; brand: string; project_id: number;
  stato: "in_attesa" | "preso" | "fatto" | "errore" | "annullato";
  video_url: string | null; errore: string | null;
  creato_il: string; aggiornato_il: string;
};

/** Accoda il render di un progetto. Un solo job aperto per progetto. */
export async function creaRenderJob(progettoId: number): Promise<
  { ok: true; job: RenderJob; gia_in_coda: boolean } | { ok: false; error: string }
> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { data: prog } = await supabase.from("studio_projects")
    .select("id").eq("id", progettoId).eq("brand", BRAND).maybeSingle();
  if (!prog) return { ok: false, error: "Progetto inesistente" };

  const { count } = await supabase.from("studio_scenes")
    .select("id", { count: "exact", head: true })
    .eq("project_id", progettoId).eq("brand", BRAND);
  if (!count) return { ok: false, error: "Nessuna scena da montare" };

  // Se un job aperto c'è già, si riusa: premere due volte è UN montaggio.
  const { data: aperto } = await supabase.from("studio_render_jobs")
    .select("*").eq("project_id", progettoId).eq("brand", BRAND)
    .in("stato", ["in_attesa", "preso"]).maybeSingle();
  if (aperto) return { ok: true, job: aperto as RenderJob, gia_in_coda: true };

  const { data, error } = await supabase.from("studio_render_jobs")
    .insert({ brand: BRAND, project_id: progettoId }).select("*").single();
  if (error) {
    // L'indice unico sugli aperti chiude la corsa fra due clic: chi perde
    // rilegge il job dell'altro invece di fallire.
    const { data: retry } = await supabase.from("studio_render_jobs")
      .select("*").eq("project_id", progettoId).eq("brand", BRAND)
      .in("stato", ["in_attesa", "preso"]).maybeSingle();
    if (retry) return { ok: true, job: retry as RenderJob, gia_in_coda: true };
    return { ok: false, error: error.message };
  }
  return { ok: true, job: data as RenderJob, gia_in_coda: false };
}

/** L'ultimo job di render del progetto, per la pagina. */
export async function statoRenderProgetto(progettoId: number): Promise<RenderJob | null> {
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("studio_render_jobs")
    .select("*").eq("project_id", progettoId).eq("brand", BRAND)
    .order("id", { ascending: false }).limit(1).maybeSingle();
  return (data as RenderJob | null) ?? null;
}

/**
 * La presa del worker: il job più vecchio in attesa, reclamato atomicamente.
 * Le prese orfane (worker morto a metà) tornano in attesa dopo 30 minuti.
 * Ritorna il job più il PACCHETTO — gli stessi file dell'export — e l'upload
 * firmato su cui il worker caricherà l'MP4.
 */
export async function prendiRender(presoDa: string): Promise<
  | { ok: true; job: RenderJob; files: Record<string, string>; upload: { signedUrl: string; path: string; publicUrl: string } }
  | { ok: true; job: null }
  | { ok: false; error: string }
> {
  const supabase = getServerSupabase();

  // Riparazione orfani. audit-tenant: ok — manutenzione della coda di render su tutti i brand, nessun dato esce verso un tenant
  await supabase.from("studio_render_jobs")
    .update({ stato: "in_attesa", preso_da: null, preso_il: null, aggiornato_il: new Date().toISOString() })
    .eq("stato", "preso")
    .lt("preso_il", new Date(Date.now() - PRESA_ORFANA_MIN * 60_000).toISOString());

  // audit-tenant: ok — il worker serve tutti i brand: la coda di render è condivisa come quella di generazione
  const { data: attese } = await supabase.from("studio_render_jobs")
    .select("*").eq("stato", "in_attesa").order("creato_il").limit(5);
  for (const cand of ((attese as RenderJob[]) ?? [])) {
    const { data: presa } = await supabase.from("studio_render_jobs")
      .update({ stato: "preso", preso_da: presoDa, preso_il: new Date().toISOString(), aggiornato_il: new Date().toISOString() })
      .eq("id", cand.id).eq("stato", "in_attesa").select("*");
    if (!presa || presa.length === 0) continue;
    const job = presa[0] as RenderJob;

    const pacchetto = await pacchettoDiProgetto(job.project_id, job.brand);
    if (!pacchetto.ok) {
      await supabase.from("studio_render_jobs")
        .update({ stato: "errore", errore: pacchetto.error, aggiornato_il: new Date().toISOString() })
        .eq("id", job.id);
      continue;
    }

    // L'ad finita di un cliente: `render/<brand>/<progetto>-<job>.mp4` si
    // indovinava contando. Il token la toglie dalla vista di chiunque altro.
    const path = percorsoPrivato("render", job.brand, "mp4", `${job.project_id}-${job.id}`);
    const su = await firmaCaricamento(path);
    if (!su.ok) return { ok: false, error: su.error };

    return { ok: true, job, files: pacchetto.files, upload: { signedUrl: su.url, path, publicUrl: su.pubblico } };
  }
  return { ok: true, job: null };
}

/** La consegna del worker: MP4 caricato (o errore vero). */
export async function consegnaRender(
  jobId: number,
  esito: { ok: true; publicUrl: string } | { ok: false; errore: string },
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getServerSupabase();
  // audit-tenant: ok — il worker consegna per id di job; è il job a dire di chi è
  const { data: jRes } = await supabase.from("studio_render_jobs")
    .select("id, brand, project_id, stato").eq("id", jobId).maybeSingle();
  const job = jRes as Pick<RenderJob, "id" | "brand" | "project_id" | "stato"> | null;
  if (!job) return { ok: false, error: "job inesistente" };
  if (job.stato !== "preso") return { ok: false, error: `job in stato ${job.stato}: la consegna vale solo su un job preso` };

  if (!esito.ok) {
    await supabase.from("studio_render_jobs")
      .update({ stato: "errore", errore: esito.errore.slice(0, 2000), aggiornato_il: new Date().toISOString() })
      .eq("id", jobId).eq("stato", "preso");
    return { ok: true };
  }

  // Rilettura prima di dichiarare: il file DEVE esistere nello storage — una
  // consegna dichiarata senza file è la specie di bugia che questo sistema
  // non dice.
  //
  // Prima un URL che non stava nel nostro storage passava senza controllo
  // (il percorso si cercava dopo «/studio/» e, se mancava, si saltava la
  // verifica): ora un URL che non è del nostro archivio è rifiutato.
  let c: boolean | null;
  try { c = await esiste(esito.publicUrl); }
  catch (e) { return { ok: false, error: `archivio non leggibile: ${(e as Error).message}` }; }
  if (c === null) return { ok: false, error: "l'URL consegnato non è del nostro archivio: consegna rifiutata" };
  if (!c) return { ok: false, error: "l'MP4 dichiarato non esiste nell'archivio: consegna rifiutata" };

  await supabase.from("studio_render_jobs")
    .update({ stato: "fatto", video_url: esito.publicUrl, errore: null, aggiornato_il: new Date().toISOString() })
    .eq("id", jobId).eq("stato", "preso");

  // L'ad è PRONTA: è l'unico evento verificato — un MP4 riletto nello
  // storage — che merita di scrivere `ready` sul progetto. Nessun altro punto
  // del codice lo faceva: 11 ad con tutte le clip restavano «draft» a vita, e
  // il tracker in cima alla pagina non diceva mai «hai finito».
  await supabase.from("studio_projects")
    .update({ status: "ready", updated_at: new Date().toISOString() })
    .eq("id", job.project_id).eq("brand", job.brand);
  return { ok: true };
}

/**
 * Il pacchetto Remotion di un progetto, per il worker: le stesse letture
 * dell'export, con il brand esplicito del job — un worker non ha sessione.
 */
async function pacchettoDiProgetto(pid: number, brand: string): Promise<
  { ok: true; files: Record<string, string> } | { ok: false; error: string }
> {
  const supabase = getServerSupabase();
  const [pRes, dati] = await Promise.all([
    supabase.from("studio_projects").select("name, aspect_ratio, vo_url, vo_duration, montaggio")
      .eq("id", pid).eq("brand", brand).maybeSingle(),
    // La stessa lettura dell'editor: durata misurata dei file e parole coi tempi.
    scenePerMontaggio(brand, pid),
  ]);
  const prog = pRes.data as { name: string; aspect_ratio: string; vo_url: string | null; vo_duration: number | null; montaggio: unknown } | null;
  if (!prog) return { ok: false, error: "progetto inesistente" };
  const scene = dati.scene as unknown as ScenaExport[];
  if (scene.length === 0) return { ok: false, error: "nessuna scena da montare" };

  const montaggio = montaggioPerRender(prog.montaggio, scene as unknown as ScenaPerMontaggio[], !!prog.vo_url);

  const p = costruisciPacchetto({
    nome: prog.name, formato: prog.aspect_ratio || "9:16", scene,
    voceUnica: prog.vo_url ? { url: prog.vo_url, durata: Number(prog.vo_duration ?? 0) } : null,
    montaggio,
    parole: dati.parole,
  });
  return { ok: true, files: p.files };
}
