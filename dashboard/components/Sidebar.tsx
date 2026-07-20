"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavItem = {
  label: string;
  ic: string;
  href?: string;
  soon?: boolean;
  badge?: string;
  children?: { label: string; ic: string; href: string }[];
};

// Sitemap OS: una sezione per area operativa. Solo schermate con dati reali;
// i moduli futuri (Magazzino, Brand Tracker, Creative Lab) compaiono come
// "presto" senza pagine decorative.
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Mission Control",
    items: [
      { label: "Panoramica", ic: "▚", href: "/" },
      { label: "System Map", ic: "◎", href: "/graph" },
    ],
  },
  {
    group: "Piano",
    items: [{ label: "Simulatore", ic: "◑", href: "/piano/simulatore" }],
  },
  {
    group: "Vendite",
    items: [
      { label: "Ordini", ic: "🛒", href: "/vendite/ordini" },
      { label: "Prodotti", ic: "◫", soon: true },
    ],
  },
  {
    group: "Fulfillment",
    items: [
      { label: "Pipeline COD", ic: "🚚", href: "/fulfillment" },
      { label: "Magazzino", ic: "⧈", soon: true },
    ],
  },
  {
    group: "Finance",
    items: [
      { label: "P&L", ic: "◵", href: "/finance/pnl" },
      { label: "CPD Coorti", ic: "◉", href: "/finance/cpd" },
    ],
  },
  {
    group: "Marketing",
    items: [
      { label: "Advertising", ic: "📣", href: "/marketing" },
      { label: "Brand Tracker", ic: "◬", soon: true },
      { label: "Creative Lab", ic: "✎", soon: true },
    ],
  },
  {
    group: "AI Workspace",
    items: [{ label: "Chat & Agenti", ic: "✦", href: "/ai" }],
  },
  {
    group: "Impostazioni",
    items: [
      {
        label: "Integrazioni",
        ic: "⇄",
        href: "/integrazioni",
        children: [
          { label: "Panoramica", ic: "▤", href: "/integrazioni" },
          { label: "Shopify", ic: "🛍", href: "/integrazioni/shopify" },
          { label: "Meta Ads", ic: "📣", href: "/integrazioni/meta" },
          { label: "WiDrop", ic: "📦", href: "/integrazioni/widrop" },
          { label: "Claude AI", ic: "✦", href: "/integrazioni/claude" },
          { label: "KIE AI", ic: "🎬", href: "/integrazioni/kie" },
        ],
      },
    ],
  },
];

export default function Sidebar({ active }: { active?: string }) {
  const pathname = usePathname();
  const inIntegrazioni = pathname.startsWith("/integrazioni");
  const [open, setOpen] = useState<Record<string, boolean>>({
    Integrazioni: inIntegrazioni,
  });

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="logo">◈</span>
        <span>
          <span className="name">Jarvis</span>
          <br />
          <span className="tag">e-commerce OS</span>
        </span>
      </div>
      {NAV.map((sec) => (
        <div key={sec.group}>
          <div className="nav-group">{sec.group}</div>
          {sec.items.map((it) => {
            if (it.soon || !it.href) {
              return (
                <span key={it.label} className="nav-item soon" title="In arrivo">
                  <span className="ic">{it.ic}</span>
                  {it.label}
                  <span className={`badge ${it.badge ? "beta" : ""}`}>
                    {it.badge ?? "presto"}
                  </span>
                </span>
              );
            }
            if (it.children) {
              const expanded = open[it.label] ?? false;
              const parentActive = isActive(it.href) || (active === it.label);
              return (
                <div key={it.label}>
                  <div className="nav-row">
                    <Link
                      className={`nav-item grow ${parentActive && !expanded ? "active" : ""}`}
                      href={it.href}
                    >
                      <span className="ic">{it.ic}</span>
                      {it.label}
                    </Link>
                    <button
                      className={`nav-burger ${expanded ? "open" : ""}`}
                      aria-label="Espandi"
                      onClick={() => setOpen((o) => ({ ...o, [it.label]: !expanded }))}
                    >
                      ⌄
                    </button>
                  </div>
                  {expanded && (
                    <div className="nav-sub">
                      {it.children.map((c) => (
                        <Link
                          key={c.href}
                          className={`nav-item sub ${isActive(c.href) ? "active" : ""}`}
                          href={c.href}
                        >
                          <span className="ic">{c.ic}</span>
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <Link
                key={it.label}
                className={`nav-item ${isActive(it.href) || it.label === active ? "active" : ""}`}
                href={it.href}
              >
                <span className="ic">{it.ic}</span>
                {it.label}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="spacer" />
      <div className="foot">
        Fonte dati: Supabase
        <br />
        CPD ufficiale: v_cpd_cohort_*
      </div>
    </aside>
  );
}
