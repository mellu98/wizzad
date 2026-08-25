"use client";

// Il rail dello Studio: una colonna di icone, pulita e morbida, come sugli
// editor di nodi. Non sostituisce la barra in alto (brand, uscita): è la
// mano sinistra — i posti dove si va dieci volte al giorno, a un clic da
// qualunque schermata dello Studio.
//
// Solo generazione ads e video: il rail è il perimetro del focus, e le voci
// sono quelle — niente clipping, niente P&L.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

// Le voci in tre gruppi, separati da una riga sottile: il lavoro (dove si
// fanno le ads), il materiale (chi recita e in che mondo), le regole (come si
// gira qui, e quanto costa). Sette icone in fila si imparano a memoria;
// tre gruppi da due o tre si leggono al primo colpo.
type Voce = { href: string; ic: string; eti: string; match: (p: string) => boolean };
const GRUPPI: Voce[][] = [
  [
    { href: "/studio", ic: "▤", eti: "Le tue ads", match: (p) => p === "/studio" || /^\/studio\/\d+/.test(p) },
    { href: "/studio/framework", ic: "✎", eti: "Framework", match: (p) => p.startsWith("/studio/framework") },
    { href: "/studio/statiche", ic: "▦", eti: "Statiche", match: (p) => p.startsWith("/studio/statiche") },
  ],
  [
    { href: "/studio/avatar", ic: "◉", eti: "Avatar e luoghi", match: (p) => p.startsWith("/studio/avatar") },
    { href: "/studio/genera", ic: "✦", eti: "Genera", match: (p) => p.startsWith("/studio/genera") },
  ],
  [
    { href: "/studio/preset", ic: "◎", eti: "Come si gira qui", match: (p) => p.startsWith("/studio/preset") },
    { href: "/studio/motori", ic: "⚙", eti: "Motori e budget", match: (p) => p.startsWith("/studio/motori") },
  ],
];

export default function StudioRail() {
  const t = useT();
  const path = usePathname() ?? "";
  return (
    <nav className="strl glass" aria-label={t("Studio")}>
      <Link className="strl-logo" href="/studio" title="Studio" aria-label="Studio">◈</Link>
      {GRUPPI.map((g, i) => (
        <div className="strl-gruppo" key={i}>
          {g.map((v) => (
            <Link key={v.href} href={v.href} className={`strl-v ${v.match(path) ? "on" : ""}`} title={t(v.eti)}>
              <span aria-hidden>{v.ic}</span>
              <em>{t(v.eti)}</em>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
