import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { pianoLibreria, codiceClip, type Media } from "@/lib/studio/libreria";

// Gli inserti di un'ad nuova, presi dalla libreria quando c'è già il girato.
//
// Il percorso voce fuori campo pescava dalla libreria da tempo; gli inserti
// b-roll — quelli proposti dopo il copy e quelli aggiunti a mano — no: ogni
// inserto nasceva in bozza e «Genera tutto» lo pagava, anche con la stessa
// clip già girata e schedata in magazzino. È lo stesso lavoro, quindi passa
// dalla STESSA funzione pura (`pianoLibreria`) con le stesse regole: un
// inserto è muto per costruzione (sotto la battuta non può parlare nessun
// altro), la stessa clip non torna due volte nella stessa ad, e il riuso va
// guadagnato — sotto `SOGLIA_RIUSO` si genera.
//
// Si scrive solo su un inserto SENZA clip: una clip già in scena, pagata o
// scelta a mano, non si sostituisce.

const COLONNE = "id, url, kind, titolo, prompt, tag, note, durata_s, larghezza, altezza, parlato, style, diritti, archiviata, source, project_id, tipologia, luogo, soggetto, angolo, copione";

export type Ripreso = { scena_id: number; codice: string; titolo: string | null; punteggio: number };

export async function riusaPerInserti(brand: string, pid: number, idInserti?: number[]): Promise<{ ripresi: Ripreso[]; errore?: string }> {
  const sb = getServerSupabase();
  const pr = await sb.from("studio_projects").select("aspect_ratio, style").eq("id", pid).eq("brand", brand).maybeSingle();
  if (!pr.data) return { ripresi: [], errore: "Progetto inesistente" };
  const prog = pr.data as { aspect_ratio: string | null; style: string | null };

  const { data: sc } = await sb.from("studio_scenes")
    .select("id, idx, parent_scene_id, speech, prompt, direttive, duration_s, video_url")
    .eq("project_id", pid).eq("brand", brand);
  type S = { id: number; idx: number; parent_scene_id: number | null; speech: string | null; prompt: string | null; direttive: string | null; duration_s: number; video_url: string | null };
  const scene = (sc as S[]) ?? [];
  const madri = new Map(scene.filter((s) => !s.parent_scene_id).map((s) => [s.id, s]));
  const inserti = scene.filter((s) => s.parent_scene_id && !s.video_url && (!idInserti || idInserti.includes(s.id)));
  if (inserti.length === 0) return { ripresi: [] };

  const { data: lib } = await sb.from("studio_assets").select(COLONNE)
    .eq("brand", brand).eq("kind", "video").eq("archiviata", false).limit(500);
  const usiRes = await sb.from("v_media_usi").select("asset_id, ads").eq("brand", brand);
  const usi = new Map<number, number>((((usiRes.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]));
  // Le clip già in scena in QUESTA ad non si ripetono: si escludono dal
  // magazzino prima del piano, per indirizzo del file.
  const inScena = new Set(scene.map((s) => s.video_url).filter(Boolean) as string[]);
  const libreria = (((lib as unknown as Media[]) ?? []))
    .filter((m) => !inScena.has(m.url))
    .map((m) => ({ ...m, usi: usi.get(m.id) ?? 0 }));
  if (libreria.length === 0) return { ripresi: [] };

  // Il testo che si cerca: cosa deve mostrare l'inserto (spesso in inglese,
  // per il motore) più la battuta che copre, in italiano — che è la lingua
  // dei titoli della libreria.
  const piano = pianoLibreria(
    inserti.map((s) => ({
      idx: s.id,
      testo: [s.direttive ?? s.prompt ?? "", madri.get(s.parent_scene_id!)?.speech ?? ""].join(" ").trim(),
      secondi: Number(s.duration_s) || 4,
    })),
    libreria,
    {
      formato: (["9:16", "1:1", "16:9"].includes(String(prog.aspect_ratio)) ? prog.aspect_ratio : null) as "9:16" | "1:1" | "16:9" | null,
      stile: prog.style ?? null,
      voceFuoriCampo: true, pubblica: true,
    },
  );

  const ripresi: Ripreso[] = [];
  for (const v of piano.voci) {
    if (v.esito !== "riuso") continue;
    // Solo se l'inserto è ancora senza clip: la condizione sta nell'update,
    // così una clip arrivata nel frattempo non viene sovrascritta.
    const up = await sb.from("studio_scenes")
      .update({ video_url: v.media.url, status: "done", error: null, updated_at: new Date().toISOString() })
      .eq("id", v.idx).eq("brand", brand).is("video_url", null).select("id");
    if (!up.data?.length) continue;
    // Il clone con `riuso_da`: l'ad è completa da sola e gli usi si contano.
    await sb.from("studio_assets").insert({
      brand, project_id: pid, scene_id: v.idx, kind: "video", url: v.media.url,
      source: v.media.source ?? "generated", prompt: v.media.prompt ?? null, style: v.media.style ?? null,
      titolo: v.media.titolo ?? null, durata_s: v.media.durata_s ?? null,
      larghezza: v.media.larghezza ?? null, altezza: v.media.altezza ?? null,
      parlato: v.media.parlato ?? null, tag: v.media.tag ?? [],
      meta: { riuso_da: v.media.id, origine: "inserto ripreso dalla libreria" },
    });
    ripresi.push({ scena_id: v.idx, codice: codiceClip(v.media.id), titolo: v.media.titolo ?? null, punteggio: Math.round(v.punteggio * 100) });
  }
  return { ripresi };
}

/** Il resoconto per chi guarda: quali inserti sono arrivati gratis, e da dove. */
export function testoRipresi(r: Ripreso[]): string | null {
  if (r.length === 0) return null;
  return `${r.length === 1 ? "1 inserto ripreso" : `${r.length} inserti ripresi`} dalla libreria, senza generare: ${r.map((x) => `${x.codice}${x.titolo ? ` «${x.titolo}»` : ""}`).join(", ")}. Si cambiano dalla card.`;
}
