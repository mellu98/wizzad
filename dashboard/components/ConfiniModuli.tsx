"use client";

// Il confine dei moduli, applicato alla rotta.
//
// La decisione (quali moduli ha questo piano) arriva dal layout, che l'ha
// letta dal catalogo. Qui si guarda solo DOVE siamo: se la rotta appartiene a
// un modulo che il piano non ha, si copre la pagina e si dice il perché —
// senza fingere un errore. «Non è nel tuo piano» è un'informazione, un 404
// finto è una bugia che genera ticket.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { moduloDiRotta } from "@/lib/moduli";
import { useT } from "@/components/LinguaProvider";

const NOME: Record<string, string> = {
  hermes: "L'agente Hermes",
  numeri: "P&L, ordini e tracking",
  commerce: "Le integrazioni e-commerce",
  studio: "La fabbrica creativa",
};

export default function ConfiniModuli({ moduli }: { moduli: string[] }) {
  const pathname = usePathname();
  const t = useT();
  const modulo = moduloDiRotta(pathname);
  if (!modulo || moduli.includes(modulo)) return null;

  return (
    <div className="blk">
      <div className="blk-card">
        <span className="blk-ic">◈</span>
        <h1>{t(NOME[modulo] ?? "Questa parte")} {t("non è nel tuo piano")}</h1>
        <p>
          Il tuo account comprende {moduli.map((m) => NOME[m]?.toLowerCase() ?? m).join(", ")}.
          Se ti serve anche questo, si aggiunge dal piano — scrivici e lo attiviamo.
        </p>
        <div className="blk-azioni">
          <Link className="lp2-cta" href="/studio">{t("Vai allo Studio")}</Link>
          <Link className="skl-ghost" href="/impostazioni">{t("Il mio piano")}</Link>
        </div>
      </div>
    </div>
  );
}
