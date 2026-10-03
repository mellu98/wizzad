// Il piede della vetrina, uguale su ogni pagina.
//
// Le colonne seguono le domande di chi arriva: cosa fa, come si impara, cosa
// non fa, come si entra. La terza colonna è quella che di solito non c'è: sta
// qui perché dichiarare i limiti prima è più veloce che spiegarli dopo.

import Link from "next/link";
import { CAPACITA } from "@/lib/sito/capacita";

export default function SitoFooter() {
  return (
    <footer className="lp2-footer">
      <div className="lp2-footer-col">
        <span className="lp2-logo">◈ wizzadd.ai</span>
        <p>Il sistema operativo per store DTC italiani, contrassegno incluso.</p>
      </div>
      <div className="lp2-footer-col">
        <b>Capacità</b>
        {CAPACITA.map((c) => (
          <Link key={c.slug} href={`/capacita/${c.slug}`}>{c.nome}</Link>
        ))}
      </div>
      <div className="lp2-footer-col">
        <b>Prodotto</b>
        <Link href="/come-funziona">Come funziona</Link>
        <Link href="/guide">Guide</Link>
        <Link href="/confronto">Confronto</Link>
        <Link href="/prezzi">Prezzi</Link>
      </div>
      <div className="lp2-footer-col">
        <b>Trasparenza</b>
        <Link href="/trasparenza">Regole ferme</Link>
        <Link href="/trasparenza#limiti">Cosa non fa</Link>
        <Link href="/contatti">Contatti</Link>
        <Link href="/accedi">Entra</Link>
      </div>
    </footer>
  );
}
