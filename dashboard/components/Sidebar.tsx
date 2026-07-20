"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type NavItem = {
  label: string;
  ic: string;
  href: string;
  children?: { label: string; ic: string; href: string }[];
};

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Control",
    items: [
      { label: "Home", ic: "◈", href: "/" },
      { label: "Explore Graph", ic: "◎", href: "/graph" },
      { label: "Agenti", ic: "✦", href: "/ai" },
    ],
  },
  {
    group: "Business",
    items: [
      { label: "Profit", ic: "◵", href: "/finance/pnl" },
      { label: "Marketing", ic: "◬", href: "/marketing" },
      { label: "Ordini", ic: "▤", href: "/vendite/ordini" },
      { label: "COD", ic: "◇", href: "/fulfillment" },
    ],
  },
  {
    group: "Planning",
    items: [
      { label: "Simulatore", ic: "◑", href: "/piano/simulatore" },
      { label: "CPD Coorti", ic: "◉", href: "/finance/cpd" },
    ],
  },
  {
    group: "System",
    items: [
      {
        label: "Integrazioni",
        ic: "⇄",
        href: "/integrazioni",
        children: [
          { label: "Overview", ic: "▚", href: "/integrazioni" },
          { label: "Shopify", ic: "S", href: "/integrazioni/shopify" },
          { label: "Meta Ads", ic: "M", href: "/integrazioni/meta" },
          { label: "WiDrop", ic: "W", href: "/integrazioni/widrop" },
          { label: "Claude AI", ic: "C", href: "/integrazioni/claude" },
          { label: "KIE AI", ic: "K", href: "/integrazioni/kie" },
        ],
      },
    ],
  },
];

export default function Sidebar({ active }: { active?: string }) {
  const pathname = usePathname();
  const inIntegrazioni = pathname.startsWith("/integrazioni");
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({
    Integrazioni: inIntegrazioni,
  });

  useEffect(() => {
    setCollapsed(localStorage.getItem("jarvis.sidebar") === "collapsed");
  }, []);

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(href + "/");

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      localStorage.setItem("jarvis.sidebar", next ? "collapsed" : "open");
      return next;
    });
  }

  return (
    <aside className={`sidebar os-sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="brand os-brand">
        <span className="logo">◈</span>
        <span className="brand-copy">
          <span className="name">Jarvis</span>
          <br />
          <span className="tag">e-commerce OS</span>
        </span>
        <button
          className="sidebar-toggle"
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Apri navigazione" : "Chiudi navigazione"}
          aria-expanded={!collapsed}
        >
          {collapsed ? "›" : "‹"}
        </button>
      </div>

      <nav className="os-nav" aria-label="Navigazione principale">
        {NAV.map((section) => (
          <div className="os-nav-section" key={section.group}>
            <div className="nav-group">{section.group}</div>
            {section.items.map((item) => {
              const parentActive = isActive(item.href) || active === item.label;

              if (item.children) {
                const expanded = open[item.label] ?? false;
                return (
                  <div key={item.label}>
                    <div className="nav-row">
                      <Link
                        className={`nav-item grow ${parentActive ? "active" : ""}`}
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                      >
                        <span className="ic">{item.ic}</span>
                        <span className="nav-label">{item.label}</span>
                      </Link>
                      <button
                        className={`nav-burger ${expanded ? "open" : ""}`}
                        aria-label={`${expanded ? "Chiudi" : "Apri"} ${item.label}`}
                        aria-expanded={expanded}
                        onClick={() =>
                          setOpen((current) => ({
                            ...current,
                            [item.label]: !expanded,
                          }))
                        }
                      >
                        ⌄
                      </button>
                    </div>
                    {expanded && (
                      <div className="nav-sub">
                        {item.children.map((child) => (
                          <Link
                            key={child.href}
                            className={`nav-item sub ${isActive(child.href) ? "active" : ""}`}
                            href={child.href}
                          >
                            <span className="ic">{child.ic}</span>
                            <span className="nav-label">{child.label}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.label}
                  className={`nav-item ${parentActive ? "active" : ""}`}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                >
                  <span className="ic">{item.ic}</span>
                  <span className="nav-label">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="spacer" />
      <div className="foot os-foot">
        <span className="os-foot-dot" />
        <span>Supabase · live data</span>
      </div>
    </aside>
  );
}
