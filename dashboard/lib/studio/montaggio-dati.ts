import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { MODELLO_ESTENSIONE_OMNI } from "./providers";
import { sorgenteVoce, type ParolaTempo, type ScenaPerMontaggio } from "./montaggio";

// Le scene di un'ad come le vede il montaggio: UNA lettura per editor, rotta
// del montaggio, montatore AI, render e pacchetto.
//
// Erano cinque `select` scritte a mano, ognuna con le sue colonne: una
// dimenticava gli inserti, un'altra i tempi della voce unica, e nessuna
// sapeva quanto dura DAVVERO una clip. Due cose che qui si aggiungono:
//
//  - la **durata misurata** del file (`studio_assets.durata_s`) vince su quella
//    chiesta al motore: sui motori a durate fisse sono due numeri diversi, e
//    un segmento costruito su quello chiesto finisce su un fotogramma fermo;
//  - le **parole con i loro tempi** (`studio_assets.meta.parole`, scritte da
//    «Togli i buchi»): con quelle i sottotitoli sono esatti invece che stimati.

export type ScenaMontaggio = ScenaPerMontaggio & {
  audio_mode: string | null;
  vo_words: ParolaTempo[] | null;
  /** la durata chiesta al motore, quando quella misurata l'ha sostituita */
  duration_chiesta: number;
};

export async function scenePerMontaggio(brand: string, progettoId: number): Promise<{
  scene: ScenaMontaggio[];
  /** le parole con i tempi, per indirizzo del file che porta la voce */
  parole: Record<string, ParolaTempo[]>;
}> {
  const sb = getServerSupabase();
  const { data } = await sb.from("studio_scenes")
    .select("id, idx, beat, speech, duration_s, video_url, start_image_url, audio_url, vo_start, vo_end, vo_words, parent_scene_id, audio_mode")
    .eq("project_id", progettoId).eq("brand", brand).order("idx").order("id");
  const righe = (data ?? []) as (ScenaPerMontaggio & { audio_mode: string | null; vo_words: ParolaTempo[] | null })[];

  const urls = [...new Set(righe.flatMap((s) => [s.video_url, sorgenteVoce(s)]).filter((u): u is string => !!u))];
  const assets = new Map<string, { durata_s: number | null; parole: ParolaTempo[] | null }>();
  // A gruppi: una .in() con cento indirizzi lunghi sfora la lunghezza
  // dell'URL della richiesta, e il fallimento sarebbe muto (nessuna durata).
  for (let i = 0; i < urls.length; i += 40) {
    const { data: a } = await sb.from("studio_assets").select("url, durata_s, meta")
      .eq("brand", brand).in("url", urls.slice(i, i + 40));
    for (const r of (a ?? []) as { url: string; durata_s: number | null; meta: { parole?: unknown } | null }[]) {
      const p = Array.isArray(r.meta?.parole) ? (r.meta!.parole as ParolaTempo[]) : null;
      const prima = assets.get(r.url);
      assets.set(r.url, { durata_s: prima?.durata_s ?? r.durata_s, parole: prima?.parole ?? p });
    }
  }

  // La ripresa unica: l'allungamento Omni parte dal task della prima parte e
  // restituisce un file con tutte e due. Si legge dai job fatti, non da un
  // campo scritto: il legame è quello che il fornitore ha davvero eseguito.
  const estende = new Map<number, number>();
  const ids = righe.map((s) => s.id);
  if (ids.length) {
    const { data: jobs } = await sb.from("studio_jobs").select("scene_id, external_id, model, input, status")
      .eq("brand", brand).eq("kind", "video").eq("status", "done").in("scene_id", ids);
    const lista = (jobs ?? []) as { scene_id: number; external_id: string | null; model: string | null; input: { task_id?: string } | null }[];
    const dello = new Map(lista.filter((j) => j.external_id && j.model !== MODELLO_ESTENSIONE_OMNI).map((j) => [j.external_id as string, j.scene_id]));
    for (const j of lista) {
      if (j.model !== MODELLO_ESTENSIONE_OMNI || !j.input?.task_id) continue;
      const base = dello.get(j.input.task_id);
      if (base != null && base !== j.scene_id) estende.set(j.scene_id, base);
    }
  }

  const parole: Record<string, ParolaTempo[]> = {};
  const durataChiesta = new Map(righe.map((s) => [s.id, s.duration_s]));
  const scene = righe.map((s) => {
    const misurata = s.video_url ? Number(assets.get(s.video_url)?.durata_s) : NaN;
    // Il file dell'allungamento contiene anche la ripresa di prima: finché
    // non è misurato, dura quanto le due parti insieme (le durate scritte
    // sulle scene sono di un secondo sotto ai secondi chiesti al motore).
    // Prima restava la sola durata della seconda parte e il montaggio
    // tagliava il file a 9 s su 25.
    const base = estende.get(s.id);
    const stimata = base != null && Number.isFinite(Number(durataChiesta.get(base)))
      ? Number(durataChiesta.get(base)) + Number(s.duration_s) + 2 : s.duration_s;
    const voce = sorgenteVoce(s);
    const pv = voce ? assets.get(voce)?.parole : null;
    if (voce && pv?.length) parole[voce] = pv;
    return {
      ...s,
      estende_scena_id: estende.get(s.id) ?? null,
      duration_chiesta: s.duration_s,
      duration_s: Number.isFinite(misurata) && misurata > 0.3 ? Math.round(misurata * 100) / 100 : stimata,
    };
  });
  return { scene, parole };
}
