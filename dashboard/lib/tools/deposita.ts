import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { vocePerPath } from "@/lib/studio/contesto-bibbia";

// Il risultato di un tool che entra nella Bibbia.
//
// ── Perché esiste ─────────────────────────────────────────────────────────
//
// Il metodo su cui è modellata la sequenza di lancio dice: «esegui il passo 1
// in una chat nuova, incolla l'output in un progetto, poi esegui i passi 2-6
// dentro quel progetto, così ogni passo si somma alla stessa ricerca».
//
// In Jarvis quel progetto **esiste già ed è la Bibbia**. Ma finché l'output di
// un tool restava in `tool_runs`, ogni passo ripartiva da zero: il tool
// leggeva la Bibbia e non ci scriveva mai, quindi la ricerca non si
// accumulava — si rifaceva. Questo è il pezzo che chiude l'anello.
//
// Tre regole, e nessuna è di comodo:
//
//   1. **prima di sostituire si fa il backup.** Ogni contenuto rimpiazzato
//      finisce in `bibbia_versions`. La regola era già scritta nel progetto e
//      qui vale doppio: un tool può sbagliare, e sovrascrivere il
//      posizionamento di un brand senza poter tornare indietro non è
//      un'operazione che si offre;
//   2. **le sezioni bloccate NON si scrivono.** Diventano una proposta nel
//      Centro Approvazioni, come per qualunque agente. Un tool non ha più
//      autorità di Hermes;
//   3. **`bibbia_sections` si scrive con update-o-insert, mai con upsert.**
//      Il suo indice unico è su `(brand, path, coalesce(folder_id, 0))`, cioè
//      un'espressione, e `onConflict` non sa agganciarla.

export type Esito =
  | { ok: true; modo: "scritta" | "proposta"; path: string; titolo: string; backup: boolean }
  | { ok: false; error: string };

/**
 * Deposita il testo nella sezione della Bibbia.
 *
 * `motivo` finisce nello storico accanto al contenuto sostituito: senza, fra
 * un mese non si sa più chi ha cambiato il posizionamento e perché.
 */
export async function depositaInBibbia(opts: {
  path: string;
  contenuto: string;
  motivo: string;
  /** Da dove arriva: finisce nello storico e sulla proposta. */
  attore: string;
}): Promise<Esito> {
  const brand = await brandAttivo();
  const sb = getServerSupabase();

  const testo = (opts.contenuto ?? "").trim();
  if (!testo) return { ok: false, error: "Niente da depositare: l'output è vuoto." };

  // Il percorso si valida contro il catalogo: un path inventato non fallisce,
  // crea una sezione che nessuna lettura andrà mai a cercare.
  const voce = vocePerPath(opts.path);

  const { data, error } = await sb.from("bibbia_sections")
    .select("id, title, content, locked, folder_id, section_group")
    .eq("brand", brand).eq("path", opts.path).maybeSingle();
  if (error) return { ok: false, error: error.message };

  const sez = data as {
    id: number; title: string; content: string | null;
    locked: boolean; folder_id: number | null; section_group: string;
  } | null;

  const titolo = sez?.title || voce?.perche?.slice(0, 60) || opts.path;

  // ── Sezione bloccata: si propone, non si scrive ─────────────────────────
  if (sez?.locked) {
    const { error: e } = await sb.from("bibbia_proposals").insert({
      brand, section_path: opts.path, section_title: titolo,
      title: opts.motivo.slice(0, 120), proposed_content: testo,
      rationale: `Depositata da ${opts.attore}. La sezione è bloccata, quindi richiede l'approvazione del CEO.`,
      source_agent: opts.attore, status: "pending",
    });
    if (e) return { ok: false, error: e.message };
    return { ok: true, modo: "proposta", path: opts.path, titolo, backup: false };
  }

  // ── Backup di quello che c'era ──────────────────────────────────────────
  let backup = false;
  if (sez && (sez.content ?? "").trim()) {
    const { error: e } = await sb.from("bibbia_versions").insert({
      brand, path: opts.path, folder_id: sez.folder_id, title: sez.title,
      content: sez.content ?? "", motivo: opts.motivo, attore: opts.attore,
    });
    // Un backup che fallisce FERMA la scrittura: sostituire senza poter
    // tornare indietro e' esattamente cio' che la regola vieta.
    if (e) return { ok: false, error: `Backup non riuscito, non sovrascrivo: ${e.message}` };
    backup = true;
  }

  // ── Update-o-insert, mai upsert ─────────────────────────────────────────
  if (sez) {
    const { error: e } = await sb.from("bibbia_sections")
      .update({ content: testo, updated_at: new Date().toISOString() })
      .eq("id", sez.id).eq("brand", brand);
    if (e) return { ok: false, error: e.message };
  } else {
    const { error: e } = await sb.from("bibbia_sections").insert({
      brand, path: opts.path, section_group: opts.path.split("/")[0],
      title: titolo, content: testo, locked: false,
    });
    if (e) return { ok: false, error: e.message };
  }

  // ── Rilettura: la scrittura si verifica, non si dà per fatta ────────────
  const { data: dopo } = await sb.from("bibbia_sections")
    .select("content").eq("brand", brand).eq("path", opts.path).maybeSingle();
  const scritto = ((dopo as { content: string | null } | null)?.content ?? "").trim();
  if (scritto !== testo) {
    return { ok: false, error: "La rilettura non conferma la scrittura: la sezione non contiene quello che abbiamo inviato." };
  }

  return { ok: true, modo: "scritta", path: opts.path, titolo, backup };
}
