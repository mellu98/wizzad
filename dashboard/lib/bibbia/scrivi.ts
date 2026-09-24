import "server-only";
import { getServerSupabase } from "@/lib/supabase";

/**
 * Scrive una sezione della Bibbia in APPEND, con le regole di sempre.
 *
 * - una sezione bloccata non si tocca: si deposita una proposta, che il CEO
 *   approva o scarta dal Centro Approvazioni;
 * - prima di aggiungere si fa il backup in `bibbia_versions` (la regola del
 *   backup vive lì: finiva negli eventi di Hermes, che nessuno rilegge per
 *   ripristinare), e se il backup fallisce non si scrive;
 * - update-o-insert, mai upsert: l'indice unico è su un'espressione
 *   (`coalesce(folder_id, 0)`) che `onConflict` non sa agganciare;
 * - la scrittura si rilegge: una scrittura non verificata non è una scrittura.
 */
export async function scriviSezione(opts: {
  brand: string; path: string; titolo: string; contenuto: string; timbro: string; fonte: string;
  /** chi deposita la proposta sulle sezioni bloccate (per il Centro Approvazioni) */
  agente?: string;
  /**
   * true SOLO quando a scrivere è l'approvazione del CEO: il blocco della
   * sezione esiste per chiedere il suo sì, e quel sì è questa chiamata.
   * Backup e rilettura valgono lo stesso.
   */
  approvata?: boolean;
}): Promise<{ esito: "scritta" | "proposta" | "errore"; nota?: string }> {
  const supabase = getServerSupabase();
  const corpo = `${opts.contenuto}\n\n${opts.timbro}`;

  const sel = await supabase.from("bibbia_sections")
    .select("id, content, locked, title").eq("brand", opts.brand).eq("path", opts.path).is("folder_id", null).maybeSingle();
  const sec = sel.data as { id: number; content: string | null; locked: boolean; title: string } | null;

  if (!sec) {
    const nuovo = await supabase.from("bibbia_sections").insert({
      brand: opts.brand, section_group: opts.path.split("/")[0], path: opts.path,
      title: opts.titolo, locked: false, content: corpo,
    }).select("id").maybeSingle();
    return nuovo.data ? { esito: "scritta" } : { esito: "errore", nota: nuovo.error?.message };
  }

  if (sec.locked && !opts.approvata) {
    const p = await supabase.from("bibbia_proposals").insert({
      brand: opts.brand, section_path: opts.path, section_title: sec.title,
      title: `Aggiunta da ${opts.fonte}`, proposed_content: corpo,
      rationale: `Prodotto da ${opts.fonte}: la sezione è bloccata e richiede approvazione.`,
      source_agent: opts.agente ?? "bibbia",
    });
    return p.error ? { esito: "errore", nota: p.error.message } : { esito: "proposta" };
  }

  const prev = (sec.content ?? "").trim();
  if (prev) {
    const b = await supabase.from("bibbia_versions").insert({
      brand: opts.brand, path: opts.path, folder_id: null, title: sec.title, content: prev,
      motivo: `backup prima di: ${opts.fonte}`, attore: opts.agente ?? "jarvis",
    });
    if (b.error) return { esito: "errore", nota: `backup non riuscito, non scrivo: ${b.error.message}` };
  }
  const w = await supabase.from("bibbia_sections")
    .update({ content: prev ? `${prev}\n\n${corpo}` : corpo, updated_at: new Date().toISOString() })
    .eq("id", sec.id).eq("brand", opts.brand);
  if (w.error) return { esito: "errore", nota: w.error.message };
  const v = await supabase.from("bibbia_sections").select("content").eq("id", sec.id).eq("brand", opts.brand).maybeSingle();
  const letto = (v.data as { content: string | null } | null)?.content ?? "";
  return letto.includes(opts.contenuto.slice(0, 200)) ? { esito: "scritta" } : { esito: "errore", nota: "rilettura fallita" };
}
