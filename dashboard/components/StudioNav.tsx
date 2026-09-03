"use client";

// La barra dello Studio.
//
// Lo Studio non è una pagina della dashboard: è un posto in cui si entra e si
// lavora. Con la sidebar di Jarvis accanto lo era solo di nome — mentre scrivi
// un'ad hai davanti agli occhi ordini, giacenze e P&L, che qui non servono e
// distraggono. Qui c'è la sua navigazione e basta, e una porta per uscire.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

const VOCI: { label: string; href: string; esatta?: boolean; badge?: string }[] = [
  { label: "Le tue ads", href: "/studio", esatta: true },
  { label: "Genera", href: "/studio/genera" },
  { label: "Framework", href: "/studio/framework" },
  { label: "Statiche", href: "/studio/statiche" },
  { label: "Libreria", href: "/studio/libreria" },
  { label: "Avatar", href: "/studio/avatar" },
  // Le funzioni singole (trascrivi, voce, ridoppia, native, traduci una
  // creative, assistente) stanno dietro una porta sola: una barra da tredici
  // voci non si legge, e «dove sta la cosa che cerco» diventa un lavoro.
  { label: "Strumenti", href: "/studio/strumenti" },
  // In costruzione: la voce c'è perché la pagina dichiara cosa arriva e cosa
  // si può già fare oggi — non una porta chiusa, una data di apertura.
  { label: "Brandtracker", href: "/studio/brandtracker" },
  { label: "Discovery", href: "/studio/discovery", badge: "A BREVE" },
  { label: "Motori e budget", href: "/studio/motori" },
  { label: "Claude via MCP", href: "/studio/collegamenti" },
];

export default function StudioNav() {
  const pathname = usePathname();
  const t = useT();

  const SOTTO_STRUMENTI = ["/studio/native", "/studio/doppia", "/studio/assistente"];
  const attiva = (href: string, esatta?: boolean) =>
    esatta ? pathname === href
    : href === "/studio/strumenti" && SOTTO_STRUMENTI.some((p) => pathname.startsWith(p)) ? true
    : pathname === href || pathname.startsWith(href + "/");

  // Dentro un progetto nessuna voce è attiva: si è un livello più in giù, e
  // accenderne una racconterebbe il falso.
  const dentroProgetto = /^\/studio\/\d+/.test(pathname);

  return (
    <header className="sn">
      {/* La porta d'uscita PRIMA del logo: una freccia che si capisce senza
          leggere — il link testuale a destra resta, ma è questa che si vede. */}
      <Link className="sn-back" href="/panoramica" title={t("Torna a Jarvis")} aria-label={t("Torna a Jarvis")}>
        ←
      </Link>
      <Link className="sn-brand" href="/studio">
        <span className="sn-logo">▶</span>
        <span className="sn-brand-copy">
          <b>Studio</b>
          <em>{t("fabbrica creativa")}</em>
        </span>
      </Link>

      <nav className="sn-nav" aria-label={t("Navigazione Studio")}>
        {VOCI.map((v) => (
          <Link key={v.href} href={v.href}
            className={`sn-voce ${!dentroProgetto && attiva(v.href, v.esatta) ? "on" : ""}`}>
            {t(v.label)}
            {v.badge && <span className="sn-badge">{t(v.badge)}</span>}
          </Link>
        ))}
      </nav>

      <Link className="sn-esci" href="/panoramica">{t("← Torna a Jarvis")}</Link>
    </header>
  );
}
