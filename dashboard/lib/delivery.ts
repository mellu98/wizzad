import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { allarmi, PERCORSO, type StatoStudente, type Allarme } from "./delivery-conti";

// Il delivery, lato server.
//
// Le decisioni stanno in `delivery-conti.ts` (puro, con le prove); i numeri
// stanno nelle viste. Qui si legge e basta — e vale la stessa regola del
// P&L: nessun compenso e nessun avanzamento viene scritto in tabella.

export type Coach = {
  id: number; nome: string; email: string; telefono: string | null;
  livello: string; stato: string; iniziato_il: string | null; note: string | null;
  /** l'interruttore: acceso, entra in /coach e vede i suoi studenti */
  accesso: boolean;
  ultimo_accesso: string | null;
};

export type Contratto = {
  id: number; coach_id: number; valid_from: string; valid_to: string | null;
  livello: number; tariffa_oraria: number;
  upsell_pct: number; dfy_pct: number; garanzia_pct: number;
  bonus_recensione: number; bonus_recensione_video: number;
  soglia_call: number; soglia_punteggio: number;
  nota: string | null;
};

export type CompensoMese = {
  coach_id: number; coach: string; mese: string;
  livello: number | null; tariffa_oraria: number | null;
  ore_a_ora: number; ore_dentro_fee: number; da_ore: number;
  clienti_assegnati: number; da_tranche1: number;
  percorsi_chiusi: number; da_tranche2: number;
  da_bonus: number;
  dovuto: number; pagato: number; residuo: number;
  contratto_mancante: boolean;
  /** il giorno del bonifico: il 5 del mese successivo */
  liquidazione: string;
  rendiconto_entro: string;
};

export type Livello = {
  coach_id: number; livello: number; soglia_call: number; soglia_punteggio: number;
  call_valutate: number; call_alte: number; mancanti: number;
  ultima_alta_il: string | null; livello2_dal: string | null;
};

export type Studente = StatoStudente & {
  email: string | null; whatsapp: string | null; pacchetto: string;
  consulenze_acquistate: number | null; stadio: string | null;
  profilo: string; coach: string | null; coach_id: number | null;
  iniziato_il: string | null; scade_il: string | null;
  ultima_tappa_nome: string | null; prossima_tappa: string | null;
  ultima_call: string | null; call_fatte: number;
};

export type Copertura = {
  tappa_id: number; codice: string; nome: string; fase: string; tipo: string;
  maturita: string; ha_procedura: boolean; call_registrate: number;
  trascrizioni: number; template: number;
  /** l'aggancio alla procedura scritta: arriva da `del_tappe`, non dalla vista */
  pagina_id: number | null;
};

const eu = (v: unknown) => Number(v ?? 0);

/** La plancia del delivery: chi va richiamato, chi c'è, com'è coperto il manuale. */
export async function plancia(): Promise<{
  brand: string;
  studenti: Studente[];
  allarmi: Allarme[];
  coach: Coach[];
  copertura: Copertura[];
  daLeggere: number;
  proposte: number;
}> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [st, co, cop, tappe, tr, integ] = await Promise.all([
    supabase.from("v_del_studente_stato").select("*").eq("brand", brand),
    supabase.from("del_coach").select("*").eq("brand", brand).order("nome"),
    supabase.from("v_del_copertura").select("*").eq("brand", brand),
    supabase.from("del_tappe").select("id, pagina_id").eq("brand", brand),
    supabase.from("del_trascrizioni").select("id", { count: "exact", head: true })
      .eq("brand", brand).eq("stato", "da_leggere"),
    supabase.from("del_integrazioni").select("id", { count: "exact", head: true })
      .eq("brand", brand).eq("stato", "proposta"),
  ]);

  const studenti = ((st.data as Studente[]) ?? []);
  return {
    brand,
    studenti,
    allarmi: allarmi(studenti),
    coach: ((co.data as Coach[]) ?? []),
    copertura: (() => {
      const agganci = new Map(((tappe.data as { id: number; pagina_id: number | null }[]) ?? [])
        .map((t) => [t.id, t.pagina_id]));
      return ((cop.data as Copertura[]) ?? [])
        .map((c) => ({ ...c, pagina_id: agganci.get(c.tappa_id) ?? null }))
        .sort((a, b) => ordineTappa(a.codice) - ordineTappa(b.codice));
    })(),
    daLeggere: tr.count ?? 0,
    proposte: integ.count ?? 0,
  };
}

/** L'ordine del percorso, non quello alfabetico: «10» viene dopo «9». */
function ordineTappa(codice: string): number {
  const i = PERCORSO.findIndex((t) => t.codice === codice);
  return i < 0 ? 999 : i;
}

/** Un coach: contratti, studenti seguiti, compensi mese per mese. */
export async function apriCoach(id: number): Promise<{
  coach: Coach; contratti: Contratto[]; studenti: Studente[];
  compensi: CompensoMese[]; residuo: number; livello: Livello | null;
} | null> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("del_coach")
    .select("*").eq("brand", brand).eq("id", id).maybeSingle();
  const coach = data as Coach | null;
  if (!coach) return null;

  const [ct, st, cm, lv] = await Promise.all([
    supabase.from("del_contratti").select("*")
      .eq("brand", brand).eq("coach_id", id).order("valid_from", { ascending: false }),
    supabase.from("v_del_studente_stato").select("*").eq("brand", brand).eq("coach_id", id),
    supabase.from("v_del_compenso_mese").select("*")
      .eq("brand", brand).eq("coach_id", id).order("mese", { ascending: false }),
    supabase.from("v_del_livello").select("*").eq("brand", brand).eq("coach_id", id).maybeSingle(),
  ]);

  const compensi = ((cm.data as CompensoMese[]) ?? []);
  return {
    coach,
    contratti: ((ct.data as Contratto[]) ?? []),
    studenti: ((st.data as Studente[]) ?? []),
    compensi,
    livello: (lv.data as Livello | null) ?? null,
    // Il residuo di tutti i mesi: è il numero che si guarda a fine mese, e
    // sommarlo qui evita di farlo a occhio su una colonna.
    residuo: compensi.reduce((s, m) => s + eu(m.residuo), 0),
  };
}

export type Call = {
  id: number; quando: string; durata_min: number | null; stato: string;
  gate_esito: string | null; registrazione: string | null; recap_inviato: boolean;
  note: string | null; tappa_id: number | null; coach_id: number | null;
};

/** Uno studente: il suo percorso call per call. */
export async function apriStudente(id: number): Promise<{
  studente: Studente; call: Call[]; trascrizioni: { id: number; titolo: string | null; quando: string | null; stato: string }[];
} | null> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("v_del_studente_stato")
    .select("*").eq("brand", brand).eq("studente_id", id).maybeSingle();
  const studente = data as Studente | null;
  if (!studente) return null;

  const [ca, tr] = await Promise.all([
    supabase.from("del_call").select("*")
      .eq("brand", brand).eq("studente_id", id).order("quando", { ascending: false }),
    supabase.from("del_trascrizioni").select("id, titolo, quando, stato")
      .eq("brand", brand).eq("studente_id", id).order("quando", { ascending: false }),
  ]);

  return {
    studente,
    call: ((ca.data as Call[]) ?? []),
    trascrizioni: ((tr.data as { id: number; titolo: string | null; quando: string | null; stato: string }[]) ?? []),
  };
}

/**
 * Semina la mappa del percorso su un brand che non ce l'ha.
 *
 * Undici procedure più due gate scritte a mano sono undici occasioni di
 * scrivere una settimana sbagliata. La mappa di partenza è quella del
 * manuale; da lì ogni brand la cambia come vuole — è la sua.
 */
export async function seminaPercorso(brand: string): Promise<number> {
  const supabase = getServerSupabase();
  const { count } = await supabase.from("del_tappe")
    .select("id", { count: "exact", head: true }).eq("brand", brand);
  if ((count ?? 0) > 0) return 0;

  const righe = PERCORSO.map((t, i) => ({ brand, ...t, ordine: i }));
  const { error } = await supabase.from("del_tappe").insert(righe);
  if (error) throw new Error(error.message);
  return righe.length;
}
