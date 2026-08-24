"use client";

// La navigazione della plancia. Undici stanze, non una sola pagina lunga: i
// tenant, cosa è rotto, cosa è successo, il mercato, le skill, la crescita,
// i pagamenti, l'utilizzo, i costi, i creativi, i modelli.
//
// La divisione dei soldi è in quattro e non è casuale: **Crescita** è quanto
// entra (abbonamenti, affiliati, ruota), **Pagamenti** è come entra (Whop,
// pool, listino), **Utilizzo** è quanto esce per ogni CLIENTE, **Costi** è
// quanto costa fare una cosa — la domanda per PRODOTTO, da cui si costruisce
// un listino. Mescolarle produce un cruscotto che nessuno legge.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

const VOCI = [
  { href: "/admin", label: "Tenant", esatta: true },
  { href: "/admin/problemi", label: "Problemi" },
  { href: "/admin/salute", label: "Salute" },
  { href: "/admin/registro", label: "Registro" },
  { href: "/admin/mercato", label: "Mercato" },
  { href: "/admin/skills", label: "Skills" },
  { href: "/admin/crescita", label: "Crescita" },
  { href: "/admin/pagamenti", label: "Pagamenti" },
  { href: "/admin/utilizzo", label: "Utilizzo" },
  { href: "/admin/costi", label: "Costi" },
  { href: "/admin/creativi", label: "Creativi" },
  { href: "/admin/modelli", label: "Modelli" },
];

export default function AdminNav({ problemi }: { problemi?: number }) {
  const pathname = usePathname();
  const t = useT();
  const attiva = (h: string, esatta?: boolean) =>
    esatta ? pathname === h : pathname === h || pathname.startsWith(h + "/");

  return (
    <nav className="adm-nav" aria-label={t("Navigazione superadmin")}>
      {VOCI.map((v) => (
        <Link key={v.href} href={v.href} className={attiva(v.href, v.esatta) ? "on" : ""}>
          {t(v.label)}
          {v.href === "/admin/problemi" && !!problemi && <span className="adm-nav-badge">{problemi}</span>}
        </Link>
      ))}
      <Link className="adm-nav-esci" href="/panoramica">{t("← Jarvis")}</Link>
    </nav>
  );
}
