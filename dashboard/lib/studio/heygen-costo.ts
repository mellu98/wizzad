// Quanto consuma HeyGen, motore per motore.
//
// File PURO — nessuna query, nessun I/O — prove in `scripts/prova-heygen-costo.ts`.
//
// ── Cosa si paga ──────────────────────────────────────────────────────────
//
// HeyGen fattura **al secondo di video prodotto**, in crediti, e il numero di
// crediti al secondo dipende dal **motore dell'avatar**. Non è una sfumatura:
// fra il motore di uno studio avatar e Avatar IV ci sono **sei volte**, e il
// conto di una VSL da quattro minuti passa da un euro e mezzo a nove.
//
// I numeri vengono dalla tabella ufficiale delle tariffe enterprise di HeyGen
// (developers.heygen.com/docs/enterprise-pricing, letta il 22/09/2026), dove
// un credito vale 0,50 $. Il pay-as-you-go dell'API costa lo stesso: la
// tariffa pubblicata per Avatar V è «0,05 $ al secondo — 3 $ al minuto», che
// è esattamente 0,1 crediti/s × 0,50 $.
//
// ── Perché i crediti stanno qui e gli euro no ─────────────────────────────
//
// Le **tariffe** sono il prodotto del fornitore: quante unità consuma una
// cosa. Il **prezzo di un'unità** è denaro, cambia nel tempo e va versionato
// — sta in `listino_fornitori` come per KIE, e per la stessa ragione: con un
// solo numero, il giorno in cui HeyGen ritocca il listino il costo di marzo
// cambierebbe ad agosto.

/** I motori, col nome che hanno nella tabella del fornitore. */
export type MotoreHeygen =
  | "avatar_iii_studio"
  | "avatar_iii_foto"
  | "avatar_iv"
  | "avatar_v"
  | "video_agent"
  | "lipsync_veloce"
  | "lipsync_preciso"
  | "traduzione_veloce"
  | "traduzione_precisa"
  | "tts";

export type Tariffa = {
  id: MotoreHeygen;
  nome: string;
  /** crediti per secondo di video prodotto */
  creditiAlSecondo: number;
  /** cosa lo usa in Jarvis, o perché non lo usiamo */
  dove: string;
};

/**
 * La tabella, così come la pubblica HeyGen.
 *
 * Sta in un array e non in un oggetto perché si **mostra**: la pagina dei
 * motori deve poter dire al CEO quanto costa ognuno, e una tabella che
 * esiste solo come costanti sparse non si può stampare.
 */
export const TARIFFE: Tariffa[] = [
  {
    id: "avatar_iii_studio", nome: "Avatar III — studio o digital twin",
    creditiAlSecondo: 0.0167,
    dove: "È quello che usa wizzadd.ai: `/v2/video/generate` con un avatar del catalogo. Il più economico dei tre.",
  },
  {
    id: "avatar_iii_foto", nome: "Avatar III — da una foto (talking photo)",
    creditiAlSecondo: 0.0433,
    dove: "wizzadd.ai lo usa quando scegli un talking photo. Costa 2,6 volte lo studio avatar: è la differenza che una stima piatta nasconde.",
  },
  {
    id: "avatar_iv", nome: "Avatar IV",
    creditiAlSecondo: 0.1,
    dove: "Endpoint suo (`/v2/video/av4/generate`), che wizzadd.ai NON chiama. Sei volte lo studio avatar.",
  },
  {
    id: "avatar_v", nome: "Avatar V",
    creditiAlSecondo: 0.1,
    dove: "Come Avatar IV. È la tariffa che HeyGen pubblica come «3 $ al minuto».",
  },
  {
    id: "video_agent", nome: "Video Agent (dal prompt al video)",
    creditiAlSecondo: 0.0667,
    dove: "Non usato: qui il copione lo scrive il CEO, non il fornitore.",
  },
  {
    id: "lipsync_veloce", nome: "Lip-sync — veloce", creditiAlSecondo: 0.05,
    dove: "Non usato: il ridoppio passa da KIE, già misurato.",
  },
  {
    id: "lipsync_preciso", nome: "Lip-sync — preciso", creditiAlSecondo: 0.1,
    dove: "Non usato, ma è il metro di confronto col lip-sync di KIE.",
  },
  {
    id: "traduzione_veloce", nome: "Traduzione video — solo audio", creditiAlSecondo: 0.05,
    dove: "Non usato: `/studio/doppia` traduce con ElevenLabs, che è a forfait.",
  },
  {
    id: "traduzione_precisa", nome: "Traduzione video — con labiale", creditiAlSecondo: 0.1,
    dove: "Non usato, stessa ragione.",
  },
  {
    id: "tts", nome: "Voce da testo (Starfish)", creditiAlSecondo: 0.000333,
    dove: "Praticamente gratis (un centesimo di credito al minuto), ma la voce del brand resta ElevenLabs.",
  },
];

/** Creare un avatar o un talking photo costa una tantum, non al secondo. */
export const CREDITI_CREAZIONE_AVATAR = 1;

export const tariffa = (id: MotoreHeygen): Tariffa | null =>
  TARIFFE.find((t) => t.id === id) ?? null;

/**
 * Quale motore usa una spina, dato com'è fatto il personaggio.
 *
 * È l'unico punto che traduce la scelta dell'interfaccia («questo avatar»,
 * «questa foto») nella riga di listino giusta. Sbagliarlo non fallisce:
 * prenota il budget con la tariffa di un altro motore.
 */
export const motorePerSpina = (genere: "avatar" | "foto" | undefined): MotoreHeygen =>
  genere === "foto" ? "avatar_iii_foto" : "avatar_iii_studio";

/**
 * I crediti che consuma un video di N secondi.
 *
 * Si arrotonda **per eccesso al secondo**: il fornitore fattura il video che
 * consegna, e una spina da 182,3 secondi non costa 182. Prenotare meno del
 * vero significa un tetto che non ferma niente.
 */
export function creditiVideo(secondi: number, motore: MotoreHeygen): number {
  const t = tariffa(motore);
  if (!t || secondi <= 0) return 0;
  return Math.round(Math.ceil(secondi) * t.creditiAlSecondo * 1e6) / 1e6;
}

/**
 * Da crediti a euro. `null` quando il prezzo del credito non è dichiarato —
 * mai un default, mai uno zero: senza prezzo il costo non si sa, e dirlo è
 * l'unica risposta onesta. È la stessa regola di `costi-listino.ts`.
 */
export function euroVideo(
  secondi: number, motore: MotoreHeygen, euroPerCredito: number | null,
): number | null {
  if (euroPerCredito == null || !(euroPerCredito > 0)) return null;
  return Math.round(creditiVideo(secondi, motore) * euroPerCredito * 100) / 100;
}

/** Quanto costa un minuto con quel motore: il numero che si legge in pagina. */
export function euroAlMinuto(motore: MotoreHeygen, euroPerCredito: number | null): number | null {
  return euroVideo(60, motore, euroPerCredito);
}
