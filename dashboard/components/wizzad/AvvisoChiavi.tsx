import Link from "next/link";
import type { ChiaveMancante } from "@/lib/wizzad/dati";

// Se manca una chiave lo si dice subito, in alto, e si porta dove si inserisce.
// Senza, ogni bottone che la usa risponde con un errore e sembra rotto.
export default function AvvisoChiavi({ manca }: { manca: ChiaveMancante[] }) {
  if (!manca.length) return null;
  return (
    <div className="wz-avviso" role="status">
      <span>
        Mancano le chiavi di {manca.map((m) => m.nome).join(", ")}: senza non si può {manca.map((m) => m.serve).join(" né ")}.
      </span>
      <Link className="wz-btn piccolo" href="/wizzad/integrazioni">Inseriscile in Integrazioni</Link>
    </div>
  );
}
