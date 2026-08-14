import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Whop: verifica della firma e forma degli eventi.
//
// Whop segue lo standard «Standard Webhooks», non un formato proprio. Tre
// dettagli che se sbagliati fanno passare la verifica quando non dovrebbe:
//
//   1. **si firma `{id}.{timestamp}.{body}`**, non il solo body. Firmare solo
//      il corpo lascia rigiocare all'infinito un pagamento vero catturato una
//      volta;
//   2. **il segreto è base64**, con prefisso `whsec_` da togliere. Usarlo come
//      testo produce una firma che non combacia mai, e la tentazione a quel
//      punto è disattivare il controllo;
//   3. **il confronto è a tempo costante.** Un `===` su una firma perde
//      informazione byte per byte, ed è un attacco vecchio ma funzionante.
//
// Il timestamp va controllato: un evento vecchio è un evento rigiocato.
//
// Fonte: https://docs.whop.com/developer/guides/webhooks

/** Oltre questo, l'evento è vecchio abbastanza da essere una ripetizione. */
const TOLLERANZA_SECONDI = 5 * 60;

export type EsitoFirma =
  | { ok: true }
  | { ok: false; motivo: string };

export function verificaFirma(args: {
  segreto: string;
  corpo: string;
  id: string | null;
  timestamp: string | null;
  firma: string | null;
  adesso?: number;
}): EsitoFirma {
  const { segreto, corpo, id, timestamp, firma } = args;
  if (!segreto) return { ok: false, motivo: "webhook secret non configurato" };
  if (!id || !timestamp || !firma) return { ok: false, motivo: "intestazioni di firma mancanti" };

  const t = Number(timestamp);
  if (!Number.isFinite(t)) return { ok: false, motivo: "timestamp non valido" };
  const adesso = args.adesso ?? Math.floor(Date.now() / 1000);
  if (Math.abs(adesso - t) > TOLLERANZA_SECONDI) {
    return { ok: false, motivo: `evento fuori tempo (${Math.abs(adesso - t)}s): possibile replay` };
  }

  const chiave = Buffer.from(segreto.replace(/^whsec_/, ""), "base64");
  const atteso = createHmac("sha256", chiave).update(`${id}.${timestamp}.${corpo}`).digest("base64");

  // L'intestazione può portare più firme separate da spazio, ognuna con la sua
  // versione: durante una rotazione della chiave ne arrivano due. Basta che
  // UNA combaci, altrimenti ruotare il segreto significherebbe perdere eventi.
  const candidate = firma.split(" ").map((p) => p.split(",").slice(1).join(",")).filter(Boolean);
  const a = Buffer.from(atteso);
  for (const c of candidate) {
    const b = Buffer.from(c);
    if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
  }
  return { ok: false, motivo: "firma non valida" };
}

export type EventoWhop = {
  id?: string;
  type?: string;
  data?: Record<string, unknown>;
};

/**
 * Gli eventi che ci interessano, e cosa significano per noi.
 *
 * Gli altri arrivano lo stesso e vengono registrati senza agire: una tabella di
 * eventi ricevuti-e-ignorati è come si scopre che Whop ha cambiato nome a un
 * evento, invece di accorgersene dai rinnovi che smettono di arrivare.
 */
export const EVENTI = {
  PAGAMENTO: "payment.succeeded",
  ATTIVATO: "membership.activated",
  DISATTIVATO: "membership.deactivated",
  PROVA_IN_SCADENZA: "membership.trial_ending_soon",
  DISDETTA_CAMBIATA: "membership.cancel_at_period_end_changed",
} as const;

/** Il primo valore non vuoto fra più percorsi: i payload cambiano forma fra versioni. */
export function primo(d: Record<string, unknown> | undefined, ...chiavi: string[]): string | null {
  if (!d) return null;
  for (const k of chiavi) {
    const v = k.split(".").reduce<unknown>((acc, p) => (acc as Record<string, unknown>)?.[p], d);
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

/** Un importo che può arrivare in euro o in centesimi, a seconda del campo. */
export function importo(d: Record<string, unknown> | undefined, ...chiavi: string[]): number | null {
  if (!d) return null;
  for (const k of chiavi) {
    const v = k.split(".").reduce<unknown>((acc, p) => (acc as Record<string, unknown>)?.[p], d);
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}
