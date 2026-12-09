// Il motore della tappa 1, da riga di comando, sul Supabase LOCALE: dall'ad di
// partenza all'ad in italiano, un passo alla volta.
//
//   bash scripts/motore/esegui.sh <comando> [opzioni]          prova finta, gratis
//   bash scripts/motore/esegui.sh <comando> --vero [opzioni]   motori veri
//
// Comandi, nell'ordine: prepara → scene → voci → immagini → confronta → personaggio → clip → allunga → monta → conto.
// La voce viene prima dei frame: la durata vera di ogni scena si misura
// sull'audio, e sia il frame sia la clip si pagano su quella.
// «confronta» fa dire la stessa battuta a più motori parlanti, in un'ad a parte.
// «personaggio» registra presso Gemini Omni volto e voce dell'avatar (gratis);
// «clip» fa parlare ogni battuta con quel personaggio, e rifarne una non tocca le altre.
// «monta» cuce le clip nell'ad (tagli, zoom, sottotitoli, volume) con ffmpeg sul Mac, gratis.
// Ricetta «Persona che parla» (brief «omni.ripresa», esempio in motore/formati/):
// «clip» fa la ripresa di 15 s, «allunga» aggiunge la seconda parte (rifacibile da
// sola) e «monta» stringe le pause e mette grafiche, sottotitoli e musica
// (motore/ripresa.ts; servono Python con numpy e Pillow, Playwright e Chrome), gratis.
// «voce-nuova» (solo ripresa unica) fa ridire l'audio della ripresa alla voce di
// brief.json con ElevenLabs e rimonta una versione a parte: immagini, tagli e
// sottotitoli restano quelli. Non entra in «tutto».
// «campioni-voce» fa dire la stessa frase alle 30 voci di Omni con Gemini TTS di
// Kie, solo voce: uscita/voci-campione.mp4 (i WAV in voci-campione/). Rilanciato fa
// solo quelle che mancano, con --nuovo tutte, con --max-task N le prime N che
// mancano. Non entra in «tutto».
// «conto» scrive uscita/conto.md: ogni generazione con motore, secondi e costo.
// «stato» dice a che punto si è; «tutto» li fa in fila, senza confronto (solo nella prova finta).
//
// Opzioni:
//   --vero          motori veri: serve MOTORE_CARTELLA con dentro brief.json
//   --conferma      nel vero parte davvero, dopo il preventivo in euro
//   --nuovo         un'ad nuova invece di riprendere quella di stato.json
//   --max-task N    abbassa il tetto delle generazioni di questo comando
//   --tetto N       solo «prepara --vero»: scrive sul brand un tetto AI di N euro
//                   (da 0,01 a 25) invece dei 7 di sempre; «prepara» lo riscrive a
//                   ogni lancio, quindi per rimetterlo a 7 si rilancia senza --tetto
//   --copione FILE  il copione da importare, una battuta per riga
//   --battuta N     una battuta sola, contata da 1 (immagini, confronta)
//   --modelli a,b   i motori del confronto, per model_id del catalogo
//   --battute a,b   alcune battute, contate da 1 (clip)
//   --ripresa       solo nel finto: la ripresa unica (Omni 15 s + Extend 10 s)
//                   invece delle clip una per battuta; nel vero decide brief.json
//
// Il motore non ha regole sue: chiama le rotte e le funzioni dell'app così come
// sono, dentro conBrand. La rete la decide scripts/motore/rete.ts, installata
// PRIMA di caricare l'app: nel finto non esce niente, nel vero passano solo Kie,
// ElevenLabs e Claude, con un tetto alle generazioni per comando.

import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { durataFuoriLimiti, eParlante } from "../lib/studio/modelli-input";
import type { Modello } from "../lib/studio/models";
import { FRASE_CAMPIONE, fileCampione, inputCampione, MODELLO_CAMPIONI, ordineCampioni, SECONDI_MIN_CAMPIONE, STIMA_PRIMA_CREDITI, TETTO_CAMPIONI_EUR, videoCampioni, VOCI_CAMPIONE, type VoceCampione } from "./motore/campioni";
import { AMBIENTAZIONE_FINTA, COPIONE_FINTO, COPIONE_RIPRESA_FINTO, MONTAGGIO_FINTO, REGIE_FINTE } from "./motore/claude-finto";
import { durata as durataFile } from "./motore/media";
import { AD_MAX, AD_MIN, infoVideo, montaAd, paroleDelCopione, type BattutaMontaggio } from "./motore/monta";
import { installaRete, type ModoRete, type Rete } from "./motore/rete";
import { leggiMontaggio, montaRipresa, RIPRESA_AD_MAX, RIPRESA_AD_MIN, sceneDelMontaggio, type BriefMontaggio, type EsitoRipresa } from "./motore/ripresa";
import { leggiTetto, TETTO_FINTO_EUR, TETTO_VERO_EUR, tettoDelBrand } from "./motore/tetto";
import { estraiVoce, mettiLaVoce } from "./motore/voce-nuova";

const eseguiFile = promisify(execFile);

const SUPABASE_LOCALE = "http://127.0.0.1:54321";
const DB_LOCALE = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const BRAND_FINTO = "simula";
/** Lo script che mette le chiavi sta fuori dal repository, accanto alle cartelle di lavoro. */
const INSERISCI_CHIAVI = "inserisci-chiavi.sh";
// Il tetto AI del brand, in euro al giorno e alla settimana, sta in motore/tetto.ts.

/** ElevenLabs «voce su voce»: il modello dell'app e il consumo dichiarato, circa. */
const MODELLO_CAMBIO_VOCE = "eleven_multilingual_sts_v2";
const CREDITI_CAMBIO_VOCE_AL_MINUTO = 1000;

const COMANDI = ["prepara", "scene", "voci", "immagini", "confronta", "personaggio", "clip", "allunga", "monta", "voce-nuova", "campioni-voce", "conto", "stato", "tutto"] as const;
type Comando = (typeof COMANDI)[number];

/** Quante generazioni Kie può avviare ogni comando, al massimo: il piano lo stringe ancora. */
const TETTO_TASK: Record<Comando, number> = {
  prepara: 1, scene: 0, voci: 0, immagini: 20, confronta: 3, personaggio: 0, clip: 20, allunga: 1, monta: 0, "voce-nuova": 0, "campioni-voce": 30, conto: 0, stato: 0, tutto: 100,
};

/**
 * I prezzi dei motori in crediti Kie, verificati il 04/12/2026 sulle pagine dei
 * modelli. Servono al preventivo onesto: la «stima» del catalogo è quello che
 * l'app prenota sul tetto, non quello che il fornitore addebita.
 */
const CREDITI_IMMAGINE: Record<string, Record<string, number>> = { "nano-banana-2": { "1K": 8, "2K": 12, "4K": 18 }, "nano-banana-2-1": { "1K": 4, "2K": 6, "4K": 9 } };
const CREDITI_PARLANTE_AL_SECONDO: Record<string, number | Record<string, number>> = {
  "infinitalk/from-audio": { "480p": 3, "720p": 12 },
  "kling/ai-avatar-standard": 10.1,
  "kling/ai-avatar-pro": 20.2,
  "omnihuman-2-0": 14,
};
/** I motori parlanti che «confronta» mette a confronto, se non se ne chiedono altri. */
const MOTORI_CONFRONTO = ["kling/ai-avatar-standard", "kling/ai-avatar-pro", "omnihuman-2-0"];
/** «Persona che parla»: la clip la muove la voce (labiale vero), non il testo. */
const MODELLO_PARLANTE = "infinitalk/from-audio";
/** InfiniTalk accetta al massimo 15 secondi di audio per generazione. */
const PARLANTE_MAX_S = 15;
/**
 * Il motore scelto per le clip (Francesco, 04/12): Gemini Omni 1.2 Flash. La
 * voce la fa lui, da un preset fissato nel personaggio Omni che ogni clip
 * richiama; il frame va come riferimento. Crediti Kie al secondo dalla pagina
 * del modello (04/12/2026), alla risoluzione del catalogo.
 */
const MODELLO_OMNI = "google/gemini-omni-flash-1-2";
const CREDITI_OMNI_AL_SECONDO: Record<string, number> = { "720p": 9, "1080p": 10 };
/** La ripresa unica: la base, poi il pezzo che «allunga» attacca in coda. */
const RIPRESA_MIN_S = 20;
const RIPRESA_MAX_S = 30;
/** L'allungamento di Omni vale da 3 a 10 secondi, e solo da una base fino a 15 s a 360p o 720p. */
const ESTENSIONE_MAX_S = 10;
/** Una clip Omni dura quanto la voce ElevenLabs della battuta × il ritmo, più mezzo secondo di respiro. */
const OMNI_MARGINE_S = 0.5;
const OMNI_MIN_S = 3;
const OMNI_MAX_S = 15;
/** L'ad intera, misurata sulle voci vere: fra 30 e 40 secondi. */
const VOCE_MIN_S = 30.5;
const VOCE_MAX_S = 39.5;
const VOCE_OBIETTIVO_S = 35;
/** Il copione stimato dal testo, prima di spendere: largo, perché la misura vera è sulla voce. */
const COPIONE_MIN_S = 24;
const COPIONE_MAX_S = 48;
/** Sopra questa durata stimata una battuta si avvisa: è vicina al limite di InfiniTalk. */
const BATTUTA_AVVISO_S = 12;

/** Il giorno di oggi in Italia, come lo vuole il listino (AAAA-MM-GG). */
const oggi = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

/** Un arresto previsto: si stampa il motivo, senza la traccia dello stack. */
class Fermo extends Error {}

const messaggio = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

function euro(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const cifre = Math.abs(n) < 0.1 && n !== 0 ? 4 : 2;
  return `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: cifre })} €`;
}

// ── argomenti ────────────────────────────────────────────────────────────────

type Argomenti = {
  comando: Comando;
  vero: boolean;
  conferma: boolean;
  nuovo: boolean;
  maxTask: number | null;
  /** solo «prepara --vero»: il tetto AI da scrivere sul brand, al posto dei 7 € di sempre */
  tetto: number | null;
  copione: string | null;
  /** una battuta sola, contata da 1 */
  battuta: number | null;
  /** i motori del confronto, per model_id */
  modelli: string[] | null;
  /** alcune battute, contate da 1 */
  battute: number[] | null;
  /** la prova finta della ripresa unica */
  ripresa: boolean;
};

function leggiArgomenti(argv: string[]): Argomenti {
  const [primo, ...resto] = argv;
  if (!primo || !COMANDI.includes(primo as Comando)) {
    throw new Fermo(`Comando mancante o sconosciuto${primo ? ` («${primo}»)` : ""}. Comandi: ${COMANDI.join(", ")}.`);
  }
  const a: Argomenti = { comando: primo as Comando, vero: false, conferma: false, nuovo: false, maxTask: null, tetto: null, copione: null, battuta: null, battute: null, modelli: null, ripresa: false };
  for (let i = 0; i < resto.length; i++) {
    const x = resto[i];
    if (x === "--vero") a.vero = true;
    else if (x === "--conferma") a.conferma = true;
    else if (x === "--nuovo") a.nuovo = true;
    else if (x === "--ripresa") a.ripresa = true;
    else if (x === "--max-task") {
      const n = Number(resto[++i]);
      if (!Number.isInteger(n) || n < 0) throw new Fermo("--max-task vuole un intero da 0 in su");
      a.maxTask = n;
    } else if (x === "--tetto") {
      try {
        a.tetto = leggiTetto(resto[++i]);
      } catch (e) {
        throw new Fermo(messaggio(e));
      }
    } else if (x === "--copione") {
      const f = resto[++i];
      if (!f) throw new Fermo("--copione vuole il percorso di un file");
      a.copione = f;
    } else if (x === "--battuta") {
      const n = Number(resto[++i]);
      if (!Number.isInteger(n) || n < 1) throw new Fermo("--battuta vuole il numero della battuta, da 1 in su");
      a.battuta = n;
    } else if (x === "--battute") {
      const v = (resto[++i] ?? "").split(",").map((s) => Number(s.trim()));
      if (v.some((n) => !Number.isInteger(n) || n < 1)) throw new Fermo("--battute vuole i numeri delle battute, da 1 in su, separati da virgole");
      a.battute = [...new Set(v)].sort((p, q) => p - q);
    } else if (x === "--modelli") {
      const v = (resto[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (v.length === 0) throw new Fermo("--modelli vuole i model_id del catalogo, separati da virgole");
      a.modelli = [...new Set(v)];
    } else throw new Fermo(`Opzione sconosciuta: ${x}`);
  }
  // --tetto si controlla subito, prima che parta qualunque cosa: solo «prepara», solo nel vero.
  try {
    tettoDelBrand(a.comando, a.vero, a.tetto);
  } catch (e) {
    throw new Fermo(messaggio(e));
  }
  return a;
}

// ── il brief: cosa si gira e per chi ─────────────────────────────────────────

type Brief = {
  brand: string;
  nome_account: string;
  avatar: { nome: string; descrizione: string };
  /** voice_id di ElevenLabs */
  voce: string;
  nome_ad: string;
  brief: string | null;
  angolo: string | null;
  /** una battuta per riga */
  copione: string;
  /** dove si gira, in inglese: apre la regia di ogni battuta */
  ambientazione: string | null;
  /** il gesto di ogni battuta, in inglese, una per riga del copione; null = le scrive Claude */
  regie: string[] | null;
  modello_immagine: string | null;
  modello_clip: string | null;
  /** Gemini Omni: la voce del personaggio e quanto chiedere per ogni clip */
  omni: BriefOmni | null;
  /** il montaggio della ripresa unica: marca, invito, parole colorate, grafiche */
  montaggio: BriefMontaggio | null;
};

type BriefOmni = {
  /** il preset di voce del fornitore (kore, sulafat…) */
  preset: string;
  descrizione_voce: string | null;
  /** una frase d'esempio per la voce, al massimo 120 caratteri */
  esempio: string | null;
  /** i secondi chiesti al motore per una battuta, dove la regola non basta: { "5": 4 } */
  secondi: Record<string, number>;
  /** il frame di una battuta preso da un'altra, dove il suo non va (pettinatura, inquadratura): { "2": 5 } */
  frame: Record<string, number>;
  /** quanto la voce di Omni si stima più lenta di quella ElevenLabs */
  ritmo: number;
  /** la risoluzione chiesta al motore: «prepara» la scrive sulla riga del catalogo del brand */
  risoluzione: string;
  /** il frame di una battuta preso da un'immagine già nello storage locale: { "1": "http://127.0.0.1:54321/…" } */
  immagine: Record<string, string>;
  /** la ripresa unica: due battute, la base e il suo allungamento, senza stacchi */
  ripresa: boolean;
};

/** Le battute del copione: una per riga, senza le righe vuote. */
const battute = (copione: string) => copione.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);

/** La prova finta: un personaggio di fantasia, un testo generico che non va in onda. */
const BRIEF_FINTO: Brief = {
  brand: BRAND_FINTO,
  nome_account: "Prova del motore (finta)",
  avatar: {
    nome: "Giulia (prova finta)",
    descrizione: "Donna italiana di 35 anni, capelli castani raccolti, maglione beige; vive in un appartamento luminoso in città. Personaggio di fantasia per la prova del motore.",
  },
  voce: "finta-voce-it",
  nome_ad: "Prova del motore",
  brief: "Prova a costo zero del motore: un'abitudine di scrittura del mattino. Testo generico, non va in onda.",
  angolo: null,
  copione: COPIONE_FINTO,
  ambientazione: AMBIENTAZIONE_FINTA,
  regie: REGIE_FINTE,
  modello_immagine: null,
  modello_clip: null,
  omni: { preset: "sulafat", descrizione_voce: "Italian woman, warm and calm, natural pace.", esempio: null, secondi: {}, frame: {}, ritmo: 1.25, risoluzione: "1080p", immagine: {}, ripresa: false },
  montaggio: null,
};

const testoPieno = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

function leggiOmni(v: unknown): BriefOmni | null {
  if (v == null) return null;
  const o = (typeof v === "object" ? v : {}) as Record<string, unknown>;
  const preset = testoPieno(o.preset);
  if (!preset || !/^[a-z0-9_-]{1,40}$/i.test(preset)) throw new Fermo("brief.json: «omni.preset» mancante o non valido");
  const ritmo = o.ritmo == null ? 1.25 : Number(o.ritmo);
  if (!Number.isFinite(ritmo) || ritmo < 0.8 || ritmo > 2) throw new Fermo("brief.json: «omni.ritmo» va da 0,8 a 2");
  const secondi: Record<string, number> = {};
  const grezzi = (o.secondi && typeof o.secondi === "object" ? o.secondi : {}) as Record<string, unknown>;
  for (const [k, x] of Object.entries(grezzi)) {
    const n = Number(x);
    if (!/^\d+$/.test(k) || !Number.isInteger(n) || n < OMNI_MIN_S || n > OMNI_MAX_S) {
      throw new Fermo(`brief.json: «omni.secondi» vuole battuta → secondi interi da ${OMNI_MIN_S} a ${OMNI_MAX_S} («${k}»)`);
    }
    secondi[k] = n;
  }
  const frame: Record<string, number> = {};
  const daAltre = (o.frame && typeof o.frame === "object" ? o.frame : {}) as Record<string, unknown>;
  for (const [k, x] of Object.entries(daAltre)) {
    const n = Number(x);
    if (!/^[1-9]\d*$/.test(k) || !Number.isInteger(n) || n < 1 || n === Number(k)) {
      throw new Fermo(`brief.json: «omni.frame» vuole battuta → numero di un'altra battuta («${k}»)`);
    }
    frame[k] = n;
  }
  const risoluzione = testoPieno(o.risoluzione) ?? "1080p";
  if (CREDITI_OMNI_AL_SECONDO[risoluzione] == null) {
    throw new Fermo(`brief.json: «omni.risoluzione» può essere ${Object.keys(CREDITI_OMNI_AL_SECONDO).join(" o ")}`);
  }
  const immagine: Record<string, string> = {};
  const date = (o.immagine && typeof o.immagine === "object" ? o.immagine : {}) as Record<string, unknown>;
  for (const [k, x] of Object.entries(date)) {
    const u = testoPieno(x);
    if (!/^[1-9]\d*$/.test(k) || !u?.startsWith(`${SUPABASE_LOCALE}/storage/v1/object/public/`)) {
      throw new Fermo(`brief.json: «omni.immagine» vuole battuta → un'immagine dello storage locale («${k}»)`);
    }
    immagine[k] = u;
  }
  const ripresa = o.ripresa === true;
  if (ripresa) {
    const base = secondi["1"];
    const coda = secondi["2"];
    if (base == null || coda == null || Object.keys(secondi).length !== 2 || coda > ESTENSIONE_MAX_S) {
      throw new Fermo(`brief.json: la ripresa unica vuole «omni.secondi» per la battuta 1 (${OMNI_MIN_S}-${OMNI_MAX_S}) e la 2 (${OMNI_MIN_S}-${ESTENSIONE_MAX_S})`);
    }
    if (base + coda < RIPRESA_MIN_S || base + coda > RIPRESA_MAX_S) {
      throw new Fermo(`brief.json: la ripresa dura ${base + coda} s, deve stare fra ${RIPRESA_MIN_S} e ${RIPRESA_MAX_S}`);
    }
    if (risoluzione !== "720p") throw new Fermo("brief.json: la ripresa unica si allunga solo a 720p («omni.risoluzione»)");
  }
  return { preset: preset.toLowerCase(), descrizione_voce: testoPieno(o.descrizione_voce), esempio: testoPieno(o.esempio), secondi, frame, ritmo, risoluzione, immagine, ripresa };
}

/**
 * Il blocco «montaggio» vale per la ripresa unica. Le frasi che ancorano le
 * grafiche si controllano subito sul copione: scoprirlo dopo aver speso è tardi.
 */
function leggiBriefMontaggio(v: unknown, omni: BriefOmni | null, copione: string): BriefMontaggio | null {
  try {
    const m = leggiMontaggio(v);
    if (!m) return null;
    if (!omni?.ripresa) throw new Error("brief.json: «montaggio» vale solo per la ripresa unica («omni.ripresa»)");
    sceneDelMontaggio(m, paroleDelCopione(battute(copione).join(" ")));
    return m;
  } catch (e) {
    throw new Fermo(messaggio(e));
  }
}

async function leggiBrief(cartella: string): Promise<Brief> {
  const file = path.join(cartella, "brief.json");
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    throw new Fermo(`Non riesco a leggere ${file}: ${messaggio(e)}`);
  }
  const b = (grezzo && typeof grezzo === "object" ? grezzo : {}) as Record<string, unknown>;
  const brand = testoPieno(b.brand);
  if (!brand || !/^[a-z0-9_-]{1,32}$/.test(brand)) throw new Fermo("brief.json: «brand» mancante o non valido");
  if (brand === BRAND_FINTO) throw new Fermo(`brief.json: «${BRAND_FINTO}» è il brand della prova finta, coi motori veri non si usa`);
  const av = (b.avatar && typeof b.avatar === "object" ? b.avatar : {}) as Record<string, unknown>;
  const nomeAvatar = testoPieno(av.nome);
  const descrizione = testoPieno(av.descrizione);
  if (!nomeAvatar || !descrizione) throw new Fermo("brief.json: «avatar» vuole «nome» e «descrizione»");
  const voce = testoPieno(b.voce);
  if (!voce) throw new Fermo("brief.json: «voce» (voice_id di ElevenLabs) mancante");
  const nomeAd = testoPieno(b.nome_ad);
  if (!nomeAd) throw new Fermo("brief.json: «nome_ad» mancante");
  const copione = Array.isArray(b.copione) ? b.copione.map((x) => String(x).trim()).filter(Boolean).join("\n") : testoPieno(b.copione);
  if (!copione) throw new Fermo("brief.json: «copione» mancante");
  let regie: string[] | null = null;
  if (b.regie != null) {
    if (!Array.isArray(b.regie) || b.regie.some((x) => !testoPieno(x))) {
      throw new Fermo("brief.json: «regie» vuole un elenco di testi non vuoti, uno per battuta");
    }
    regie = b.regie.map((x) => String(x).trim());
    const n = battute(copione).length;
    if (regie.length !== n) throw new Fermo(`brief.json: il copione ha ${n} battute e le regie sono ${regie.length}: ne serve una per battuta`);
  }
  const omni = leggiOmni(b.omni);
  return {
    brand,
    nome_account: testoPieno(b.nome_account) ?? brand,
    avatar: { nome: nomeAvatar, descrizione },
    voce,
    nome_ad: nomeAd,
    brief: testoPieno(b.brief),
    angolo: testoPieno(b.angolo),
    copione,
    ambientazione: testoPieno(b.ambientazione),
    regie,
    modello_immagine: testoPieno(b.modello_immagine),
    modello_clip: testoPieno(b.modello_clip),
    omni,
    montaggio: leggiBriefMontaggio(b.montaggio, omni, copione),
  };
}

async function leggiCopione(file: string): Promise<string> {
  let t: string;
  try {
    t = await readFile(path.resolve(file), "utf8");
  } catch (e) {
    throw new Fermo(`Non riesco a leggere il copione ${file}: ${messaggio(e)}`);
  }
  const righe = t.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  if (righe.length === 0) throw new Fermo(`Il copione ${file} è vuoto`);
  return righe.join("\n");
}

// ── lo stato: cosa è già stato fatto, per riprendere ─────────────────────────

type JobMotore = { id: number; comando: Comando; cosa: string; scena_id: number | null; t: string };

type Stato = {
  modo: ModoRete;
  brand: string;
  avatar_id: number | null;
  progetto_id: number | null;
  /** da qui si contano ai_usage e job nel conto */
  inizio: string;
  /** crediti Kie prima della prima generazione */
  saldo_iniziale: number | null;
  jobs: JobMotore[];
  /** il confronto dei motori: un'ad a parte, una scena per motore sulla stessa battuta */
  confronto?: { progetto_id: number; battuta: number; scene: Record<string, number> } | null;
  /** il personaggio Gemini Omni dell'avatar: volto e voce, creati una volta presso il fornitore */
  omni?: { voce: string; personaggio: string; preset: string; avatar_id: number; t: string } | null;
};

const fileStato = (cartella: string) => path.join(cartella, "stato.json");

async function leggiStato(cartella: string): Promise<Stato | null> {
  try {
    return JSON.parse(await readFile(fileStato(cartella), "utf8")) as Stato;
  } catch {
    return null;
  }
}

async function scriviStato(cartella: string, s: Stato): Promise<void> {
  const f = fileStato(cartella);
  await writeFile(`${f}.tmp`, JSON.stringify(s, null, 2) + "\n");
  await rename(`${f}.tmp`, f);
}

function statoNuovo(modo: ModoRete, brand: string, avatarId: number | null): Stato {
  return { modo, brand, avatar_id: avatarId, progetto_id: null, inizio: new Date().toISOString(), saldo_iniziale: null, jobs: [] };
}

// ── il registro della rete: una chiamata bloccata o fallita è un fallimento ──

async function dimensione(file: string): Promise<number> {
  try {
    return (await stat(file)).size;
  } catch {
    return 0;
  }
}

async function problemiDiRete(file: string, da: number): Promise<string[]> {
  let testo: string;
  try {
    testo = (await readFile(file)).subarray(da).toString("utf8");
  } catch {
    return [];
  }
  const problemi: string[] = [];
  for (const riga of testo.split("\n")) {
    if (!riga.trim()) continue;
    try {
      const r = JSON.parse(riga) as { metodo: string; host: string; percorso: string; esito: number | string; nota?: string };
      // «finto» è il caricamento simulato della prova a vuoto, non un errore
      if (r.esito === "finto") continue;
      if (typeof r.esito === "string" || r.esito >= 400) {
        problemi.push(`${r.metodo} ${r.host}${r.percorso} → ${r.esito}${r.nota ? ` (${r.nota})` : ""}`);
      }
    } catch {
      problemi.push(`riga illeggibile nel registro: ${riga.slice(0, 80)}`);
    }
  }
  return problemi;
}

// ── l'app, caricata dopo la rete ─────────────────────────────────────────────

async function caricaApp() {
  const brand = await import("../lib/brand");
  const supabase = await import("../lib/supabase");
  const jobs = await import("../lib/studio/jobs");
  const saldo = await import("../lib/studio/saldo");
  const scena = await import("../lib/studio/genera-scena");
  const models = await import("../lib/studio/models");
  const budget = await import("../lib/studio/budget");
  const lungo = await import("../lib/studio/lungo");
  const copione = await import("../lib/studio/importa-copione");
  const variante = await import("../lib/studio/variante");
  const integrations = await import("../lib/integrations");
  const claude = await import("../lib/claude");
  const listino = await import("../lib/costi-listino");
  const avatar = await import("../app/api/studio/avatar/route");
  const progetto = await import("../app/api/studio/progetto/route");
  const importa = await import("../app/api/studio/importa/route");
  const scene = await import("../app/api/studio/scene/route");
  const providers = await import("../lib/studio/providers");
  const eleven = await import("../lib/studio/elevenlabs");
  const elevenAudio = await import("../lib/studio/elevenlabs-audio");
  const archivio = await import("../lib/archivio");
  return {
    conBrand: brand.conBrand,
    brandAttivo: brand.brandAttivo,
    db: supabase.getServerSupabase,
    concludiJob: jobs.concludiJob,
    avviaEstensione: jobs.avviaEstensione,
    modelloEstensione: providers.MODELLO_ESTENSIONE_OMNI,
    saldoKie: saldo.saldoKie,
    scordaSaldo: saldo.scordaSaldo,
    generaVoceScena: scena.generaVoceScena,
    generaImmagineScena: scena.generaImmagineScena,
    generaVideoScena: scena.generaVideoScena,
    risolviModello: models.risolviModello,
    leggiBudget: budget.leggiBudget,
    durataTesto: lungo.durataTesto,
    importaCopione: copione.importaCopione,
    stessaBattuta: variante.stessaBattuta,
    resolveCreds: integrations.resolveCreds,
    costoClaude: claude.costoClaude,
    prezzoUnitario: listino.prezzoUnitario,
    creaVoceOmni: providers.creaVoceOmni,
    creaPersonaggioOmni: providers.creaPersonaggioOmni,
    listaVoci: eleven.listaVoci,
    cambiaVoce: elevenAudio.cambiaVoce,
    carica: archivio.carica,
    percorsoPrivato: archivio.percorsoPrivato,
    kieCreateTask: providers.kieCreateTask,
    kieStato: providers.kieStato,
    prenota: budget.prenota,
    consolida: budget.consolida,
    rilascia: budget.rilascia,
    costoReale: listino.costoReale,
    rotte: { avatar: avatar.POST, progetto: progetto.POST, importa: importa.POST, scene: scene.POST },
  };
}

type App = Awaited<ReturnType<typeof caricaApp>>;

type Contesto = {
  arg: Argomenti;
  modo: ModoRete;
  cartella: string;
  brief: Brief;
  rete: Rete;
  app: App;
  stato: Stato | null;
};

type Risposta = { status: number; json: Record<string, unknown> };

/** Una rotta dell'app, chiamata come la chiama il browser. */
async function chiama(post: (req: Request) => Promise<Response>, nome: string, corpo: unknown): Promise<Risposta> {
  const req = new Request(`http://motore.local/api/studio/${nome}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const res = await post(req);
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}

function richiediOk(r: Risposta, cosa: string): void {
  if (r.status >= 400 || r.json.ok !== true) {
    throw new Fermo(`Non sono riuscito a ${cosa}: ${String(r.json.error ?? `HTTP ${r.status}`)}`);
  }
}

/** Il job va in stato.json appena esiste: se il processo cade, il conto lo ritrova. */
async function registraJob(c: Contesto, j: Omit<JobMotore, "t">): Promise<void> {
  if (!c.stato) throw new Error("stato assente");
  c.stato.jobs.push({ ...j, t: new Date().toISOString() });
  await scriviStato(c.cartella, c.stato);
}

// ── il registro delle spese: fuori da stato.json, non si azzera con --nuovo ──
//
// Il tetto della prova vale per il brand, non per l'ad: un'ad nuova non
// ricomincia il conto. Ogni preventivo confermato si scrive qui prima di
// spendere, e dopo il lotto si scrive quante generazioni sono partite davvero:
// un preventivo senza riscontro (il processo è caduto a metà) conta per intero.

type RigaRegistro =
  | { tipo: "preventivo"; id: string; t: string; modo: ModoRete; brand: string; comando: Comando; euro: number; previsti: number; parziale: boolean }
  | { tipo: "avviati"; rif: string; t: string; avviati: number; euro: number }
  | { tipo: "saldo"; t: string; modo: ModoRete; brand: string; quando: string; crediti: number | null }
  | {
    tipo: "voce"; t: string; modo: ModoRete; brand: string; progetto_id: number; scena_id: number;
    caratteri: number; ms: number; secondi: number | null; modello: string | null; voice_id: string | null;
  }
  | {
    tipo: "cambio-voce"; t: string; modo: ModoRete; brand: string; progetto_id: number; voce: string; voice_id: string;
    modello: string; secondi: number; crediti: number | null;
    /** La ripresa usata, la sua impronta di allora e la versione montata. */
    ripresa: string; originale: string; file: string;
  }
  | {
    /** Una voce di Omni detta da Gemini TTS: una riga quando parte, una quando si chiude. */
    tipo: "campione-voce"; t: string; modo: ModoRete; brand: string; voce: string; numero: number; modello: string;
    stato: "avviato" | "pronto" | "fallito"; task_id: string; spend_id: number;
    secondi?: number | null; crediti: number | null; euro: number | null; file: string | null; errore?: string;
  };

const fileRegistro = (cartella: string) => path.join(cartella, "registro-spese.jsonl");

async function annota(c: Contesto, riga: RigaRegistro): Promise<void> {
  await appendFile(fileRegistro(c.cartella), JSON.stringify(riga) + "\n");
}

async function leggiRegistro(cartella: string): Promise<RigaRegistro[]> {
  let testo: string;
  try {
    testo = await readFile(fileRegistro(cartella), "utf8");
  } catch {
    return [];
  }
  const righe: RigaRegistro[] = [];
  for (const r of testo.split("\n")) {
    if (!r.trim()) continue;
    try {
      righe.push(JSON.parse(r) as RigaRegistro);
    } catch {
      throw new Fermo(`registro-spese.jsonl ha una riga illeggibile («${r.slice(0, 60)}»): il conto del tetto non si può fare, va guardato a mano.`);
    }
  }
  return righe;
}

/** Quanto è già stato confermato su questo brand, in questo modo. */
function giaConfermato(righe: RigaRegistro[], modo: ModoRete, brand: string): number {
  const riscontri = new Map<string, number>();
  for (const r of righe) if (r.tipo === "avviati") riscontri.set(r.rif, r.euro);
  let totale = 0;
  for (const r of righe) {
    if (r.tipo === "preventivo" && r.modo === modo && r.brand === brand) totale += riscontri.get(r.id) ?? r.euro;
  }
  return totale;
}

type VocePreventivo = {
  cosa: string;
  /** null: prezzo non a listino; assente: la riga è solo informativa e non entra nel totale */
  euro?: number | null;
  nota?: string;
  /** nel vero un prezzo mancante ferma tutto, tranne dove è dichiarato che si parte lo stesso */
  senzaPrezzoAmmesso?: boolean;
};

type Conferma = { id: string; euro: number; previsti: number };

/**
 * Nel vero nessuna spesa parte senza il preventivo in euro e --conferma, e il
 * totale confermato resta sotto il tetto della prova. Nel finto il preventivo
 * si stampa e si registra lo stesso, perché è la stessa catena.
 * Restituisce null quando non si parte.
 */
async function preventivo(
  c: Contesto,
  voci: VocePreventivo[],
  opts: { comando: Comando; previsti: number; riserva: number },
): Promise<Conferma | null> {
  const prezzate = voci.filter((v) => v.euro !== undefined);
  const mancanti = prezzate.filter((v) => v.euro == null);
  const totale = prezzate.reduce((t, v) => t + (v.euro ?? 0), 0);
  console.log(`\nPreventivo${c.modo === "finto" ? " (simulato, non si spende niente)" : ""}:`);
  for (const v of voci) {
    const prezzo = v.euro === undefined ? "" : `: ${v.euro == null ? "prezzo non a listino" : euro(v.euro)}`;
    console.log(`  • ${v.cosa}${prezzo}${v.nota ? ` — ${v.nota}` : ""}`);
  }
  console.log(`  Totale stimato: ${euro(totale)}${mancanti.length ? ` (PARZIALE: senza il prezzo di ${mancanti.map((v) => v.cosa).join(", ")})` : ""}`);

  if (c.modo === "vero") {
    const bloccanti = mancanti.filter((v) => !v.senzaPrezzoAmmesso);
    if (bloccanti.length > 0) throw new Fermo(`Senza il prezzo di ${bloccanti.map((v) => v.cosa).join(", ")} il costo non si sa: non si parte.`);
  }

  // Quello che l'app prenoterà sul tetto AI del brand: se non ci sta, le
  // generazioni verrebbero rifiutate a metà lotto.
  if (opts.riserva > 0) {
    const b = await c.app.leggiBudget();
    if (b.residuo < opts.riserva) {
      throw new Fermo(`Il tetto AI del brand ha ${euro(b.residuo)} liberi e l'app prenoterà ${euro(opts.riserva)}: non ci sta.`);
    }
  }

  const tetto = c.modo === "vero" ? TETTO_VERO_EUR : TETTO_FINTO_EUR;
  const gia = giaConfermato(await leggiRegistro(c.cartella), c.modo, c.brief.brand);
  console.log(`  Già confermato su «${c.brief.brand}»: ${euro(gia)}; con questo ${euro(gia + totale)} su ${euro(tetto)} di tetto.`);
  if (gia + totale > tetto + 1e-9) {
    throw new Fermo(`Con questo preventivo si arriva a ${euro(gia + totale)}, oltre il tetto di ${euro(tetto)}: serve un nuovo sì.`);
  }
  if (c.modo === "vero" && !c.arg.conferma) {
    console.log("\nNiente speso. Per partire: rilancia lo stesso comando con --conferma.");
    return null;
  }
  const conferma: Conferma = { id: randomUUID(), euro: totale, previsti: opts.previsti };
  await annota(c, {
    tipo: "preventivo", id: conferma.id, t: new Date().toISOString(), modo: c.modo, brand: c.brief.brand,
    comando: opts.comando, euro: totale, previsti: opts.previsti, parziale: mancanti.length > 0,
  });
  return conferma;
}

/** Dopo il lotto: quante sono partite davvero. Un riscontro a zero libera il preventivo. */
async function riscontro(c: Contesto, conferma: Conferma, avviati: number): Promise<void> {
  const quota = conferma.previsti > 0 ? Math.min(1, Math.max(0, avviati) / conferma.previsti) : 1;
  await annota(c, { tipo: "avviati", rif: conferma.id, t: new Date().toISOString(), avviati, euro: conferma.euro * quota });
}

async function saldoAdesso(c: Contesto): Promise<number | null> {
  c.app.scordaSaldo(c.brief.brand);
  const s = await c.app.saldoKie(c.brief.brand);
  if (s.crediti == null) console.log(`  (saldo Kie non leggibile: ${s.errore ?? "motivo ignoto"})`);
  return s.crediti;
}

/** Il saldo Kie in un momento preciso: il conto lo confronta con quello che dice l'app. */
async function istantaneaSaldo(c: Contesto, quando: string): Promise<number | null> {
  const crediti = await saldoAdesso(c);
  await annota(c, { tipo: "saldo", t: new Date().toISOString(), modo: c.modo, brand: c.brief.brand, quando, crediti });
  if (c.stato && c.stato.saldo_iniziale == null) {
    c.stato.saldo_iniziale = crediti;
    await scriviStato(c.cartella, c.stato);
  }
  return crediti;
}

type EsitoJob = { esito: string; errore: string | null };

/** Aspetta che i job finiscano, chiudendoli con la stessa funzione del polling dell'app. */
async function aspetta(c: Contesto, ids: number[]): Promise<Map<number, EsitoJob>> {
  const passo = c.modo === "finto" ? 500 : 10_000;
  const scadenza = Date.now() + (c.modo === "finto" ? 6 : 20) * 60_000;
  const esiti = new Map<number, EsitoJob>();
  const aperti = new Set(ids);
  let ultimoAvviso = Date.now();
  while (aperti.size > 0 && Date.now() < scadenza) {
    for (const id of [...aperti]) {
      const e = await c.app.concludiJob(id);
      if (e === "in_corso") continue;
      const { data } = await c.app.db().from("studio_jobs").select("status, error").eq("id", id).eq("brand", c.brief.brand).maybeSingle();
      const riga = data as { status: string; error: string | null } | null;
      esiti.set(id, { esito: riga?.status === "done" ? "completato" : e === "già_chiuso" ? riga?.status ?? e : e, errore: riga?.error ?? null });
      aperti.delete(id);
    }
    if (aperti.size > 0) {
      if (Date.now() - ultimoAvviso > 60_000) {
        console.log(`  …ancora in corso: ${aperti.size} su ${ids.length}`);
        ultimoAvviso = Date.now();
      }
      await pausa(passo);
    }
  }
  for (const id of aperti) esiti.set(id, { esito: "in_corso", errore: "tempo scaduto: il job resta aperto, «stato» lo riprende" });
  return esiti;
}

// ── le scene dell'ad ─────────────────────────────────────────────────────────

/** I comandi dopo «prepara» lavorano sull'ad di stato.json, e solo su quella. */
function richiediStato(c: Contesto): Stato & { avatar_id: number; progetto_id: number } {
  const s = c.stato;
  if (!s || s.avatar_id == null || s.progetto_id == null) throw new Fermo("Nessuna ad in corso: si comincia con «prepara».");
  if (s.brand !== c.brief.brand || s.modo !== c.modo) {
    throw new Fermo(`stato.json è di «${s.brand}» (${s.modo}), non di «${c.brief.brand}» (${c.modo}): rilancia «prepara».`);
  }
  return s as Stato & { avatar_id: number; progetto_id: number };
}

type Scena = {
  id: number;
  idx: number;
  speech: string | null;
  prompt: string | null;
  direttive: string | null;
  audio_mode: string | null;
  audio_url: string | null;
  start_image_url: string | null;
  video_url: string | null;
  duration_s: number | null;
  status: string | null;
  error: string | null;
  parent_scene_id: number | null;
};

const COLONNE_SCENA = "id, idx, speech, prompt, direttive, audio_mode, audio_url, start_image_url, video_url, duration_s, status, error, parent_scene_id";

async function leggiScene(c: Contesto, progettoId: number): Promise<Scena[]> {
  const { data, error } = await c.app.db().from("studio_scenes").select(COLONNE_SCENA)
    .eq("project_id", progettoId).eq("brand", c.brief.brand).order("idx").order("id");
  if (error) throw new Fermo(`Non riesco a leggere le scene: ${error.message}`);
  return (data ?? []) as unknown as Scena[];
}

/** Le battute: gli inserti (scene figlie) non entrano nel copione né nel conto. */
const madri = (scene: Scena[]) => scene.filter((s) => s.parent_scene_id == null);

/** I crediti Kie di un'immagine di quel motore, alla risoluzione del catalogo. null se non verificati. */
function creditiImmagine(m: Modello): number | null {
  const risoluzione = typeof m.extra.resolution === "string" ? m.extra.resolution : "1K";
  return CREDITI_IMMAGINE[m.model_id]?.[risoluzione] ?? null;
}

/** I crediti Kie al secondo di una clip parlata, alla risoluzione che l'app manderà (dove il motore ne ha una). */
function creditiParlante(m: Modello): { risoluzione: string | null; alSecondo: number | null } {
  const v = CREDITI_PARLANTE_AL_SECONDO[m.model_id];
  if (typeof v === "number") return { risoluzione: null, alSecondo: v };
  const risoluzione = typeof m.extra?.resolution === "string" ? m.extra.resolution : "720p";
  return { risoluzione, alSecondo: v?.[risoluzione] ?? null };
}

/** I crediti Kie di una clip parlata: il fornitore conta i secondi interi della voce. */
function creditiClip(m: Modello, secondi: number): number | null {
  const { alSecondo } = creditiParlante(m);
  return alSecondo == null ? null : Math.ceil(Math.ceil(secondi) * alSecondo);
}

/** Quanto l'app prenota sul tetto per una clip parlata: la stima del catalogo vale 10 secondi. */
const riservaClip = (m: Modello, durataScena: number) => Number((m.stima * Math.max(1, Math.ceil(durataScena / 10))).toFixed(2));

/** Prima di un lotto: i job ancora aperti dell'ad si chiudono, o si aspetta. */
async function chiudiAperti(c: Contesto, progettoId: number): Promise<void> {
  const { data } = await c.app.db().from("studio_jobs").select("id")
    .eq("project_id", progettoId).eq("brand", c.brief.brand).in("status", ["queued", "running"]);
  const ids = ((data ?? []) as { id: number }[]).map((r) => r.id);
  if (ids.length === 0) return;
  console.log(`Ci sono ${ids.length} generazioni ancora aperte su quest'ad: le chiudo prima di partire.`);
  const esiti = await aspetta(c, ids);
  const ferme = [...esiti.values()].filter((e) => e.esito === "in_corso").length;
  if (ferme > 0) throw new Fermo(`${ferme} generazioni sono ancora in corso: rilancia fra qualche minuto.`);
}

// ── prepara: il brand locale, l'avatar col suo ritratto, l'ad vuota ──────────

async function psqlPrepara(brand: string, nome: string, tetto: number, finto: boolean, risoluzione: string): Promise<string> {
  const sql = path.join(process.cwd(), "scripts", "motore", "prepara.sql");
  const { stdout } = await eseguiFile("psql", [
    "-X", "-q", "-At", "-F", "|", "-d", DB_LOCALE, "-f", sql,
    "-v", `brand=${brand}`, "-v", `nome=${nome}`, "-v", `tetto=${tetto}`, "-v", `finto=${finto ? "on" : "off"}`,
    "-v", `risoluzione=${risoluzione}`,
  ]);
  const righe = stdout.split("\n").map((r) => r.trim()).filter(Boolean);
  const ultima = righe.at(-1);
  if (!ultima) throw new Fermo("prepara.sql non ha restituito il riepilogo del brand");
  return ultima;
}

async function riferimentiAvatar(c: Contesto, id: number): Promise<string[]> {
  const { data } = await c.app.db().from("studio_avatars").select("reference_urls").eq("id", id).eq("brand", c.brief.brand).maybeSingle();
  return ((data as { reference_urls: string[] | null } | null)?.reference_urls ?? []).filter(Boolean);
}

async function prepara(c: Contesto): Promise<boolean> {
  const { brief, modo, app } = c;

  // 1. Il brand nel database locale: account, tetto AI, catalogo dei motori.
  const tetto = tettoDelBrand("prepara", modo === "vero", c.arg.tetto);
  const [tipo, giorno, settimana, motori, collegamenti = ""] = (await psqlPrepara(brief.brand, brief.nome_account, tetto, modo === "finto", brief.omni?.risoluzione ?? "1080p")).split("|");
  console.log(`Brand «${brief.brand}» (locale): attività ${tipo || "—"}, tetto ${euro(Number(giorno))} al giorno e ${euro(Number(settimana))} a settimana, ${motori} motori attivi.`);
  if (modo === "vero" && tetto !== TETTO_VERO_EUR) {
    console.log(`  ⚠ Tetto alzato a ${euro(tetto)} (di solito ${euro(TETTO_VERO_EUR)}), solo per questo lavoro: a fine lavoro si rimette a ${euro(TETTO_VERO_EUR)} rilanciando «prepara --vero» senza --tetto.`);
  }
  console.log(`Collegamenti: ${collegamenti || "nessuno"}`);
  const conChiave = new Set(collegamenti.split(" ").filter((x) => x.endsWith(":chiave")).map((x) => x.split(":")[0]));
  const mancano = ["kie", "elevenlabs"].filter((x) => !conChiave.has(x));
  if (mancano.length > 0) {
    throw new Fermo(`Mancano le chiavi di ${mancano.join(", ")} sul brand «${brief.brand}». Le inserisce Francesco sul Mac con:\n  bash "${path.join(c.cartella, "..", INSERISCI_CHIAVI)}"`);
  }
  // Claude non è obbligatorio: senza, il copione si legge con le regole di
  // forma dell'app e le regie vengono dal brief.
  if (!conChiave.has("claude")) {
    if (!brief.regie) throw new Fermo(`Senza la chiave di Claude le regie vengono dal brief: manca «regie» in brief.json, una per battuta.`);
    console.log("Claude non collegato: il copione si legge con le regole di forma e le regie vengono dal brief.");
  }

  // 2. Lo stato: si riprende quello che c'è, o si riparte con --nuovo.
  if (c.stato && (c.stato.brand !== brief.brand || c.stato.modo !== modo)) {
    throw new Fermo(`stato.json è di «${c.stato.brand}» (${c.stato.modo}): per ripartire da zero usa --nuovo`);
  }
  if (!c.stato || c.arg.nuovo) c.stato = statoNuovo(modo, brief.brand, c.stato?.avatar_id ?? null);
  const stato = c.stato;

  // 3. L'avatar: un personaggio di fantasia, con la voce di catalogo.
  const av = await chiama(app.rotte.avatar, "avatar", { azione: "crea", nome: brief.avatar.nome, descrizione: brief.avatar.descrizione, voce: brief.voce });
  richiediOk(av, "creare l'avatar");
  stato.avatar_id = Number(av.json.id);
  console.log(`Avatar «${brief.avatar.nome}»: id ${stato.avatar_id}.`);

  // 4. L'ad: si riprende quella di stato.json se c'è ancora.
  if (stato.progetto_id) {
    const { data } = await app.db().from("studio_projects").select("id").eq("id", stato.progetto_id).eq("brand", brief.brand).maybeSingle();
    if (!data) stato.progetto_id = null;
  }
  if (!stato.progetto_id) {
    const pr = await chiama(app.rotte.progetto, "progetto", {
      nome: brief.nome_ad,
      avatar_id: stato.avatar_id,
      stile: "ugc",
      formato: "9:16",
      lingua: "it",
      voce: brief.voce,
      angolo: brief.angolo ?? undefined,
      brief: brief.brief ?? undefined,
      scheletro: false,
    });
    richiediOk(pr, "creare l'ad");
    stato.progetto_id = Number(pr.json.id);
    const avvisi = (pr.json.avvisi as string[] | undefined) ?? [];
    console.log(`Ad «${brief.nome_ad}»: id ${stato.progetto_id}${avvisi.length ? ` (avvisi: ${avvisi.join("; ")})` : ""}.`);
  } else {
    console.log(`Ad già pronta: id ${stato.progetto_id}.`);
  }
  await scriviStato(c.cartella, stato);

  // 5. Il ritratto: senza una foto di riferimento il volto cambia a ogni clip.
  if ((await riferimentiAvatar(c, stato.avatar_id)).length > 0) {
    console.log("L'avatar ha già la sua foto di riferimento: niente da generare.");
    return true;
  }
  // Il ritratto lo fa il motore immagini predefinito del catalogo: il
  // preventivo si fa sui crediti che quel motore costa davvero.
  const m = await app.risolviModello({ kind: "image" });
  if (!m.ok) throw new Fermo(`Nessun motore immagini per il ritratto: ${m.error}`);
  const crediti = creditiImmagine(m.modello);
  const perCredito = await app.prezzoUnitario("kie", "credito", oggi());
  if (c.rete.consentiAltri(1) < 1) throw new Fermo("Il tetto di questo comando (--max-task) non lascia avviare il ritratto");
  const conferma = await preventivo(c, [{
    cosa: `ritratto dell'avatar: 1 immagine ${m.modello.model_id} (${crediti ?? "?"} crediti Kie)`,
    euro: crediti != null && perCredito != null ? crediti * perCredito : null,
  }], { comando: "prepara", previsti: 1, riserva: m.modello.stima });
  if (!conferma) return true;
  await istantaneaSaldo(c, "prima del ritratto");
  const partiti = c.rete.taskAvviati();
  let r: Risposta;
  try {
    r = await chiama(app.rotte.avatar, "avatar", { azione: "genera_ritratto", id: stato.avatar_id });
  } finally {
    await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
  }
  richiediOk(r, "avviare il ritratto");
  const jobId = Number(r.json.job_id);
  await registraJob(c, { id: jobId, comando: "prepara", cosa: "ritratto", scena_id: null });
  console.log(`Ritratto avviato: job ${jobId}, l'app ha prenotato ${euro(Number(r.json.stima))} sul tetto. Aspetto…`);
  const esito = (await aspetta(c, [jobId])).get(jobId);
  if (esito?.esito !== "completato") throw new Fermo(`Il ritratto non è uscito: ${esito?.esito ?? "?"}${esito?.errore ? ` (${esito.errore})` : ""}`);
  await istantaneaSaldo(c, "dopo il ritratto");
  const refs = await riferimentiAvatar(c, stato.avatar_id);
  if (refs.length === 0) throw new Fermo("Il ritratto è uscito, ma l'avatar non ha ancora una foto di riferimento");
  console.log(`Ritratto pronto: l'avatar ha ${refs.length} foto di riferimento.`);
  return true;
}

// ── scene: il copione entra nell'ad, una battuta per clip ────────────────────

/**
 * Senza timestamp l'import dell'app fonde le righe vicine in una scena sola:
 * con «---» fra una battuta e l'altra ogni battuta resta una scena, cioè una clip.
 */
const perImport = (righe: string[]) => righe.join("\n---\n");

const contaParole = (t: string) => t.split(/\s+/).filter(Boolean).length;

async function scene(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const righe = battute(brief.copione);

  // 1. Il copione si misura prima di toccare l'ad, con le stesse funzioni dell'app.
  const letto = app.importaCopione(perImport(righe), "it");
  if (letto.scene.length !== righe.length || letto.scene.some((x, i) => !app.stessaBattuta(x.speech, righe[i]))) {
    throw new Fermo(`L'import dell'app legge ${letto.scene.length} scene invece di ${righe.length}: il copione va guardato prima di importarlo.`);
  }
  const stime = righe.map((r) => app.durataTesto(r, "it"));
  const totale = stime.reduce((t, d) => t + d, 0);
  console.log(`Copione: ${righe.length} battute, ${contaParole(righe.join(" "))} parole, circa ${totale.toFixed(1)} s letti (stima dal testo: la misura vera la fanno le voci).`);
  righe.forEach((r, i) => console.log(`  ${String(i + 1).padStart(2)}. ${stime[i].toFixed(1).padStart(4)} s  ${r}`));
  const lunga = brief.omni?.ripresa ? brief.omni : null;
  if (lunga) {
    // La ripresa unica: due battute, la base e il suo allungamento, ognuna dentro i suoi secondi.
    if (righe.length !== 2) throw new Fermo(`La ripresa unica vuole due battute (la base e l'allungamento): il copione ne ha ${righe.length}.`);
    const strette = stime.flatMap((d, i) => (d > lunga.secondi[String(i + 1)] ? [i + 1] : []));
    if (strette.length > 0) throw new Fermo(`Le battute ${strette.join(", ")} non stanno nei secondi chiesti al motore («omni.secondi»).`);
  } else {
    const oltre = stime.flatMap((d, i) => (d > PARLANTE_MAX_S ? [i + 1] : []));
    if (oltre.length > 0) throw new Fermo(`Le battute ${oltre.join(", ")} superano ${PARLANTE_MAX_S} s stimati: InfiniTalk non le regge, vanno spezzate.`);
    const vicine = stime.flatMap((d, i) => (d > BATTUTA_AVVISO_S ? [i + 1] : []));
    if (vicine.length > 0) console.log(`  Attenzione: le battute ${vicine.join(", ")} sono vicine al limite di ${PARLANTE_MAX_S} s per clip.`);
    if (totale < COPIONE_MIN_S || totale > COPIONE_MAX_S) {
      throw new Fermo(`Il copione dura circa ${totale.toFixed(1)} s: per un'ad da 30-40 s deve stare fra ${COPIONE_MIN_S} e ${COPIONE_MAX_S} s stimati.`);
    }
  }

  // 2. Le scene. Se l'ad ha già queste battute non si reimporta: le voci fatte restano.
  const sonoQuelle = (xs: Scena[]) => xs.length === righe.length && xs.every((x, i) => app.stessaBattuta(x.speech ?? "", righe[i]));
  let attuali = madri(await leggiScene(c, s.progetto_id));
  if (sonoQuelle(attuali)) {
    console.log("\nL'ad ha già queste battute: niente da reimportare.");
  } else {
    const r = await chiama(app.rotte.importa, "importa", { progetto_id: s.progetto_id, testo: perImport(righe), sostituisci: true });
    richiediOk(r, "importare il copione");
    console.log(`\nCopione importato: ${String(r.json.scene)} scene, letto ${r.json.lettura === "ai" ? "da Claude" : "con le regole di forma"}.`);
    // «senza timestamp» qui è la norma, e le parole per secondo valgono per le
    // clip che recitano su una durata fissa: in modo voce la clip dura quanto la sua voce.
    const avvisi = ((r.json.avvisi as string[] | undefined) ?? []).filter((x) => !/senza timestamp/i.test(x));
    const ritmo = avvisi.filter((x) => /il budget è/i.test(x));
    for (const a of avvisi.filter((x) => !ritmo.includes(x))) console.log(`  avviso: ${a}`);
    if (ritmo.length > 0) console.log(`  (${ritmo.length} avvisi sulle parole per secondo non valgono qui: in modo voce la clip dura quanto la sua voce.)`);
    attuali = madri(await leggiScene(c, s.progetto_id));
    if (!sonoQuelle(attuali)) throw new Fermo(`Dopo l'import l'ad ha ${attuali.length} battute che non sono quelle del copione: va guardata.`);
  }

  // 3. Ogni battuta: la regia (dove si gira, poi il gesto), le mani libere e la
  // clip mossa dalla voce. La durata stimata vale finché la voce non c'è.
  for (const [i, sc] of attuali.entries()) {
    const corpo: Record<string, unknown> = { azione: "salva", scena_id: sc.id, shot: "libere", audio_mode: "voce" };
    if (brief.regie) corpo.prompt = [brief.ambientazione, brief.regie[i]].filter(Boolean).join(" ");
    if (!sc.audio_url) corpo.durata = Math.max(2, Math.ceil(stime[i]));
    richiediOk(await chiama(app.rotte.scene, "scene", corpo), `salvare la battuta ${i + 1}`);
  }
  const finali = madri(await leggiScene(c, s.progetto_id));
  const senzaRegia = finali.flatMap((x, i) => (x.prompt?.trim() ? [] : [i + 1]));
  if (senzaRegia.length > 0) throw new Fermo(`Le battute ${senzaRegia.join(", ")} sono senza regia: senza Claude le regie vengono dal brief («regie», una per battuta).`);
  const nonVoce = finali.flatMap((x, i) => (x.audio_mode === "voce" ? [] : [i + 1]));
  if (nonVoce.length > 0) throw new Fermo(`Le battute ${nonVoce.join(", ")} non sono in modo voce dopo il salvataggio.`);
  console.log(`Regie ${brief.regie ? "dal brief" : "scritte da Claude"}, mani libere e modo voce su ${finali.length} battute.`);
  return true;
}

// ── voci: ElevenLabs, una battuta alla volta, misurate ───────────────────────

type MisuraVoce = { secondi: number | null; modello: string | null; voice_id: string | null };

/** La voce di una scena: la durata del file (ffprobe), o la fine dell'ultima parola se il file non si legge. */
async function misuraVoce(c: Contesto, scenaId: number, url: string): Promise<MisuraVoce> {
  const { data } = await c.app.db().from("studio_assets").select("model, meta")
    .eq("scene_id", scenaId).eq("brand", c.brief.brand).eq("kind", "audio").eq("url", url)
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const riga = data as { model: string | null; meta: { voice_id?: string; parole?: { a?: number }[] } | null } | null;
  let secondi: number | null;
  try {
    secondi = await durataFile(url);
  } catch {
    const fine = riga?.meta?.parole?.at(-1)?.a;
    secondi = typeof fine === "number" && fine > 0 ? fine : null;
  }
  return { secondi, modello: riga?.model ?? null, voice_id: riga?.meta?.voice_id ?? null };
}

async function voci(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const scene = madri(await leggiScene(c, s.progetto_id));
  if (scene.length === 0) throw new Fermo("L'ad non ha ancora battute: prima «scene».");
  const fuori = scene.flatMap((x, i) => (x.speech?.trim() && x.audio_mode === "voce" ? [] : [i + 1]));
  if (fuori.length > 0) throw new Fermo(`Le battute ${fuori.join(", ")} sono senza testo o non in modo voce: rilancia «scene».`);

  // 1. Le voci che mancano. ElevenLabs è a canone: si contano i caratteri, non gli euro.
  const daFare = scene.filter((x) => !x.audio_url);
  const caratteri = daFare.reduce((t, x) => t + (x.speech ?? "").length, 0);
  console.log(`Voci da fare: ${daFare.length} su ${scene.length}${daFare.length ? `, circa ${caratteri} caratteri del piano ElevenLabs (canone fisso, niente euro), voce ${brief.voce}` : ""}.`);
  if (daFare.length > 0 && c.modo === "vero" && !c.arg.conferma) {
    console.log("\nNiente generato. Per partire: rilancia lo stesso comando con --conferma.");
    return true;
  }
  for (const sc of daFare) {
    const n = scene.indexOf(sc) + 1;
    const t0 = Date.now();
    const r = await app.generaVoceScena(sc.id, { tempi: true });
    const ms = Date.now() - t0;
    if (!r.ok) throw new Fermo(`La voce della battuta ${n} non è uscita: ${r.error}`);
    const url = String(r.audio_url ?? "");
    const m = await misuraVoce(c, sc.id, url);
    await annota(c, {
      tipo: "voce", t: new Date().toISOString(), modo: c.modo, brand: brief.brand, progetto_id: s.progetto_id, scena_id: sc.id,
      caratteri: Number(r.caratteri) || (sc.speech ?? "").length, ms, secondi: m.secondi, modello: m.modello, voice_id: m.voice_id,
    });
    console.log(`  ${String(n).padStart(2)}. voce pronta: ${m.secondi == null ? "durata illeggibile" : `${m.secondi.toFixed(2)} s`} (in ${(ms / 1000).toFixed(1)} s)`);
  }

  // 2. La misura di tutte le voci, anche quelle di un giro prima: la durata
  // della scena segue la voce, perché frame e clip si pagano su quella.
  const ora = madri(await leggiScene(c, s.progetto_id));
  const misure: number[] = [];
  console.log("\nVoci misurate:");
  for (const [i, sc] of ora.entries()) {
    if (!sc.audio_url) throw new Fermo(`La battuta ${i + 1} è ancora senza voce.`);
    const { secondi } = await misuraVoce(c, sc.id, sc.audio_url);
    if (secondi == null) throw new Fermo(`La voce della battuta ${i + 1} non si riesce a misurare.`);
    misure.push(secondi);
    const durata = Math.max(2, Math.ceil(secondi));
    if (Number(sc.duration_s) !== durata) {
      richiediOk(await chiama(app.rotte.scene, "scene", { azione: "salva", scena_id: sc.id, durata }), `salvare la durata della battuta ${i + 1}`);
    }
    console.log(`  ${String(i + 1).padStart(2)}. ${secondi.toFixed(2).padStart(5)} s  ${sc.speech}`);
  }
  const totale = misure.reduce((t, d) => t + d, 0);
  console.log(`  Totale: ${totale.toFixed(1)} s (obiettivo ${VOCE_MIN_S}-${VOCE_MAX_S} s).`);

  // 3. I due cancelli: ogni clip dentro InfiniTalk, l'ad dentro i 30-40 secondi.
  const problemi: string[] = [];
  const oltre = misure.flatMap((d, i) => (d > PARLANTE_MAX_S ? [i + 1] : []));
  if (oltre.length > 0) problemi.push(`le battute ${oltre.join(", ")} superano ${PARLANTE_MAX_S} s e InfiniTalk non le regge`);
  if (totale < VOCE_MIN_S || totale > VOCE_MAX_S) problemi.push(`l'ad dura ${totale.toFixed(1)} s, fuori da ${VOCE_MIN_S}-${VOCE_MAX_S} s`);
  if (problemi.length > 0) {
    const fattore = Math.min(1.2, Math.max(0.7, totale / VOCE_OBIETTIVO_S));
    console.log(`\nNon va: ${problemi.join("; ")}.`);
    console.log(`Prima di toccare il testo: la velocità della voce ElevenLabs (0,7-1,2) a circa ×${fattore.toFixed(2)} di quella di adesso porterebbe l'ad verso ${VOCE_OBIETTIVO_S} s; poi le voci si rifanno.`);
    return false;
  }
  console.log("Durata giusta: ogni battuta sta in una clip e l'ad è fra 30 e 40 secondi.");
  return true;
}

// ── i file dell'app nella cartella del motore ────────────────────────────────

const due = (n: number) => String(n).padStart(2, "0");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Copia un file dell'app (lo storage locale) nella cartella del motore: lì si guarda e si consegna. */
async function scarica(url: string, file: string): Promise<void> {
  const r = await fetch(url);
  if (!r.ok) throw new Fermo(`Non riesco a scaricare ${url}: HTTP ${r.status}`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
}

function estensione(url: string, predefinita: string): string {
  try {
    return path.extname(new URL(url).pathname).toLowerCase() || predefinita;
  } catch {
    return predefinita;
  }
}

function scenaDellaBattuta(scene: Scena[], n: number): Scena {
  const sc = scene[n - 1];
  if (!sc) throw new Fermo(`L'ad ha ${scene.length} battute: la ${n} non c'è.`);
  return sc;
}

type RigaJob = {
  id: number;
  scene_id: number | null;
  status: string;
  model: string | null;
  output: { crediti?: number | null } | null;
  cost_estimate: number | null;
  cost_actual: number | null;
  created_at: string;
  finished_at: string | null;
  error: string | null;
};

const COLONNE_JOB = "id, scene_id, status, model, output, cost_estimate, cost_actual, created_at, finished_at, error";

async function leggiJob(c: Contesto, ids: number[]): Promise<RigaJob[]> {
  if (ids.length === 0) return [];
  const { data, error } = await c.app.db().from("studio_jobs").select(COLONNE_JOB).eq("brand", c.brief.brand).in("id", ids).order("id");
  if (error) throw new Fermo(`Non riesco a leggere i job: ${error.message}`);
  return (data ?? []) as unknown as RigaJob[];
}

/** Quanto è costato un job: i crediti che Kie ha addebitato, in euro col listino di oggi; altrimenti quello che sa l'app. */
function costoJob(r: RigaJob, perCredito: number | null): { crediti: number | null; euro: number | null; fonte: string } {
  const crediti = typeof r.output?.crediti === "number" ? r.output.crediti : null;
  if (crediti != null && perCredito != null) return { crediti, euro: crediti * perCredito, fonte: "crediti Kie" };
  if (r.cost_actual != null) return { crediti, euro: Number(r.cost_actual), fonte: "app" };
  if (r.cost_estimate != null) return { crediti, euro: Number(r.cost_estimate), fonte: "stima" };
  return { crediti, euro: null, fonte: "nessuna" };
}

/** I secondi fra l'avvio di un job e la sua fine. */
const tempoJob = (r: RigaJob) => (r.finished_at ? (Date.parse(r.finished_at) - Date.parse(r.created_at)) / 1000 : null);

// ── immagini: il fotogramma da cui parte ogni clip ───────────────────────────

/**
 * Il frame di ogni battuta: il volto dell'avatar (le sue foto di riferimento),
 * il luogo e il gesto della regia. Senza --battuta fa quelli che mancano; con
 * --battuta N rifà quello della battuta N, finché la battuta non ha la clip.
 */
async function immagini(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  await chiudiAperti(c, s.progetto_id);
  const scene = madri(await leggiScene(c, s.progetto_id));
  if (scene.length === 0) throw new Fermo("L'ad non ha ancora battute: prima «scene».");
  const senzaRegia = scene.flatMap((x, i) => (x.prompt?.trim() ? [] : [i + 1]));
  if (senzaRegia.length > 0) throw new Fermo(`Le battute ${senzaRegia.join(", ")} sono senza regia: rilancia «scene».`);
  const numero = (sc: Scena) => scene.indexOf(sc) + 1;
  // Nella ripresa unica serve un frame solo, quello della base (nessuno se lo
  // porta il brief): chi la continua con Omni Extend non ne usa, e un frame in
  // più si pagherebbe per niente.
  const o = brief.omni;
  const solo = o?.ripresa ? (o.immagine["1"] ? 0 : o.frame["1"] ?? 1) : null;
  const vuole = (i: number) => solo == null || i + 1 === solo;

  let bersagli: Scena[];
  if (c.arg.battuta != null) {
    const sc = scenaDellaBattuta(scene, c.arg.battuta);
    if (sc.video_url) throw new Fermo(`La battuta ${c.arg.battuta} ha già la clip: un frame nuovo la renderebbe sbagliata.`);
    bersagli = [sc];
  } else {
    bersagli = scene.filter((x, i) => !x.start_image_url && vuole(i));
  }

  let ok = true;
  if (bersagli.length === 0) {
    console.log("I frame che servono ci sono già: niente da generare.");
  } else {
    const m = await app.risolviModello({ kind: "image", richiesto: brief.modello_immagine, progettoId: s.progetto_id });
    if (!m.ok) throw new Fermo(`Nessun motore immagini: ${m.error}`);
    const crediti = creditiImmagine(m.modello);
    const perCredito = await app.prezzoUnitario("kie", "credito", oggi());
    const n = bersagli.length;
    if (c.rete.consentiAltri(n) < n) throw new Fermo(`Il tetto di questo comando non lascia avviare ${n} frame (--max-task).`);
    const conferma = await preventivo(c, [{
      cosa: `${n} frame ${m.modello.model_id}, battut${n === 1 ? "a" : "e"} ${bersagli.map(numero).join(", ")} (${crediti ?? "?"} crediti Kie l'uno)`,
      euro: crediti != null && perCredito != null ? n * crediti * perCredito : null,
    }], { comando: "immagini", previsti: n, riserva: n * m.modello.stima });
    if (!conferma) return true;
    await istantaneaSaldo(c, "prima dei frame");
    const partiti = c.rete.taskAvviati();
    const avviati: number[] = [];
    try {
      for (const sc of bersagli) {
        const r = await app.generaImmagineScena(sc.id, { modello: m.modello.model_id });
        if (!r.ok) {
          console.log(`  battuta ${numero(sc)}: non partita (${r.error})`);
          ok = false;
          continue;
        }
        const jobId = Number(r.job_id);
        avviati.push(jobId);
        await registraJob(c, { id: jobId, comando: "immagini", cosa: `frame battuta ${numero(sc)}`, scena_id: sc.id });
      }
    } finally {
      await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
    }
    if (avviati.length > 0) {
      console.log(`${avviati.length} frame avviati: aspetto…`);
      const esiti = await aspetta(c, avviati);
      for (const r of await leggiJob(c, avviati)) {
        const e = esiti.get(r.id);
        const k = costoJob(r, perCredito);
        const sc = scene.find((x) => x.id === r.scene_id);
        const t = tempoJob(r);
        console.log(`  battuta ${sc ? numero(sc) : "?"}: ${e?.esito ?? r.status}${e?.errore ? ` (${e.errore})` : ""} · ${k.crediti ?? "?"} crediti · ${euro(k.euro)} · ${t == null ? "?" : `${Math.round(t)} s`}`);
        if (e?.esito !== "completato") ok = false;
      }
    }
    await istantaneaSaldo(c, "dopo i frame");
  }

  // I frame nella cartella del motore, da guardare prima di pagare le clip.
  const ora = madri(await leggiScene(c, s.progetto_id));
  const mancano: number[] = [];
  for (const [i, sc] of ora.entries()) {
    if (!sc.start_image_url) {
      if (vuole(i)) mancano.push(i + 1);
      continue;
    }
    await scarica(sc.start_image_url, path.join(c.cartella, "frame", `battuta-${due(i + 1)}${estensione(sc.start_image_url, ".png")}`));
  }
  const attesi = ora.filter((_, i) => vuole(i)).length;
  console.log(`\nFrame in ${path.join(c.cartella, "frame")}: ${attesi - mancano.length} su ${attesi}${mancano.length ? ` (mancano le battute ${mancano.join(", ")})` : ""}.`);
  return ok && (c.arg.battuta != null || mancano.length === 0);
}

// ── confronta: la stessa battuta detta da più motori ─────────────────────────

/**
 * La stessa battuta, con la stessa voce e lo stesso frame, fatta parlare da
 * ogni motore in un'ad a parte: l'ad vera non si tocca. Le clip partono
 * insieme e il vincitore non si applica da solo: si guardano e si sceglie.
 */
async function confronta(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const n = c.arg.battuta;
  if (n == null) throw new Fermo("«confronta» vuole --battuta N: la stessa battuta per tutti i motori.");
  const madre = scenaDellaBattuta(madri(await leggiScene(c, s.progetto_id)), n);
  if (!madre.audio_url) throw new Fermo(`La battuta ${n} è senza voce: prima «voci».`);
  if (!madre.start_image_url) throw new Fermo(`La battuta ${n} è senza frame: prima «immagini --battuta ${n}».`);
  if (!madre.prompt?.trim() || !madre.speech?.trim()) throw new Fermo(`La battuta ${n} è senza testo o senza regia: rilancia «scene».`);
  const { secondi } = await misuraVoce(c, madre.id, madre.audio_url);
  if (secondi == null) throw new Fermo(`La voce della battuta ${n} non si riesce a misurare.`);
  const durataScena = Math.max(2, Math.ceil(secondi));

  // 1. I motori, dal catalogo del brand: devono far parlare un'immagine e reggere questa voce.
  const motori: Modello[] = [];
  for (const id of c.arg.modelli ?? MOTORI_CONFRONTO) {
    const r = await app.risolviModello({ kind: "video", richiesto: id });
    if (!r.ok) throw new Fermo(`Il motore «${id}» non si può usare: ${r.error}`);
    if (r.modello.model_id !== id) throw new Fermo(`Ho chiesto «${id}» e il catalogo del brand risponde «${r.modello.model_id}».`);
    if (!eParlante(r.modello)) throw new Fermo(`«${id}» non fa parlare un'immagine su una voce.`);
    const fuori = durataFuoriLimiti(r.modello, secondi, r.modello.label);
    if (fuori) throw new Fermo(`Battuta ${n}: ${fuori}`);
    motori.push(r.modello);
  }

  // 2. L'ad del confronto, con lo stesso avatar: le scene di prova non entrano nell'ad vera.
  let conf = s.confronto ?? null;
  if (conf) {
    const { data } = await app.db().from("studio_projects").select("id").eq("id", conf.progetto_id).eq("brand", brief.brand).maybeSingle();
    if (!data || conf.battuta !== n) conf = null;
  }
  if (!conf) {
    const pr = await chiama(app.rotte.progetto, "progetto", {
      nome: `${brief.nome_ad} · confronto motori, battuta ${n}`,
      avatar_id: s.avatar_id,
      stile: "ugc",
      formato: "9:16",
      lingua: "it",
      voce: brief.voce,
      scheletro: false,
    });
    richiediOk(pr, "creare l'ad del confronto");
    conf = { progetto_id: Number(pr.json.id), battuta: n, scene: {} };
    s.confronto = conf;
    await scriviStato(c.cartella, s);
    console.log(`Ad del confronto: id ${conf.progetto_id}.`);
  }
  await chiudiAperti(c, conf.progetto_id);

  // 3. Una scena per motore: stessa battuta, stessa regia, stessa voce, stesso frame.
  const esistenti = new Map((await leggiScene(c, conf.progetto_id)).map((x) => [x.id, x]));
  const daFare: { m: Modello; sid: number }[] = [];
  for (const m of motori) {
    let sid: number | undefined = conf.scene[m.model_id];
    const sc = sid != null ? esistenti.get(sid) : undefined;
    if (sc?.video_url && sc.audio_url === madre.audio_url && sc.start_image_url === madre.start_image_url) {
      console.log(`${m.label}: la clip c'è già.`);
      continue;
    }
    if (!sc) {
      const r = await chiama(app.rotte.scene, "scene", { azione: "aggiungi", progetto_id: conf.progetto_id });
      richiediOk(r, `aggiungere la scena di ${m.label}`);
      sid = Number(r.json.id);
      conf.scene[m.model_id] = sid;
      await scriviStato(c.cartella, s);
    }
    if (sid == null) throw new Error("scena del confronto senza id");
    // Prima testo e regia, poi voce e frame: cambiare la battuta stacca la voce.
    richiediOk(await chiama(app.rotte.scene, "scene", {
      azione: "salva", scena_id: sid, speech: madre.speech, prompt: madre.prompt, shot: "libere", audio_mode: "voce", durata: durataScena,
    }), `preparare la scena di ${m.label}`);
    richiediOk(await chiama(app.rotte.scene, "scene", {
      azione: "salva", scena_id: sid, audio_url: madre.audio_url, start_image_url: madre.start_image_url,
    }), `dare voce e frame alla scena di ${m.label}`);
    daFare.push({ m, sid });
  }
  const pronte = new Map((await leggiScene(c, conf.progetto_id)).map((x) => [x.id, x]));
  for (const { m, sid } of daFare) {
    const x = pronte.get(sid);
    if (!x || x.audio_url !== madre.audio_url || x.start_image_url !== madre.start_image_url || x.audio_mode !== "voce" || x.speech?.trim() !== madre.speech?.trim()) {
      throw new Fermo(`La scena di ${m.label} non ha la voce, il frame o il testo della battuta ${n}: va guardata prima di pagare.`);
    }
  }

  // 4. Le clip, tutte insieme: si paga solo dopo il preventivo.
  let ok = true;
  const perCredito = await app.prezzoUnitario("kie", "credito", oggi());
  if (daFare.length > 0) {
    const k = daFare.length;
    if (c.rete.consentiAltri(k) < k) throw new Fermo(`Il tetto di questo comando non lascia avviare ${k} clip (--max-task).`);
    const conferma = await preventivo(c, daFare.map(({ m }) => {
      const cr = creditiClip(m, secondi);
      return {
        cosa: `${m.label}: ${Math.ceil(secondi)} s × ${creditiParlante(m).alSecondo ?? "?"} crediti = ${cr ?? "?"} crediti Kie`,
        euro: cr != null && perCredito != null ? cr * perCredito : null,
      };
    }), { comando: "confronta", previsti: k, riserva: daFare.reduce((t, x) => t + riservaClip(x.m, durataScena), 0) });
    if (!conferma) return true;
    await istantaneaSaldo(c, "prima del confronto");
    const partiti = c.rete.taskAvviati();
    const avviati: number[] = [];
    try {
      for (const { m, sid } of daFare) {
        const r = await app.generaVideoScena(sid, { modello: m.model_id });
        if (!r.ok) {
          console.log(`  ${m.label}: non partito (${r.error})`);
          ok = false;
          continue;
        }
        // L'app può rispondere col model_id, con l'id della riga del catalogo o col suo nome.
        if (r.modello != null && ![m.model_id, String(m.id), m.label].includes(String(r.modello))) {
          console.log(`  attenzione: ${m.label} è partito come «${String(r.modello)}»`);
        }
        const avvisi = (Array.isArray(r.avviso) ? r.avviso : [r.avviso]).filter((x): x is string => typeof x === "string" && x.trim() !== "");
        for (const a of avvisi) console.log(`  ${m.label}: ${a}`);
        const jobId = Number(r.job_id);
        avviati.push(jobId);
        await registraJob(c, { id: jobId, comando: "confronta", cosa: `clip ${m.model_id}, battuta ${n}`, scena_id: sid });
      }
    } finally {
      await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
    }
    if (avviati.length > 0) {
      console.log(`${avviati.length} clip avviate insieme: aspetto (qualche minuto)…`);
      await aspetta(c, avviati);
    }
    await istantaneaSaldo(c, "dopo il confronto");
  }

  // 5. Per ogni motore: com'è andata, quanto è costato, quanto ci ha messo, e la clip.
  const finali = new Map((await leggiScene(c, conf.progetto_id)).map((x) => [x.id, x]));
  const cartella = path.join(c.cartella, "confronto");
  await mkdir(cartella, { recursive: true });
  const righe: Record<string, unknown>[] = [];
  console.log(`\nConfronto sulla battuta ${n} (${secondi.toFixed(2)} s di voce): «${madre.speech}»`);
  for (const m of motori) {
    const sid = conf.scene[m.model_id];
    const sc = sid != null ? finali.get(sid) : undefined;
    const { data } = await app.db().from("studio_jobs").select(COLONNE_JOB).eq("brand", brief.brand)
      .eq("scene_id", sid ?? -1).eq("kind", "video").order("id", { ascending: false }).limit(1).maybeSingle();
    const j = data as unknown as RigaJob | null;
    const k = j ? costoJob(j, perCredito) : null;
    const t = j ? tempoJob(j) : null;
    let file: string | null = null;
    if (sc?.video_url) {
      file = path.join(cartella, `battuta-${due(n)}-${slug(m.model_id)}${estensione(sc.video_url, ".mp4")}`);
      await scarica(sc.video_url, file);
    } else {
      ok = false;
    }
    const com = sc?.video_url ? "pronta" : `nessuna clip (${j?.status ?? "mai partita"}${j?.error ? `: ${j.error}` : ""})`;
    console.log(`  • ${m.label}: ${com} · ${k?.crediti ?? "?"} crediti · ${euro(k?.euro)} · ${t == null ? "?" : `${Math.round(t)} s`}${file ? `\n    ${file}` : ""}`);
    righe.push({
      motore: m.model_id, nome: m.label, scena_id: sid ?? null, job_id: j?.id ?? null, stato: j?.status ?? null, errore: j?.error ?? null,
      crediti: k?.crediti ?? null, euro: k?.euro ?? null, fonte_costo: k?.fonte ?? null, secondi_generazione: t, file,
    });
  }
  await writeFile(path.join(cartella, "esito.json"), JSON.stringify({
    battuta: n, testo: madre.speech, voce_s: secondi, progetto_id: conf.progetto_id, t: new Date().toISOString(), motori: righe,
  }, null, 2) + "\n");
  console.log("\nIl vincitore non si applica da solo: si guardano le clip e si sceglie (modello_clip in brief.json).");
  return ok;
}

// ── personaggio: volto e voce dell'avatar presso Gemini Omni ─────────────────

/**
 * Gemini Omni tiene lo stesso volto e la stessa voce da una clip all'altra con
 * un «personaggio» registrato presso di lui: le foto di riferimento
 * dell'avatar più una voce fatta da un preset. Si crea una volta, gratis e
 * senza task (il saldo si legge prima e dopo per provarlo); l'id vale solo per
 * l'account Kie che l'ha creato.
 */
async function personaggio(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const o = brief.omni;
  if (!o) throw new Fermo("brief.json non ha «omni»: serve il preset della voce (per esempio «sulafat»).");
  if (s.omni && s.omni.avatar_id === s.avatar_id && s.omni.preset === o.preset && !c.arg.nuovo) {
    console.log(`Il personaggio Omni c'è già: ${s.omni.personaggio} (voce ${s.omni.voce}, preset ${s.omni.preset}). Per rifarlo: --nuovo.`);
    return true;
  }
  const refs = (await riferimentiAvatar(c, s.avatar_id)).slice(0, 2);
  if (refs.length === 0) throw new Fermo("L'avatar non ha foto di riferimento: prima «prepara».");
  const prima = await saldoAdesso(c);
  const v = await app.creaVoceOmni({
    preset: o.preset, nome: `${brief.avatar.nome} · voce`,
    descrizione: o.descrizione_voce ?? undefined, esempio: o.esempio ?? undefined,
  });
  if (!v.ok) throw new Fermo(`La voce Omni non è stata creata: ${v.error}`);
  const p = await app.creaPersonaggioOmni({ descrizione: brief.avatar.descrizione, immagini: refs, voci: [v.id], nome: brief.avatar.nome });
  if (!p.ok) throw new Fermo(`Il personaggio Omni non è stato creato: ${p.error}`);
  const dopo = await saldoAdesso(c);
  s.omni = { voce: v.id, personaggio: p.id, preset: o.preset, avatar_id: s.avatar_id, t: new Date().toISOString() };
  await scriviStato(c.cartella, s);
  console.log(`Personaggio Omni pronto: ${p.id} (voce ${v.id}, preset ${o.preset}, ${refs.length} foto dell'avatar).`);
  if (prima != null && dopo != null && dopo !== prima) {
    console.log(`  Attenzione: il saldo Kie è passato da ${prima} a ${dopo} crediti, e la creazione doveva essere gratis.`);
    return false;
  }
  console.log(`  Saldo Kie ${dopo ?? "non leggibile"}${dopo != null && dopo === prima ? ", invariato: non è costato niente" : ""}.`);
  return true;
}

// ── clip: Gemini Omni, la voce la fa il motore ───────────────────────────────

/** I secondi chiesti a Omni per una battuta: la voce ElevenLabs × il ritmo, più il respiro; il brief può fissarli. */
function secondiOmni(o: BriefOmni, n: number, voceS: number): number {
  const fisso = o.secondi[String(n)];
  if (fisso != null) return fisso;
  return Math.min(OMNI_MAX_S, Math.max(OMNI_MIN_S, Math.ceil(voceS * o.ritmo + OMNI_MARGINE_S)));
}

/** L'ultima clip chiesta per una scena. */
async function ultimoJobVideo(c: Contesto, sid: number): Promise<RigaJob | null> {
  const { data } = await c.app.db().from("studio_jobs").select(COLONNE_JOB).eq("brand", c.brief.brand)
    .eq("scene_id", sid).eq("kind", "video").order("id", { ascending: false }).limit(1).maybeSingle();
  return (data as unknown as RigaJob | null) ?? null;
}

const hashFile = async (file: string) => createHash("sha256").update(await readFile(file)).digest("hex");

/**
 * Le clip dell'ad con Gemini Omni: ogni battuta parla con la voce del
 * personaggio Omni (audio nativo), partendo dal suo frame. Senza opzioni fa
 * quelle che mancano; con --battuta N o --battute a,b fa (o rifà) quelle. Alla
 * fine si verifica che le battute non chieste abbiano ancora la clip di prima.
 */
async function clip(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const o = brief.omni;
  if (!o) throw new Fermo("brief.json non ha «omni»: serve il preset della voce.");
  const so = s.omni;
  if (!so || so.avatar_id !== s.avatar_id) throw new Fermo("Manca il personaggio Omni di quest'avatar: prima «personaggio».");
  await chiudiAperti(c, s.progetto_id);
  const scene = madri(await leggiScene(c, s.progetto_id));
  if (scene.length === 0) throw new Fermo("L'ad non ha ancora battute: prima «scene».");
  const numero = (sc: Scena) => scene.indexOf(sc) + 1;
  const scelte = c.arg.battute ?? (c.arg.battuta != null ? [c.arg.battuta] : null);
  // Nella ripresa unica «clip» di suo fa solo la base: la seconda battuta la
  // attacca «allunga». Chiesta per numero si fa a sé: è il ripiego.
  const bersagli = scelte
    ? scelte.map((n) => scenaDellaBattuta(scene, n))
    : scene.filter((x, i) => !x.video_url && (!o.ripresa || i === 0));

  // 1. Ogni bersaglio: testo, regia, frame (il suo, o quello di un'altra
  // battuta se lo dice «omni.frame»), e i secondi dalla voce ElevenLabs misurata.
  const piano: { sc: Scena; n: number; voceS: number; secondi: number; frame: string; frameDa: number | null; scelto: boolean }[] = [];
  for (const sc of bersagli) {
    const n = numero(sc);
    if (!sc.speech?.trim() || !sc.prompt?.trim()) throw new Fermo(`La battuta ${n} è senza testo o senza regia: rilancia «scene».`);
    const scelta = o.immagine[String(n)] ?? null;
    const frameDa = scelta != null ? null : o.frame[String(n)] ?? null;
    const frame = scelta ?? (frameDa == null ? sc.start_image_url : scenaDellaBattuta(scene, frameDa).start_image_url);
    if (!frame) throw new Fermo(`La battuta ${n} è senza frame: prima «immagini --battuta ${frameDa ?? n}».`);
    let voceS: number | null = sc.audio_url ? (await misuraVoce(c, sc.id, sc.audio_url)).secondi : null;
    if (voceS == null) voceS = app.durataTesto(sc.speech, "it");
    piano.push({ sc, n, voceS, secondi: secondiOmni(o, n, voceS), frame, frameDa, scelto: scelta != null });
  }

  // 2. Il motore dal catalogo del brand, e il suo prezzo al secondo.
  const m = await app.risolviModello({ kind: "video", richiesto: MODELLO_OMNI, progettoId: s.progetto_id });
  if (!m.ok) throw new Fermo(`Il motore delle clip non si può usare: ${m.error}`);
  if (m.modello.model_id !== MODELLO_OMNI) throw new Fermo(`Ho chiesto «${MODELLO_OMNI}» e il catalogo del brand risponde «${m.modello.model_id}».`);
  const risoluzione = typeof m.modello.extra?.resolution === "string" ? m.modello.extra.resolution : null;
  const alSecondo = risoluzione ? CREDITI_OMNI_AL_SECONDO[risoluzione] ?? null : null;
  if (risoluzione !== o.risoluzione) {
    throw new Fermo(`Il catalogo del brand gira a ${risoluzione ?? "risoluzione ignota"} e brief.json chiede ${o.risoluzione}: rilancia «prepara».`);
  }
  const perCredito = await app.prezzoUnitario("kie", "credito", oggi());

  // 3. Le scene in modo «parlata»: la voce la fa Omni. Al fornitore va un
  // secondo in più della durata della scena (jobs.ts), quindi si salva secondi − 1.
  for (const p of piano) {
    richiediOk(await chiama(app.rotte.scene, "scene", {
      azione: "salva", scena_id: p.sc.id, audio_mode: "parlata", durata: p.secondi - 1, start_image_url: p.frame,
    }), `preparare la battuta ${p.n}`);
  }
  const salvate = new Map((await leggiScene(c, s.progetto_id)).map((x) => [x.id, x]));
  for (const p of piano) {
    const x = salvate.get(p.sc.id);
    if (!x || x.audio_mode !== "parlata" || Number(x.duration_s) !== p.secondi - 1 || x.start_image_url !== p.frame) {
      throw new Fermo(`La battuta ${p.n} non risulta in modo parlata da ${p.secondi - 1} s e col suo frame dopo il salvataggio: va guardata prima di pagare.`);
    }
  }

  // 4. Il preventivo, poi le clip tutte insieme.
  let ok = true;
  const prima = new Map(scene.map((x) => [x.id, x.video_url]));
  if (piano.length > 0) {
    const k = piano.length;
    if (c.rete.consentiAltri(k) < k) throw new Fermo(`Il tetto di questo comando non lascia avviare ${k} clip (--max-task).`);
    const conferma = await preventivo(c, piano.map((p) => {
      const cr = alSecondo != null ? p.secondi * alSecondo : null;
      return {
        cosa: `Battuta ${p.n}: ${p.secondi} s × ${alSecondo ?? "?"} crediti = ${cr ?? "?"} crediti Kie, ${risoluzione ?? "risoluzione ignota"}${p.sc.video_url ? " (rifà la clip che c'è)" : ""}${p.frameDa != null ? `, dal frame della battuta ${p.frameDa}` : ""}${p.scelto ? ", dall'immagine indicata nel brief" : ""}${o.ripresa ? ", ripresa unica senza stacchi" : ""}`,
        euro: cr != null && perCredito != null ? cr * perCredito : null,
      };
    }), { comando: "clip", previsti: k, riserva: piano.reduce((t, p) => t + riservaClip(m.modello, p.secondi - 1), 0) });
    if (!conferma) return true;
    await istantaneaSaldo(c, "prima delle clip");
    const partiti = c.rete.taskAvviati();
    const avviati: number[] = [];
    try {
      for (const p of piano) {
        const r = await app.generaVideoScena(p.sc.id, { modello: m.modello.model_id, personaggi: [so.personaggio], movimento: !o.ripresa });
        if (!r.ok) {
          console.log(`  battuta ${p.n}: non partita (${r.error})`);
          ok = false;
          continue;
        }
        if (r.strada !== "nativa" || r.doppiata) {
          console.log(`  attenzione: la battuta ${p.n} è partita sulla strada «${String(r.strada)}», non con la voce di Omni`);
          ok = false;
        }
        const avvisi = (Array.isArray(r.avviso) ? r.avviso : [r.avviso]).filter((x): x is string => typeof x === "string" && x.trim() !== "");
        for (const a of avvisi) console.log(`  battuta ${p.n}: ${a}`);
        const jobId = Number(r.job_id);
        avviati.push(jobId);
        await registraJob(c, { id: jobId, comando: "clip", cosa: `clip ${m.modello.model_id}, battuta ${p.n}`, scena_id: p.sc.id });
      }
    } finally {
      await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
    }
    if (avviati.length > 0) {
      console.log(`${avviati.length} clip avviate insieme: aspetto (qualche minuto)…`);
      await aspetta(c, avviati);
    }
    await istantaneaSaldo(c, "dopo le clip");
  }

  // 5. Le clip nella cartella del motore, con l'esito.
  const esitoOk = await scriviEsitoClip(c, {
    progettoId: s.progetto_id, motore: m.modello.model_id, personaggio: so.personaggio, perCredito, prima,
    chieste: piano.map((p) => ({ sceneId: p.sc.id, frame: p.frame, frameDa: p.frameDa })),
  });
  return ok && esitoOk;
}

/**
 * Le clip dell'ad nella cartella del motore, con durata, costo e tempo di
 * ognuna, in clip/esito.json; e la prova che le battute non chieste hanno
 * ancora la clip di prima. Torna false se una chiesta è senza clip o se
 * un'altra è cambiata.
 */
async function scriviEsitoClip(c: Contesto, o: {
  progettoId: number; motore: string; personaggio: string; perCredito: number | null;
  chieste: { sceneId: number; frame: string | null; frameDa: number | null }[];
  prima: Map<number, string | null>;
}): Promise<boolean> {
  let ok = true;
  const finali = madri(await leggiScene(c, o.progettoId));
  const cartella = path.join(c.cartella, "clip");
  await mkdir(cartella, { recursive: true });
  const fileEsito = path.join(cartella, "esito.json");
  let vecchie: Record<string, unknown>[] = [];
  try {
    vecchie = (JSON.parse(await readFile(fileEsito, "utf8")) as { battute?: Record<string, unknown>[] }).battute ?? [];
  } catch {
    vecchie = [];
  }
  const toccate = new Set(o.chieste.map((p) => p.sceneId));
  const cambiate: number[] = [];
  const righe: Record<string, unknown>[] = [];
  console.log("\nClip:");
  for (const [i, sc] of finali.entries()) {
    const n = i + 1;
    if (!toccate.has(sc.id) && o.prima.has(sc.id) && o.prima.get(sc.id) !== sc.video_url) cambiate.push(n);
    const j = await ultimoJobVideo(c, sc.id);
    const k = j ? costoJob(j, o.perCredito) : null;
    const t = j ? tempoJob(j) : null;
    let file: string | null = null;
    let durata: number | null = null;
    let sha: string | null = null;
    if (sc.video_url) {
      file = path.join(cartella, `battuta-${due(n)}${estensione(sc.video_url, ".mp4")}`);
      const vecchia = vecchie.find((x) => x.battuta === n);
      const c1 = await dimensione(file);
      if (vecchia?.video_url && vecchia.video_url !== sc.video_url && c1 > 0) {
        await rename(file, path.join(cartella, `battuta-${due(n)}-prima-${Date.now()}${path.extname(file)}`));
      }
      if (vecchia?.video_url !== sc.video_url || c1 === 0) await scarica(sc.video_url, file);
      try {
        durata = await durataFile(file);
      } catch {
        durata = null;
      }
      sha = await hashFile(file);
    } else if (toccate.has(sc.id)) {
      ok = false;
    }
    if (toccate.has(sc.id) || sc.video_url) {
      const com = sc.video_url ? `pronta${durata != null ? `, ${durata.toFixed(2)} s` : ""}` : `nessuna clip (${j?.status ?? "mai partita"}${j?.error ? `: ${j.error}` : ""})`;
      console.log(`  ${String(n).padStart(2)}. ${com} · ${k?.crediti ?? "?"} crediti · ${euro(k?.euro)} · ${t == null ? "?" : `${Math.round(t)} s`}${toccate.has(sc.id) ? "" : " (non toccata)"}${file ? `\n      ${file}` : ""}`);
    }
    const rifatta = o.chieste.find((p) => p.sceneId === sc.id);
    const vecchiaRiga = vecchie.find((x) => x.battuta === n);
    righe.push({
      battuta: n, testo: sc.speech, scena_id: sc.id, video_url: sc.video_url, file, durata_s: durata, sha256: sha,
      frame_url: rifatta ? rifatta.frame : vecchiaRiga?.frame_url ?? sc.start_image_url,
      frame_da: rifatta ? rifatta.frameDa : vecchiaRiga?.frame_da ?? null,
      secondi_motore: sc.audio_mode === "parlata" && sc.duration_s != null ? Number(sc.duration_s) + 1 : null,
      job_id: j?.id ?? null, stato: j?.status ?? null, errore: j?.error ?? null,
      crediti: k?.crediti ?? null, euro: k?.euro ?? null, fonte_costo: k?.fonte ?? null, secondi_generazione: t,
    });
  }
  await writeFile(fileEsito, JSON.stringify({
    progetto_id: o.progettoId, motore: o.motore, personaggio: o.personaggio, t: new Date().toISOString(), battute: righe,
  }, null, 2) + "\n");
  if (cambiate.length > 0) {
    console.log(`\nAttenzione: le battute ${cambiate.join(", ")} non erano chieste e la loro clip è cambiata.`);
    ok = false;
  } else if (o.chieste.length > 0) {
    console.log(`\nLe battute non chieste hanno ancora la clip di prima (${finali.length - o.chieste.length} su ${finali.length}).`);
  }
  console.log(`Clip in ${cartella}.`);
  return ok;
}

// ── allunga: la seconda parte della ripresa, in coda alla prima ──────────────

/** Il testo dell'allungamento: la stessa ripresa che va avanti, con la battuta parola per parola. */
function promptEstensione(regia: string, battuta: string): string {
  const parole = battuta.trim();
  return [
    "The scene continues with no pause at all: the same person starts speaking again immediately, within the first half second, looking straight into the lens.",
    regia.trim(),
    `Their mouth movements must perfectly sync to them saying the exact words, in ITALIAN: "${parole}".`,
    `Dialogue / audio script: "${parole}".`,
    "VOICE: exactly the same voice as before: same timbre, accent, tone, pace and loudness. A native Italian speaker, natural conversational delivery, brisk and confident, no dramatic pauses between words.",
    "Same face, same hair, same clothing, same place, same framing and same light as before.",
    "One continuous shot: no cuts, no zoom, no push-in, no on-screen text or subtitles, no logos, no music.",
  ].join("\n\n");
}

/**
 * La ripresa unica: la battuta 2 si attacca in coda alla clip della battuta 1
 * con Omni Extend, senza stacchi. La clip che torna è la ripresa intera e resta
 * sulla battuta 2; la battuta 1 non si tocca. Rilanciato, rifà l'allungamento.
 */
async function allunga(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const { app, brief } = c;
  const o = brief.omni;
  if (!o?.ripresa) throw new Fermo("«allunga» vale solo per la ripresa unica: in brief.json serve «omni.ripresa».");
  if (o.risoluzione !== "720p") throw new Fermo(`Omni Extend parte da una clip a 720p, e brief.json dice ${o.risoluzione}.`);
  const so = s.omni;
  if (!so || so.avatar_id !== s.avatar_id) throw new Fermo("Manca il personaggio Omni di quest'avatar: prima «personaggio».");
  await chiudiAperti(c, s.progetto_id);
  const scene = madri(await leggiScene(c, s.progetto_id));
  if (scene.length !== 2) throw new Fermo(`La ripresa unica ha due battute e l'ad ne ha ${scene.length}: rilancia «scene».`);
  const [prima1, seconda] = scene;
  if (!seconda.speech?.trim() || !seconda.prompt?.trim()) throw new Fermo("La battuta 2 è senza testo o senza regia: rilancia «scene».");
  const secondi = o.secondi["2"];
  if (secondi == null) throw new Fermo("brief.json non dice quanti secondi aggiungere: «omni.secondi.2».");

  // La clip da cui si parte: l'ultima riuscita della battuta 1, di Omni 1.2 Flash, al massimo 15 secondi.
  const { data } = await app.db().from("studio_jobs").select("id, external_id, model")
    .eq("brand", brief.brand).eq("scene_id", prima1.id).eq("kind", "video").eq("status", "done")
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const sorgente = data as { id: number; external_id: string | null; model: string | null } | null;
  if (!sorgente || !prima1.video_url) throw new Fermo("La battuta 1 non ha una clip pronta: prima «clip».");
  if (sorgente.model !== MODELLO_OMNI) throw new Fermo(`La clip della battuta 1 è di «${sorgente.model}»: si allunga solo una clip di ${MODELLO_OMNI}.`);
  if (!sorgente.external_id) throw new Fermo("La clip della battuta 1 non ha l'id del fornitore: va rifatta con «clip --battuta 1».");
  const fileBase = path.join(c.cartella, "clip", `battuta-01${estensione(prima1.video_url, ".mp4")}`);
  if ((await dimensione(fileBase)) === 0) throw new Fermo(`Manca ${fileBase}: rilancia «clip» (non rigenera, scarica).`);
  const durataBase = await durataFile(fileBase);
  if (durataBase > 15.5) throw new Fermo(`La clip della battuta 1 dura ${durataBase.toFixed(2)} s: si allunga solo fino a 15.`);

  const m = await app.risolviModello({ kind: "video", richiesto: app.modelloEstensione, progettoId: s.progetto_id });
  if (!m.ok) throw new Fermo(`L'allungamento non si può usare: ${m.error} (rilancia «prepara»).`);
  if (m.modello.model_id !== app.modelloEstensione) throw new Fermo(`Ho chiesto «${app.modelloEstensione}» e il catalogo del brand risponde «${m.modello.model_id}».`);
  const alSecondo = CREDITI_OMNI_AL_SECONDO[o.risoluzione] ?? null;
  const perCredito = await app.prezzoUnitario("kie", "credito", oggi());

  // La battuta 2 in modo «parlata», con i secondi nuovi (jobs.ts ne conta uno in più della durata).
  richiediOk(await chiama(app.rotte.scene, "scene", {
    azione: "salva", scena_id: seconda.id, audio_mode: "parlata", durata: secondi - 1,
  }), "preparare la battuta 2");

  if (c.rete.consentiAltri(1) < 1) throw new Fermo("Il tetto di questo comando non lascia avviare l'allungamento (--max-task).");
  const peggio = alSecondo != null ? (Math.round(durataBase) + secondi) * alSecondo : null;
  const meglio = alSecondo != null ? secondi * alSecondo : null;
  const conferma = await preventivo(c, [{
    cosa: `Allungamento: +${secondi} s in coda alla battuta 1 (${durataBase.toFixed(2)} s), ${o.risoluzione}. Al massimo ${peggio ?? "?"} crediti Kie; ${meglio ?? "?"} se Kie conta solo i secondi nuovi${seconda.video_url ? " (rifà l'allungamento che c'è)" : ""}`,
    euro: peggio != null && perCredito != null ? peggio * perCredito : null,
  }], { comando: "allunga", previsti: 1, riserva: m.modello.stima });
  if (!conferma) return true;

  const prima = new Map(scene.map((x) => [x.id, x.video_url]));
  const prompt = promptEstensione(seconda.prompt, seconda.speech);
  await istantaneaSaldo(c, "prima dell'allungamento");
  const partiti = c.rete.taskAvviati();
  let jobId: number | null = null;
  try {
    const r = await app.avviaEstensione({ taskId: sorgente.external_id, prompt, secondi, projectId: s.progetto_id, sceneId: seconda.id });
    if (!r.ok) {
      console.log(`  l'allungamento non è partito: ${r.error}`);
    } else {
      jobId = r.job_id;
      await registraJob(c, { id: jobId, comando: "allunga", cosa: `allungamento battuta 2 (+${secondi} s sulla battuta 1)`, scena_id: seconda.id });
    }
  } finally {
    await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
  }
  if (jobId == null) return false;
  console.log("Allungamento avviato: aspetto (qualche minuto)…");
  await aspetta(c, [jobId]);
  await istantaneaSaldo(c, "dopo l'allungamento");

  const fine = await ultimoJobVideo(c, seconda.id);
  const ok = await scriviEsitoClip(c, {
    progettoId: s.progetto_id, motore: m.modello.model_id, personaggio: so.personaggio, perCredito, prima,
    chieste: [{ sceneId: seconda.id, frame: null, frameDa: 1 }],
  });
  if (fine?.id !== jobId || fine.status !== "done") {
    console.log("L'allungamento non è riuscito: se ce n'era uno buono, resta quello.");
    return false;
  }
  // Si scrive solo quando riesce: dice quale base è dentro la ripresa che si monta.
  await writeFile(path.join(c.cartella, "clip", "estensione.json"), JSON.stringify({
    progetto_id: s.progetto_id, job_id: jobId, stato: fine.status, sorgente_job: sorgente.id,
    sorgente_task: sorgente.external_id, secondi_chiesti: secondi, prompt, t: new Date().toISOString(),
  }, null, 2) + "\n");
  console.log("La ripresa intera è la clip della battuta 2.");
  return ok;
}

// ── monta: l'ad finita, in locale con ffmpeg ─────────────────────────────────

type RigaEsitoClip = {
  battuta: number;
  video_url: string | null;
  file: string | null;
  sha256: string | null;
  durata_s: number | null;
  frame_url: string | null;
  job_id: number | null;
};

/** L'esito dell'ultimo «clip»: quali file, di quali generazioni, compongono l'ad. */
async function leggiEsitoClip(c: Contesto, progettoId: number): Promise<RigaEsitoClip[]> {
  let testo: string;
  try {
    testo = await readFile(path.join(c.cartella, "clip", "esito.json"), "utf8");
  } catch {
    throw new Fermo("Non trovo clip/esito.json: prima «clip».");
  }
  const e = JSON.parse(testo) as { progetto_id?: number; battute?: RigaEsitoClip[] };
  if (e.progetto_id !== progettoId || !e.battute) {
    throw new Fermo(`clip/esito.json è dell'ad ${e.progetto_id ?? "?"}, qui si lavora sulla ${progettoId}: rilancia «clip».`);
  }
  return e.battute;
}

/** La clip di una battuta, la stessa al byte di quella dell'ultimo «clip», o ci si ferma. */
async function clipDellaBattuta(esito: RigaEsitoClip[], sc: Scena, n: number): Promise<{ testo: string; file: string }> {
  const riga = esito.find((x) => x.battuta === n);
  if (!sc.speech?.trim()) throw new Fermo(`La battuta ${n} è senza testo.`);
  if (!sc.video_url || !riga?.file) throw new Fermo(`La battuta ${n} non ha ancora la clip: prima «clip».`);
  if (riga.video_url !== sc.video_url || (await dimensione(riga.file)) === 0 || (await hashFile(riga.file)) !== riga.sha256) {
    throw new Fermo(`La clip della battuta ${n} sul disco non è quella di esito.json: spostala via e rilancia «clip» (la riscarica, senza spendere).`);
  }
  return { testo: sc.speech.trim(), file: riga.file };
}

/**
 * La ripresa intera di adesso (la clip della battuta 2, allungata dalla 1), col
 * suo copione, la durata e la cucitura. Si ferma se la seconda parte non c'è o
 * non è l'allungamento della clip che la battuta 1 ha adesso.
 */
async function pezziDellaRipresa(c: Contesto, progettoId: number) {
  const scene = madri(await leggiScene(c, progettoId));
  if (scene.length !== 2) throw new Fermo(`La ripresa unica ha due battute e l'ad ne ha ${scene.length}: rilancia «scene».`);
  if (!scene[1].video_url) throw new Fermo("La seconda parte non c'è ancora: prima «allunga».");
  const esito = await leggiEsitoClip(c, progettoId);
  const base = await clipDellaBattuta(esito, scene[0], 1);
  const intera = await clipDellaBattuta(esito, scene[1], 2);

  // La ripresa che si monta deve avere dentro la clip che la battuta 1 ha adesso.
  let fatta: { progetto_id?: number; job_id?: number; sorgente_job?: number };
  try {
    fatta = JSON.parse(await readFile(path.join(c.cartella, "clip", "estensione.json"), "utf8")) as typeof fatta;
  } catch {
    throw new Fermo("Non trovo clip/estensione.json: prima «allunga».");
  }
  const riuscita = async (sceneId: number) => {
    const { data, error } = await c.app.db().from("studio_jobs").select("id")
      .eq("brand", c.brief.brand).eq("scene_id", sceneId).eq("kind", "video").eq("status", "done")
      .order("id", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Fermo(`Non riesco a leggere i job: ${error.message}`);
    return (data as { id: number } | null)?.id ?? null;
  };
  if (fatta.progetto_id !== progettoId || fatta.sorgente_job !== (await riuscita(scene[0].id)) || fatta.job_id !== (await riuscita(scene[1].id))) {
    throw new Fermo("La seconda parte non è l'allungamento della clip che la battuta 1 ha adesso: rilancia «allunga».");
  }

  // La cucitura: il primo fotogramma che non viene dalla base.
  const [uno, due] = await Promise.all([infoVideo(base.file), infoVideo(intera.file)]);
  return { video: intera.file, testo: `${base.testo} ${intera.testo}`, durata: due.durata, cucitura: Math.round(uno.durata * due.fps) };
}

const nomeAd = (c: Contesto) => `ad-${slug(c.brief.nome_ad)}`;

/** Il resoconto a video del montaggio della ripresa, e se è buono. */
function stampaRipresa(c: Contesto, m: EsitoRipresa, durata: number): boolean {
  console.log(`\nAd montata: ${m.durata.toFixed(2)} s, da una ripresa di ${durata.toFixed(2)} s.`);
  console.log(`  Punti stretti: ${m.piano.giunte.length}${m.piano.giunte.length ? ` (differenza fra i fotogrammi collegati: ${m.piano.giunte.map((g) => g.scarto.toFixed(1)).join(" · ")})` : ""}.`);
  console.log(`  Grafiche: ${m.scene.length ? m.scene.map((x) => x.template).join(", ") : "nessuna"}.`);
  console.log(`  Durata fra ${RIPRESA_AD_MIN} e ${RIPRESA_AD_MAX} s: ${m.durata_ok ? "sì" : "NO"}.`);
  if (m.copertura == null) console.log("  Parole: non controllate (manca whisper).");
  else console.log(`  Parole del copione risentite nell'ad: ${Math.round(m.copertura * 100)}%: ${m.parole_ok ? "bene" : "NO, riascoltala"}.`);
  for (const x of m.errori) console.log(`  Errore: ${x}`);
  for (const x of m.avvisi) console.log(`  Avviso: ${x}`);
  for (const f of [m.file, m.file_senza, m.qc, m.resoconto]) console.log(`  ${f}`);
  const buona = m.durata_ok && m.parole_ok !== false && m.errori.length === 0;
  if (!buona && c.modo === "finto") console.log("  Nella prova finta clip e voci sono di comodo: i controlli avvisano e basta.");
  return buona || c.modo === "finto";
}

/**
 * La ripresa unica montata, gratis e sul Mac: la clip intera è la battuta 2,
 * allungata dalla 1. Si stringono le pause lunghe e la coda, poi grafiche,
 * sottotitoli e musica. Rifatta la seconda parte con «allunga», si rilancia qui.
 */
async function montaLaRipresa(c: Contesto, progettoId: number): Promise<boolean> {
  const p = await pezziDellaRipresa(c, progettoId);
  console.log("Monto la ripresa sul Mac (pause, grafiche, sottotitoli, musica): non si spende niente.");
  const m = await montaRipresa({
    video: p.video, testo: p.testo, cucitura: p.cucitura,
    montaggio: c.brief.montaggio, uscita: path.join(c.cartella, "uscita"), nome: nomeAd(c),
  });
  return stampaRipresa(c, m, p.durata);
}

/**
 * La stessa ripresa con un'altra voce, per sentirla e confrontarla: ElevenLabs
 * ridice l'audio della presa (voce su voce) con la voce di brief.json, e il
 * montaggio rifà una versione a parte leggendo pause e parole sulla presa
 * originale. Le immagini non si toccano e l'ad di prima resta dov'è.
 */
async function voceNuova(c: Contesto): Promise<boolean> {
  if (!c.brief.omni?.ripresa) throw new Fermo("«voce-nuova» vale per la ripresa unica (brief «omni.ripresa»).");
  const s = richiediStato(c);
  const p = await pezziDellaRipresa(c, s.progetto_id);

  const elenco = await c.app.listaVoci();
  if (!elenco.ok) {
    throw new Fermo(`Non riesco a leggere le voci ElevenLabs del brand: ${elenco.error ?? "errore sconosciuto"}.\nLa chiave la inserisce Francesco sul Mac con:\n  bash "${path.join(c.cartella, "..", INSERISCI_CHIAVI)}"`);
  }
  const chiesta = c.brief.voce.trim();
  const voce = elenco.voci.find((v) => v.voice_id === chiesta)
    ?? elenco.voci.find((v) => v.name.trim().toLowerCase() === chiesta.toLowerCase());
  if (!voce) throw new Fermo(`La voce «${chiesta}» di brief.json non è fra le ${elenco.voci.length} voci ElevenLabs del brand: metti in «voce» il voice_id giusto.`);

  // Il nome corto della voce dà il nome ai file; due voci omonime si distinguono dall'id.
  const corta = (nome: string) => slug(nome.split(/[-–—,(:|]/)[0].trim()) || "voce-nuova";
  const omonime = elenco.voci.some((v) => v.voice_id !== voce.voice_id && corta(v.name) === corta(voce.name));
  const corto = omonime ? `${corta(voce.name)}-${voce.voice_id.slice(0, 4).toLowerCase()}` : corta(voce.name);
  const nome = `${nomeAd(c)}-con-${corto}`;
  const cartella = path.join(c.cartella, "voce");
  const grezza = path.join(cartella, `${corto}-grezza.mp3`);
  const scheda = path.join(cartella, `${corto}.json`);
  const originale = await hashFile(p.video);
  const prima = await readFile(scheda, "utf8").then((t) => JSON.parse(t) as { originale?: string; voice_id?: string; togli_rumore?: boolean }).catch(() => null);
  const riusa = prima?.originale === originale && prima.voice_id === voce.voice_id && prima.togli_rumore === true && (await dimensione(grezza)) > 0;

  console.log(`Voce nuova: «${voce.name}» sulla ripresa intera (${p.durata.toFixed(1)} s). Le immagini non si toccano: cambia solo l'audio.`);
  console.log(riusa
    ? "ElevenLabs, voce su voce: già fatta per questa ripresa, si riusa (niente crediti)."
    : `ElevenLabs, voce su voce: circa ${Math.ceil((p.durata / 60) * CREDITI_CAMBIO_VOCE_AL_MINUTO)} crediti dell'abbonamento (a forfait: 0 € a consumo). Il montaggio gira sul Mac, 0 €.`);

  if (!riusa) {
    if (c.modo === "vero" && !c.arg.conferma) {
      console.log("\nNiente generato. Per partire: rilancia lo stesso comando con --conferma.");
      return true;
    }
    const presa = path.join(cartella, "presa.mp3");
    await estraiVoce(p.video, presa);
    const su = await c.app.carica(c.app.percorsoPrivato("strumenti", c.brief.brand, "mp3", "motore-ripresa"), await readFile(presa), { contentType: "audio/mpeg" });
    if (!su.ok) throw new Fermo(`Non riesco a mettere l'audio della ripresa nel nostro archivio: ${su.error}`);
    const letto = await dimensione(c.rete.registro);
    const r = await c.app.cambiaVoce({ fileUrl: su.url, voiceId: voce.voice_id, togliRumore: true });
    if (!r.ok) throw new Fermo(`La voce nuova non è uscita: ${r.error}`);
    await scarica(r.url, grezza);
    const rete = (await readFile(c.rete.registro).catch(() => Buffer.alloc(0))).subarray(letto).toString("utf8");
    const trovato = /character-cost (\d+)/.exec(rete);
    const crediti = trovato ? Number(trovato[1]) : null;
    await writeFile(scheda, JSON.stringify({
      originale, voice_id: voce.voice_id, togli_rumore: true, voce: voce.name, quando: new Date().toISOString(), secondi: p.durata, crediti,
    }, null, 2));
    await annota(c, {
      tipo: "cambio-voce", t: new Date().toISOString(), modo: c.modo, brand: c.brief.brand, progetto_id: s.progetto_id,
      voce: voce.name, voice_id: voce.voice_id, modello: MODELLO_CAMBIO_VOCE, secondi: p.durata, crediti,
      ripresa: p.video, originale, file: path.join(c.cartella, "uscita", `${nome}.mp4`),
    });
  }

  const messa = await mettiLaVoce({ video: p.video, voce: grezza, cartella, nome: corto })
    .catch((e: unknown) => { throw new Fermo(e instanceof Error ? e.message : String(e)); });
  console.log(`Voce rimessa sotto le immagini: spostata di ${Math.round(messa.ritardo * 1000)} ms, somiglianza con i tempi della presa ${Math.round(messa.somiglianza * 100)}%, volume ${messa.guadagno_db >= 0 ? "+" : ""}${messa.guadagno_db.toFixed(1)} dB.`);
  for (const x of messa.avvisi) console.log(`  Avviso: ${x}`);

  console.log("Rimonto la ripresa con la voce nuova (pause, grafiche e sottotitoli come nell'originale): non si spende niente.");
  const m = await montaRipresa({
    video: messa.video, analisi: p.video, testo: p.testo, cucitura: p.cucitura,
    montaggio: c.brief.montaggio, uscita: path.join(c.cartella, "uscita"), nome,
  });
  return stampaRipresa(c, m, p.durata);
}

// ── campioni-voce: le 30 voci di Omni, solo voce (Gemini TTS di Kie) ─────────

type RigaCampione = Extract<RigaRegistro, { tipo: "campione-voce" }>;

/** Un file quasi vuoto non è un campione pronto: la spesa resta, la voce si rifà. */
const comeVa = (r: RigaCampione): RigaCampione =>
  r.stato === "pronto" && r.secondi != null && r.secondi < SECONDI_MIN_CAMPIONE
    ? { ...r, stato: "fallito", errore: `audio quasi vuoto (${cifra(r.secondi)} s)` }
    : r;

/** Le righe dei campioni di questo modo e brand; con `dal`, solo da quel momento. */
const righeCampioni = (registro: RigaRegistro[], c: Contesto, dal: string | null): RigaCampione[] =>
  registro.flatMap((r) => (r.tipo === "campione-voce" && r.modo === c.modo && r.brand === c.brief.brand && (dal == null || r.t >= dal) ? [comeVa(r)] : []));

/** L'ultima riga scritta per ogni chiave (il task o la voce). */
const ultimePer = (righe: RigaCampione[], chiave: (r: RigaCampione) => string) => new Map(righe.map((r) => [chiave(r), r]));

/** Aspetta un campione già partito e lo chiude: scarica il WAV e scrive il costo vero. */
async function chiudiCampione(c: Contesto, r: RigaCampione, stimaEuro: number): Promise<RigaCampione> {
  const scadenza = Date.now() + 3 * 60_000;
  for (;;) {
    // Prima si aspetta e poi si legge: un task appena creato può non risultare ancora.
    await pausa(c.modo === "finto" ? 500 : 5_000);
    const s = await c.app.kieStato(r.task_id);
    // Un «fallito» senza il campo crediti è la lettura andata male, non il task:
    // la prenotazione resta e il campione si riprende, non si ripaga.
    if (s.stato === "fallito" && s.crediti !== undefined) {
      const errore = s.error ?? "fallito";
      let euroSpesi: number | null = null;
      if (s.crediti) {
        const k = await c.app.costoReale({ provider: "kie", giorno: oggi(), euroDalProvider: null, crediti: s.crediti });
        await c.app.consolida(r.spend_id, k.eur, k.nota, k.eur ?? stimaEuro);
        euroSpesi = k.eur;
      } else await c.app.rilascia(r.spend_id, errore);
      const riga: RigaCampione = { ...r, t: new Date().toISOString(), stato: "fallito", errore, crediti: s.crediti, euro: euroSpesi };
      await annota(c, riga);
      return riga;
    }
    if (s.stato === "completato") {
      const url = s.urls?.[0];
      const file = path.join(c.cartella, fileCampione(VOCI_CAMPIONE[r.numero - 1]));
      let wav = false;
      if (url) {
        await scarica(url, file); // se lo scarico cade, la riga resta «avviato» e si riprende
        const b = await readFile(file);
        wav = b.length > 1000 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WAVE";
      }
      const secondi = wav ? await durataFile(file).catch(() => null) : null;
      const crediti = s.crediti ?? null;
      const k = await c.app.costoReale({ provider: "kie", giorno: oggi(), euroDalProvider: null, crediti });
      await c.app.consolida(r.spend_id, k.eur, k.nota, k.eur ?? stimaEuro);
      const riga = comeVa({
        ...r, t: new Date().toISOString(), stato: wav ? "pronto" : "fallito",
        secondi, crediti, euro: k.eur, file: wav ? file : null, ...(wav ? {} : { errore: "nessun file WAV" }),
      });
      await annota(c, riga);
      return riga;
    }
    if (Date.now() > scadenza) return r;
  }
}

/**
 * La stessa frase detta dalle 30 voci di Omni, per sceglierne una senza rifare
 * video. Ogni campione si prenota sul tetto AI, parte, si aspetta e si chiude
 * col costo vero prima del successivo; quello già partito si riprende, non si ripaga.
 */
async function campioniVoce(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  // Nel finto ogni «prepara» ricomincia; nel vero un campione pagato resta pagato.
  const dal = c.modo === "finto" ? s.inizio : null;
  const prima = righeCampioni(await leggiRegistro(c.cartella), c, dal);
  const perCredito = await c.app.prezzoUnitario("kie", "credito", oggi());
  if (perCredito == null) throw new Fermo("Il credito Kie non è a listino: quanto costano i campioni non si sa.");
  const perTask = [...ultimePer(prima, (r) => r.task_id).values()];
  const perVoce = ultimePer(prima, (r) => r.voce);
  const misurati = perTask.flatMap((r) => (r.stato === "pronto" && r.crediti != null ? [r.crediti] : []));
  const stimaCrediti = misurati.length ? Math.max(0.1, Math.ceil(Math.max(...misurati) * 150) / 100) : STIMA_PRIMA_CREDITI;
  const stimaEuro = stimaCrediti * perCredito;
  const aperti = [...perVoce.values()].filter((r) => r.stato === "avviato");
  const daFare: VoceCampione[] = [];
  for (const v of ordineCampioni()) {
    const r = perVoce.get(v.nome);
    if (r?.stato === "avviato") continue;
    if (!c.arg.nuovo && r?.stato === "pronto" && r.file && (await dimensione(r.file)) > 0) continue;
    daFare.push(v);
  }
  const lotto = daFare.slice(0, c.rete.consentiAltri(daFare.length));
  const speso = perTask.reduce((t, r) => t + (r.stato === "avviato" ? stimaEuro : r.euro ?? 0), 0);
  if (speso + lotto.length * stimaEuro > TETTO_CAMPIONI_EUR + 1e-9) {
    throw new Fermo(`Con ${lotto.length} campioni si arriva a ${euro(speso + lotto.length * stimaEuro)}, oltre i ${euro(TETTO_CAMPIONI_EUR)} approvati per le voci: serve un nuovo sì.`);
  }
  let conferma: Conferma | null = null;
  if (lotto.length) {
    conferma = await preventivo(c, [{
      cosa: `${lotto.length} campioni di voce con ${MODELLO_CAMPIONI}, la stessa frase («${FRASE_CAMPIONE}»)`,
      euro: lotto.length * stimaEuro,
      nota: misurati.length ? "sul più caro già pagato, +50%" : "stima per eccesso: nessun campione ancora pagato",
    }], { comando: "campioni-voce", previsti: lotto.length, riserva: lotto.length * stimaEuro });
    if (!conferma) return true;
  } else console.log(`Nessun campione nuovo da far partire${aperti.length ? `, ${aperti.length} da riprendere` : ""}.`);
  for (const r of aperti) console.log(`  ripreso ${r.voce}: ${(await chiudiCampione(c, r, stimaEuro)).stato}`);
  if (conferma) {
    await istantaneaSaldo(c, "prima dei campioni di voce");
    const partiti = c.rete.taskAvviati();
    let diFila = 0;
    try {
      for (const v of lotto) {
        const p = await c.app.prenota(stimaEuro, { provider: "kie", kind: "audio", ref: `campione:${v.nome}`, note: MODELLO_CAMPIONI });
        if (!p.ok) throw new Fermo(`Il tetto AI del brand non lascia partire il campione ${v.nome}: ${p.error}`);
        const t = await c.app.kieCreateTask(MODELLO_CAMPIONI, inputCampione(v.nome));
        if (!t.ok) {
          await c.app.rilascia(p.spendId, t.error);
          throw new Fermo(`Il campione ${v.nome} non è partito: ${t.error}`);
        }
        const riga: RigaCampione = {
          tipo: "campione-voce", t: new Date().toISOString(), modo: c.modo, brand: c.brief.brand, voce: v.nome, numero: v.n,
          modello: MODELLO_CAMPIONI, stato: "avviato", task_id: t.externalId, spend_id: p.spendId, crediti: null, euro: null, file: null,
        };
        await annota(c, riga);
        const x = await chiudiCampione(c, riga, stimaEuro);
        console.log(`  ${String(v.n).padStart(2)}. ${v.nome}: ${x.stato === "pronto" ? `${cifra(x.crediti)} crediti` : x.stato === "fallito" ? `fallito (${x.errore})` : "ancora in corso: rilancia per riprenderlo"}`);
        if (x.stato === "pronto" && x.crediti == null) throw new Fermo("Kie non dice quanti crediti ha speso: mi fermo.");
        diFila = x.stato === "pronto" ? 0 : diFila + 1;
        if (diFila >= 2) throw new Fermo("Due campioni di fila non sono riusciti: mi fermo.");
      }
    } finally {
      await riscontro(c, conferma, c.rete.taskAvviati() - partiti);
    }
    await istantaneaSaldo(c, "dopo i campioni di voce");
  }
  const dopo = ultimePer(righeCampioni(await leggiRegistro(c.cartella), c, dal), (r) => r.voce);
  const pronti: { v: VoceCampione; wav: string }[] = [];
  for (const v of VOCI_CAMPIONE) {
    const r = dopo.get(v.nome);
    if (r?.stato === "pronto" && r.file && (await dimensione(r.file)) > 0) pronti.push({ v, wav: r.file });
  }
  if (pronti.length) {
    const out = path.join(c.cartella, "uscita", "voci-campione.mp4");
    await videoCampioni(out, pronti);
    console.log(`Campioni pronti: ${pronti.length} di ${VOCI_CAMPIONE.length} → ${out}`);
  }
  return lotto.every((v) => dopo.get(v.nome)?.stato === "pronto");
}

/**
 * L'ad montata, gratis e tutta sul Mac: le clip dell'ultimo «clip» (le stesse
 * al byte, o ci si ferma), tagli sui buchi del parlato, uno stacco con zoom per
 * battuta, sottotitoli dal copione, volume portato a livello. Nel vero deve
 * stare fra 30 e 40 secondi con dentro le parole del copione.
 */
async function monta(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  if (c.brief.omni?.ripresa) return montaLaRipresa(c, s.progetto_id);
  const scene = madri(await leggiScene(c, s.progetto_id));
  if (scene.length === 0) throw new Fermo("L'ad non ha ancora battute: prima «scene».");
  const esito = await leggiEsitoClip(c, s.progetto_id);
  const daMontare: BattutaMontaggio[] = [];
  for (const [i, sc] of scene.entries()) {
    const n = i + 1;
    daMontare.push({ n, ...(await clipDellaBattuta(esito, sc, n)) });
  }
  console.log(`Monto ${daMontare.length} clip sul Mac con ffmpeg: non si spende niente.`);
  const m = await montaAd({ battute: daMontare, uscita: path.join(c.cartella, "uscita"), nome: `ad-${slug(c.brief.nome_ad)}` });

  console.log(`\nAd montata: ${m.durata.toFixed(2)} s, montaggio «${m.livello.nome}».`);
  console.log(`  Durata a ogni gradino: ${m.durate_gradini.map((g) => `${g.livello} ${g.secondi.toFixed(1)} s`).join(" · ")}`);
  console.log("  Per battuta: come ho trovato le parole · voce e fondo della clip · volume aggiunto");
  for (const x of m.clip) {
    console.log(`  ${String(x.battuta).padStart(2)}. ${x.metodo} · voce ${x.voce_db.toFixed(1)} dB, fondo ${x.fondo_db.toFixed(1)} dB · ${x.guadagno_db >= 0 ? "+" : ""}${x.guadagno_db.toFixed(1)} dB${x.rumore_nf != null ? " · fruscio ripulito" : ""}`);
  }
  const k = m.controlli;
  console.log(`  Durata fra ${AD_MIN} e ${AD_MAX} s: ${k.durata_ok ? "sì" : "NO"}.`);
  if (k.copertura == null) console.log("  Parole: non controllate (manca whisper).");
  else console.log(`  Parole del copione risentite nell'ad: ${Math.round(k.copertura * 100)}% (per battuta ${(k.per_battuta ?? []).map((x) => `${Math.round(x * 100)}%`).join(" ")}): ${k.parole_ok ? "bene" : "NON bastano"}.`);
  for (const a of m.avvisi) console.log(`  Avviso: ${a}`);
  for (const f of [m.file, m.file_senza, m.provino, m.resoconto]) console.log(`  ${f}`);
  const buona = k.durata_ok && k.parole_ok !== false;
  if (!buona && c.modo === "finto") console.log("  Nella prova finta clip e voci sono di comodo: i controlli avvisano e basta.");
  return buona || c.modo === "finto";
}

// ── conto: quanto è costata l'ad, generazione per generazione ────────────────

type Generazione = RigaJob & {
  kind: string;
  input: { durata?: number | string | null; immagine_iniziale?: string | null } | null;
  output: { crediti?: number | null; urls?: string[] | null } | null;
};

/** Le generazioni del brand da quando è nata l'ad, più quelle segnate in stato.json. */
async function leggiGenerazioni(c: Contesto, s: Stato): Promise<Generazione[]> {
  const chiedi = () => c.app.db().from("studio_jobs").select(`${COLONNE_JOB}, kind, input`).eq("brand", c.brief.brand);
  const risposte = await Promise.all([chiedi().gte("created_at", s.inizio), chiedi().in("id", s.jobs.map((j) => j.id))]);
  const tutte = new Map<number, Generazione>();
  for (const { data, error } of risposte) {
    if (error) throw new Fermo(`Non riesco a leggere i job: ${error.message}`);
    for (const g of (data ?? []) as unknown as Generazione[]) tutte.set(g.id, g);
  }
  return [...tutte.values()].sort((a, b) => a.id - b.id);
}

type VoceConto = {
  g: Generazione;
  cosa: string;
  comando: Comando | null;
  battuta: number | null;
  dove: "nell'ad" | "scarto" | "confronto";
  secondi: number | null;
  crediti: number | null;
  euro: number | null;
  fonte: string;
  tempo: number | null;
};

const cifra = (n: number | null | undefined, decimali = 2) => (n == null ? "—" : n.toLocaleString("it-IT", { maximumFractionDigits: decimali }));

const totaleVoci = (v: VoceConto[]) => ({
  n: v.length,
  crediti: v.reduce((t, x) => t + (x.crediti ?? 0), 0),
  euro: v.reduce((t, x) => t + (x.euro ?? 0), 0),
  senzaPrezzo: v.filter((x) => x.euro == null).length,
});

/**
 * uscita/conto.md: ogni generazione (motore, secondi, attesa, crediti, euro),
 * cosa è finito nell'ad, cosa è scarto, il confronto dei motori a parte, e il
 * riscontro col saldo Kie. Legge solo il database locale e la cartella.
 */
async function conto(c: Contesto): Promise<boolean> {
  const s = richiediStato(c);
  const esito = await leggiEsitoClip(c, s.progetto_id);
  const generazioni = await leggiGenerazioni(c, s);
  if (generazioni.length === 0) throw new Fermo("Nessuna generazione: non c'è niente da contare.");
  const perCredito = await c.app.prezzoUnitario("kie", "credito", oggi());
  const segnate = new Map(s.jobs.map((j) => [j.id, j]));
  // Un rifacimento fallito lascia sulla scena la clip di prima, ma esito.json
  // porta il job fallito: nell'ad c'è l'ultima generazione riuscita.
  const riuscitaPer = (id: number | null) => {
    const j = generazioni.find((g) => g.id === id);
    if (!j || j.status === "done") return id;
    const buone = generazioni.filter((g) => g.kind === "video" && g.status === "done" && g.scene_id === j.scene_id && segnate.get(g.id)?.comando !== "confronta");
    return buone.length ? Math.max(...buone.map((g) => g.id)) : null;
  };
  const clipNellAd = new Map(esito.flatMap((x) => {
    const id = x.video_url ? riuscitaPer(x.job_id) : null;
    return id == null ? [] : [[id, x] as const];
  }));
  const frameNellAd = new Set([
    ...esito.flatMap((x) => (x.frame_url ? [x.frame_url] : [])),
    ...generazioni.flatMap((g) => (clipNellAd.has(g.id) && g.input?.immagine_iniziale ? [g.input.immagine_iniziale] : [])),
  ]);
  const righe = generazioni.map((g): VoceConto => {
    const j = segnate.get(g.id);
    const cosa = j ? j.cosa.replace(/^clip [^,]+, /, "clip, ") : "non segnata in stato.json";
    const usata = j?.comando === "prepara" || clipNellAd.has(g.id) || (g.output?.urls ?? []).some((u) => frameNellAd.has(u));
    const chiesti = g.input?.durata == null ? null : Number(g.input.durata);
    const k = costoJob(g, perCredito);
    return {
      g, cosa, comando: j?.comando ?? null,
      battuta: Number(/battuta (\d+)/.exec(cosa)?.[1] ?? 0) || null,
      dove: j?.comando === "confronta" ? "confronto" : usata ? "nell'ad" : "scarto",
      secondi: g.kind === "video" ? clipNellAd.get(g.id)?.durata_s ?? chiesti : null,
      crediti: k.crediti, euro: k.euro, fonte: k.fonte, tempo: tempoJob(g),
    };
  });
  const nellAd = totaleVoci(righe.filter((r) => r.dove === "nell'ad"));
  const scarti = totaleVoci(righe.filter((r) => r.dove === "scarto"));
  const confronto = totaleVoci(righe.filter((r) => r.dove === "confronto"));
  const generate = totaleVoci(righe);

  const registro = await leggiRegistro(c.cartella);
  // I campioni di voce non sono job dell'app: stanno solo nel registro.
  const campioni = [...ultimePer(righeCampioni(registro, c, s.inizio), (r) => r.task_id).values()];
  const totCampioni = {
    n: campioni.length,
    crediti: campioni.reduce((t, r) => t + (r.crediti ?? 0), 0),
    euro: campioni.reduce((t, r) => t + (r.euro ?? 0), 0),
    senzaPrezzo: campioni.filter((r) => r.euro == null && (r.stato === "pronto" || !!r.crediti)).length,
  };
  const intero = {
    n: generate.n + totCampioni.n, crediti: generate.crediti + totCampioni.crediti,
    euro: generate.euro + totCampioni.euro, senzaPrezzo: generate.senzaPrezzo + totCampioni.senzaPrezzo,
  };
  const saldi: { t: number; crediti: number }[] = [];
  const vociAd = { n: 0, caratteri: 0 };
  const vociPrima = { n: 0, caratteri: 0 };
  const cambi: Extract<RigaRegistro, { tipo: "cambio-voce" }>[] = [];
  for (const r of registro) {
    if (r.tipo === "avviati" || r.modo !== c.modo || r.brand !== c.brief.brand) continue;
    if (r.tipo === "saldo" && r.t >= s.inizio && r.crediti != null) saldi.push({ t: Date.parse(r.t), crediti: r.crediti });
    if (r.tipo === "voce") {
      const v = r.t >= s.inizio ? vociAd : vociPrima;
      v.n += 1;
      v.caratteri += r.caratteri;
    }
    if (r.tipo === "cambio-voce" && r.t >= s.inizio) cambi.push(r);
  }
  // Le versioni con un'altra voce: abbonamento ElevenLabs, fuori dai crediti Kie.
  const altreVoci = await Promise.all(cambi.map(async (r) => {
    const montata = (await dimensione(r.file)) > 0;
    const diPrima = (await hashFile(r.ripresa).catch(() => null)) !== r.originale;
    return `- Voce nuova «${r.voce}» (ElevenLabs, voce su voce): ${cifra(r.secondi)} s, ${r.crediti == null ? "crediti non dichiarati" : `${cifra(r.crediti, 0)} crediti`} dell'abbonamento a forfait, 0 € a consumo. ${montata ? `Versione a parte: ${path.relative(c.cartella, r.file)}` : "La versione non è stata montata"}${diPrima ? " (fatta sulla ripresa di prima)" : ""}.`;
  }));
  const { data: usi, error: erroreUsi } = await c.app.db().from("ai_usage").select("provider, cost_eur").eq("brand", c.brief.brand).gte("created_at", s.inizio);
  if (erroreUsi) throw new Fermo(`Non riesco a leggere ai_usage: ${erroreUsi.message}`);
  const altre = (usi ?? []) as { provider: string | null; cost_eur: number | null }[];
  // La ripresa unica scrive il suo resoconto col nome dell'ad, le scene in montaggio.json.
  const ripresa = Boolean(c.brief.omni?.ripresa);
  const nome = nomeAd(c);
  const resoconto = path.join(c.cartella, "uscita", ripresa ? `${nome}-montaggio.json` : "montaggio.json");
  const montata = await readFile(resoconto, "utf8")
    .then((t) => JSON.parse(t) as { durata: number; file?: string; ripresa?: string })
    .catch(() => null);
  // Dopo un «allunga», il montaggio che c'è ha ancora la ripresa di prima.
  const superata = montata?.ripresa
    ? await Promise.all([stat(montata.ripresa), stat(resoconto)]).then(([video, fatto]) => video.mtimeMs > fatto.mtimeMs).catch(() => false)
    : false;
  const lAd = !montata ? "Ad non ancora montata: manca «monta»."
    : superata ? "La ripresa è cambiata dopo l'ultimo montaggio: rilancia «monta»."
    : `Ad montata: ${cifra(montata.durata)} s (${ripresa ? `${nome}.mp4` : path.basename(montata.file ?? "")}). Il montaggio gira sul Mac: 0 €.`;

  const tetto = c.modo === "vero" ? TETTO_VERO_EUR : TETTO_FINTO_EUR;
  const ultimo = saldi.at(-1)?.crediti;
  let saldo = "Saldo Kie: non registrato, nessun riscontro.";
  if (s.saldo_iniziale != null && ultimo != null) {
    // Un saldo che sale fra due letture è una ricarica: quello speso lì in mezzo si somma alla salita.
    const spesiFra = (da: number, a: number) =>
      [...righe.map((r) => ({ f: r.g.finished_at, k: r.crediti })), ...campioni.map((r) => ({ f: r.t, k: r.crediti }))]
        .reduce((t, x) => (x.f && Date.parse(x.f) > da && Date.parse(x.f) <= a ? t + (x.k ?? 0) : t), 0);
    const letture = [{ t: Date.parse(s.inizio), crediti: s.saldo_iniziale }, ...saldi];
    const ricariche = letture.slice(1).reduce((t, b, i) => (b.crediti > letture[i].crediti ? t + b.crediti - letture[i].crediti + spesiFra(letture[i].t, b.t) : t), 0);
    const sceso = s.saldo_iniziale + ricariche - ultimo;
    const conRicarica = ricariche > 0 ? `, con circa ${cifra(ricariche, 0)} crediti di ricarica nel mezzo (dedotta dal saldo)` : "";
    saldo = `Saldo Kie: da ${cifra(s.saldo_iniziale)} a ${cifra(ultimo)} crediti${conRicarica}, ${cifra(sceso)} spesi: ${Math.abs(sceso - intero.crediti) < 0.5 ? "torna col conto riga per riga" : `NON torna col conto riga per riga (${cifra(intero.crediti)})`}.`;
  }
  const clipPerBattuta = new Map<number, VoceConto[]>();
  // Nella ripresa unica la battuta 2 si genera (e si rifà) con «allunga».
  for (const r of righe) if ((r.comando === "clip" || r.comando === "allunga") && r.battuta) clipPerBattuta.set(r.battuta, [...(clipPerBattuta.get(r.battuta) ?? []), r]);
  const rifatte = [...clipPerBattuta].filter(([, v]) => v.length > 1).sort(([a], [b]) => a - b);
  const unaSola = clipPerBattuta.size - rifatte.length;
  const sintesi = (nome: string, t: ReturnType<typeof totaleVoci>) => `| ${nome} | ${t.n} | ${cifra(t.crediti)} | ${euro(t.euro)} |`;

  const md = [
    `# Conto · ${c.brief.nome_ad}`,
    "",
    lAd,
    "",
    "## In breve",
    "",
    "| | Generazioni | Crediti Kie | Euro |",
    "|---|---:|---:|---:|",
    sintesi("Nell'ad (ritratto, frame e clip usati)", nellAd),
    sintesi("Scarti", scarti),
    sintesi("Confronto fra motori", confronto),
    ...(totCampioni.n ? [sintesi("Campioni di voce (Gemini TTS)", totCampioni)] : []),
    sintesi("**Totale**", intero),
    "",
    saldo,
    `Preventivi confermati: ${euro(giaConfermato(registro, c.modo, c.brief.brand))} su ${euro(tetto)} di tetto.`,
    perCredito == null ? "Il credito Kie non è a listino." : `Prezzo del listino dell'app: 1 credito Kie = ${cifra(perCredito, 7)} €.`,
    ...(intero.senzaPrezzo > 0 ? [`Attenzione: ${intero.senzaPrezzo} generazioni senza prezzo, il totale è per difetto.`] : []),
    "",
    "## Riga per riga",
    "",
    "| Job | Cosa | Motore | Clip (s) | Attesa (s) | Crediti | Euro | Dove finisce |",
    "|---:|---|---|---:|---:|---:|---:|---|",
    ...righe.map((r) => `| ${r.g.id} | ${r.cosa} | ${r.g.model ?? "?"} | ${cifra(r.secondi)} | ${cifra(r.tempo, 0)} | ${cifra(r.crediti)} | ${euro(r.euro)}${r.fonte === "crediti Kie" ? "" : ` (${r.fonte})`} | ${r.dove}${r.g.status === "done" ? "" : ` (${r.g.status})`} |`),
    "",
    "## Clip rifatte",
    "",
    ...(rifatte.length === 0 ? ["Nessuna."] : [
      ...rifatte.map(([n, v]) => `- Battuta ${n}: ${v.length} generazioni; nell'ad c'è il job ${v.filter((r) => r.dove === "nell'ad").map((r) => r.g.id).join(", ") || "?"}, scartate ${v.filter((r) => r.dove !== "nell'ad").map((r) => `job ${r.g.id} (${euro(r.euro)})`).join(", ") || "nessuna"}.`),
      ...(unaSola === 0 ? [] : [unaSola === 1 ? "- L'altra battuta ha una generazione sola: non è stata rigenerata." : `- Le altre ${unaSola} battute hanno una generazione sola: non sono state rigenerate.`]),
    ]),
    "",
    ...(campioni.length === 0 ? [] : [
      "## Campioni di voce",
      "",
      "La stessa frase detta dalle voci di Omni con Gemini TTS di Kie: si ascoltano in uscita/voci-campione.mp4.",
      "",
      "| N. | Voce | Stato | Audio (s) | Crediti | Euro |",
      "|---:|---|---|---:|---:|---:|",
      ...[...campioni].sort((a, b) => a.numero - b.numero).map((r) => `| ${r.numero} | ${r.voce} | ${r.stato} | ${cifra(r.secondi)} | ${cifra(r.crediti)} | ${euro(r.euro)} |`),
      "",
    ]),
    "## Fuori dal conto in euro",
    "",
    `- Voci ElevenLabs (abbonamento a forfait): ${vociAd.n} per misurare le battute di quest'ad, ${cifra(vociAd.caratteri, 0)} caratteri. La voce che si sente nell'ad è quella di Gemini Omni${altreVoci.length ? "; le versioni con un'altra voce sono qui sotto" : ""}.`,
    ...altreVoci,
    ...(vociPrima.n > 0 ? [`- Prima di quest'ad, nella stessa cartella: ${vociPrima.n} voci di prova, ${cifra(vociPrima.caratteri, 0)} caratteri.`] : []),
    altre.length === 0 ? "- Claude: nessuna chiamata registrata." : `- Altre chiamate AI registrate: ${altre.length}, ${euro(altre.reduce((t, x) => t + Number(x.cost_eur ?? 0), 0))}.`,
    "- Montaggio (nella ripresa unica anche grafiche e musica), sottotitoli e controllo delle parole: sul Mac, 0 €.",
  ];
  const file = path.join(c.cartella, "uscita", "conto.md");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, md.join("\n") + "\n");
  const voceCampione = totCampioni.n ? `, campioni di voce ${euro(totCampioni.euro)}` : "";
  console.log(`Generazioni: ${intero.n} · ${cifra(intero.crediti)} crediti · ${euro(intero.euro)} (nell'ad ${euro(nellAd.euro)}, scarti ${euro(scarti.euro)}, confronto ${euro(confronto.euro)}${voceCampione}).`);
  console.log(saldo);
  console.log(`Conto scritto in ${file}`);
  return true;
}

// ── tutto: la catena intera, solo nella prova finta ───────────────────────────

async function tutto(c: Contesto): Promise<boolean> {
  // La ripresa unica non ha le voci di ElevenLabs: la clip intera è la battuta 2,
  // allungata dalla 1, e il montaggio stringe quella.
  const passi: [Comando, (c: Contesto) => Promise<boolean>][] = c.brief.omni?.ripresa
    ? [["prepara", prepara], ["scene", scene], ["immagini", immagini], ["personaggio", personaggio], ["clip", clip], ["allunga", allunga], ["monta", monta], ["conto", conto]]
    : [["prepara", prepara], ["scene", scene], ["voci", voci], ["immagini", immagini], ["personaggio", personaggio], ["clip", clip], ["monta", monta], ["conto", conto]];
  for (const [nome, passo] of passi) {
    console.log(`\n── ${nome} ──`);
    if (!(await passo(c))) {
      console.log(`\n«tutto» si ferma a «${nome}».`);
      return false;
    }
  }
  return true;
}

// ── stato: a che punto è l'ad ────────────────────────────────────────────────

async function mostraStato(c: Contesto): Promise<boolean> {
  const s = c.stato;
  if (!s) {
    console.log("Nessuno stato: si comincia con «prepara».");
    return true;
  }
  console.log(`Modo ${s.modo}, brand «${s.brand}», avatar ${s.avatar_id ?? "—"}, ad ${s.progetto_id ?? "—"}, dal ${s.inizio}.`);
  console.log(`Job registrati: ${s.jobs.length}. Saldo Kie iniziale: ${s.saldo_iniziale ?? "—"} crediti.`);
  return true;
}

// ── avvio ────────────────────────────────────────────────────────────────────

async function esegui(c: Contesto): Promise<boolean> {
  switch (c.arg.comando) {
    case "prepara":
      return prepara(c);
    case "scene":
      return scene(c);
    case "voci":
      return voci(c);
    case "immagini":
      return immagini(c);
    case "confronta":
      return confronta(c);
    case "personaggio":
      return personaggio(c);
    case "clip":
      return clip(c);
    case "allunga":
      return allunga(c);
    case "monta":
      return monta(c);
    case "voce-nuova":
      return voceNuova(c);
    case "campioni-voce":
      return campioniVoce(c);
    case "conto":
      return conto(c);
    case "tutto":
      return tutto(c);
    case "stato":
      return mostraStato(c);
    default:
      throw new Fermo(`«${c.arg.comando}» non è ancora scritto.`);
  }
}

async function main(): Promise<number> {
  const arg = leggiArgomenti(process.argv.slice(2));

  // Solo il database locale, solo da dashboard/: il database vero non si tocca.
  if (process.env.SUPABASE_URL !== SUPABASE_LOCALE) throw new Fermo(`Il motore gira solo sul Supabase locale (${SUPABASE_LOCALE}): lancialo con scripts/motore/esegui.sh`);
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Fermo("Manca la chiave del Supabase locale: lancialo con scripts/motore/esegui.sh");
  if (path.basename(process.cwd()) !== "dashboard") throw new Fermo("Il motore si lancia da dashboard/");

  const modo: ModoRete = arg.vero ? "vero" : "finto";
  if (arg.comando === "tutto" && modo === "vero") {
    throw new Fermo("«tutto» gira solo nella prova finta: coi motori veri ogni spesa ha il suo preventivo e il suo sì.");
  }
  if (arg.ripresa && modo === "vero") throw new Fermo("--ripresa vale solo nella prova finta: coi motori veri decide brief.json («omni.ripresa»).");
  let cartella: string;
  let brief: Brief;
  if (modo === "finto") {
    cartella = path.join(process.cwd(), ".motore");
    brief = { ...BRIEF_FINTO, avatar: { ...BRIEF_FINTO.avatar }, regie: BRIEF_FINTO.regie ? [...BRIEF_FINTO.regie] : null };
    if (arg.ripresa) {
      brief = {
        ...brief,
        copione: COPIONE_RIPRESA_FINTO,
        regie: [REGIE_FINTE[0], REGIE_FINTE[REGIE_FINTE.length - 1]],
        omni: { ...BRIEF_FINTO.omni!, risoluzione: "720p", secondi: { "1": 15, "2": 10 }, ripresa: true },
        montaggio: leggiMontaggio(MONTAGGIO_FINTO),
      };
    }
  } else {
    const c = process.env.MOTORE_CARTELLA;
    if (!c) throw new Fermo("Coi motori veri serve MOTORE_CARTELLA: la cartella fuori dal repository con brief.json");
    cartella = path.resolve(c);
    if (cartella.startsWith(path.resolve(process.cwd(), "..") + path.sep)) {
      throw new Fermo("MOTORE_CARTELLA sta dentro il repository: brief e copione del cliente non vanno nei file tracciati");
    }
    brief = await leggiBrief(cartella);
  }
  if (arg.copione) {
    brief.copione = await leggiCopione(arg.copione);
    const n = battute(brief.copione).length;
    if (brief.regie && brief.regie.length !== n) {
      // Nel finto le regie le riscrive il Claude finto; nel vero vanno aggiornate nel brief.
      if (modo === "vero") throw new Fermo(`Il copione ha ${n} battute e brief.json ${brief.regie.length} regie: vanno aggiornate insieme.`);
      brief.regie = null;
    }
    // Le grafiche si ancorano a frasi del copione: se il copione cambia, si ricontrollano subito.
    if (brief.montaggio) {
      try {
        sceneDelMontaggio(brief.montaggio, paroleDelCopione(battute(brief.copione).join(" ")));
      } catch (e) {
        if (modo === "vero") throw new Fermo(`${messaggio(e)}. Il blocco «montaggio» di brief.json va aggiornato insieme al copione.`);
        brief.montaggio = null;
      }
    }
  }

  const rete = await installaRete({ modo, cartella, maxTask: Math.min(TETTO_TASK[arg.comando], arg.maxTask ?? Infinity) });
  const daQui = await dimensione(rete.registro);
  console.log(`Motore ${modo === "finto" ? "FINTO (niente esce, niente si spende)" : "VERO"} · comando «${arg.comando}» · cartella ${cartella}`);

  const app = await caricaApp();
  const c: Contesto = { arg, modo, cartella, brief, rete, app, stato: await leggiStato(cartella) };

  let ok = false;
  try {
    ok = await app.conBrand(brief.brand, async () => {
      // Se il brand non passasse, l'app ripiegherebbe sul brand di default:
      // si controlla prima di scrivere qualunque cosa.
      if ((await app.brandAttivo()) !== brief.brand) throw new Fermo(`Il brand «${brief.brand}» non è stato imposto`);
      return esegui(c);
    });
  } catch (e) {
    if (e instanceof Fermo) console.error(`\nFermo: ${e.message}`);
    else console.error("\nErrore inatteso:", e);
    ok = false;
  }

  const problemi = await problemiDiRete(rete.registro, daQui);
  if (problemi.length > 0) {
    console.error(`\nLa rete ha registrato ${problemi.length} chiamate fallite o bloccate:`);
    for (const p of problemi.slice(0, 20)) console.error(`  • ${p}`);
    ok = false;
  }
  console.log(`\nGenerazioni Kie avviate da questo comando: ${rete.taskAvviati()}.`);
  return ok ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Fermo ? `Fermo: ${e.message}` : e);
    process.exit(e instanceof Fermo ? 1 : 2);
  },
);
