import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { allarmeMargine } from "@/lib/costi-conti";
import { meseCorrente } from "@/lib/costi";

// Le letture della plancia.
//
// Una regola sola, ereditata dal resto del sistema: qui non si calcola niente
// che possa stare in una view, e non si scrive niente. Questa è la stanza da
// cui si guarda — le azioni passano dalla rotta, che le registra.

export type AccountAdmin = {
  id: number; brand: string; name: string; plan: string; status: string;
  monthly_price: number | null;
  pagamento_stato: string; pagamento_metodo: string | null; pagamento_rif: string | null;
  rinnovo_il: string | null; ultimo_pagamento: string | null;
  fatturazione_email: string | null; piva: string | null;
  prova_fino_al: string | null; attivato_il: string | null;
  max_brand: number; max_utenti: number;
  sospeso_motivo: string | null; note: string | null;
  utenti: number; ai_30g: number; ai_totale: number; tetto_ai: number | null;
  progetti: number; job_30g: number; errori_7g: number; ultima_azione: string | null;
};

export type Problema = {
  tipo: string; brand: string | null; descrizione: string;
  quando: string; gravita: number;
};

export type VoceRegistro = {
  id: number; brand: string | null; attore: string | null; ruolo: string | null;
  azione: string; oggetto: string | null; esito: string;
  dettaglio: Record<string, unknown> | null; ip: string | null; creato_il: string;
};

export type Membro = { id: number; account_id: number; email: string; role: string; created_at: string };

const vuoto = <T,>(): T[] => [];

/** Il quadro completo della piattaforma. */
export async function leggiPlancia() {
  let supabase: ReturnType<typeof getServerSupabase>;
  try { supabase = getServerSupabase(); }
  catch (e) {
    return {
      accounts: vuoto<AccountAdmin>(), problemi: vuoto<Problema>(),
      registro: vuoto<VoceRegistro>(), membri: vuoto<Membro>(),
      errore: (e as Error).message,
    };
  }

  const [accRes, probRes, regRes, memRes, margRes] = await Promise.all([
    supabase.from("v_admin_account").select("*").order("id"),
    supabase.from("v_admin_problemi").select("*").order("gravita", { ascending: false }).order("quando", { ascending: false }).limit(60),
    supabase.from("audit_log").select("*").order("creato_il", { ascending: false }).limit(120),
    supabase.from("account_members").select("*").order("id"),
    supabase.from("v_costo_brand_mese").select("brand, nome, mese, costo_eur, ricavo_mese").eq("mese", meseCorrente()),
  ]);

  return {
    accounts: (accRes.data as AccountAdmin[]) ?? [],
    problemi: [
      ...((probRes.data as Problema[]) ?? []),
      ...margineEroso((margRes.data as RigaMargine[]) ?? []),
    ].sort((a, b) => b.gravita - a.gravita),
    registro: (regRes.data as VoceRegistro[]) ?? [],
    membri: (memRes.data as Membro[]) ?? [],
    errore: accRes.error?.message ?? null,
  };
}

type RigaMargine = { brand: string; nome: string | null; mese: string; costo_eur: number | null; ricavo_mese: number | null };

/**
 * I clienti che stanno mangiando il proprio canone, questo mese.
 *
 * Vive qui e non dentro `v_admin_problemi` per una ragione precisa: la soglia
 * e' una decisione da CEO, non una costante di schema. Scritta in una view
 * cambiarla sarebbe una migration; scritta qui e' un parametro, e la funzione
 * che la applica (`allarmeMargine`) sta in un file puro con le sue prove.
 *
 * Il mese e' quello CORRENTE: un cliente che ha eroso il margine a marzo non
 * e' un problema aperto, e tenerlo in cima nasconde chi lo sta erodendo ora.
 */
function margineEroso(righe: RigaMargine[]): Problema[] {
  const quando = new Date().toISOString();
  return righe
    .map((r) => ({ r, a: allarmeMargine(r.brand, Number(r.costo_eur ?? 0), r.ricavo_mese) }))
    .filter(({ a }) => a.livello === "attenzione" || a.livello === "in_perdita")
    .map(({ r, a }) => ({
      tipo: "margine_eroso",
      brand: r.brand,
      descrizione: a.livello === "in_perdita"
        ? `${r.nome ?? r.brand}: ${Number(r.costo_eur ?? 0).toFixed(2)} € di generazione contro ${Number(r.ricavo_mese ?? 0).toFixed(2)} € di canone. Ogni giorno in piu' allarga il buco.`
        : `${r.nome ?? r.brand}: il ${Math.round((a.quota ?? 0) * 100)}% del canone se ne va in generazione.`,
      quando,
      // In perdita sta sopra a una run fallita: una run si ripete, un margine
      // negativo si accumula finche' qualcuno non lo guarda.
      gravita: a.livello === "in_perdita" ? 4 : 2,
    }));
}

/** Il dettaglio di un tenant: chi è, cosa ha fatto, quanto ha speso. */
export async function leggiAccount(brand: string) {
  let supabase: ReturnType<typeof getServerSupabase>;
  try { supabase = getServerSupabase(); }
  catch (e) {
    return { account: null, membri: vuoto<Membro>(), registro: vuoto<VoceRegistro>(),
             problemi: vuoto<Problema>(), spesa: vuoto<{ day: string; kind: string; provider: string; actual: number | null; reserved: number; status: string }>(),
             attivita: { progetti: 0, job: 0, run: 0, task: 0 }, errore: (e as Error).message };
  }

  const [accRes, memRes, regRes, probRes, spesaRes, progRes, jobRes, runRes, taskRes] = await Promise.all([
    supabase.from("v_admin_account").select("*").eq("brand", brand).maybeSingle(),
    supabase.from("account_members").select("*").order("id"),
    supabase.from("audit_log").select("*").eq("brand", brand).order("creato_il", { ascending: false }).limit(80),
    supabase.from("v_admin_problemi").select("*").eq("brand", brand).order("gravita", { ascending: false }).limit(30),
    supabase.from("ai_spend").select("day, kind, provider, actual, reserved, status")
      .eq("brand", brand).order("created_at", { ascending: false }).limit(60),
    supabase.from("studio_projects").select("id", { count: "exact", head: true }).eq("brand", brand),
    supabase.from("studio_jobs").select("id", { count: "exact", head: true }).eq("brand", brand),
    supabase.from("agent_runs").select("id", { count: "exact", head: true }).eq("brand", brand),
    supabase.from("hermes_tasks").select("id", { count: "exact", head: true }).eq("brand", brand),
  ]);

  const account = (accRes.data as AccountAdmin | null) ?? null;
  const membri = ((memRes.data as Membro[]) ?? []).filter((m) => m.account_id === account?.id);

  return {
    account,
    membri,
    registro: (regRes.data as VoceRegistro[]) ?? [],
    problemi: (probRes.data as Problema[]) ?? [],
    spesa: (spesaRes.data as { day: string; kind: string; provider: string; actual: number | null; reserved: number; status: string }[]) ?? [],
    attivita: {
      progetti: progRes.count ?? 0, job: jobRes.count ?? 0,
      run: runRes.count ?? 0, task: taskRes.count ?? 0,
    },
    errore: accRes.error?.message ?? null,
  };
}

/** Le azioni leggibili, per il registro. */
export const NOME_AZIONE: Record<string, string> = {
  accesso: "è entrato",
  accesso_negato: "accesso rifiutato",
  uscita: "è uscito",
  brand_cambiato: "ha cambiato brand",
  brand_negato: "ha tentato un brand non suo",
  account_modificato: "ha modificato l'account",
  account_sospeso: "ha sospeso l'account",
  account_riattivato: "ha riattivato l'account",
  limite_cambiato: "ha cambiato un limite",
  pagamento_aggiornato: "ha aggiornato il pagamento",
  membro_aggiunto: "ha aggiunto un membro",
  membro_rimosso: "ha rimosso un membro",
  account_creato: "ha creato l'account",
  membro_password: "ha rigenerato una password",
  membro_email: "ha cambiato un'email",
  mercato_scritto: "ha aggiornato il mercato",
  impostazione_cambiata: "ha cambiato un'impostazione",
  statiche_lotto: "ha lanciato un lotto di statiche",
  abbonamento_cambiato: "ha toccato abbonamenti o premi",
  ruota_girata: "ha girato la ruota",
  crediti_checkout: "ha aperto un checkout crediti",
  crediti_richiesta: "ha chiesto un cambio sui crediti",
  crediti_evasa: "ha evaso una richiesta crediti",
};

export const NOME_PROBLEMA: Record<string, string> = {
  margine_eroso: "Margine eroso",
  run_errore: "Esecuzione fallita",
  run_appesa: "Esecuzione appesa",
  job_fallito: "Generazione fallita",
  prenotazione_appesa: "Budget prenotato e mai chiuso",
  tetto_ai_zero: "Tetto AI a zero",
  pagamento_insoluto: "Pagamento insoluto",
};
