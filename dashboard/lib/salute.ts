import "server-only";
import { getServerSupabase } from "@/lib/supabase";

/**
 * La salute del sistema: le spie della plancia.
 *
 * Ogni spia è una MISURA con una soglia dichiarata, mai un'impressione:
 * verde = dentro la soglia, giallo = da guardare, rosso = sta costando
 * adesso. Le soglie stanno qui accanto alla misura, così chi legge la spia
 * sa esattamente quando cambia colore — una spia con una soglia segreta è
 * una spia che non si può contestare, cioè inutile.
 *
 * Aggrega tutti i tenant di proposito: è la plancia del superadmin.
 * Dichiarato fra le esenzioni dell'audit come le altre letture di piattaforma.
 */

export type Spia = {
  id: string;
  nome: string;
  stato: "verde" | "giallo" | "rosso";
  valore: string;
  /** la soglia, scritta: quando diventa giallo e quando rosso */
  soglia: string;
  dettaglio?: string;
  href?: string;
};

export type Salute = {
  spie: Spia[];
  misurato_il: string;
  db_ms: number;
};

const N = (r: { count: number | null }) => r.count ?? 0;

export async function salute(): Promise<Salute> {
  const supabase = getServerSupabase();
  const ora = Date.now();

  // La latenza del database si MISURA con una query vera, adesso: è la spia
  // madre — se questa è lenta, tutte le pagine lo sono.
  const t0 = Date.now();
  await supabase.from("brands").select("id", { count: "exact", head: true });
  const dbMs = Date.now() - t0;

  const [
    codaVolo, codaAttesa, codaVecchia, appesi,
    renderAperti, renderErrori,
    travasoFuori,
    erroriJob24, spesaOggi, prenotateVecchie,
    ultimaErogazione, whopUltimo, whopDaAbbinare,
  ] = await Promise.all([
    // audit-tenant: ok — plancia superadmin: misure aggregate su tutti i tenant
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"]),
    supabase.from("studio_coda").select("id", { count: "exact", head: true }).eq("stato", "in_attesa"),
    supabase.from("studio_coda").select("creato_il").eq("stato", "in_attesa").order("creato_il").limit(1).maybeSingle(),
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).in("status", ["queued", "running"])
      .lt("started_at", new Date(ora - 20 * 60_000).toISOString()),
    supabase.from("studio_render_jobs").select("id", { count: "exact", head: true }).in("stato", ["in_attesa", "preso"]),
    supabase.from("studio_render_jobs").select("id", { count: "exact", head: true }).eq("stato", "errore")
      .gt("aggiornato_il", new Date(ora - 24 * 3600_000).toISOString()),
    supabase.from("studio_assets").select("id", { count: "exact", head: true })
      .like("url", "http%").not("url", "ilike", "%supabase%"),
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).eq("status", "error")
      .gt("created_at", new Date(ora - 24 * 3600_000).toISOString()),
    supabase.from("ai_spend").select("actual, reserved, status").gt("created_at", new Date(ora - 24 * 3600_000).toISOString()),
    supabase.from("ai_spend").select("id", { count: "exact", head: true }).eq("status", "reserved")
      .lt("created_at", new Date(ora - 2 * 3600_000).toISOString()),
    // Le colonne del tempo qui si chiamano `creato_il` e `ricevuto_il`: con
    // `created_at` la query fallisce e la spia mostrava «mai girato» per
    // sempre — cioè un pannello di salute che dà l'allarme su una cosa sana,
    // che è il modo più rapido di far smettere di guardarlo.
    supabase.from("audit_log").select("creato_il").eq("azione", "crediti_erogati")
      .order("creato_il", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("whop_eventi").select("ricevuto_il").order("ricevuto_il", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("credit_orders").select("id", { count: "exact", head: true }).eq("stato", "da_abbinare"),
  ]);

  const spie: Spia[] = [];
  const spia = (s: Spia) => spie.push(s);

  // ── Database ──────────────────────────────────────────────────────────────
  spia({
    id: "db", nome: "Database",
    stato: dbMs < 250 ? "verde" : dbMs < 800 ? "giallo" : "rosso",
    valore: `${dbMs} ms`,
    soglia: "giallo da 250 ms, rosso da 800 ms (andata e ritorno di una query minima, misurata adesso)",
  });

  // ── Coda di generazione ───────────────────────────────────────────────────
  const inVolo = N(codaVolo);
  const inAttesa = N(codaAttesa);
  const etaMin = codaVecchia.data
    ? Math.round((ora - new Date((codaVecchia.data as { creato_il: string }).creato_il).getTime()) / 60_000)
    : 0;
  spia({
    id: "coda", nome: "Coda generazioni",
    stato: etaMin > 45 ? "rosso" : etaMin > 12 ? "giallo" : "verde",
    valore: `${inVolo} in volo · ${inAttesa} in attesa${inAttesa ? ` · la più vecchia da ${etaMin} min` : ""}`,
    soglia: "giallo quando la voce più vecchia aspetta da 12 minuti, rosso da 45: con i callback vivi la coda non invecchia",
    href: "/admin/costi",
  });
  spia({
    id: "appesi", nome: "Generazioni appese",
    stato: N(appesi) === 0 ? "verde" : N(appesi) < 3 ? "giallo" : "rosso",
    valore: `${N(appesi)} oltre i 20 minuti`,
    soglia: "giallo da 1, rosso da 3: una generazione può essere lenta, tre insieme sono un fornitore o un callback rotto",
  });

  // ── Render ────────────────────────────────────────────────────────────────
  spia({
    id: "render", nome: "Coda di render",
    stato: N(renderErrori) > 0 ? "giallo" : "verde",
    valore: `${N(renderAperti)} aperti · ${N(renderErrori)} errori in 24h`,
    soglia: "giallo con un errore nelle ultime 24 ore: l'errore vero sta sul job",
  });

  // ── Materiale ─────────────────────────────────────────────────────────────
  spia({
    id: "travaso", nome: "Travaso nello storage",
    stato: N(travasoFuori) === 0 ? "verde" : N(travasoFuori) < 30 ? "giallo" : "rosso",
    valore: `${N(travasoFuori)} file ancora dal fornitore`,
    soglia: "giallo da 1, rosso da 30: gli URL del fornitore scadono, e ciò che scade prima del travaso è perso",
  });

  // ── Errori e spesa ────────────────────────────────────────────────────────
  spia({
    id: "errori", nome: "Generazioni fallite (24h)",
    stato: N(erroriJob24) === 0 ? "verde" : N(erroriJob24) < 5 ? "giallo" : "rosso",
    valore: `${N(erroriJob24)}`,
    soglia: "giallo da 1, rosso da 5: cinque errori in un giorno sono un pattern, non sfortuna",
  });
  const righeSpesa = (spesaOggi.data as { actual: number | null; reserved: number | null; status: string }[] | null) ?? [];
  const spesa24 = righeSpesa.filter((r) => r.status === "settled")
    .reduce((t, r) => t + Number(r.actual ?? r.reserved ?? 0), 0);
  spia({
    id: "spesa", nome: "Spesa generativa (24h)",
    stato: "verde",
    valore: `€${spesa24.toFixed(2)} su ${righeSpesa.filter((r) => r.status === "settled").length} generazioni`,
    soglia: "informativa: il tetto per brand sta nel budget, non qui",
    href: "/admin/utilizzo",
  });
  spia({
    id: "prenotate", nome: "Prenotazioni appese",
    stato: N(prenotateVecchie) === 0 ? "verde" : "giallo",
    valore: `${N(prenotateVecchie)} riservate da oltre 2 ore`,
    soglia: "giallo da 1: una prenotazione che non si chiude tiene occupato il budget di qualcuno",
  });

  // ── Cron e pagamenti ──────────────────────────────────────────────────────
  const erogTs = (ultimaErogazione.data as { creato_il: string } | null)?.creato_il;
  const erogOre = erogTs ? Math.round((ora - new Date(erogTs).getTime()) / 3600_000) : null;
  spia({
    id: "erogazione", nome: "Cron del rubinetto",
    stato: erogOre == null ? "rosso" : erogOre <= 26 ? "verde" : "rosso",
    valore: erogOre == null ? "mai girato" : `ultimo giro ${erogOre} ore fa`,
    soglia: "rosso oltre le 26 ore o mai girato: senza, i piani a crediti non erogano (serve CRON_SECRET su Vercel)",
  });
  const whopTs = (whopUltimo.data as { ricevuto_il: string } | null)?.ricevuto_il;
  spia({
    id: "whop", nome: "Webhook Whop",
    stato: N(whopDaAbbinare) === 0 ? "verde" : "giallo",
    valore: `${whopTs ? `ultimo evento ${new Date(whopTs).toLocaleDateString("it-IT")}` : "nessun evento registrato"} · ${N(whopDaAbbinare)} da abbinare`,
    soglia: "giallo con pagamenti da abbinare: soldi arrivati che non sanno di chi sono",
    href: "/admin/pagamenti",
  });

  return { spie, misurato_il: new Date(ora).toISOString(), db_ms: dbMs };
}
