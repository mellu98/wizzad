"use client";

// La barra rossa che dice la verità sull'ambiente.
//
// Finché non c'è né una password né l'accesso per utente acceso, chiunque
// abbia l'indirizzo entra nel pannello. È uno stato legittimo mentre si
// configura, ed è il motivo per cui il middleware non chiude da solo — ma non
// deve essere uno stato silenzioso.
//
// Sulla vetrina non si vede: lì l'accesso aperto è voluto.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sulSito } from "@/lib/sito/rotte";

export default function AvvisoAccesso({ aperto }: { aperto: boolean }) {
  const pathname = usePathname();
  if (!aperto || sulSito(pathname)) return null;

  return (
    <div className="avviso-aperto">
      <span>⚠</span>
      <span>
        Questo ambiente è raggiungibile <b>senza credenziali</b>: chiunque abbia
        l&apos;indirizzo vede il tuo P&amp;L. Crea il tuo utente, poi imposta{" "}
        <code>ACCESSO_UTENTE=1</code> (o almeno <code>DASHBOARD_PASSWORD</code>) su Vercel.
      </span>
      <Link href="/accedi">Vai all&apos;accesso →</Link>
    </div>
  );
}
