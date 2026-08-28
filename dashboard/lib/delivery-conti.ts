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
  // La final review non è una formalità: il contratto dice che il percorso è
  // chiuso quando c'è l'ultima sessione PIÙ la final review compilata, e da
  // lì matura la tranche 2. Senza questa tappa, «percorso completo» e
  // «tranche 2 maturata» dicevano due cose diverse.
  { codice: "11", nome: "Final review", fase: "C", settimana_da: null, settimana_a: null, tipo: "call", maturita: "da scrivere", durata_min: 60,
    criteri: "Chiude il percorso: senza la final review compilata la tranche 2 non matura." },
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
  /** le call FATTE in ordine di data: servono a trovare i buchi */
  fatte?: { tappa: string | null; quando: string }[];
};

/** Un buco nel percorso di uno studente. */
export type Buco =
  | { tipo: "tappa"; saltate: string[]; fra: [string, string] }
  | { tipo: "tempo"; giorni: number; fra: [string, string]; solito: number };

/**
 * I buchi fra una call e l'altra.
 *
 * Due specie diverse, e vanno tenute separate perché si correggono in modi
 * opposti:
 *
 * - **buco di TAPPA**: fra la (1) e la (3) manca la (2). O è stata fatta e
 *   non è stata registrata — e allora il conto delle consulenze e il
 *   compenso sono sbagliati — oppure è stata saltata davvero, e succede: a
 *   volte è la scelta giusta. Ma il caso normale in cui capita è l'altro, e
 *   si scopre alla gate call, cioè dopo che il cliente ha già ordinato i
 *   campioni;
 * - **buco di TEMPO**: fra due call sono passati molti più giorni del solito
 *   di QUEL cliente. Il ritmo non è uguale per tutti — chi fa una call ogni
 *   due settimane non è fermo — quindi il metro è la sua mediana, non una
 *   costante scritta qui dentro.
 *
 * Funzione pura, e non è una preferenza di stile: qui si dice a una persona
 * che ha saltato qualcosa, e una risposta che cambia a ogni chiamata su
 * «hai saltato la (2)?» non serve a nessuno.
 */
export function buchi(
  percorso: Tappa[],
  fatte: { tappa: string | null; quando: string }[],
  opts: { fattoreTempo?: number; minimoGiorni?: number } = {},
): Buco[] {
  const fattore = opts.fattoreTempo ?? 2;
  const minimo = opts.minimoGiorni ?? 14;
  const out: Buco[] = [];

  const ordinate = [...fatte].sort((a, b) => a.quando.localeCompare(b.quando));
  const indice = new Map(percorso.map((t, i) => [t.codice, i]));

  // ── I buchi di tappa ──────────────────────────────────────────────────
  //
  // Si guardano solo le call con una tappa riconosciuta: una call senza
  // tappa non è un salto, è una call che nessuno ha classificato.
  const conTappa = ordinate.filter((c) => c.tappa && indice.has(c.tappa));
  for (let i = 1; i < conTappa.length; i += 1) {
    const prima = indice.get(conTappa[i - 1].tappa!)!;
    const dopo = indice.get(conTappa[i].tappa!)!;
    // Un loop si ripete e va indietro di suo: non è un salto.
    if (dopo <= prima + 1) continue;
    // Anche un loop saltato è un salto: la (2) è una tappa vera, e chi passa
    // dalla (1) alla (3) non l'ha fatta. Il caso «è dentro il loop» è già
    // escluso sopra, perché lì le due tappe sono adiacenti.
    const saltate = percorso.slice(prima + 1, dopo).map((t) => t.codice);
    if (saltate.length) {
      out.push({ tipo: "tappa", saltate, fra: [conTappa[i - 1].tappa!, conTappa[i].tappa!] });
    }
  }

  // ── I buchi di tempo ──────────────────────────────────────────────────
  //
  // Serve un ritmo per sapere cosa è anomalo, e un ritmo si vede da almeno
  // tre call: con due, l'unico intervallo che c'è È la mediana, e qualunque
  // cosa succeda dopo sembrerebbe normale o mostruosa a caso.
  if (ordinate.length >= 3) {
    const giorni: number[] = [];
    for (let i = 1; i < ordinate.length; i += 1) {
      giorni.push(Math.round(
        (new Date(ordinate[i].quando).getTime() - new Date(ordinate[i - 1].quando).getTime()) / 86_400_000,
      ));
    }
    const ordinati = [...giorni].sort((a, b) => a - b);
    const mediana = ordinati[Math.floor(ordinati.length / 2)];
    giorni.forEach((g, i) => {
      if (g >= minimo && g >= mediana * fattore) {
        out.push({
          tipo: "tempo", giorni: g, solito: mediana,
          fra: [ordinate[i].quando.slice(0, 10), ordinate[i + 1].quando.slice(0, 10)],
        });
      }
    });
  }

  return out;
}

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
export function allarmi(studenti: StatoStudente[], oggi = new Date(), percorso: Tappa[] = PERCORSO): Allarme[] {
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
    // I buchi: fra una call e l'altra manca una tappa, o è passato molto più
    // tempo del solito di questo cliente. Si dichiara, non si corregge da
    // solo — a volte saltare è la scelta giusta, e a volte la call è stata
    // fatta e non registrata: sono due rimedi opposti.
    if (s.fatte && s.fatte.length) {
      for (const b of buchi(percorso, s.fatte)) {
        out.push(b.tipo === "tappa"
          ? {
              studente_id: s.studente_id, nome: s.nome, gravita: "giallo",
              cosa: b.saltate.length === 1
                ? `manca la (${b.saltate[0]}) fra la (${b.fra[0]}) e la (${b.fra[1]})`
                : `mancano ${b.saltate.map((x) => `(${x})`).join(" ")} fra la (${b.fra[0]}) e la (${b.fra[1]})`,
              fare: "o è stata fatta e non registrata — e allora il conto delle call è sbagliato — o è stata saltata: va deciso quale",
            }
          : {
              studente_id: s.studente_id, nome: s.nome, gravita: "giallo",
              cosa: `${b.giorni} giorni fra due call, di solito ${b.solito}`,
              fare: "guardare cosa è successo in mezzo: un buco così di solito è un blocco che nessuno ha detto",
            });
      }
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
export function prossimaTappa(percorso: Tappa[], fatte: CallFatta[], da?: string | null): Prossima {
  // `da` è la tappa da cui questo studente COMINCIA, e non è un dettaglio
  // anagrafico: chi entra a percorso iniziato — perché l'onboarding l'ha già
  // fatto, o perché arriva da un pacchetto precedente — non ha call
  // registrate, e senza questo taglio il sistema gli propone la (0). Il
  // coach la rifarebbe, e se ne accorgerebbero tutti e due in call.
  //
  // Si taglia il percorso, non si finge che le tappe prima siano state
  // fatte: quelle call non esistono, e inventarle sporcherebbe il conto
  // delle consulenze e il compenso.
  const inizio = da ? percorso.findIndex((t) => t.codice === da) : 0;
  if (inizio > 0) percorso = percorso.slice(inizio);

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

// ── Il compenso del coach ─────────────────────────────────────────────────
//
// Le regole vengono dal contratto, non da una supposizione. Stanno qui —
// pure, con le prove — perché sono le uniche del sistema che decidono quanto
// si deve a una persona: una risposta che cambia a ogni chiamata, lì, non è
// un bug, è un debito.
//
// Il maturato VERO lo calcola `v_del_compenso_mese`, che tocca cinque
// tabelle. Queste funzioni lavorano sui numeri già contati e servono a due
// cose che il SQL non fa: dire «quanto cambierebbe se…» senza toccare il
// conto, e tenere una definizione sola di regole che altrimenti vivrebbero
// solo dentro una query.

export type Livello = 1 | 2;

export type Tariffe = {
  livello: Livello;
  /** € per ora erogata */
  tariffa_oraria: number;
  upsell_pct: number;
  dfy_pct: number;
  garanzia_pct: number;
  bonus_recensione: number;
  bonus_recensione_video: number;
  soglia_call: number;
  soglia_punteggio: number;
};

/** Le tariffe del contratto SDM, come punto di partenza di un coach nuovo. */
export const TARIFFE_SDM: Record<Livello, Pick<Tariffe, "livello" | "tariffa_oraria">> = {
  1: { livello: 1, tariffa_oraria: 20 },
  2: { livello: 2, tariffa_oraria: 30 },
};

// ── Il punteggio di una call ──────────────────────────────────────────────

export type Punteggio = {
  atteggiamento: number | null;
  competenza: number | null;
  procedura: number | null;
  criticita: boolean;
};

export const MASSIMI = { atteggiamento: 3, competenza: 3, procedura: 4 } as const;

/**
 * Il totale su dieci, e se la call è «di livello alto».
 *
 * Alto significa due cose insieme, non una: punteggio sopra la soglia **e**
 * nessuna criticità segnalata dal cliente o dal team. Un 9/10 con una
 * criticità non è una call alta — il contratto le mette sullo stesso piano, e
 * separarle darebbe il livello a chi ha fatto arrabbiare un cliente.
 *
 * Una call non ancora valutata torna `null`, non zero: zero è un giudizio,
 * `null` è l'assenza di un giudizio.
 */
export function punteggioCall(p: Punteggio, soglia = 8): { totale: number | null; alta: boolean } {
  if (p.atteggiamento == null && p.competenza == null && p.procedura == null) {
    return { totale: null, alta: false };
  }
  const dentro = (v: number | null, max: number) => Math.max(0, Math.min(max, Math.round(v ?? 0)));
  const totale = dentro(p.atteggiamento, MASSIMI.atteggiamento)
    + dentro(p.competenza, MASSIMI.competenza)
    + dentro(p.procedura, MASSIMI.procedura);
  return { totale, alta: !p.criticita && totale >= soglia };
}

export type Avanzamento2 = {
  alte: number;
  mancanti: number;
  raggiunto: boolean;
  /** il primo del mese successivo all'ultima call che chiude il conto */
  dal: string | null;
};

/**
 * A che punto è un coach verso il Livello 2.
 *
 * Contano solo le call condotte **in autonomia**: una call in affiancamento
 * è formazione, e il contratto lo dice. La decorrenza è il primo giorno del
 * mese SUCCESSIVO a quella che chiude il conto, e non è retroattiva — chi
 * arriva a dieci il 3 del mese non si riscrive il mese appena passato.
 */
export function versoLivello2(
  call: { autonomia: string; stato: string; quando: string; punteggio: Punteggio }[],
  soglia = 10, sogliaPunti = 8,
): Avanzamento2 {
  const alte = call
    .filter((c) => c.stato === "fatta" && c.autonomia === "autonoma")
    .filter((c) => punteggioCall(c.punteggio, sogliaPunti).alta)
    .sort((a, b) => a.quando.localeCompare(b.quando));

  if (alte.length < soglia) {
    return { alte: alte.length, mancanti: soglia - alte.length, raggiunto: false, dal: null };
  }
  const decisiva = new Date(alte[soglia - 1].quando);
  const dal = new Date(Date.UTC(decisiva.getUTCFullYear(), decisiva.getUTCMonth() + 1, 1));
  return { alte: alte.length, mancanti: 0, raggiunto: true, dal: dal.toISOString().slice(0, 10) };
}

// ── Le due tranche della fee ──────────────────────────────────────────────

export type Assegnazione = {
  /** la fee del Pack, intera. `null` quando il Pack non ne prevede una */
  fee: number | null;
  stato: "in corso" | "chiuso" | "interrotto" | "stornato";
  sessioni_erogate: number;
  sessioni_previste: number | null;
  handover_ok: boolean;
  garanzia_estesa: boolean;
};

export type Tranche = { importo: number; perche: string };

/** Tranche 1: metà della fee, il giorno dell'assegnazione. */
export function tranche1(a: Assegnazione, livello: Livello): Tranche {
  if (livello < 2) return { importo: 0, perche: "la fee per Pack parte dal Livello 2" };
  if (!a.fee) return { importo: 0, perche: "questo Pack non prevede una fee" };
  if (a.stato === "stornato") return { importo: 0, perche: "percorso stornato: niente è dovuto" };
  return { importo: a.fee * 0.5, perche: "metà della fee, matura all'assegnazione" };
}

/**
 * Tranche 2: metà della fee alla chiusura, con tre eccezioni che contano.
 *
 * 1. **senza handover non è dovuta.** Il contratto è esplicito, ed è la sola
 *    leva che rende ordinato il passaggio di consegne;
 * 2. **percorso interrotto: proporzionale** alle sessioni erogate su quelle
 *    previste. La tranche 1 resta acquisita, questa si riduce;
 * 3. **storno o rimborso: zero**, e quello già corrisposto si compensa sui
 *    mesi successivi.
 *
 * La garanzia estesa si somma qui, una volta sola: il cliente continua a
 * essere seguito, e quel lavoro è nuovo.
 */
export function tranche2(a: Assegnazione, livello: Livello, garanziaPct = 50): Tranche {
  if (livello < 2) return { importo: 0, perche: "la fee per Pack parte dal Livello 2" };
  if (!a.fee) return { importo: 0, perche: "questo Pack non prevede una fee" };
  if (a.stato === "stornato") return { importo: 0, perche: "percorso stornato: niente è dovuto" };
  if (!a.handover_ok) return { importo: 0, perche: "handover non eseguito: la tranche 2 non è dovuta" };

  const extra = a.garanzia_estesa ? a.fee * (garanziaPct / 100) : 0;

  if (a.stato === "interrotto") {
    if (!a.sessioni_previste) {
      // Senza il denominatore non si inventa una proporzione: si dichiara.
      return { importo: extra, perche: "interrotto, ma il Pack non dichiara quante sessioni prevede: la quota va decisa a mano" };
    }
    const quota = Math.min(1, a.sessioni_erogate / a.sessioni_previste);
    return {
      importo: a.fee * 0.5 * quota + extra,
      perche: `interrotto: ${a.sessioni_erogate} sessioni su ${a.sessioni_previste}, tranche 2 proporzionale`,
    };
  }
  if (a.stato !== "chiuso") return { importo: 0, perche: "il percorso non è ancora chiuso" };
  return {
    importo: a.fee * 0.5 + extra,
    perche: a.garanzia_estesa ? "chiuso, più la garanzia estesa" : "chiuso: ultima sessione e final review",
  };
}

// ── Le ore ────────────────────────────────────────────────────────────────

export type OraSuCliente = { minuti: number; clienteConFee: boolean };

/**
 * Quali ore si pagano a ora.
 *
 * **La fee del Pack non è cumulabile con il compenso orario per le medesime
 * ore.** È la regola più facile da sbagliare di tutto il contratto, e
 * sbagliarla significa pagare due volte lo stesso lavoro.
 *
 * Le ore dentro la fee non spariscono: si contano a parte. Sapere quante sono
 * è l'unico modo di scoprire se una fee è tarata bene o se un Pack sta
 * costando più di quello che rende.
 */
export function ore(righe: OraSuCliente[], tariffaOraria: number, livello: Livello = 2) {
  // Al Livello 1 la fee per Pack NON ESISTE: il contratto la prevede solo
  // dal Livello 2. Quindi non c'è niente con cui non cumulare, e tutte le
  // ore si pagano a ora. Senza questa riga un coach in affiancamento
  // risultava pagato zero — trovato seminando dati veri, non ragionando.
  const dentro = (r: OraSuCliente) => livello >= 2 && r.clienteConFee;
  const min = (f: boolean) => righe.filter((r) => dentro(r) === f).reduce((s, r) => s + Math.max(0, r.minuti), 0);
  const aOra = min(false) / 60;
  const dentroFee = min(true) / 60;
  return {
    ore_a_ora: Math.round(aOra * 100) / 100,
    ore_dentro_fee: Math.round(dentroFee * 100) / 100,
    importo: Math.round(aOra * tariffaOraria * 100) / 100,
  };
}

// ── I bonus ───────────────────────────────────────────────────────────────

/**
 * L'upsell: percentuale sul **prezzo pieno** del Pack nuovo, non sul
 * differenziale rispetto al precedente. E sul **netto incassato**: se il
 * cliente paga a rate con commissioni a carico della società, il bonus si
 * calcola su quello che è entrato davvero.
 */
export function bonusUpsell(prezzoPieno: number, pct: number, commissioni = 0): number {
  const netto = Math.max(0, prezzoPieno - Math.max(0, commissioni));
  return Math.round(netto * (pct / 100) * 100) / 100;
}

/** Il DFY: percentuale sul ticket netto, e matura all'incasso, non alla consegna. */
export function bonusDfy(ticketNetto: number, pct: number): number {
  return Math.round(Math.max(0, ticketNetto) * (pct / 100) * 100) / 100;
}

/**
 * La recensione: i due importi **non si sommano**.
 *
 * Scritta più video è un importo unico che sostituisce quello della scritta.
 * Sommarli sarebbe il modo più naturale di sbagliare, ed è scritto nel
 * contratto proprio perché è la lettura sbagliata che viene in mente.
 */
export function bonusRecensione(conVideo: boolean, t: Pick<Tariffe, "bonus_recensione" | "bonus_recensione_video">): number {
  return conVideo ? t.bonus_recensione_video : t.bonus_recensione;
}

/** Il giorno in cui si liquida il maturato di un mese: il 5 del successivo. */
export function liquidazione(mese: string): string {
  const d = new Date(mese.length === 7 ? `${mese}-01T00:00:00Z` : mese);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 5)).toISOString().slice(0, 10);
}

// ── Il passaggio di consegne ──────────────────────────────────────────────
//
// La domanda a cui questo risponde è una sola, e non è «come sta andando»:
// è «domani questo cliente lo segue un altro coach — cosa deve sapere per
// non ricominciare da capo?».
//
// Perciò non è un riassunto di quello che è successo: è l'elenco di quello
// che un estraneo non può ricostruire da solo. Le call si leggono dalla
// lista; il debito aperto, la call mai fissata e la trascrizione mancante no.
//
// Funzione **pura**: si può provare, e soprattutto produce lo stesso testo
// due volte di fila. Un passaggio di consegne che cambia a ogni apertura è
// un passaggio di consegne di cui non ci si fida.

export type DatiFascicolo = {
  nome: string;
  stato: string;
  pacchetto: string;
  percorso: string | null;
  coach: string | null;
  iniziato_il: string | null;
  giorni: number | null;
  call_fatte: number;
  call_rimaste: number | null;
  prossima: { codice: string; nome: string } | null;
  prossima_call: string | null;
  ultima_call: string | null;
  /** le call fatte, dalla più vecchia */
  call: { quando: string; tappa: string | null; nome: string | null; trascrizione: boolean }[];
  /** le cose da fare ancora aperte su questo cliente */
  aperte: { titolo: string; scadenza: string | null; fonte: string }[];
  materiali: { cosa: string; url: string }[];
  note: string | null;
  buchi: Buco[];
};

const giornoIt = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "—";

/**
 * Il testo da incollare a chi prende in mano questo cliente.
 *
 * Ogni riga che manca si DICHIARA invece di sparire: «nessuna call fissata»
 * è l'informazione più importante del documento, e un elenco che salta le
 * righe vuote la nasconde proprio quando serve.
 */
export function riassunto(d: DatiFascicolo): string {
  const r: string[] = [];
  r.push(`PASSAGGIO DI CONSEGNE — ${d.nome}`);
  r.push("");
  r.push(`Pacchetto: ${d.pacchetto}${d.percorso ? ` · percorso ${d.percorso}` : ""}`);
  r.push(`Segue: ${d.coach ?? "nessun coach assegnato"}`);
  r.push(`Nel percorso da: ${giornoIt(d.iniziato_il)}${d.giorni != null ? ` (${d.giorni} giorni)` : ""}`);
  r.push(`Stato: ${d.stato}`);
  r.push("");

  r.push("DOVE STA");
  r.push(d.prossima
    ? `Tocca la (${d.prossima.codice}) ${d.prossima.nome}.`
    : d.call_fatte > 0 ? "Percorso completo." : "Non è ancora partito.");
  r.push(`Call fatte: ${d.call_fatte}. Rimaste: ${d.call_rimaste === null ? "illimitate" : d.call_rimaste}.`);
  r.push(d.prossima_call
    ? `Prossima call in calendario: ${giornoIt(d.prossima_call)}.`
    : "NESSUNA CALL IN CALENDARIO — è la prima cosa da fare.");
  r.push("");

  if (d.call.length) {
    r.push("LE CALL FATTE");
    for (const c of d.call) {
      const tappa = c.tappa ? `(${c.tappa})${c.nome ? ` ${c.nome}` : ""}` : "senza tappa";
      r.push(`· ${giornoIt(c.quando)} — ${tappa}${c.trascrizione ? "" : " — trascrizione mancante"}`);
    }
    r.push("");
  }

  if (d.buchi.length) {
    r.push("COSA NON TORNA");
    for (const b of d.buchi) {
      r.push(b.tipo === "tappa"
        ? `· fra la (${b.fra[0]}) e la (${b.fra[1]}) mancano ${b.saltate.map((x) => `(${x})`).join(" ")}`
        : `· ${b.giorni} giorni fra due call, di solito ${b.solito}`);
    }
    r.push("");
  }

  if (d.aperte.length) {
    r.push("COSA GLI È STATO PROMESSO E NON È ANCORA ARRIVATO");
    for (const a of d.aperte) {
      r.push(`· ${a.titolo}${a.scadenza ? ` — entro ${giornoIt(a.scadenza)}` : ""}${a.fonte === "promessa" ? " (detto in call)" : ""}`);
    }
    r.push("");
  }

  r.push("MATERIALI");
  if (d.materiali.length) for (const m of d.materiali) r.push(`· ${m.cosa}: ${m.url}`);
  else r.push("· nessun link salvato — vanno chiesti a lui");
  r.push("");

  if (d.note?.trim()) {
    r.push("NOTE");
    r.push(d.note.trim());
  }

  return r.join("\n").trim();
}
