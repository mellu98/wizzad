// L'Ad Library API di Meta: cosa si può chiedere, e cosa torna davvero.
//
// ── Cos'è, prima di cosa fa ───────────────────────────────────────────────
//
// Non è uno strumento di marketing intelligence: è uno **strumento di
// conformità**, costruito da Meta per soddisfare l'Honest Ads Act americano e
// l'articolo 39 del DSA europeo. Questo spiega tutto quello che segue — cosa
// c'è dentro, cosa non ci sarà mai, e perché l'accesso costa un documento
// d'identità.
//
// È anche la ragione per cui questo file esiste e lo scraping resta rifiutato:
// **questa è la strada lecita**, ed è pubblicata da Meta stessa.
//
// ── La regola che decide se serve o no ────────────────────────────────────
//
// `ad_type=ALL` — cioè le ads COMMERCIALI, quelle che interessano qui —
// restituisce risultati **solo** quando i paesi richiesti sono stati membri
// dell'Unione Europea o il Regno Unito. Fuori da lì l'API serve soltanto ads
// politiche e di argomento sociale.
//
// Per un DTC italiano questo è esattamente il caso buono: l'Italia è nell'UE.
// Per un cliente che vende negli Stati Uniti, la stessa chiamata torna vuota —
// e una risposta vuota, senza questa spiegazione, si legge come «il
// concorrente non fa ads», che è la bugia peggiore che questo strumento possa
// dire.
//
// ── Cosa cambia per il Brandtracker ───────────────────────────────────────
//
// Il Brandtracker misura **da quanto tempo un'ad gira**, e oggi lo fa
// guardandola più volte: «una fotografia sola non è una durata». Con l'API
// quella durata arriva da Meta, esatta, **dal primo giorno** — e il difetto
// dichiarato del tracker (quello che non guardi smette di crescere) sparisce
// per le ads che l'API copre.
//
// Quello che l'API NON dà è l'immagine: torna `ad_snapshot_url`, una pagina da
// aprire, non il file. Quindi la lettura visiva resta sulla schermata che si
// incolla. Le due fonti non si sostituiscono, si completano — e ogni riga
// dichiara da quale delle due viene.
//
// Tutto puro: nessuna rete. Prove in `scripts/prova-adlibrary.ts`.

// ─────────────────────────────────────────────────────────────
// Dove l'API risponde davvero
// ─────────────────────────────────────────────────────────────

/**
 * Gli stati membri dell'Unione Europea, più il Regno Unito.
 *
 * È l'elenco che decide se una richiesta di ads commerciali avrà una risposta.
 * Sta scritto per esteso e non dedotto da una libreria di locale: un elenco
 * che cambia da solo quando qualcuno aggiorna un pacchetto è un elenco che un
 * giorno smette di contenere l'Italia senza che nessuno l'abbia deciso.
 */
export const PAESI_COMMERCIALI = [
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR",
  "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO",
  "SE", "SI", "SK", "GB",
];

export type TipoAd = "ALL" | "POLITICAL_AND_ISSUE_ADS" | "HOUSING_ADS" | "EMPLOYMENT_ADS" | "FINANCIAL_PRODUCTS_AND_SERVICES_ADS";

/** Un paese per cui ha senso chiedere ads commerciali? */
export const paeseCommerciale = (iso: string): boolean =>
  PAESI_COMMERCIALI.includes(iso.trim().toUpperCase());

export type EsitoPaesi = {
  /** i paesi che risponderanno */
  utili: string[];
  /** quelli che torneranno vuoti, e per cui va detto perché */
  muti: string[];
  /** si può chiedere qualcosa? */
  vale: boolean;
};

/**
 * Quali dei paesi chiesti risponderanno, e quali no.
 *
 * Si dichiarano i muti invece di toglierli in silenzio: un elenco filtrato
 * senza spiegazione produce esattamente la lettura sbagliata — «in America non
 * fanno ads» invece di «in America questa API non le mostra».
 */
export function paesiUtili(paesi: string[]): EsitoPaesi {
  const puliti = [...new Set(paesi.map((p) => p.trim().toUpperCase()).filter(Boolean))];
  const utili = puliti.filter(paeseCommerciale);
  return { utili, muti: puliti.filter((p) => !paeseCommerciale(p)), vale: utili.length > 0 };
}

// ─────────────────────────────────────────────────────────────
// La query
// ─────────────────────────────────────────────────────────────

/**
 * I campi che chiediamo, e nient'altro.
 *
 * Di default l'endpoint restituisce un record minimo (id, snapshot, date,
 * page_id): tutto il resto va chiesto per nome. Chiedere tutto costerebbe
 * banda e non aggiungerebbe niente — `spend` e `impressions` esistono solo per
 * le ads politiche, e chiederli su un'ad commerciale non le fa comparire.
 */
export const CAMPI = [
  "id",
  "page_id",
  "page_name",
  "ad_creative_bodies",
  "ad_creative_link_titles",
  "ad_creative_link_descriptions",
  "ad_creative_link_captions",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_snapshot_url",
  "publisher_platforms",
  "languages",
  "eu_total_reach",
  "target_ages",
  "target_gender",
  "target_locations",
  "beneficiary_payers",
] as const;

/** Quanti risultati per pagina. Ogni pagina è una chiamata contro il tetto. */
export const PER_PAGINA = 50;

/** Al massimo dieci pagine per chiamata: è il limite dell'endpoint. */
export const PAGINE_PER_CHIAMATA = 10;

export type Richiesta = {
  /** le pagine Meta da seguire (page id), al massimo dieci */
  pagine?: string[];
  /** oppure una ricerca testuale */
  termini?: string;
  paesi: string[];
  tipo?: TipoAd;
  /** solo le ads ancora attive, o anche quelle spente */
  soloAttive?: boolean;
  limite?: number;
};

export type QueryPronta =
  | { ok: true; params: Record<string, string>; avvisi: string[] }
  | { ok: false; error: string };

/**
 * I parametri della chiamata, o il motivo per cui non si parte.
 *
 * Costruire la query è deterministico, quindi si prova senza rete — ed è
 * proprio dove stanno gli errori che costano: un `ad_type` sbagliato non
 * fallisce, torna una lista vuota.
 */
export function costruisciQuery(r: Richiesta): QueryPronta {
  const tipo: TipoAd = r.tipo ?? "ALL";
  const pagine = (r.pagine ?? []).map((p) => p.trim()).filter(Boolean);
  const termini = (r.termini ?? "").trim();

  if (pagine.length === 0 && termini === "") {
    return { ok: false, error: "Serve almeno una pagina Meta da seguire o un termine di ricerca." };
  }
  if (pagine.length > PAGINE_PER_CHIAMATA) {
    return { ok: false, error: `Massimo ${PAGINE_PER_CHIAMATA} pagine per chiamata: ne hai passate ${pagine.length}.` };
  }

  const p = paesiUtili(r.paesi);
  const avvisi: string[] = [];

  if (tipo === "ALL") {
    if (!p.vale) {
      return {
        ok: false,
        error:
          "Le ads commerciali esistono in questa API solo per l'Unione Europea e il Regno Unito. "
          + `I paesi chiesti (${p.muti.join(", ") || "nessuno"}) non ne restituiranno nessuna: `
          + "non significa che non facciano pubblicità, significa che qui non si vede.",
      };
    }
    if (p.muti.length > 0) {
      avvisi.push(
        `${p.muti.join(", ")}: fuori dall'UE l'API non serve ads commerciali, quindi questi paesi `
        + "non porteranno risultati. Sono stati tolti dalla richiesta.",
      );
    }
    avvisi.push(
      "Le ads commerciali non hanno spesa né impression: quelli sono campi delle ads politiche. "
      + "Quello che c'è è `eu_total_reach`, un totale cumulativo senza andamento nel tempo.",
    );
  }

  const params: Record<string, string> = {
    ad_type: tipo,
    ad_reached_countries: JSON.stringify(p.utili.length ? p.utili : p.muti),
    ad_active_status: r.soloAttive ? "ACTIVE" : "ALL",
    fields: CAMPI.join(","),
    limit: String(Math.min(Math.max(1, r.limite ?? PER_PAGINA), PER_PAGINA)),
  };
  if (pagine.length) params.search_page_ids = JSON.stringify(pagine);
  else params.search_terms = termini;

  return { ok: true, params, avvisi };
}

// ─────────────────────────────────────────────────────────────
// Il tetto di chiamate
// ─────────────────────────────────────────────────────────────

/**
 * Le chiamate all'ora che l'app ha a disposizione.
 *
 * È il numero che rende questa integrazione una cosa di **piattaforma** e non
 * di brand: il tetto è dell'app, non del cliente, quindi un tenant che segue
 * quaranta pagine può lasciare a secco tutti gli altri. Vale la stessa regola
 * della coda delle generazioni — turno a rotazione fra i brand, non ordine di
 * arrivo.
 *
 * Il valore è quello dichiarato per un'app di sviluppo. Sta qui come default e
 * si cambia nella configurazione del connettore: un numero del fornitore che
 * finisce hardcodato è un numero che un giorno non corrisponde più.
 */
export const CHIAMATE_ORA = 200;

/** Un margine: si consuma fino al 80% del tetto, il resto resta per le prove. */
export const QUOTA_USABILE = 0.8;

export type StatoTetto = {
  /** chiamate già fatte nell'ora in corso */
  fatte: number;
  /** quante ne restano davvero utilizzabili */
  restano: number;
  /** quante pagine di risultati si possono ancora scaricare */
  paginePossibili: number;
  esaurito: boolean;
};

export function statoTetto(fatte: number, tetto = CHIAMATE_ORA): StatoTetto {
  const usabili = Math.floor(tetto * QUOTA_USABILE);
  const restano = Math.max(0, usabili - Math.max(0, fatte));
  return { fatte: Math.max(0, fatte), restano, paginePossibili: restano, esaurito: restano <= 0 };
}

/**
 * Il turno: quale brand tocca adesso.
 *
 * A rotazione su chi ha lavoro in attesa, non in ordine di arrivo. Un cliente
 * che accoda quaranta pagine non deve mettere in fila chi ne ha accodata una —
 * ed è lo stesso principio già scritto per la coda delle generazioni.
 */
export function turno(brands: string[], ultimo: string | null): string | null {
  const lista = [...new Set(brands.filter(Boolean))];
  if (lista.length === 0) return null;
  if (ultimo == null) return lista[0];
  const i = lista.indexOf(ultimo);
  return i < 0 ? lista[0] : lista[(i + 1) % lista.length];
}

// ─────────────────────────────────────────────────────────────
// Cosa torna, e come si legge
// ─────────────────────────────────────────────────────────────

/** Una riga come la restituisce l'API, con tutto opzionale: l'API omette. */
export type RigaApi = {
  id?: string;
  page_id?: string;
  page_name?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_descriptions?: string[];
  ad_creative_link_captions?: string[];
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  ad_snapshot_url?: string;
  publisher_platforms?: string[];
  languages?: string[];
  eu_total_reach?: number;
  target_ages?: string[];
  target_gender?: string;
  target_locations?: { name?: string; excluded?: boolean }[];
  beneficiary_payers?: { beneficiary?: string; payer?: string }[];
};

export type AdMappata = {
  ad_archive_id: string;
  page_id: string | null;
  page_name: string | null;
  snapshot_url: string | null;
  /** il testo principale, righe unite */
  corpo: string | null;
  titoli: string[];
  descrizioni: string[];
  piattaforme: string[];
  lingue: string[];
  /** la data che Meta dichiara, non quando l'abbiamo vista noi */
  inizio_reale: string | null;
  fine_reale: string | null;
  attiva: boolean;
  reach_eu: number | null;
  target: { eta: string[]; genere: string | null; luoghi: string[] } | null;
  pagante: string | null;
};

const primo = (v: string[] | undefined): string | null => {
  const x = (v ?? []).map((s) => (s ?? "").trim()).filter(Boolean);
  return x.length ? x.join("\n\n") : null;
};

const soloData = (v: string | undefined): string | null => {
  const t = (v ?? "").trim();
  if (t === "") return null;
  // L'API restituisce ISO con fuso: qui interessa il giorno, e un fuso
  // trascinato dentro una colonna `date` produce spostamenti di un giorno.
  return t.slice(0, 10);
};

/**
 * Da riga dell'API a riga nostra.
 *
 * `attiva` si deduce dall'assenza della data di fine, che è come Meta la
 * dichiara: un'ad senza `ad_delivery_stop_time` sta ancora girando. Non si
 * inventa nient'altro — i campi che l'API non manda restano null, e la
 * differenza fra «zero» e «non lo so» resta leggibile.
 */
export function mappaAd(r: RigaApi): AdMappata | null {
  const id = (r.id ?? "").trim();
  if (id === "") return null;
  const fine = soloData(r.ad_delivery_stop_time);
  const luoghi = (r.target_locations ?? [])
    .filter((l) => !l.excluded)
    .map((l) => (l.name ?? "").trim())
    .filter(Boolean);

  return {
    ad_archive_id: id,
    page_id: (r.page_id ?? "").trim() || null,
    page_name: (r.page_name ?? "").trim() || null,
    snapshot_url: (r.ad_snapshot_url ?? "").trim() || null,
    corpo: primo(r.ad_creative_bodies),
    titoli: (r.ad_creative_link_titles ?? []).filter(Boolean),
    descrizioni: (r.ad_creative_link_descriptions ?? []).filter(Boolean),
    piattaforme: (r.publisher_platforms ?? []).filter(Boolean),
    lingue: (r.languages ?? []).filter(Boolean),
    inizio_reale: soloData(r.ad_delivery_start_time),
    fine_reale: fine,
    attiva: fine == null,
    reach_eu: typeof r.eu_total_reach === "number" ? r.eu_total_reach : null,
    target: (r.target_ages?.length || r.target_gender || luoghi.length)
      ? { eta: r.target_ages ?? [], genere: (r.target_gender ?? "").trim() || null, luoghi }
      : null,
    pagante: (r.beneficiary_payers ?? []).map((b) => (b.payer ?? "").trim()).filter(Boolean)[0] ?? null,
  };
}

// ─────────────────────────────────────────────────────────────
// La longevità, adesso che è un fatto
// ─────────────────────────────────────────────────────────────

export type Fonte = "api" | "avvistamenti";

export type Durata = {
  giorni: number;
  fonte: Fonte;
  /** la durata è una prova, o solo quello che abbiamo visto? */
  certa: boolean;
  /** cosa dire accanto al numero */
  nota: string;
};

/**
 * Da quanto gira un'ad.
 *
 * Con le date dell'API il numero è **quello di Meta**: esatto dal primo
 * giorno, e non dipende da quante volte l'abbiamo guardata. Senza, si ricade
 * sugli avvistamenti — che restano una misura onesta ma parziale, ed è
 * esattamente il difetto che il tracker dichiara di avere.
 *
 * `fonte` viaggia col numero per la stessa ragione di `matched_by` in
 * Track'em: un dato debole non si presenta mai come una certezza.
 */
export function durata(a: {
  inizio_reale?: string | null;
  fine_reale?: string | null;
  prima_vista?: string | null;
  ultima_vista?: string | null;
  attiva?: boolean;
}, oggi: string): Durata {
  const giorniFra = (da: string, a2: string) =>
    Math.max(0, Math.round((Date.parse(`${a2}T00:00:00Z`) - Date.parse(`${da}T00:00:00Z`)) / 86400000));

  if (a.inizio_reale) {
    const fine = a.fine_reale ?? oggi;
    return {
      giorni: giorniFra(a.inizio_reale, fine),
      fonte: "api",
      certa: true,
      nota: a.fine_reale
        ? `Ha girato dal ${a.inizio_reale} al ${a.fine_reale}, dichiarato da Meta.`
        : `In aria dal ${a.inizio_reale}, dichiarato da Meta.`,
    };
  }
  if (a.prima_vista) {
    const fine = a.ultima_vista ?? a.prima_vista;
    return {
      giorni: giorniFra(a.prima_vista, fine),
      fonte: "avvistamenti",
      certa: false,
      nota:
        "Misurata sugli avvistamenti: è il tempo per cui l'abbiamo VISTA, non per cui è girata. "
        + "Il vero inizio può essere prima.",
    };
  }
  return { giorni: 0, fonte: "avvistamenti", certa: false, nota: "Mai vista due volte: non c'è ancora una durata." };
}

// ─────────────────────────────────────────────────────────────
// Gli errori del fornitore, tradotti
// ─────────────────────────────────────────────────────────────

/**
 * Cosa dire quando l'API rifiuta.
 *
 * I codici di Meta non si mostrano a un cliente, e «errore 613» non fa
 * ripartire nessuno. Ogni caso porta la leva: aspettare, verificare
 * l'identità, cambiare paese.
 */
export function traduciErrore(codice: number | null, messaggio: string): { testo: string; leva: string } {
  const m = (messaggio || "").toLowerCase();
  if (codice === 613 || m.includes("rate limit") || m.includes("too many calls")) {
    return {
      testo: "Il tetto di chiamate all'ora dell'app è esaurito.",
      leva: "Riprende da solo quando l'ora scala: le sincronizzazioni in coda ripartono senza rifare niente.",
    };
  }
  if (codice === 190 || m.includes("access token") || m.includes("session has expired")) {
    return {
      testo: "Il token dell'Ad Library non è più valido.",
      leva: "Va rigenerato dall'app Meta in Integrazioni → Ad Library.",
    };
  }
  if (m.includes("must be verified") || m.includes("identity") || m.includes("not authorized")) {
    return {
      testo: "L'app non ha ancora l'accesso all'Ad Library.",
      leva: "Serve la conferma d'identità con documento e la verifica del luogo: è il passo che richiede giorni, non minuti.",
    };
  }
  if (m.includes("unsupported get request") || codice === 100) {
    return {
      testo: "La richiesta non è valida per questa API.",
      leva: "Quasi sempre è un paese fuori dall'UE con ads commerciali: lì l'archivio non le espone.",
    };
  }
  return { testo: messaggio || "L'API non ha risposto.", leva: "Riprova; se insiste, guarda il registro delle sincronizzazioni." };
}

// ─────────────────────────────────────────────────────────────
// Il token: quanto vive, e quando dirlo
// ─────────────────────────────────────────────────────────────

/**
 * Il token che esce dal Graph API Explorer vive **una o due ore**. È la cosa
 * che rende un'integrazione così «rotta il giorno dopo»: oggi sincronizza,
 * domani no, e il messaggio che arriva è «token non valido» — che sembra un
 * errore di configurazione e invece è la scadenza normale.
 *
 * Quindi il token si scambia con uno **a lunga durata** (60 giorni) e la
 * scadenza si **dichiara**, sempre. Vale la stessa regola di `costi_fissi
 * _mancanti` e di `matched_by`: un limite scritto è governabile, un limite
 * taciuto diventa un guasto.
 */
export type StatoToken = {
  valido: boolean;
  /** Giorni che restano. `null` quando il token non dichiara scadenza. */
  giorni: number | null;
  /** Un token che scade entro una settimana va rifatto adesso, non «poi». */
  urgente: boolean;
  testo: string;
};

/** Sotto questa soglia si avvisa: rifarlo dopo è rifarlo in emergenza. */
export const GIORNI_AVVISO = 7;

/** Un token più corto di così non è un token: è la sessione dell'Explorer. */
export const ORE_BREVE = 6;

export function statoToken(scadeIl: string | null, adesso: string): StatoToken {
  if (!scadeIl) {
    // Meta restituisce `expires_at: 0` per i token che non scadono (system
    // user). Non è un buco: è la risposta migliore possibile.
    return { valido: true, giorni: null, urgente: false, testo: "Non scade." };
  }
  const ms = Date.parse(scadeIl) - Date.parse(adesso);
  if (Number.isNaN(ms)) {
    return { valido: true, giorni: null, urgente: false, testo: "Scadenza non leggibile." };
  }
  if (ms <= 0) {
    return { valido: false, giorni: 0, urgente: true, testo: "Il token è scaduto: va rigenerato." };
  }
  const ore = ms / 3_600_000;
  const giorni = Math.floor(ore / 24);
  if (ore < ORE_BREVE) {
    return {
      valido: true, giorni: 0, urgente: true,
      testo: `Scade fra meno di ${Math.max(1, Math.round(ore))} ore: è un token breve dell'Explorer, non uno a lunga durata.`,
    };
  }
  return {
    valido: true, giorni, urgente: giorni <= GIORNI_AVVISO,
    testo: giorni <= GIORNI_AVVISO
      ? `Scade fra ${giorni} giorni: rigeneralo adesso, non quando smette.`
      : `Valido ancora ${giorni} giorni.`,
  };
}
