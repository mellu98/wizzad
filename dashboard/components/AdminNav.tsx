"use client";

// La navigazione della plancia. Sette stanze, non una sola pagina lunga: i
// tenant, cosa è rotto, cosa è successo, il mercato, le skill, la crescita,
// i pagamenti.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

const VOCI = [
  { href: "/admin", label: "Tenant", esatta: true },
  { href: "/admin/problemi", label: "Problemi" },
  { href: "/admin/registro", label: "Registro" },
  { href: "/admin/mercato", label: "Mercato" },
  { href: "/admin/skills", label: "Skills" },
  { href: "/admin/crescita", label: "Crescita" },
  { href: "/admin/pagamenti", label: "Pagamenti" },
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
