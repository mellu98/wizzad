import "server-only";
import { cookies } from "next/headers";
import { COOKIE_SESSIONE, segretoSessione, verifica, type Sessione } from "@/lib/sessione";

// Chi sta guardando, lato server.
//
// Stessa regola del middleware:
//
//   sessione valida                → sei tu, col tuo ruolo
//   niente sessione, ambiente aperto → passa, e l'interfaccia lo dichiara in rosso
//   niente sessione, ambiente chiuso → fuori
//
// «Aperto» significa: interruttore `ACCESSO_UTENTE` spento e nessuna
// `DASHBOARD_PASSWORD`. È lo stato in cui sta l'ambiente oggi, e chiuderlo
// prima che esista un utente con cui rientrare sarebbe un modo elegante di
// perdere l'accesso al proprio pannello.

export async function utenteCorrente(): Promise<Sessione | null> {
  const biglietto = (await cookies()).get(COOKIE_SESSIONE)?.value;
  return verifica(biglietto, segretoSessione());
}

/** Vero quando questo ambiente è ancora raggiungibile senza credenziali. */
export function accessoNonConfigurato(): boolean {
  return process.env.ACCESSO_UTENTE !== "1" && !process.env.DASHBOARD_PASSWORD;
}

/** Vero quando l'accesso per utente è acceso davvero. */
export function accessoAttivo(): boolean {
  return process.env.ACCESSO_UTENTE === "1" && !!segretoSessione();
}

/**
 * Le scritture riservate al superadmin.
 *
 * Qui non esiste la via di mezzo dell'ambiente aperto, ed è voluto: lasciar
 * leggere un pannello aperto è una scelta che stai facendo tu finché
 * configuri; lasciar *scrivere* a chi passa non lo è mai. Per scrivere si
 * accede — e l'accesso funziona anche con l'interruttore spento.
 */
export async function soloSuperadmin(): Promise<{ ok: boolean; motivo?: string; sessione?: Sessione }> {
  const s = await utenteCorrente();
  if (s?.ruolo === "superadmin") return { ok: true, sessione: s };
  return { ok: false, motivo: s ? "serve il ruolo superadmin" : "serve l'accesso: nessuna sessione" };
}
