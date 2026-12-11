import Link from "next/link";
import type { Testata } from "@/lib/wizzad/dati";
import { euro } from "@/lib/wizzad/conto";

const TIPI: Record<string, string> = { ecommerce: "E-commerce", ecom: "E-commerce", infobusiness: "Infobusiness", digitale: "Prodotto digitale", saas: "Software" };

// La barra in alto: di chi è il progetto e quanto si è speso, in euro.
export default function Barra({ t }: { t: Testata }) {
  return (
    <header className="wz-barra">
      <Link href="/wizzad" className="wz-nota" style={{ textDecoration: "none", fontWeight: 600 }}>wizzad.ai</Link>
      <span aria-hidden="true" style={{ color: "#C5CBD6" }}>/</span>
      <span className="nome">{t.nome}</span>
      {t.tipo && <span className="wz-tipo">{TIPI[t.tipo] ?? t.tipo}</span>}
      <span className="spazio" />
      {t.speso != null && (
        <Link href="/wizzad/impostazioni" className="soldi" title="Spesa della settimana sul tetto del progetto">
          <b>{euro(t.speso)}</b>{t.tetto ? ` su ${euro(t.tetto)}` : ""}
        </Link>
      )}
    </header>
  );
}
