// Il delivery: le decisioni, senza database.
//
// File **puro** — nessuna query, nessun I/O, la data di oggi arriva come
// parametro. Qui si decide chi è in ritardo, cosa va registrato come lezione
// e quanto costerebbe un contratto diverso: tre cose su cui si litiga, e su
// cui una risposta che cambia a ogni chiamata non serve a niente.
//
// Prove in `scripts/prova-delivery.ts`.

// ── La mappa del percorso ─────────────────────────────────────────────────
//
// Undici procedure, tre fasi, due gate. Viene dal manuale del coach e sta
// qui come DATO di partenza: serve a seminare un brand nuovo senza copiare a
// mano undici righe, non a sostituire `del_tappe` — quella è la mappa vera,
// e un brand può cambiarla.

export type Tappa = {
  codice: string;
  nome: string;
  fase: "A" | "B" | "C";
  settimana_da: number | null;
  settimana_a: number | null;
  tipo: "call" | "loop" | "gate" | "asincrona";
  maturita: "consolidata" | "in evoluzione" | "da scrivere";
  durata_min: number | null;
  criteri?: string;
};

export const PERCORSO: Tappa[] = [
  { codice: "0", nome: "Onboarding", fase: "A", settimana_da: 0, settimana_a: 0, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "1", nome: "Ricerca prodotto + concetto DTC", fase: "A", settimana_da: 1, settimana_a: 1, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "2", nome: "Revisione prodotti", fase: "A", settimana_da: 1, settimana_a: 2, tipo: "loop", maturita: "consolidata", durata_min: 60 },
  { codice: "3", nome: "Fornitori e campioni", fase: "A", settimana_da: 3, settimana_a: 4, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "gate_a", nome: "Gate call A", fase: "A", settimana_da: 4, settimana_a: 4, tipo: "gate", maturita: "consolidata", durata_min: null,
    criteri: "Margine netto > 50% · campione approvato · CPA sostenibile" },
  { codice: "4", nome: "Branding · avatar, pain, desire", fase: "B", settimana_da: 5, settimana_a: 6, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "5", nome: "Sito web · sezioni e copy", fase: "B", settimana_da: 7, settimana_a: 7, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "6", nome: "Sito web · review e grafiche", fase: "B", settimana_da: 8, settimana_a: 8, tipo: "call", maturita: "in evoluzione", durata_min: 60 },
  { codice: "gate_b", nome: "Gate call B", fase: "B", settimana_da: 8, settimana_a: 8, tipo: "gate", maturita: "consolidata", durata_min: null,
    criteri: "Sito live · checkout testato · brand coerente e riconoscibile" },
  { codice: "7", nome: "Ads statiche + content brief", fase: "C", settimana_da: 8, settimana_a: 9, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "8", nome: "Creators", fase: "C", settimana_da: 9, settimana_a: null, tipo: "asincrona", maturita: "in evoluzione", durata_min: null },
  { codice: "9", nome: "Setup BM", fase: "C", settimana_da: 9, settimana_a: 9, tipo: "call", maturita: "consolidata", durata_min: 60 },
  { codice: "10", nome: "Review + miglioramenti", fase: "C", settimana_da: 10, settimana_a: null, tipo: "loop", maturita: "consolidata", durata_min: 60 },
];

// ── Dove sta uno studente, e se è fermo ───────────────────────────────────

export type StatoStudente = {
  studente_id: number;
  nome: string;
  stato: string;
  ultima_tappa: string | null;
  ritardo_settimane: number | null;
  giorni_da_ultima: number | null;
  prossima_call: string | null;
  call_saltate: number;
};

/** Quanto pesa un allarme: decide l'ordine, e l'ordine è metà del valore. */
export type Gravita = "rosso" | "giallo" | "verde";

export type Allarme = {
  studente_id: number;
  nome: string;
  gravita: Gravita;
  cosa: string;
  /** cosa si fa, non cosa si guarda */
  fare: string;
};

/** Giorni di silenzio oltre i quali un percorso è fermo, non lento. */
export const GIORNI_FERMO = 14;
/** Settimane di ritardo oltre le quali il percorso non recupera da solo. */
export const RITARDO_GRAVE = 3;

/**
 * Chi va richiamato oggi, in ordine di quanto costa non farlo.
 *
 * Tre segnali, e nessuno dei tre è «sta andando piano»:
 *
 * 1. **nessuna call futura in calendario** su uno studente attivo. È il modo
 *    in cui i percorsi si perdono: non con un abbandono, con una call non
 *    fissata. Il manuale lo dice a chiare lettere — la prossima si fissa
 *    mentre si è ancora in chiamata;
 * 2. **silenzio**: oltre due settimane dall'ultima call fatta;
 * 3. **ritardo accumulato** sulle settimane previste dalla tappa.
 *
 * Chi non è `attivo` non compare: uno studente finito non è un allarme, e
 * uno perso non si recupera con un promemoria.
 */
export function allarmi(studenti: StatoStudente[], oggi = new Date()): Allarme[] {
  void oggi; // le distanze arrivano già calcolate dalla vista
  const out: Allarme[] = [];
  for (const s of studenti) {
    if (s.stato !== "attivo") continue;

    if (!s.prossima_call) {
      out.push({
        studente_id: s.studente_id, nome: s.nome, gravita: "rosso",
        cosa: "nessuna call in calendario",
        fare: "fissare la prossima adesso: è così che i percorsi si allungano di una settimana alla volta",
      });
    }
    if (s.giorni_da_ultima != null && s.giorni_da_ultima >= GIORNI_FERMO) {
      out.push({
        studente_id: s.studente_id, nome: s.nome,
        gravita: s.giorni_da_ultima >= GIORNI_FERMO * 2 ? "rosso" : "giallo",
        cosa: `${s.giorni_da_ultima} giorni dall'ultima call`,
        fare: "scrivere nel gruppo: chi è fermo non lo dice quasi mai da solo",
      });
    }
    if (s.ritardo_settimane != null && s.ritardo_settimane > 0) {
      out.push({
        studente_id: s.studente_id, nome: s.nome,
        gravita: s.ritardo_settimane >= RITARDO_GRAVE ? "rosso" : "giallo",
        cosa: `${s.ritardo_settimane} ${s.ritardo_settimane === 1 ? "settimana" : "settimane"} di ritardo sul percorso`,
        fare: s.ritardo_settimane >= RITARDO_GRAVE
          ? "rivedere il piano con il Delivery Manager: da qui non recupera da solo"
          : "accorciare la prossima call e ridurre a un task solo",
      });
    }
    if (s.call_saltate >= 2) {
      out.push({
        studente_id: s.studente_id, nome: s.nome, gravita: "rosso",
        cosa: `${s.call_saltate} call saltate`,
        fare: "segnalare al Delivery Manager: non è un problema di metodo, è di impegno",
      });
    }
  }
  const peso = { rosso: 0, giallo: 1, verde: 2 };
  return out.sort((a, b) => peso[a.gravita] - peso[b.gravita] || a.nome.localeCompare(b.nome));
}

// ── Corso o call: cosa va registrato come lezione ─────────────────────────

export type Argomento = {
  /** l'argomento come l'ha nominato la lettura della trascrizione */
  tema: string;
  /** da quale trascrizione viene */
  trascrizione_id: number;
  /** la tappa in cui è emerso */
  tappa: string | null;
  /**
   * Vero quando per dirlo bisogna guardare il materiale di QUESTO cliente.
   * È il test del manuale, e distingue una lezione da una call.
   */
  su_misura: boolean;
};

export type DaRegistrare = {
  tema: string;
  volte: number;
  tappe: string[];
  motivo: string;
};

/** Quante volte un argomento deve tornare prima di valere una registrazione. */
export const SOGLIA_LEZIONE = 3;

/**
 * Cosa il coach sta rispiegando a voce e andrebbe registrato una volta.
 *
 * La regola è quella del manuale, presa alla lettera: «se lo registro una
 * volta, funziona uguale per 100 clienti?». Un argomento entra qui solo se
 * **non** è su misura — se per dirlo bisogna guardare il materiale di quel
 * cliente, allora è esattamente il lavoro della call e registrarlo non
 * servirebbe a niente.
 *
 * La soglia è su trascrizioni DISTINTE, non su occorrenze: un coach che
 * ripete la stessa cosa tre volte nella stessa call è una call disordinata,
 * non un buco nel corso.
 */
export function daRegistrare(argomenti: Argomento[], soglia = SOGLIA_LEZIONE): DaRegistrare[] {
  const per = new Map<string, { call: Set<number>; tappe: Set<string>; suMisura: number }>();
  for (const a of argomenti) {
    const k = a.tema.trim().toLowerCase();
    if (!k) continue;
    const v = per.get(k) ?? { call: new Set<number>(), tappe: new Set<string>(), suMisura: 0 };
    v.call.add(a.trascrizione_id);
    if (a.tappa) v.tappe.add(a.tappa);
    if (a.su_misura) v.suMisura += 1;
    per.set(k, v);
  }
  const out: DaRegistrare[] = [];
  for (const [tema, v] of per) {
    // Anche una sola lettura «su misura» toglie l'argomento dal corso: nel
    // dubbio si tiene in call, perché una lezione sbagliata la guardano
    // cento persone e nessuna può correggerla.
    if (v.suMisura > 0) continue;
    if (v.call.size < soglia) continue;
    out.push({
      tema,
      volte: v.call.size,
      tappe: [...v.tappe].sort(),
      motivo: `spiegato in ${v.call.size} call diverse senza guardare il materiale del cliente: è una lezione, non una call`,
    });
  }
  return out.sort((a, b) => b.volte - a.volte || a.tema.localeCompare(b.tema));
}

// ── Quanto costerebbe un contratto diverso ────────────────────────────────

export type Tariffe = {
  fisso_mensile: number;
  per_call: number;
  per_studente_mese: number;
  bonus_gate: number;
  bonus_completamento: number;
};

export type Azioni = {
  call_fatte: number;
  studenti_seguiti: number;
  gate_passate: number;
  completamenti: number;
};

/**
 * Il costo di un mese con tariffe IPOTETICHE.
 *
 * Attenzione a cosa NON è: non è il numero che si paga. Quello lo dice
 * `v_del_compenso_mese`, che legge il contratto in vigore quel mese — e due
 * sorgenti dello stesso euro sono due euro diversi il giorno in cui una
 * delle due non viene aggiornata.
 *
 * Questo serve a una domanda diversa e legittima: «se cambio la tariffa per
 * call, quanto mi cambia il mese scorso?». Le AZIONI arrivano dalla vista,
 * già contate: qui si cambiano solo i prezzi.
 */
export function simulaContratto(t: Tariffe, a: Azioni) {
  const voci = {
    fisso: t.fisso_mensile,
    call: a.call_fatte * t.per_call,
    studenti: a.studenti_seguiti * t.per_studente_mese,
    gate: a.gate_passate * t.bonus_gate,
    completamenti: a.completamenti * t.bonus_completamento,
  };
  const totale = Object.values(voci).reduce((s, v) => s + v, 0);
  return {
    ...voci,
    totale,
    /** quanto costa una call in media: è il numero che si confronta col prezzo di vendita */
    per_call_effettivo: a.call_fatte > 0 ? totale / a.call_fatte : null,
  };
}

// ── I placeholder di un template ──────────────────────────────────────────

/**
 * I buchi da riempire in un template, nell'ordine in cui compaiono.
 *
 * Sono scritti in [MAIUSCOLO] perché così stanno già nei recap del manuale.
 * Il valore non è l'elenco: è poter dire «ne mancano tre» prima di incollare
 * un messaggio in un gruppo di clienti con dentro un [NOME CLIENTE].
 */
export function segnaposti(corpo: string): string[] {
  const out: string[] = [];
  const re = /\[([A-ZÀ-Ü0-9][A-ZÀ-Ü0-9 _/.-]{1,40})\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(corpo))) {
    const v = m[1].trim();
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

/** Sostituisce i segnaposti compilati. Quelli lasciati vuoti restano visibili. */
export function compila(corpo: string, valori: Record<string, string>): string {
  return corpo.replace(/\[([A-ZÀ-Ü0-9][A-ZÀ-Ü0-9 _/.-]{1,40})\]/g, (tutto, chiave: string) => {
    const v = valori[chiave.trim()];
    return v && v.trim() ? v.trim() : tutto;
  });
}
