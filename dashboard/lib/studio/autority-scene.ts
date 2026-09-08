import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import type { PianoAutority } from "@/lib/studio/autority";

// La creazione delle scene di un'ad autority: le madri (il parlato) e i
// figli (le prove, mute e senza volto). Era duplicata parola per parola in
// `/api/studio/autority` (il percorso guidato, dove la posa esiste già
// quando si arriva qui) e in `/api/studio/auto` (la strada corta «Metti
// solo il copy», dove le madri restano senza fotogramma finché la prova
// pilota non lo genera) — un secondo posto dove costruire le stesse righe è
// un secondo posto dove i bug si nascondono.
//
// Non fa altro: l'esistenza di scene precedenti si controlla nel chiamante
// (solo il percorso guidato può rigenerare un'ad già iniziata), lo stile
// degli inserti e la regia si scrivono dopo, nel chiamante — questa funzione
// scrive solo le scene.

export async function creaSceneAutority(opts: {
  brand: string;
  progettoId: number;
  piano: PianoAutority;
  avatarId: number | null;
  /**
   * Il fotogramma già pagato, se esiste: entra su ogni madre — è ciò che
   * rende quaranta clip la stessa ripresa invece di quaranta riprese. Nella
   * strada corta non c'è ancora e resta `null`: lo prende la prova pilota.
   */
  frame?: string | null;
}): Promise<
  | { ok: true; madri: number; figli: number }
  | { ok: false; error: string }
> {
  const { brand, progettoId: pid, piano, avatarId, frame = null } = opts;
  const supabase = getServerSupabase();

  // Le madri: il parlato. Tutte partono dallo stesso fotogramma quando c'è.
  const madri = piano.scene.map((s, i) => ({
    brand, project_id: pid, idx: i + 1, beat: "Parlato",
    speech: s.speech, duration_s: s.durata, shot: "libere", audio_mode: "auto",
    avatar_id: avatarId, start_image_url: frame, ref_urls: frame ? [frame] : null,
    status: "draft",
  }));
  const { data: create, error } = await supabase.from("studio_scenes").insert(madri).select("id, idx");
  if (error) return { ok: false, error: error.message };

  // I figli: le prove. Mute e senza volto — sopra il parlato, non al suo posto.
  const perIdx = new Map(((create as { id: number; idx: number }[]) ?? []).map((r) => [r.idx, r.id]));
  const figli = piano.scene.flatMap((s, i) => s.inserto ? [{
    brand, project_id: pid, parent_scene_id: perIdx.get(i + 1)!, idx: i + 1,
    beat: "B-roll", speech: null,
    duration_s: Math.min(6, Math.max(3, Math.round(s.durata / 2))),
    shot: "libere", audio_mode: "muta", avatar_id: null,
    direttive: s.inserto, prompt: s.inserto, status: "draft",
  }] : []);
  // L'errore si guarda. È esattamente questo insert non controllato che ha
  // tenuto nascosto per settimane il fatto che NESSUN inserto veniva creato:
  // il vincolo lo rifiutava, la riga non nasceva, e l'ad usciva senza la metà
  // che caratterizza il formato — senza che niente lo dicesse.
  if (figli.length > 0) {
    const { error: eF } = await supabase.from("studio_scenes").insert(figli);
    if (eF) {
      return {
        ok: false,
        error: `Il parlato è stato scritto, ma gli inserti no: ${eF.message}. Aprili nello Storyboard e aggiungili a mano.`,
      };
    }
  }

  return { ok: true, madri: madri.length, figli: figli.length };
}
