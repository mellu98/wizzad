import Link from "next/link";

type NavItem = {
  label: string;
  ic: string;
  href?: string;
  soon?: boolean;
  badge?: string;
};

const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Panoramica", items: [{ label: "Dashboard", ic: "▚", href: "/" }] },
  {
    group: "Strumenti",
    items: [{ label: "Simulatore", ic: "◑", href: "/simulatore" }],
  },
  {
    group: "Vendite",
    items: [
      { label: "Ordini", ic: "🛒", soon: true },
      { label: "Prodotti", ic: "◫", soon: true },
    ],
  },
  {
    group: "Analisi",
    items: [
      { label: "Analytics", ic: "◵", soon: true, badge: "Beta" },
      { label: "Giacenze", ic: "⧗", soon: true },
    ],
  },
  {
    group: "Impostazioni",
    items: [{ label: "Integrazioni", ic: "⇄", href: "/integrazioni" }],
  },
];

export default function Sidebar({ active }: { active: string }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="logo">◈</span>
        <span>
          <span className="name">Jarvis</span>
          <br />
          <span className="tag">P&amp;L multi-brand</span>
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
            return (
              <Link
                key={it.label}
                className={`nav-item ${it.label === active ? "active" : ""}`}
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
        view v_daily_pnl · v_monthly_pnl
      </div>
    </aside>
  );
}
