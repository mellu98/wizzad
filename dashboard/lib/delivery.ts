import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { allarmi, giorniNelPercorso, prossimaTappa, PERCORSO, type StatoStudente, type Allarme } from "./delivery-conti";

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

// ── La tabella ────────────────────────────────────────────────────────────
//
// È la schermata del delivery, e la forma non è una preferenza: è quella che
// usate già in Notion. Una riga per cliente, tutto modificabile sulla riga,
// niente pagine da aprire per cambiare una data.
//
// Le colonne calcolate — quante call ha fatto, quante ne restano, a che punto
// è, da quanti giorni — restano calcolate. Le altre si scrivono qui.

export type Riga = {
  id: number;
  nome: string;
  stato: string;
  pacchetto: string;
  coach_id: number | null;
  coach: string | null;
  iniziato_il: string | null;
  consulenze_acquistate: number | null;
  /** il codice della tappa a cui è arrivato: lo aggiorna una call, o lo scrivi tu */
  stadio: string | null;
  /** da dove COMINCIA il suo percorso: vuoto = dall'inizio */
  tappa_iniziale: string | null;
  email: string | null;
  whatsapp: string | null;
  sito_url: string | null;
  store_url: string | null;
  drive_url: string | null;
  gruppo_url: string | null;
  skool_url: string | null;
  note: string | null;

  // calcolate, non scritte
  call_fatte: number;
  rimaste: number | null;
  giorni: number | null;
  ultima_call: string | null;
  prossima_call: string | null;
  /** la tappa che tocca adesso, dalle call fatte */
  prossima_tappa: string | null;
  prossima_nome: string | null;
  giorni_da_ultima: number | null;
};

export type Opzioni = {
  coach: { id: number; nome: string; accesso: boolean }[];
  pacchetti: { codice: string; nome: string; call_incluse: number | null; fee_coach: number | null; linea: string | null }[];
  tappe: { id: number; codice: string; nome: string; tipo: string; pagina_id: number | null; percorso: string | null }[];
  percorsi: { codice: string; nome: string; nota: string | null }[];
};

/** Tutto quello che serve alla tabella, in un giro solo. */
export async function tabella(): Promise<{
  righe: Riga[]; opzioni: Opzioni; allarmi: Allarme[];
  daLeggere: number; proposte: number; senzaProcedura: number;
}> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [st, ca, co, pk, tp, pc, tr, integ] = await Promise.all([
    supabase.from("del_studenti").select("*").eq("brand", brand).order("nome"),
    supabase.from("del_call").select("id, studente_id, tappa_id, quando, stato")
      .eq("brand", brand).order("quando"),
    supabase.from("del_coach").select("id, nome, accesso").eq("brand", brand)
      .eq("stato", "attivo").order("nome"),
    supabase.from("del_pacchetti").select("codice, nome, call_incluse, fee_coach, linea")
      .eq("brand", brand).eq("attivo", true).order("ordine"),
    supabase.from("del_tappe").select("id, codice, nome, tipo, pagina_id, percorso")
      .eq("brand", brand).order("ordine"),
    supabase.from("del_percorsi").select("codice, nome, nota").eq("brand", brand).order("ordine"),
    supabase.from("del_trascrizioni").select("id", { count: "exact", head: true })
      .eq("brand", brand).eq("stato", "da_leggere"),
    supabase.from("del_integrazioni").select("id", { count: "exact", head: true })
      .eq("brand", brand).eq("stato", "proposta"),
  ]);

  type S = Riga & { consulenze_acquistate: number | null };
  const studenti = ((st.data as S[]) ?? []);
  const call = ((ca.data as { id: number; studente_id: number; tappa_id: number | null; quando: string; stato: string }[]) ?? []);
  const tappe = ((tp.data as Opzioni["tappe"]) ?? []);
  const pacchetti = ((pk.data as Opzioni["pacchetti"]) ?? []);
  const perId = new Map(tappe.map((t) => [t.id, t.codice]));
  // La mappa non è una sola: un cliente mentorship e un Brand Ready non fanno
  // le stesse call. Il percorso di uno studente è quello della LINEA del suo
  // pacchetto — se quella linea non ha ancora tappe, la sua mappa è vuota, e
  // vuota è la risposta giusta: mostrargli il percorso di un altro sarebbe
  // dirgli di fare una call che non deve fare.
  const percorsoDi = (linea: string | null) => tappe
    .filter((t) => (t.percorso ?? "mentorship") === (linea ?? "mentorship"))
    .map((t) => ({
      codice: t.codice, nome: t.nome, fase: "A" as const,
      settimana_da: null, settimana_a: null,
      tipo: t.tipo as "call" | "loop" | "gate" | "asincrona",
      maturita: "consolidata" as const, durata_min: null,
    }));

  const oggi = Date.now();
  const righe: Riga[] = studenti.map((s) => {
    const sue = call.filter((c) => c.studente_id === s.id)
      .map((c) => ({ id: c.id, tappa: c.tappa_id ? perId.get(c.tappa_id) ?? null : null, quando: c.quando, stato: c.stato }));
    const fatte = sue.filter((c) => c.stato === "fatta");
    const ultima = fatte[fatte.length - 1] ?? null;
    const futura = sue.find((c) => c.stato === "programmata" && new Date(c.quando).getTime() >= oggi);

    // Quante ne restano: `consulenze_acquistate` se c'è, altrimenti quelle
    // del pacchetto. Una sorgente sola al momento della lettura — il
    // pacchetto pre-compila, non decide.
    const pk2 = pacchetti.find((p) => p.codice === s.pacchetto) ?? null;
    const tetto = s.consulenze_acquistate ?? pk2?.call_incluse ?? null;
    const p = prossimaTappa(percorsoDi(pk2?.linea ?? null), sue, s.tappa_iniziale);

    return {
      ...s,
      coach: null, // riempito sotto
      call_fatte: fatte.length,
      rimaste: tetto === null ? null : Math.max(0, tetto - fatte.length),
      giorni: giorniNelPercorso(s.iniziato_il),
      ultima_call: ultima?.quando ?? null,
      prossima_call: futura?.quando ?? null,
      // Lo «step attuale» è la tappa che tocca: una sola parola per dire dove
      // sta un cliente, invece di tre che si contraddicono.
      prossima_tappa: p.tappa?.codice ?? null,
      prossima_nome: p.tappa?.nome ?? null,
      giorni_da_ultima: ultima ? Math.floor((oggi - new Date(ultima.quando).getTime()) / 86_400_000) : null,
    };
  });

  const nomiCoach = new Map(((co.data as Opzioni["coach"]) ?? []).map((c) => [c.id, c.nome]));
  for (const r of righe) r.coach = r.coach_id ? nomiCoach.get(r.coach_id) ?? null : null;

  const perAllarmi: StatoStudente[] = righe.map((r) => ({
    studente_id: r.id, nome: r.nome, stato: r.stato,
    ultima_tappa: r.prossima_tappa, ritardo_settimane: null,
    giorni_da_ultima: r.giorni_da_ultima, prossima_call: r.prossima_call,
    call_saltate: 0,
    // Le call fatte servono a trovare i buchi: una tappa mancante fra due
    // call, o molto più tempo del solito di questo cliente.
    fatte: call.filter((c) => c.studente_id === r.id && c.stato === "fatta")
      .map((c) => ({ tappa: c.tappa_id ? perId.get(c.tappa_id) ?? null : null, quando: c.quando })),
  }));

  // I buchi si leggono sul percorso di ogni studente, e i percorsi sono
  // diversi: si passa quello del pacchetto più diffuso fra i suoi clienti —
  // per gli altri il confronto per tappa semplicemente non produce nulla,
  // che è meglio di un confronto contro la mappa sbagliata.
  const percorsoComune = percorsoDi(pacchetti[0]?.linea ?? null);

  return {
    righe,
    opzioni: {
      coach: ((co.data as Opzioni["coach"]) ?? []), pacchetti, tappe,
      percorsi: ((pc.data as Opzioni["percorsi"]) ?? []),
    },
    allarmi: allarmi(perAllarmi, new Date(), percorsoComune),
    daLeggere: tr.count ?? 0,
    proposte: integ.count ?? 0,
    senzaProcedura: tappe.filter((t) => !t.pagina_id).length,
  };
}

const eu = (v: unknown) => Number(v ?? 0);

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

  // Le tappe nascono su un percorso, e quel percorso deve esistere fra quelli
  // dichiarati: seminare le tappe senza dichiararlo lasciava un brand con
  // tredici tappe orfane di un percorso che nessuno aveva mai creato — e la
  // pagina dei percorsi mostrava una lista vuota su un brand pieno di tappe.
  await supabase.from("del_percorsi").insert({
    brand, codice: "mentorship", nome: "Mentorship · DTC prodotto fisico",
    nota: "Le dodici call del percorso DTC: dalla ricerca prodotto al lancio.",
    ordine: 0,
  }).then(() => null, () => null);

  const righe = PERCORSO.map((t, i) => ({ brand, ...t, percorso: "mentorship", ordine: i }));
  const { error } = await supabase.from("del_tappe").insert(righe);
  if (error) throw new Error(error.message);
  return righe.length;
}
