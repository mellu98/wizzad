import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// Gli avvisi dello Studio: cosa è successo mentre non guardavi.
//
// Prende il posto dei «primi passi» quando quelli sono finiti — perché una
// lista di spunte tutte verdi non è informazione, è arredamento. Da lì in
// avanti la domanda cambia: non «da dove comincio» ma «c'è qualcosa che devo
// sapere».
//
// Regola sola, ed è la stessa del resto del sistema: qui dentro entra solo
// ciò che è VERO adesso. Nessun «suggerimento» generico, nessuna notifica di
// cortesia. Se non è successo niente, il pannello lo dice — un pannello che
// inventa notizie per non restare vuoto smette di essere letto in una
// settimana.

export type Avviso = {
  id: string;
  /** ferma = blocca il lavoro · attenzione = da guardare · info = è andata */
  gravita: "ferma" | "attenzione" | "info";
  titolo: string;
  testo: string;
  quando: string | null;
  href?: string;
};

const ORDINE: Record<Avviso["gravita"], number> = { ferma: 0, attenzione: 1, info: 2 };

export async function avvisiStudio(): Promise<Avviso[]> {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const setteGiorni = new Date(Date.now() - 7 * 86_400_000).toISOString();

  const [falliti, inCorso, budget, proposte, avatarSenza, finiti] = await Promise.all([
    supabase.from("studio_jobs").select("id, kind, error, created_at, project_id")
      .eq("brand", BRAND).eq("status", "error").gte("created_at", setteGiorni)
      .order("id", { ascending: false }).limit(8),
    supabase.from("studio_jobs").select("id, kind, created_at")
      .eq("brand", BRAND).in("status", ["queued", "running"]).order("id", { ascending: false }).limit(20),
    supabase.from("v_ai_budget_today").select("daily_cap, residuo, speso").eq("brand", BRAND).maybeSingle(),
    supabase.from("bibbia_proposals").select("id, section_path, created_at")
      .eq("brand", BRAND).eq("status", "pending").order("id", { ascending: false }).limit(5),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND),
    supabase.from("studio_jobs").select("id, kind, created_at")
      .eq("brand", BRAND).eq("status", "done")
      .gte("created_at", new Date(Date.now() - 86_400_000).toISOString())
      .order("id", { ascending: false }).limit(50),
  ]);

  const out: Avviso[] = [];

  // ── Il budget: è la cosa che ferma tutto, quindi viene prima ────────────
  const b = budget.data as { daily_cap: number; residuo: number; speso: number } | null;
  if (b) {
    const cap = Number(b.daily_cap ?? 0);
    const res = Number(b.residuo ?? 0);
    if (cap === 0) {
      out.push({
        id: "budget-zero", gravita: "ferma",
        titolo: "Tetto di spesa a zero",
        testo: "Nessuna generazione può partire finché non alzi il tetto giornaliero.",
        quando: null, href: "/studio/motori",
      });
    } else if (res <= cap * 0.15) {
      out.push({
        id: "budget-quasi", gravita: "attenzione",
        titolo: "Budget quasi finito",
        testo: `Restano ${res.toFixed(2).replace(".", ",")} € sul tetto di ${cap.toFixed(0)} €: le prossime generazioni potrebbero non partire.`,
        quando: null, href: "/studio/motori",
      });
    }
  }

  // ── Le generazioni fallite: con l'errore VERO, non «qualcosa è andato storto»
  for (const j of ((falliti.data as { id: number; kind: string; error: string | null; created_at: string; project_id: number | null }[]) ?? [])) {
    out.push({
      id: `err-${j.id}`, gravita: "attenzione",
      titolo: `${j.kind === "video" ? "Clip" : "Immagine"} non generata`,
      testo: j.error ?? "Errore non registrato dal provider.",
      quando: j.created_at,
      href: j.project_id ? `/studio/${j.project_id}` : "/studio/libreria",
    });
  }

  // ── Quello che sta girando adesso ───────────────────────────────────────
  const corso = ((inCorso.data as { id: number; kind: string; created_at: string }[]) ?? []);
  if (corso.length > 0) {
    const vecchio = corso[corso.length - 1];
    const minuti = Math.round((Date.now() - +new Date(vecchio.created_at)) / 60_000);
    out.push({
      id: "in-corso", gravita: minuti > 25 ? "attenzione" : "info",
      titolo: `${corso.length} ${corso.length === 1 ? "generazione in corso" : "generazioni in corso"}`,
      testo: minuti > 25
        ? `La più vecchia gira da ${minuti} minuti: oltre i 20 il provider di solito non risponde più.`
        : "Il risultato arriva da solo: la pagina si aggiorna.",
      quando: corso[0].created_at, href: "/studio/libreria",
    });
  }

  // ── Le proposte per la Bibbia: aspettano te ─────────────────────────────
  const prop = ((proposte.data as { id: number; section_path: string; created_at: string }[]) ?? []);
  if (prop.length > 0) {
    out.push({
      id: "proposte", gravita: "attenzione",
      titolo: `${prop.length} ${prop.length === 1 ? "proposta" : "proposte"} per la Bibbia`,
      testo: `In attesa della tua approvazione: ${prop.map((p) => p.section_path).slice(0, 3).join(", ")}.`,
      quando: prop[0].created_at, href: "/hermes/approvazioni",
    });
  }

  // ── Gli avatar senza foto: il volto cambierà, e si scopre dopo ──────────
  const senza = ((avatarSenza.data as { id: number; name: string; reference_urls: string[] }[]) ?? [])
    .filter((a) => (a.reference_urls?.length ?? 0) === 0);
  if (senza.length > 0) {
    out.push({
      id: "avatar-senza", gravita: "attenzione",
      titolo: `${senza.length} ${senza.length === 1 ? "avatar senza foto" : "avatar senza foto"}`,
      testo: `${senza.map((a) => a.name).slice(0, 3).join(", ")}: senza riferimenti il volto cambia a ogni generazione.`,
      quando: null, href: "/studio/avatar",
    });
  }

  // ── Cosa è uscito nelle ultime 24 ore ───────────────────────────────────
  const oggi = ((finiti.data as { id: number; kind: string; created_at: string }[]) ?? []);
  if (oggi.length > 0) {
    const clip = oggi.filter((j) => j.kind === "video").length;
    out.push({
      id: "fatte", gravita: "info",
      titolo: `${oggi.length} ${oggi.length === 1 ? "generazione riuscita" : "generazioni riuscite"} nelle ultime 24 ore`,
      testo: clip > 0 ? `${clip} ${clip === 1 ? "clip" : "clip"} e ${oggi.length - clip} immagini.` : "Tutte immagini: le clip partono dai frame.",
      quando: oggi[0].created_at, href: "/studio/libreria",
    });
  }

  return out.sort((a, b2) => {
    const g = ORDINE[a.gravita] - ORDINE[b2.gravita];
    if (g !== 0) return g;
    return +new Date(b2.quando ?? 0) - +new Date(a.quando ?? 0);
  });
}
