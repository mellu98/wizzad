// La sessione: un biglietto firmato, verificabile ovunque.
//
// Perché non il token di Supabase direttamente: il middleware gira sull'edge e
// dovrebbe chiamare Supabase a ogni richiesta per validarlo. Qui la password è
// verificata da Supabase Auth (unica fonte di verità sull'identità), e da quel
// momento portiamo un biglietto nostro, firmato in HMAC, che si verifica in
// microsecondi senza rete.
//
// Il file non importa `server-only` perché lo usa anche il middleware. Non
// contiene segreti: li riceve.

export type Sessione = {
  email: string;
  /** owner | member | superadmin */
  ruolo: string;
  /** il brand di partenza; il selettore in topbar può cambiarlo */
  brand: string | null;
  /**
   * I brand su cui questo utente ha un posto.
   *
   * Sta dentro il biglietto firmato e non in una query: il brand attivo si
   * legge a ogni richiesta, in quaranta file, e un giro sul database ogni
   * volta sarebbe un costo per niente. Firmato significa che il browser non
   * può aggiungersene uno. Il superadmin non ha l'elenco: li vede tutti.
   */
  brands?: string[];
  /**
   * I moduli del piano del brand attivo, FIRMATI: il middleware decide senza
   * toccare il database. Si aggiornano al login e a ogni cambio brand; un
   * biglietto vecchio senza questo campo non chiude niente — meglio un giro
   * di grazia che un cliente pagante chiuso fuori da un campo mancante.
   */
  moduli?: string[];
  /** scadenza, secondi epoch */
  exp: number;
};

export const COOKIE_SESSIONE = "jarvis_sessione";
export const DURATA_GIORNI = 30;

const enc = new TextEncoder();

function b64url(dati: ArrayBuffer | Uint8Array): string {
  const bytes = dati instanceof Uint8Array ? dati : new Uint8Array(dati);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function daB64url(testo: string): string {
  const s = testo.replace(/-/g, "+").replace(/_/g, "/");
  return atob(s + "=".repeat((4 - (s.length % 4)) % 4));
}

async function chiave(segreto: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw", enc.encode(segreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"],
  );
}

/** Il biglietto: payload in chiaro (non è un segreto) più la firma. */
export async function firma(sessione: Sessione, segreto: string): Promise<string> {
  const corpo = b64url(enc.encode(JSON.stringify(sessione)));
  const firma = await crypto.subtle.sign("HMAC", await chiave(segreto), enc.encode(corpo));
  return `${corpo}.${b64url(firma)}`;
}

/**
 * Verifica firma e scadenza. Restituisce null su qualunque anomalia: un
 * biglietto storto è un biglietto assente, non un errore da spiegare a chi lo
 * presenta.
 */
export async function verifica(biglietto: string | undefined, segreto: string): Promise<Sessione | null> {
  if (!biglietto || !segreto) return null;
  const punto = biglietto.lastIndexOf(".");
  if (punto <= 0) return null;
  const corpo = biglietto.slice(0, punto);
  const attesa = biglietto.slice(punto + 1);
  try {
    const ok = await crypto.subtle.verify(
      "HMAC", await chiave(segreto),
      Uint8Array.from(daB64url(attesa), (c) => c.charCodeAt(0)),
      enc.encode(corpo),
    );
    if (!ok) return null;
    const s = JSON.parse(daB64url(corpo)) as Sessione;
    if (!s.email || !s.exp || s.exp * 1000 < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

/**
 * Il segreto di firma. Riusa quello dell'executor: è già server-side, già
 * obbligatorio in produzione, e non deve esistere un secondo segreto da
 * ruotare. `SESSIONE_SECRET` lo sovrascrive se un giorno serve separarli.
 */
export function segretoSessione(): string {
  return process.env.SESSIONE_SECRET ?? process.env.HERMES_EXECUTOR_SECRET ?? "";
}
