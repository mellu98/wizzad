import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { offsetSostituzione } from "./sostituisci-conti";

/**
 * Sostituisce TUTTE le scene di un progetto con quelle nuove, senza mai
 * lasciare l'ad a metà.
 *
 * Cinque rotte (import del copione, «Dividi» e «Script» di adatta, podcast,
 * applica flow) facevano delete → insert: se l'insert falliva — o, peggio,
 * se fra le due c'era una chiamata all'AI che andava in timeout — l'ad
 * restava senza copione, e la cosa si scopriva riaprendola. Qui l'ordine è
 * rovesciato: prima nascono le nuove, e solo se sono scritte si tolgono le
 * vecchie. Un fallimento a metà lascia l'ad com'era, non vuota.
 *
 * Le nuove nascono fuori dal campo delle vecchie (l'indice unico è su
 * `(project_id, idx)` per le scene madri) e tornano al loro posto dopo che
 * le vecchie sono state tolte. Le figlie delle vecchie scene se ne vanno con
 * le madri (ON DELETE CASCADE).
 */
export async function sostituisciScene<R extends { idx: number }>(
  pid: number, brand: string, righe: R[],
): Promise<{ ok: true; scene: { id: number; idx: number }[]; tolte: number } | { ok: false; error: string }> {
  const supabase = getServerSupabase();

  const vecchie = await supabase.from("studio_scenes").select("id, idx")
    .eq("project_id", pid).eq("brand", brand);
  if (vecchie.error) return { ok: false, error: vecchie.error.message };
  const old = (vecchie.data as { id: number; idx: number }[]) ?? [];
  if (righe.length === 0) return { ok: false, error: "Nessuna scena da scrivere: l'ad resta com'era." };

  const offset = offsetSostituzione(old.map((s) => s.idx), righe.map((r) => r.idx));
  // Il brand lo timbra questa funzione, sopra quello che porta la riga: le
  // scene nuove sono del tenant a cui si tolgono le vecchie, per costruzione.
  const ins = await supabase.from("studio_scenes")
    .insert(righe.map((r) => ({ ...r, brand, project_id: pid, idx: r.idx + offset })))
    .select("id, idx");
  if (ins.error) return { ok: false, error: `Le scene nuove non sono state scritte, l'ad resta com'era: ${ins.error.message}` };
  const nuove = (ins.data as { id: number; idx: number }[]) ?? [];

  if (old.length > 0) {
    const del = await supabase.from("studio_scenes").delete()
      .in("id", old.map((s) => s.id)).eq("brand", brand);
    if (del.error) {
      // Tolte le nuove, l'ad torna esattamente com'era: meglio un errore
      // dichiarato che un'ad con due copioni in fila.
      await supabase.from("studio_scenes").delete().in("id", nuove.map((s) => s.id)).eq("brand", brand);
      return { ok: false, error: `Le scene vecchie non si sono tolte, l'ad resta com'era: ${del.error.message}` };
    }
  }

  // Al loro posto. Le destinazioni sono libere (le vecchie non ci sono più,
  // le nuove stanno oltre l'offset), quindi gli aggiornamenti non si pestano.
  if (offset !== 0) {
    for (let i = 0; i < nuove.length; i += 10) {
      const gruppo = nuove.slice(i, i + 10);
      const esiti = await Promise.all(gruppo.map((s) =>
        supabase.from("studio_scenes").update({ idx: s.idx - offset }).eq("id", s.id).eq("brand", brand)));
      const ko = esiti.find((e) => e.error);
      if (ko?.error) return { ok: false, error: `Scene scritte ma non riordinate: ${ko.error.message}` };
    }
  }

  return { ok: true, scene: nuove.map((s) => ({ id: s.id, idx: s.idx - offset })), tolte: old.length };
}
