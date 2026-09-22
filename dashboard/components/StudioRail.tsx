"use client";

// Il rail dello Studio: una colonna di icone, pulita e morbida, come sugli
// editor di nodi. Non sostituisce la barra in alto (brand, uscita): è la
// mano sinistra — i posti dove si va dieci volte al giorno, a un clic da
// qualunque schermata dello Studio.
//
// Le voci vengono da lib/studio/nav.ts (voci con `rail: true`), raggruppate
// nei suoi tre gruppi: è una VISTA compatta della stessa lista, non una
// seconda lista scritta a mano — prima Preset viveva SOLO qui, e un piano
// che non monta il rail (solo-Studio) non ci arrivava mai.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { NAV_STUDIO, GRUPPI_NAV, voceNavAttiva } from "@/lib/studio/nav";

export default function StudioRail() {
  const t = useT();
  const path = usePathname() ?? "";
  const gruppi = GRUPPI_NAV.map((g) => NAV_STUDIO.filter((v) => v.gruppo === g && v.rail)).filter((g) => g.length > 0);
  // Eccezione dichiarata: dentro un progetto (/studio/<id>) si è ancora
  // "nelle tue ads" per il rail — a differenza della barra in alto, che
  // spegne tutto perché è un livello più in giù. La regola generica di
  // voceNavAttiva non la sa, e non deve: è specifica di questa sola voce.
  const attiva = (v: (typeof NAV_STUDIO)[number]) =>
    v.id === "ads" ? (path === "/studio" || /^\/studio\/\d+/.test(path)) : voceNavAttiva(v, path);
  return (
    <nav className="strl glass" aria-label={t("Studio")}>
      <Link className="strl-logo" href="/studio" title="Studio" aria-label="Studio">◈</Link>
      {gruppi.map((g, i) => (
        <div className="strl-gruppo" key={i}>
          {/* Il titolo porta anche la nota: nel rail si vede solo l'icona, e
              il passaggio del mouse è l'unico posto in cui «❖» può dire
              cos'è. */}
          {g.map((v) => (
            <Link key={v.href} href={v.href} className={`strl-v ${attiva(v) ? "on" : ""}`}
              title={v.nota ? `${t(v.etichetta)} — ${t(v.nota)}` : t(v.etichetta)}>
              <span aria-hidden>{v.icona}</span>
              <em>{t(v.etichetta)}</em>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
