import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import {
  consulenze, prossimaTappa, giorniNelPercorso, allarmi,
  type Pacchetto, type CallFatta, type Tappa, type StatoStudente,
} from "./delivery-conti";
import type { Verifica } from "./delivery-verifica";

// Il posto di lavoro del coach.
//
// Un confine solo, e vale su OGNI lettura di questo file: **un coach vede i
// suoi studenti**. Non è un filtro dell'interfaccia — è un `.eq("coach_id")`
// che parte dal suo id risolto dalla sessione, e un id che non si risolve non
// produce una lista vuota per sbaglio: produce `null`, e la pagina lo dice.
//
// L'accesso ha due chiavi e servono entrambe: il ruolo `coach` in
// `account_members` è la porta, `del_coach.accesso` è l'interruttore. Così
// spegnere qualcuno è un clic in plancia e non una riga da cancellare.

export type Io = { coachId: number; nome: string; email: string; livello: string };

/** Chi sta lavorando, se è un coach abilitato. `null` in tutti gli altri casi. */
export async function coachCorrente(): Promise<Io | null> {
  const s = await utenteCorrente();
  if (!s?.email) return null;
  const { data } = await getServerSupabase().from("del_coach")
    .select("id, nome, email, livello, accesso, stato")
    .eq("brand", await brandAttivo()).ilike("email", s.email).maybeSingle();
  const c = data as { id: number; nome: string; email: string; livello: string; accesso: boolean; stato: string } | null;
  if (!c || !c.accesso || c.stato !== "attivo") return null;
  return { coachId: c.id, nome: c.nome, email: c.email, livello: c.livello };
}

export type StudenteCoach = {
  id: number;
  nome: string;
  stato: string;
  profilo: string;
  pacchetto: string;
  stadio: string | null;
  iniziato_il: string | null;
  scade_il: string | null;
  whatsapp: string | null;
  email: string | null;
  sito_url: string | null;
  store_url: string | null;
  drive_url: string | null;
  gruppo_url: string | null;
  skool_url: string | null;
  note: string | null;
  consulenze_acquistate: number | null;
  /** da dove comincia il suo percorso: vuoto = dall'inizio */
  tappa_iniziale: string | null;
};

export type SchedaStudente = StudenteCoach & {
  conti: ReturnType<typeof consulenze>;
  prossima: ReturnType<typeof prossimaTappa>;
  giorni: number | null;
  call: (CallFatta & { durata_min: number | null; fathom_url: string | null; verifica: Verifica | null; recap_inviato: boolean })[];
  prossimaInCalendario: string | null;
};

type Riga = { id: number; codice: string; nome: string; fase: string; settimana_da: number | null;
              settimana_a: number | null; tipo: string; maturita: string; durata_min: number | null;
              criteri: string | null; pagina_id: number | null; percorso: string | null };

/** La mappa del percorso di questo brand, nella forma che serve alle funzioni pure. */
export async function mappa(): Promise<{
  percorso: Tappa[]; perId: Map<number, string>; righe: Riga[];
  /** la mappa di UN percorso: mentorship, done4you, agency */
  di: (codice: string | null) => Tappa[];
  righeDi: (codice: string | null) => Riga[];
}> {
  const { data } = await getServerSupabase().from("del_tappe")
    .select("id, codice, nome, fase, settimana_da, settimana_a, tipo, maturita, durata_min, criteri, pagina_id, percorso")
    .eq("brand", await brandAttivo()).order("ordine");
  const righe = ((data as Riga[]) ?? []);
  const tappa = (r: Riga): Tappa => ({
    codice: r.codice, nome: r.nome, fase: r.fase as Tappa["fase"],
    settimana_da: r.settimana_da, settimana_a: r.settimana_a,
    tipo: r.tipo as Tappa["tipo"], maturita: r.maturita as Tappa["maturita"],
    durata_min: r.durata_min, criteri: r.criteri ?? undefined,
  });
  // Un percorso vuoto è una risposta, non un errore: significa che quella
  // linea non ha ancora una mappa. Ripiegare su quella del mentorship
  // direbbe a un cliente done-for-you di fare una ricerca prodotto.
  const righeDi = (codice: string | null) =>
    righe.filter((r) => (r.percorso ?? "mentorship") === (codice ?? "mentorship"));
  return {
    righe,
    percorso: righe.map(tappa),
    di: (codice) => righeDi(codice).map(tappa),
    righeDi,
    perId: new Map(righe.map((r) => [r.id, r.codice])),
  };
}

async function pacchetti(): Promise<Map<string, Pacchetto>> {
  const { data } = await getServerSupabase().from("del_pacchetti")
    .select("codice, nome, linea, call_incluse, durata_giorni").eq("brand", await brandAttivo());
  return new Map(((data as Pacchetto[]) ?? []).map((p) => [p.codice, p]));
}

/**
 * I miei studenti, con tutto quello che serve per decidere cosa fare oggi.
 *
 * `null` quando chi guarda non è un coach abilitato: è diverso da «nessuno
 * studente», e la pagina dice due cose diverse.
 */
export async function mieiStudenti(): Promise<
  { io: Io; studenti: SchedaStudente[]; allarmi: ReturnType<typeof allarmi> } | null
> {
  const io = await coachCorrente();
  if (!io) return null;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [st, ca, mp, pk] = await Promise.all([
    supabase.from("del_studenti").select("*").eq("brand", brand).eq("coach_id", io.coachId).order("nome"),
    supabase.from("del_call").select("id, studente_id, tappa_id, quando, stato, durata_min, fathom_url, verifica, recap_inviato")
      .eq("brand", brand).eq("coach_id", io.coachId).order("quando"),
    mappa(),
    pacchetti(),
  ]);

  const studenti = ((st.data as StudenteCoach[]) ?? []);
  const tutte = ((ca.data as { id: number; studente_id: number; tappa_id: number | null; quando: string;
                              stato: string; durata_min: number | null; fathom_url: string | null;
                              verifica: Verifica | null; recap_inviato: boolean }[]) ?? []);

  const schede: SchedaStudente[] = studenti.map((s) => {
    const sue = tutte.filter((c) => c.studente_id === s.id).map((c) => ({
      id: c.id, tappa: c.tappa_id ? mp.perId.get(c.tappa_id) ?? null : null,
      quando: c.quando, stato: c.stato, durata_min: c.durata_min,
      fathom_url: c.fathom_url, verifica: c.verifica, recap_inviato: c.recap_inviato,
    }));
    const fatte = sue.filter((c) => c.stato === "fatta");
    const futura = sue.find((c) => c.stato === "programmata" && new Date(c.quando) >= new Date());
    return {
      ...s,
      conti: consulenze(fatte.length, s.consulenze_acquistate, pk.get(s.pacchetto) ?? null),
      // Il percorso è quello della linea del suo pacchetto, e comincia dalla
      // sua tappa iniziale: chi entra a metà non deve rifare l'onboarding.
      prossima: prossimaTappa(mp.di(pk.get(s.pacchetto)?.linea ?? null), sue, s.tappa_iniziale ?? null),
      giorni: giorniNelPercorso(s.iniziato_il),
      call: sue.reverse(),
      prossimaInCalendario: futura?.quando ?? null,
    };
  });

  // Gli stessi allarmi della plancia, ristretti ai suoi: la regola su chi è
  // fermo non cambia perché a guardarla è il coach invece del CEO.
  const perAllarmi: StatoStudente[] = schede.map((s) => ({
    studente_id: s.id, nome: s.nome, stato: s.stato,
    ultima_tappa: s.call.find((c) => c.stato === "fatta")?.tappa ?? null,
    ritardo_settimane: null,
    giorni_da_ultima: (() => {
      const u = s.call.find((c) => c.stato === "fatta");
      return u ? Math.floor((Date.now() - new Date(u.quando).getTime()) / 86_400_000) : null;
    })(),
    prossima_call: s.prossimaInCalendario,
    call_saltate: s.call.filter((c) => c.stato === "saltata").length,
    // Le call fatte: servono a trovare i buchi — una tappa mancante fra due
    // call, o molto più tempo del solito di questo cliente.
    fatte: s.call.filter((c) => c.stato === "fatta")
      .map((c) => ({ tappa: c.tappa, quando: c.quando })),
  }));

  return { io, studenti: schede, allarmi: allarmi(perAllarmi, new Date(), mp.percorso) };
}

/** Uno studente, se è mio. `null` anche quando esiste ma è di un altro coach. */
export async function mioStudente(id: number): Promise<
  { io: Io; s: SchedaStudente; procedura: { titolo: string; corpo: string; spazio: string; slug: string } | null;
    tappe: Riga[] } | null
> {
  const tutto = await mieiStudenti();
  if (!tutto) return null;
  const s = tutto.studenti.find((x) => x.id === id);
  if (!s) return null;

  const brand = await brandAttivo();
  const supabase = getServerSupabase();
  const mp = await mappa();
  // Le tappe che il coach può scegliere per QUESTO cliente sono quelle del
  // suo percorso, non tutte: offrire le altre significa lasciar registrare
  // una call che quel cliente non deve fare.
  const pk = await pacchetti();
  const sue = mp.righeDi(pk.get(s.pacchetto)?.linea ?? null);
  const riga = s.prossima.tappa ? sue.find((r) => r.codice === s.prossima.tappa!.codice) : null;

  const pag = riga?.pagina_id
    ? await supabase.from("kb_pagine").select("titolo, corpo, slug, kb_spazi(slug)")
        .eq("brand", brand).eq("id", riga.pagina_id).maybeSingle()
    : { data: null };

  const p = pag.data as { titolo: string; corpo: string; slug: string; kb_spazi: { slug: string } | { slug: string }[] | null } | null;
  return {
    io: tutto.io, s,
    procedura: p ? {
      titolo: p.titolo, corpo: p.corpo, slug: p.slug,
      spazio: (Array.isArray(p.kb_spazi) ? p.kb_spazi[0]?.slug : p.kb_spazi?.slug) ?? "",
    } : null,
    tappe: sue,
  };
}

// ── Quanto sto guadagnando ────────────────────────────────────────────────
//
// Il coach vede il PROPRIO maturato, e non è una concessione: è la ragione
// per cui il tracciamento serve a lui e non solo a chi paga. Un compenso che
// si scopre a fine mese non guida nessuna decisione — sapere che mancano due
// call di livello alto, o che quelle ore stanno dentro una fee, cambia
// cosa fa questa settimana.
//
// Vede il suo e basta: la query parte dal suo `coach_id` risolto dalla
// sessione, non da un id che arriva dal browser.

export type MioMese = {
  mese: string;
  livello: number | null;
  tariffa_oraria: number | null;
  ore_a_ora: number;
  ore_dentro_fee: number;
  da_ore: number;
  clienti_assegnati: number;
  da_tranche1: number;
  percorsi_chiusi: number;
  da_tranche2: number;
  da_bonus: number;
  dovuto: number;
  pagato: number;
  residuo: number;
  contratto_mancante: boolean;
  liquidazione: string;
  rendiconto_entro: string;
};

export type MioLivello = {
  livello: number;
  soglia_call: number;
  soglia_punteggio: number;
  call_valutate: number;
  call_alte: number;
  mancanti: number;
  livello2_dal: string | null;
};

export async function mieiCompensi(): Promise<
  { io: Io; mesi: MioMese[]; livello: MioLivello | null; daIncassare: number } | null
> {
  const io = await coachCorrente();
  if (!io) return null;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [cm, lv] = await Promise.all([
    supabase.from("v_del_compenso_mese").select("*")
      .eq("brand", brand).eq("coach_id", io.coachId).order("mese", { ascending: false }),
    supabase.from("v_del_livello").select("*")
      .eq("brand", brand).eq("coach_id", io.coachId).maybeSingle(),
  ]);

  const mesi = ((cm.data as MioMese[]) ?? []);
  return {
    io, mesi,
    livello: (lv.data as MioLivello | null) ?? null,
    // Quello che deve ancora entrare, di tutti i mesi messi insieme: è il
    // solo numero che si guarda per primo.
    daIncassare: mesi.reduce((s, m) => s + Number(m.residuo ?? 0), 0),
  };
}


// ── Le cose da fare ───────────────────────────────────────────────────────
//
// Il calendario di chi lavora, e la forma è una lista per data e non una
// griglia: un mese di caselle vuote non dice cosa fare oggi.
//
// `fonte` conta più della scadenza, ed è per quello che si vede: una cosa
// che si è promesso da solo in call si tratta diversamente da una che gli ha
// messo il capo, e la seconda non deve sembrare la prima.

export type Task = {
  id: number;
  titolo: string;
  dettaglio: string | null;
  fonte: "promessa" | "capo" | "sistema";
  scadenza: string | null;
  stato: string;
  studente_id: number | null;
  studente: string | null;
  call_id: number | null;
};

export async function mieTask(soloAperte = true): Promise<Task[]> {
  const io = await coachCorrente();
  if (!io) return [];
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  let q = supabase.from("team_task")
    .select("id, titolo, dettaglio, fonte, scadenza, stato, studente_id, call_id")
    .eq("brand", brand).eq("coach_id", io.coachId);
  if (soloAperte) q = q.eq("stato", "aperta");
  const { data } = await q.order("scadenza", { ascending: true, nullsFirst: false }).limit(200);
  const task = ((data as Task[]) ?? []);

  const ids = [...new Set(task.map((t) => t.studente_id).filter((x): x is number => !!x))];
  const { data: st } = ids.length
    ? await supabase.from("del_studenti").select("id, nome").eq("brand", brand).in("id", ids)
    : { data: [] as { id: number; nome: string }[] };
  const nomi = new Map(((st as { id: number; nome: string }[]) ?? []).map((x) => [x.id, x.nome]));
  return task.map((t) => ({ ...t, studente: t.studente_id ? nomi.get(t.studente_id) ?? null : null }));
}


// ── L'agenda ──────────────────────────────────────────────────────────────
//
// Task e call sono la stessa cosa su una linea del tempo: roba con una data
// che tocca a te. Tenerle in due elenchi separati costringe chi lavora a
// fare l'unione a mente ogni mattina — ed è esattamente il lavoro che un
// software dovrebbe togliere.
//
// La settimana è di sette giorni e non un mese: un mese di caselle vuote non
// dice cosa fare oggi.

export type VoceAgenda = {
  tipo: "task" | "call";
  id: number;
  titolo: string;
  /** AAAA-MM-GG */
  giorno: string;
  ora: string | null;
  studente_id: number | null;
  studente: string | null;
  /** solo per le task */
  fonte?: "promessa" | "capo" | "sistema";
  dettaglio?: string | null;
  /** solo per le call */
  tappa?: string | null;
  stato?: string;
  /** la trascrizione c'è o no: è quello che decide se la call è chiusa */
  fathom?: string | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Il lunedì della settimana che contiene `d`. */
export function lunedi(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const g = (x.getUTCDay() + 6) % 7; // lunedì = 0
  x.setUTCDate(x.getUTCDate() - g);
  return x;
}

/**
 * La griglia di un mese, come la disegna un calendario: dal lunedì della
 * settimana che contiene il primo, alla domenica della settimana che contiene
 * l'ultimo.
 *
 * Il mese «vero» comincia di mercoledì e finisce di sabato, e una griglia che
 * partisse dal primo lascerebbe due caselle vuote in testa e mezza settimana
 * tagliata in coda: quelle caselle sono giorni in cui c'è del lavoro, e non
 * vederli è esattamente il motivo per cui si guarda un calendario.
 */
export function grigliaMese(d: Date): { da: Date; a: Date; mese: number; anno: number } {
  const anno = d.getUTCFullYear();
  const mese = d.getUTCMonth();
  const da = lunedi(new Date(Date.UTC(anno, mese, 1)));
  const ultimo = new Date(Date.UTC(anno, mese + 1, 0));
  const a = lunedi(ultimo);
  a.setUTCDate(a.getUTCDate() + 6);
  return { da, a, mese, anno };
}

export type Agenda = {
  io: Io;
  /** tutti i giorni della griglia del mese, dal lunedì prima del primo */
  giorni: { giorno: string; voci: VoceAgenda[] }[];
  /** tutto quello che è scaduto e non è stato chiuso: viene prima di tutto */
  inRitardo: VoceAgenda[];
  /** le call già fatte di cui manca la trascrizione: il lavoro non è finito finché non è caricata */
  daCaricare: VoceAgenda[];
  /** le task senza data: esistono, e non devono sparire in fondo a un calendario */
  senzaData: VoceAgenda[];
  /** quelle chiuse oggi: una spunta senza ritorno è una spunta che si teme */
  fatteOggi: VoceAgenda[];
  /** il lunedì della settimana mostrata, per i tasti avanti/indietro */
  da: string;
  /** il giorno a cui è ancorata la vista: decide il mese e la settimana */
  ancora: string;
  /** 0–11, il mese della griglia: i giorni fuori si disegnano spenti */
  mese: number;
  anno: number;
};

export async function agenda(daISO?: string): Promise<Agenda | null> {
  const io = await coachCorrente();
  if (!io) return null;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  // Si carica sempre la griglia del MESE, anche quando si guarda la settimana:
  // le due viste sono lo stesso dato disegnato in due modi, e cambiarle non
  // deve costare un giro al server. La settimana mostrata è una fetta di
  // questa griglia, sempre — la griglia comincia dal lunedì prima del primo
  // e finisce con la domenica dopo l'ultimo.
  const inizio = daISO ? new Date(daISO + "T00:00:00Z") : new Date();
  const griglia = grigliaMese(inizio);
  const da = griglia.da;
  const a = new Date(griglia.a); a.setUTCDate(a.getUTCDate() + 1);
  const oggi = iso(new Date());

  // Le call in arretrato si cercano OLTRE la settimana mostrata: una call
  // fatta dieci giorni fa e mai caricata resta lavoro aperto, e sparirebbe
  // dietro il tasto «indietro» — cioè non la vedrebbe più nessuno.
  //
  // La finestra si ferma a tre settimane, e non è per fare prima: una
  // trascrizione che non è stata caricata in tre settimane non arriverà, e
  // tenerla rossa per sempre è il modo in cui un rosso smette di essere
  // guardato. Quello che resta indietro si recupera dalla scheda dello
  // studente, dove le call stanno tutte.
  const indietro = new Date(); indietro.setUTCDate(indietro.getUTCDate() - 21);
  const adesso = new Date().toISOString();

  const inizioOggi = `${oggi}T00:00:00.000Z`;

  const [tk, ca, ar, st, fa] = await Promise.all([
    supabase.from("team_task")
      .select("id, titolo, dettaglio, fonte, scadenza, stato, studente_id")
      .eq("brand", brand).eq("coach_id", io.coachId).eq("stato", "aperta"),
    supabase.from("del_call")
      .select("id, studente_id, tappa_id, quando, stato, tipo, fathom_url")
      .eq("brand", brand).eq("coach_id", io.coachId)
      .gte("quando", da.toISOString()).lt("quando", a.toISOString()),
    supabase.from("del_call")
      .select("id, studente_id, tappa_id, quando, stato, tipo, fathom_url")
      .eq("brand", brand).eq("coach_id", io.coachId)
      .is("fathom_url", null).neq("stato", "annullata")
      .gte("quando", indietro.toISOString()).lt("quando", adesso)
      .order("quando", { ascending: false }),
    supabase.from("del_studenti").select("id, nome").eq("brand", brand),
    // Quello che ha chiuso oggi: serve a poterlo riaprire, e a vedere che la
    // giornata è servita a qualcosa. Solo oggi — ieri è storia.
    supabase.from("team_task")
      .select("id, titolo, dettaglio, fonte, scadenza, stato, studente_id, fatta_il")
      .eq("brand", brand).eq("coach_id", io.coachId).eq("stato", "fatta")
      .gte("fatta_il", inizioOggi).order("fatta_il", { ascending: false }),
  ]);

  const nomi = new Map(((st.data as { id: number; nome: string }[]) ?? []).map((x) => [x.id, x.nome]));
  const mp = await mappa();

  const task = ((tk.data as { id: number; titolo: string; dettaglio: string | null;
                              fonte: VoceAgenda["fonte"]; scadenza: string | null;
                              studente_id: number | null }[]) ?? []);

  const daTask = (t: (typeof task)[number]): VoceAgenda => ({
    tipo: "task", id: t.id, titolo: t.titolo, giorno: t.scadenza ?? "",
    ora: null, studente_id: t.studente_id,
    studente: t.studente_id ? nomi.get(t.studente_id) ?? null : null,
    fonte: t.fonte, dettaglio: t.dettaglio,
  });

  type RigaCall = { id: number; studente_id: number | null; tappa_id: number | null;
                    quando: string; stato: string; tipo: string; fathom_url: string | null };
  const daCall = (c: RigaCall): VoceAgenda => {
    const d = new Date(c.quando);
    const tappa = c.tappa_id ? mp.perId.get(c.tappa_id) ?? null : null;
    const nome = c.studente_id ? nomi.get(c.studente_id) ?? null : null;
    return {
      tipo: "call", id: c.id,
      titolo: c.tipo === "consulenza"
        ? `${nome ?? "Call"}${tappa ? ` · (${tappa})` : ""}`
        : c.tipo === "formazione" ? "Formazione" : "Riunione",
      giorno: iso(d),
      ora: d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }),
      studente_id: c.studente_id, studente: nome, tappa, stato: c.stato,
      fathom: c.fathom_url,
    };
  };
  const call = ((ca.data as RigaCall[]) ?? []).map(daCall);

  const quanti = Math.round((a.getTime() - da.getTime()) / 86_400_000);
  const giorni = Array.from({ length: quanti }, (_, i) => {
    const d = new Date(da); d.setUTCDate(d.getUTCDate() + i);
    const g = iso(d);
    const voci = [
      ...call.filter((c) => c.giorno === g),
      // Una task scaduta sta in cima, non nel suo giorno: metterla in
      // entrambi i posti la fa contare due volte e chiudere una sola.
      ...task.filter((t) => t.scadenza === g && g >= oggi).map(daTask),
    ].sort((x, y) => (x.ora ?? "99").localeCompare(y.ora ?? "99"));
    return { giorno: g, voci };
  });

  return {
    io, giorni, da: iso(lunedi(inizio)),
    ancora: iso(inizio), mese: griglia.mese, anno: griglia.anno,
    // Lo scaduto sta fuori dalla settimana perché non appartiene a un giorno:
    // appartiene a adesso.
    inRitardo: task.filter((t) => t.scadenza && t.scadenza < oggi)
      .sort((x, y) => (x.scadenza ?? "").localeCompare(y.scadenza ?? "")).map(daTask),
    daCaricare: ((ar.data as RigaCall[]) ?? []).map(daCall),
    senzaData: task.filter((t) => !t.scadenza).map(daTask),
    fatteOggi: ((fa.data as typeof task) ?? []).map(daTask),
  };
}
