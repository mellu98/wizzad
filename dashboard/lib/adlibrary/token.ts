import "server-only";
import { statoToken, type StatoToken } from "./conti";

// Il token dell'Ad Library: ispezionarlo e allungarlo.
//
// ── Perché questo file esiste ─────────────────────────────────────────────
//
// Il token che si copia dal Graph API Explorer dura **una o due ore**. Senza
// questo passaggio l'integrazione funziona il pomeriggio in cui la si collega
// e smette la mattina dopo, con un messaggio — «token non valido» — che
// sembra un errore di configurazione mentre è la scadenza normale.
//
// Meta offre lo scambio: un token breve si trasforma in uno da **60 giorni**
// se si hanno app id e app secret. Lo facciamo alla verifica, e la scadenza
// la scriviamo: un limite dichiarato si governa, un limite taciuto diventa un
// guasto.

const GRAPH = "https://graph.facebook.com/v21.0";

export type Ispezione = {
  ok: boolean;
  /** ISO, oppure null se il token non scade (system user). */
  scade_il: string | null;
  /** I permessi che il token porta davvero: non quelli che credevamo. */
  scopes: string[];
  tipo: string | null;
  stato: StatoToken;
  errore: string | null;
};

type DebugRisposta = {
  data?: {
    is_valid?: boolean;
    expires_at?: number;
    scopes?: string[];
    type?: string;
    error?: { message?: string };
  };
  error?: { message?: string };
};

/**
 * Cosa dice Meta di questo token — non cosa ne pensiamo noi.
 *
 * `debug_token` vuole un token d'app (`app_id|app_secret`); senza app id e
 * secret non si può interrogare, e allora si dichiara di non sapere invece di
 * inventare una scadenza.
 */
export async function ispeziona(
  token: string, appId: string, appSecret: string, adesso = new Date().toISOString(),
): Promise<Ispezione> {
  const vuoto = (errore: string | null): Ispezione => ({
    ok: false, scade_il: null, scopes: [], tipo: null,
    stato: { valido: true, giorni: null, urgente: false, testo: "Scadenza sconosciuta." },
    errore,
  });

  if (!token) return vuoto("Token mancante.");
  if (!appId || !appSecret) {
    // Non è un errore: è un'informazione che non abbiamo. Il token può
    // funzionare benissimo — semplicemente non sappiamo per quanto.
    return {
      ok: true, scade_il: null, scopes: [], tipo: null,
      stato: {
        valido: true, giorni: null, urgente: false,
        testo: "Scadenza sconosciuta: senza app id e app secret non si può chiedere a Meta quanto dura.",
      },
      errore: null,
    };
  }

  const url = `${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}`
    + `&access_token=${encodeURIComponent(`${appId}|${appSecret}`)}`;
  try {
    const j = (await (await fetch(url, { cache: "no-store" })).json()) as DebugRisposta;
    if (j.error) return vuoto(j.error.message ?? "debug_token ha rifiutato.");
    const d = j.data ?? {};
    if (d.error?.message) return vuoto(d.error.message);
    // `expires_at: 0` significa «non scade», non «scaduto nel 1970».
    const scade = d.expires_at && d.expires_at > 0 ? new Date(d.expires_at * 1000).toISOString() : null;
    return {
      ok: Boolean(d.is_valid),
      scade_il: scade,
      scopes: d.scopes ?? [],
      tipo: d.type ?? null,
      stato: statoToken(scade, adesso),
      errore: d.is_valid ? null : "Meta dichiara il token non valido.",
    };
  } catch (e) {
    return vuoto(e instanceof Error ? e.message : String(e));
  }
}

export type Allungamento =
  | { ok: true; token: string; scade_il: string | null; cambiato: boolean }
  | { ok: false; errore: string };

/**
 * Da token breve a token da 60 giorni.
 *
 * Meta restituisce lo **stesso** token quando è già a lunga durata: `cambiato`
 * dice quale dei due casi è successo, così l'interfaccia non promette uno
 * scambio che non è avvenuto.
 */
export async function allunga(token: string, appId: string, appSecret: string): Promise<Allungamento> {
  if (!appId || !appSecret) {
    return { ok: false, errore: "Servono app id e app secret dell'app Meta per allungare il token." };
  }
  const url = `${GRAPH}/oauth/access_token?grant_type=fb_exchange_token`
    + `&client_id=${encodeURIComponent(appId)}`
    + `&client_secret=${encodeURIComponent(appSecret)}`
    + `&fb_exchange_token=${encodeURIComponent(token)}`;
  try {
    const j = (await (await fetch(url, { cache: "no-store" })).json()) as {
      access_token?: string; expires_in?: number; error?: { message?: string };
    };
    if (j.error || !j.access_token) return { ok: false, errore: j.error?.message ?? "Lo scambio non ha restituito un token." };
    const scade = j.expires_in && j.expires_in > 0
      ? new Date(Date.now() + j.expires_in * 1000).toISOString()
      : null;
    return { ok: true, token: j.access_token, scade_il: scade, cambiato: j.access_token !== token };
  } catch (e) {
    return { ok: false, errore: e instanceof Error ? e.message : String(e) };
  }
}
