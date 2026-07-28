"use client";

// Navigazione principale. Struttura piatta e leggibile (stile catalogo):
// poche sezioni, figli annidati sotto una guida verticale, badge per le novità.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Child = { label: string; href: string };
type NavItem = {
  label: string;
  ic: string;
  href: string;
  badge?: string;
  /** figli sempre visibili sotto il parent (come il catalogo tool) */
  children?: Child[];
  /** se true i figli si aprono solo su click */
  collapsible?: boolean;
};

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "",
    items: [
      { label: "Chat Hermes", ic: "◈", href: "/hermes" },
      { label: "Dashboard", ic: "◩", href: "/" },
    ],
  },
  {
    group: "LAVORO",
    items: [
      {
        label: "Tools",
        ic: "✦",
        href: "/tools",
        badge: "NUOVO",
        children: [
          { label: "Creatività & Video", href: "/tools/creativita" },
          { label: "Copy & Pagine", href: "/tools/copy" },
          { label: "Mercato & Angle", href: "/tools/mercato" },
          { label: "COD & Consegna", href: "/tools/cod" },
          { label: "Numeri & Scala", href: "/tools/numeri" },
        ],
      },
      { label: "Piani", ic: "◫", href: "/hermes/piani" },
      { label: "Task", ic: "☰", href: "/hermes/tasks" },
      { label: "Pipeline", ic: "◉", href: "/hermes/playground" },
      { label: "Approvazioni", ic: "✓", href: "/hermes/approvazioni" },
      { label: "Autopilot", ic: "➤", href: "/hermes/autopilot" },
    ],
  },
  {
    group: "INTELLIGENZA",
    items: [
      { label: "Agenti", ic: "✧", href: "/hermes/agenti" },
      { label: "Skills", ic: "❖", href: "/hermes/skills" },
      { label: "Esecuzioni", ic: "▦", href: "/hermes/runs" },
      {
        label: "Bibbia",
        ic: "▤",
        href: "/bibbia",
        collapsible: true,
        children: [
          { label: "Brand Core", href: "/bibbia/00-brand-core" },
          { label: "Prodotto", href: "/bibbia/01-product" },
          { label: "Avatar", href: "/bibbia/02-avatar" },
          { label: "Competitor", href: "/bibbia/03-competitor" },
          { label: "Strategia", href: "/bibbia/04-strategia" },
          { label: "Art Direction", href: "/bibbia/05-art-direction" },
          { label: "Base Dati", href: "/bibbia/06-base-dati" },
        ],
      },
    ],
  },
  {
    group: "BUSINESS",
    items: [
      { label: "Ordini", ic: "▤", href: "/vendite/ordini" },
      { label: "Pipeline COD", ic: "◇", href: "/fulfillment" },
      { label: "P&L", ic: "◴", href: "/finance/pnl" },
      { label: "CPD Coorti", ic: "◉", href: "/finance/cpd" },
      { label: "Advertising", ic: "△", href: "/marketing" },
      {
        label: "Track'em",
        ic: "◎",
        href: "/trackem",
        badge: "NUOVO",
        collapsible: true,
        children: [
          { label: "Soglie", href: "/trackem/soglie" },
          { label: "Inserzioni", href: "/trackem/ads" },
          { label: "Installazione", href: "/trackem/setup" },
        ],
      },
      { label: "Studio", ic: "🎬", href: "/studio", badge: "NUOVO" },
      { label: "Simulatore", ic: "◐", href: "/piano/simulatore" },
    ],
  },
  {
    group: "SISTEMA",
    items: [
      { label: "Graphify", ic: "◎", href: "/graph" },
      {
        label: "Integrazioni",
        ic: "⇄",
        href: "/integrazioni",
        collapsible: true,
        children: [
          { label: "Shopify", href: "/integrazioni/shopify" },
          { label: "Meta Ads", href: "/integrazioni/meta" },
          { label: "WiDrop", href: "/integrazioni/widrop" },
          { label: "Claude AI", href: "/integrazioni/claude" },
          { label: "KIE AI", href: "/integrazioni/kie" },
        ],
      },
    ],
  },
];

export default function Sidebar({ active }: { active?: string }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCollapsed(localStorage.getItem("jarvis.sidebar") === "collapsed");
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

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
          <span className="tag">e-commerce OS</span>
        </span>
        <button className="sidebar-toggle" type="button" onClick={toggleSidebar}
          aria-label={collapsed ? "Apri navigazione" : "Chiudi navigazione"} aria-expanded={!collapsed}>
          {collapsed ? "›" : "‹"}
        </button>
      </div>

      <nav className="os-nav" aria-label="Navigazione principale">
        {NAV.map((section, i) => (
          <div className="os-nav-section" key={section.group || `top-${i}`}>
            {section.group && <div className="nav-group">{section.group}</div>}

            {section.items.map((item) => {
              const parentActive = isActive(item.href) || active === item.label;
              const inBranch = item.children?.some((c) => isActive(c.href)) ?? false;
              // I figli non-collapsible restano sempre visibili (come un catalogo);
              // quelli collapsible si aprono su click o quando sei dentro il ramo.
              const expanded = item.collapsible
                ? (open[item.label] ?? (parentActive || inBranch))
                : true;

              if (!item.children) {
                return (
                  <Link key={item.label} className={`nav-item ${parentActive ? "active" : ""}`}
                    href={item.href} title={collapsed ? item.label : undefined}>
                    <span className="ic">{item.ic}</span>
                    <span className="nav-label">{item.label}</span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </Link>
                );
              }

              return (
                <div key={item.label}>
                  <div className="nav-row">
                    <Link className={`nav-item grow ${parentActive ? "active" : ""}`} href={item.href}
                      title={collapsed ? item.label : undefined}>
                      <span className="ic">{item.ic}</span>
                      <span className="nav-label">{item.label}</span>
                      {item.badge && <span className="nav-badge">{item.badge}</span>}
                    </Link>
                    {item.collapsible && (
                      <button className={`nav-burger ${expanded ? "open" : ""}`} type="button"
                        aria-label={`${expanded ? "Chiudi" : "Apri"} ${item.label}`} aria-expanded={expanded}
                        onClick={() => setOpen((cur) => ({ ...cur, [item.label]: !expanded }))}>
                        ⌄
                      </button>
                    )}
                  </div>
                  {expanded && !collapsed && (
                    <div className="nav-sub">
                      {item.children.map((child) => (
                        <Link key={child.href} className={`nav-item sub ${isActive(child.href) ? "active" : ""}`}
                          href={child.href}>
                          <span className="nav-label">{child.label}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="spacer" />
      <div className="os-tagline">
        <div className="os-tagline-h">/ IL TUO E-COMMERCE OS</div>
        <p>Hermes e i suoi agenti lavorano sui tuoi dati reali, sempre verificati.</p>
        <span className="os-tagline-b">Jarvis · ONYX</span>
      </div>
    </aside>
  );
}
