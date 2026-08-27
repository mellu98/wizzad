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

// ── Il posto di lavoro del coach ──────────────────────────────────────────
//
// Tutto quello che segue risponde a domande che un coach si fa aprendo la
// mattina: cosa devo fare con questo, quante gliene restano, è in ordine.
// Sono decisioni, quindi stanno qui e non in una query.

export type Pacchetto = {
  codice: string;
  nome: string;
  linea: string;
  /** `null` = illimitate. Zero vuol dire «finite»: sono due risposte diverse. */
  call_incluse: number | null;
  durata_giorni: number | null;
};

export type CallFatta = {
  id: number;
  tappa: string | null;
  quando: string;
  stato: string;
};

export type Consulenze = {
  fatte: number;
  /** `null` quando il pacchetto non le conta */
  acquistate: number | null;
  rimaste: number | null;
  /** vero quando ne restano poche e va rinnovato, o detto */
  agliSgoccioli: boolean;
  finite: boolean;
};

/** Sotto quante call rimaste conviene parlarne prima che finiscano. */
export const SGOCCIOLI = 2;

/**
 * Quante consulenze restano.
 *
 * `acquistate` sullo studente vince sul pacchetto: si compra un pacchetto,
 * poi si aggiungono due call, e quello che conta è quello che è stato pagato
 * — non l'etichetta.
 *
 * Illimitate resta `null` fino in fondo e non diventa mai un numero grande:
 * un `Infinity` in interfaccia si stampa, e «∞ rimaste» detto male è «9999».
 */
export function consulenze(fatte: number, acquistate: number | null | undefined, p: Pacchetto | null): Consulenze {
  const tetto = acquistate ?? p?.call_incluse ?? null;
  if (tetto === null) {
    return { fatte, acquistate: null, rimaste: null, agliSgoccioli: false, finite: false };
  }
  const rimaste = Math.max(0, tetto - fatte);
  return {
    fatte, acquistate: tetto, rimaste,
    agliSgoccioli: rimaste > 0 && rimaste <= SGOCCIOLI,
    finite: rimaste === 0,
  };
}

export type Prossima = {
  /** la tappa che tocca adesso */
  tappa: Tappa | null;
  /** perché tocca questa: si legge, non si indovina */
  perche: string;
  /** quante ne restano dopo questa, nel percorso (non nel contratto) */
  mancanti: number;
};

/**
 * Che call tocca adesso.
 *
 * Si guarda cosa è già stato fatto, non quanto tempo è passato: un percorso
 * si misura in tappe superate, e uno studente fermo da tre settimane deve
 * comunque riprendere da dove si era interrotto.
 *
 * I **loop** non si considerano superati da un solo giro: la (2) esce dopo
 * tre, la (10) non esce mai — è il regime di crociera. Se si trattassero
 * come le altre, un cliente in review settimanale verrebbe spinto avanti
 * verso una tappa che non esiste.
 */
export function prossimaTappa(percorso: Tappa[], fatte: CallFatta[]): Prossima {
  const buone = fatte.filter((c) => c.stato === "fatta" && c.tappa);
  const conteggio = new Map<string, number>();
  for (const c of buone) conteggio.set(c.tappa!, (conteggio.get(c.tappa!) ?? 0) + 1);

  const superata = (t: Tappa): boolean => {
    const n = conteggio.get(t.codice) ?? 0;
    if (n === 0) return false;
    if (t.tipo === "loop") return t.codice === "2" ? n >= 3 : false;
    return true;
  };

  const i = percorso.findIndex((t) => !superata(t));
  if (i < 0) {
    return { tappa: null, perche: "il percorso è completo", mancanti: 0 };
  }
  const t = percorso[i];
  const n = conteggio.get(t.codice) ?? 0;
  const perche = n > 0 && t.tipo === "loop"
    ? t.codice === "2"
      ? `è un loop: ${n} ${n === 1 ? "giro fatto" : "giri fatti"} su tre, poi si esce comunque`
      : "è il regime di crociera: si ripete e non si esce"
    : buone.length === 0
      ? "non è ancora partito: si comincia da qui"
      : `l'ultima fatta è la (${buone[buone.length - 1].tappa})`;
  return { tappa: t, perche, mancanti: percorso.length - i - 1 };
}

export type Ordine = {
  /** in ordine, avanti (salto), o indietro (ripasso) */
  esito: "in ordine" | "saltata" | "indietro";
  /** cosa ci si aspettava */
  attesa: string | null;
  /** le tappe scavalcate, quando si è saltato */
  saltate: string[];
  cosa: string;
};

/**
 * Se una call fatta rispetta l'ordine del percorso.
 *
 * Saltare non è un errore da bloccare — a volte è la scelta giusta, e il
 * manuale la prevede: la (4) corre in parallelo all'attesa dei campioni.
 * Ma va **detto**, perché il caso normale in cui succede è un altro: si è
 * saltato un pezzo e ci si accorgerà alla gate call, cioè dopo che il
 * cliente ha già ordinato i campioni.
 */
export function ordineCall(percorso: Tappa[], fatte: CallFatta[], tappaFatta: string): Ordine {
  const attesa = prossimaTappa(percorso, fatte).tappa;
  if (!attesa) return { esito: "in ordine", attesa: null, saltate: [], cosa: "il percorso era già completo" };
  if (attesa.codice === tappaFatta) {
    return { esito: "in ordine", attesa: attesa.codice, saltate: [], cosa: "è la tappa che toccava" };
  }
  const iAttesa = percorso.findIndex((t) => t.codice === attesa.codice);
  const iFatta = percorso.findIndex((t) => t.codice === tappaFatta);
  if (iFatta < 0) {
    return { esito: "in ordine", attesa: attesa.codice, saltate: [], cosa: "questa tappa non è nel percorso" };
  }
  if (iFatta < iAttesa) {
    return { esito: "indietro", attesa: attesa.codice, saltate: [],
             cosa: `si è tornati sulla (${tappaFatta}), che era già stata superata` };
  }
  const saltate = percorso.slice(iAttesa, iFatta).map((t) => t.codice);
  return {
    esito: "saltata", attesa: attesa.codice, saltate,
    cosa: saltate.length === 1
      ? `saltata la (${saltate[0]}): se è voluto va scritto, se no si scopre alla gate`
      : `saltate ${saltate.length} tappe (${saltate.join(", ")}): si scopre alla gate, cioè dopo i campioni`,
  };
}

/** Da quanti giorni è dentro. `null` quando non si sa quando ha cominciato. */
export function giorniNelPercorso(iniziato: string | null | undefined, oggi = new Date()): number | null {
  if (!iniziato) return null;
  const da = new Date(iniziato + (iniziato.length === 10 ? "T00:00:00Z" : ""));
  if (Number.isNaN(da.getTime())) return null;
  return Math.max(0, Math.floor((oggi.getTime() - da.getTime()) / 86_400_000));
}
