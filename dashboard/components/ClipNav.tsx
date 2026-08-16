"use client";

// La barra del Clipping, gemella di quella dello Studio.
//
// Lo Studio fabbrica video dal nulla, il Clipping taglia video che esistono:
// sono due mestieri diversi e due posti diversi, non due tab della stessa
// pagina. Stessa forma della barra perché la casa è la stessa.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

const VOCI = [
  { label: "Le tue clip", href: "/clipping", esatta: true },
  { label: "Account seguiti", href: "/clipping/account" },
];

export default function ClipNav() {
  const pathname = usePathname();
  const t = useT();
  const attiva = (href: string, esatta?: boolean) =>
    esatta ? pathname === href : pathname === href || pathname.startsWith(href + "/");
  const dentroProgetto = /^\/clipping\/\d+/.test(pathname);

  return (
    <header className="sn">
      <Link className="sn-back" href="/panoramica" title={t("Torna a Jarvis")} aria-label={t("Torna a Jarvis")}>
        ←
      </Link>
      <Link className="sn-brand" href="/clipping">
        <span className="sn-logo">✂</span>
        <span className="sn-brand-copy">
          <b>Clipping</b>
          <em>{t("da lungo a verticale")}</em>
        </span>
      </Link>

      <nav className="sn-nav" aria-label="Clipping">
        {VOCI.map((v) => (
          <Link key={v.href} href={v.href}
            className={`sn-voce ${!dentroProgetto && attiva(v.href, v.esatta) ? "on" : ""}`}>
            {t(v.label)}
          </Link>
        ))}
        <Link href="/studio" className="sn-voce">{t("Studio")}</Link>
      </nav>

      <Link className="sn-esci" href="/panoramica">{t("← Torna a Jarvis")}</Link>
    </header>
  );
}
