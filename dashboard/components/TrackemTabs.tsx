"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Track'em è una sezione, non una pagina: raccolta, soglie, inserzioni e
// installazione sono lo stesso lavoro visto da quattro angoli.
const TABS = [
  { href: "/trackem", label: "Panoramica", ic: "◎" },
  { href: "/trackem/soglie", label: "Soglie", ic: "◴" },
  { href: "/trackem/ads", label: "Inserzioni", ic: "▤" },
  { href: "/trackem/setup", label: "Installazione", ic: "⚙" },
];

export default function TrackemTabs() {
  const path = usePathname();
  return (
    <nav className="tk-tabs">
      {TABS.map((t) => {
        const attiva = t.href === "/trackem" ? path === "/trackem" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={`tk-tab ${attiva ? "on" : ""}`}>
            <span className="tk-tab-ic">{t.ic}</span>{t.label}
          </Link>
        );
      })}
    </nav>
  );
}
