import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";

// L'indirizzo a cui il fornitore ci richiama a lavoro finito.
//
// Fino a oggi l'avanzamento dipendeva da qualcuno che guardava: il polling parte
// dalla pagina del progetto. Chiudi la scheda mentre una clip è in coda e il
// fornitore la consegna comunque — nessuno la raccoglie. La clip la paghi e non
// la vedi, e a venti minuti il sistema la dichiarava anche morta.
//
// ## Il token non è una configurazione nuova
//
// Si deriva da `HERMES_EXECUTOR_SECRET` con un HMAC: l'URL è stabile (il
// fornitore lo salva e lo riusa), non è indovinabile senza il segreto, e il
// segreto non viaggia mai. Una variabile d'ambiente in più sarebbe una cosa in
// più da configurare per stare fermi nello stesso posto.
//
// ## Il callback è una SVEGLIA, non una fonte
//
// Il corpo della richiesta non viene creduto: da lì si prende solo l'id del
// task, e poi si chiede al fornitore com'è andata con una GET autenticata. Un
// callback contraffatto può al massimo farci rileggere uno stato che è già vero
// — non può iniettare l'URL di un video, né dichiarare completa una generazione
// che non è mai partita.

const ETICHETTA = "studio-callback-v1";

function segreto(): string {
  return process.env.SESSIONE_SECRET ?? process.env.HERMES_EXECUTOR_SECRET ?? "";
}

/** Il token del collettore. Vuoto quando il segreto non è configurato. */
export function tokenCallback(): string {
  const s = segreto();
  if (!s) return "";
  return createHmac("sha256", s).update(ETICHETTA).digest("hex").slice(0, 40);
}

/** Confronto a tempo costante: un token si verifica così, non con `===`. */
export function tokenCallbackValido(dato: string): boolean {
  const atteso = tokenCallback();
  if (!atteso || !dato || dato.length !== atteso.length) return false;
  return timingSafeEqual(Buffer.from(dato), Buffer.from(atteso));
}

/**
 * L'URL pubblico del collettore, o null.
 *
 * Null significa «non lo sappiamo»: nessun segreto configurato, oppure siamo
 * fuori da una richiesta HTTP e l'host non è deducibile. In quel caso il task
 * parte senza callback e resta il polling — che è come funzionava prima, quindi
 * non perde niente rispetto a oggi.
 */
export async function urlCallback(): Promise<string | null> {
  const token = tokenCallback();
  if (!token) return null;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
    if (!host) return null;
    // In locale il fornitore non ci arriverebbe: niente callback, e il polling
    // fa il suo lavoro come sempre.
    if (host.startsWith("localhost") || host.startsWith("127.")) return null;
    return `https://${host}/api/studio/callback/kie/${token}`;
  } catch {
    return null;
  }
}
