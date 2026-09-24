import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Chi può far girare un cron: solo chi porta `Authorization: Bearer
 * $CRON_SECRET`, che è quello che Vercel manda da solo quando la variabile
 * esiste.
 *
 * Senza segreto si RIFIUTA, per tutti e tre i cron. Il battito della coda e il
 * travaso si lasciavano aperti con l'argomento «non restituiscono dati e non
 * regalano niente» — ma chiunque in rete poteva farli girare a ripetizione:
 * ogni giro interroga i fornitori per tutti i brand, scarica e ricarica file,
 * e occupa una funzione per cinque minuti. Una rotta che lavora per conto di
 * tutti i clienti non si lascia azionare a nessuno.
 *
 * Confronto a tempo costante sugli hash, così nemmeno la lunghezza trapela.
 */
export function cronAutorizzato(req: Request): boolean {
  const atteso = process.env.CRON_SECRET ?? "";
  if (!atteso) return false;
  const dato = req.headers.get("authorization") ?? "";
  const a = createHash("sha256").update(dato).digest();
  const b = createHash("sha256").update(`Bearer ${atteso}`).digest();
  return timingSafeEqual(a, b);
}
