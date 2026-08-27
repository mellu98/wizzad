"use client";

// Navigazione principale.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";

type Child = { label: string; href: string };
type NavItem = {
  label: string;
  ic: string;
  href: string;
  badge?: string;
  /** attiva solo sul percorso esatto: serve a «Le tue ads» (/studio), che con
      il prefisso si accenderebbe sotto ogni pagina dello Studio */
  esatta?: boolean;
  /** sottovoci: restano chiuse finché non entri nel ramo o apri il chevron */
  children?: Child[];
};

// Quattro gruppi, quindici voci. Il criterio non è "dove sta il codice" ma
// "cosa stai facendo": guardo i numeri, produco qualcosa, faccio lavorare
// l'AI, configuro. Tutto il resto è annidato sotto il suo genitore, perché
// una navigazione con quaranta righe non è una navigazione.
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "",
    items: [
      // La panoramica è la porta: il P&L è la pagina più densa del sistema e
      // aprirla per prima costringeva a sapere già cosa si cercava.
      { label: "Panoramica", ic: "⌂", href: "/panoramica" },
      { label: "Hermes", ic: "◈", href: "/hermes" },
      { label: "Dashboard P&L", ic: "◩", href: "/dashboard" },
    ],
  },
  {
    group: "NUMERI",
    items: [
      { label: "Domande", ic: "?", href: "/domande" },
      {
        label: "P&L",
        ic: "◴",
        href: "/finance/pnl",
        children: [
          { label: "CPD per coorti", href: "/finance/cpd" },
          { label: "Simulatore", href: "/piano/simulatore" },
        ],
      },
      { label: "Ordini", ic: "▤", href: "/vendite/ordini" },
      { label: "Consegne COD", ic: "◇", href: "/fulfillment" },
      {
        label: "Track'em",
        ic: "◎",
        href: "/trackem",
        badge: "NUOVO",
        children: [
          { label: "Soglie CPA", href: "/trackem/soglie" },
          { label: "Inserzioni", href: "/trackem/ads" },
          { label: "Spesa Meta", href: "/marketing" },
          { label: "Installazione", href: "/trackem/setup" },
        ],
      },
    ],
  },
  {
    group: "PRODURRE",
    items: [
      {
        label: "Tools",
        ic: "✦",
        href: "/tools",
        children: [
          { label: "Creatività & Video", href: "/tools/creativita" },
          { label: "Copy & Pagine", href: "/tools/copy" },
          { label: "Mercato & Angle", href: "/tools/mercato" },
          { label: "COD & Consegna", href: "/tools/cod" },
          { label: "Numeri & Scala", href: "/tools/numeri" },
          { label: "Simulatore cassa & stock", href: "/piano/simulatore" },
        ],
      },
      {
        label: "Studio",
        ic: "▶",
        href: "/studio",
        badge: "A PARTE",
        children: [
          { label: "Avatar", href: "/studio/avatar" },
          { label: "La tua voce", href: "/studio/voce" },
          { label: "Motori e budget", href: "/studio/motori" },
          { label: "Claude via MCP", href: "/studio/collegamenti" },
        ],
      },
      // Il Clipping non compare in navigazione: il focus del prodotto è lo
      // Studio, e una voce in menu è una promessa di manutenzione. Le pagine
      // restano raggiungibili per URL (/clipping) e il modulo resta nei piani:
      // è tolto dalla VISTA, non dal prodotto — rimetterlo è rimettere questa
      // voce.
      {
        label: "Bibbia",
        ic: "❖",
        href: "/bibbia",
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
    group: "LAVORO AI",
    items: [
      { label: "Task", ic: "☰", href: "/hermes/tasks" },
      { label: "Lavagna", ic: "⬡", href: "/hermes/playground" },
      { label: "Approvazioni", ic: "✓", href: "/hermes/approvazioni" },
      {
        label: "Agenti",
        ic: "✧",
        href: "/hermes/agenti",
        children: [
          { label: "Skills", href: "/hermes/skills" },
          { label: "Esecuzioni", href: "/hermes/runs" },
          { label: "Piani", href: "/hermes/piani" },
          { label: "Autopilot", href: "/hermes/autopilot" },
        ],
      },
    ],
  },
  {
    group: "SISTEMA",
    items: [
      {
        label: "Integrazioni",
        ic: "⇄",
        href: "/integrazioni",
        children: [
          { label: "Shopify", href: "/integrazioni/shopify" },
          { label: "Meta Ads", href: "/integrazioni/meta" },
          { label: "WiDrop", href: "/integrazioni/widrop" },
          { label: "Claude AI", href: "/integrazioni/claude" },
          { label: "KIE AI", href: "/integrazioni/kie" },
          { label: "ElevenLabs", href: "/integrazioni/elevenlabs" },
          { label: "Higgsfield", href: "/integrazioni/higgsfield" },
          { label: "Modelli e app", href: "/studio/motori" },
          { label: "Collegamenti MCP", href: "/integrazioni/mcp" },
        ],
      },
      // Le procedure non sono documentazione del software: sono come si
      // lavora qui. Stanno in SISTEMA perché si condividono con delle
      // persone, e chi si invita è una faccenda dell'account.
      { label: "Procedure", ic: "▥", href: "/procedure", badge: "NUOVO" },
      // Il delivery sta accanto alle procedure perché è la stessa cosa vista
      // dall'altro lato: là c'è come si lavora, qui chi lo sta facendo su chi.
      { label: "Delivery", ic: "◷", href: "/delivery", badge: "NUOVO", children: [
        { label: "Trascrizioni", href: "/delivery/trascrizioni" },
      ] },
      { label: "Impostazioni", ic: "⚙", href: "/impostazioni" },
      { label: "Crediti", ic: "◫", href: "/crediti" },
      { label: "Invita", ic: "◍", href: "/invita", badge: "NUOVO" },
      { label: "Assistenza", ic: "❓", href: "/assistenza" },
      { label: "Graphify", ic: "◉", href: "/graph" },
    ],
  },
];

// La nav del piano «solo ads AI»: si produce e si configura l'AI, punto.
// Niente tracking, niente P&L, niente COD — non è che "non servono ancora":
// non fanno parte del piano, e mostrarle vuote confonderebbe.
function navPerPiano(piano: string): typeof NAV {
  // `dev` vede quello che vede `ads_ai`: e' il piano dei tester dello Studio,
  // e mostrargli P&L e COD vuoti non e' «piu' accesso», e' rumore.
  if (piano !== "ads_ai" && piano !== "dev") return NAV;
  const INTEGRAZIONI_AI = new Set([
    "/integrazioni/claude", "/integrazioni/kie", "/integrazioni/elevenlabs",
    "/integrazioni/higgsfield", "/studio/motori", "/integrazioni/mcp",
  ]);
  const TOOLS_AI = new Set(["/tools/creativita", "/tools/copy", "/tools/mercato"]);
  const produrre = NAV.find((g) => g.group === "PRODURRE");
  const sistema = NAV.find((g) => g.group === "SISTEMA");
  return [
    {
      // Lo Studio È la casa di questo piano, quindi le sue stanze stanno in
      // cima e PIATTE: dentro la propria fabbrica non si apre un sottomenu per
      // andare in Libreria. Il badge «A PARTE» qui non esiste — a parte da
      // cosa, se non c'è nient'altro?
      group: "STUDIO",
      items: [
        { label: "Le tue ads", ic: "▶", href: "/studio", esatta: true },
        { label: "Genera", ic: "✦", href: "/studio/genera" },
        { label: "Framework", ic: "▤", href: "/studio/framework" },
        { label: "Statiche", ic: "▦", href: "/studio/statiche" },
        { label: "Libreria", ic: "▣", href: "/studio/libreria" },
        { label: "Avatar", ic: "◐", href: "/studio/avatar" },
        // Le due stanze in costruzione stanno in menu di proposito: la pagina
        // dice cosa arriva e cosa si può già fare oggi con Framework e Genera.
        { label: "Brandtracker", ic: "◉", href: "/studio/brandtracker" },
        { label: "Discovery", ic: "☄", href: "/studio/discovery", badge: "A BREVE" },
        { label: "Motori e budget", ic: "◫", href: "/studio/motori" },
        { label: "Claude via MCP", ic: "✳", href: "/studio/collegamenti" },
      ],
    },
    {
      group: "PRODURRE",
      items: (produrre?.items ?? [])
        // Lo Studio non è più una voce: è il gruppo qui sopra.
        .filter((it) => it.label !== "Studio")
        .map((it) =>
          it.label === "Tools" ? { ...it, children: (it.children ?? []).filter((c) => TOOLS_AI.has(c.href)) } : it),
    },
    {
      group: "SISTEMA",
      // Impostazioni, crediti e inviti restano: sono il rapporto fra il
      // cliente e il suo account, e nessun piano li toglie.
      items: (sistema?.items ?? [])
        .filter((it) => ["Integrazioni", "Procedure", "Delivery", "Impostazioni", "Crediti", "Invita", "Assistenza"].includes(it.label))
        .map((it) => it.label === "Integrazioni"
          ? { ...it, children: (it.children ?? []).filter((c) => INTEGRAZIONI_AI.has(c.href)) }
          : it),
    },
  ];
}

export default function Sidebar({ active }: { active?: string }) {
  const pathname = usePathname();
  const t = useT();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  // `null` = non ancora noto. Partire da "pro" faceva LAMPEGGIARE la nav
  // completa a ogni cambio pagina: per un secondo un piano solo-Studio vedeva
  // P&L, Hermes e tutto il resto — poi la risposta del server la richiudeva.
  // Un menu che appare e scompare racconta esattamente cio' che non deve:
  // che quelle stanze esistono. Finche' non si sa il piano, niente voci.
  const [piano, setPiano] = useState<string | null>(null);
  const [marca, setMarca] = useState<string>("");

  useEffect(() => {
    let vivo = true;
    fetch("/api/brand").then((r) => r.json())
      .then((j) => { if (vivo && j.ok) { setPiano(j.piano); setMarca(String(j.attivo ?? "")); } })
      .catch(() => { if (vivo) setPiano("pro"); });
    return () => { vivo = false; };
  }, []);
  const nav = piano === null ? [] : navPerPiano(piano);

  useEffect(() => {
    setCollapsed(localStorage.getItem("jarvis.sidebar") === "collapsed");
  }, []);

  // Cambiando pagina l'apertura torna a seguire la rotta: apri Tools, vai in
  // Track'em, e Tools si richiude da solo. Senza questo la sidebar cresce a
  // ogni click finché metà voci finiscono sotto il bordo.
  useEffect(() => { setOpen({}); }, [pathname]);

  const isActive = (href: string, esatta?: boolean) =>
    esatta ? pathname === href : pathname === href || pathname.startsWith(href + "/");

  function toggleSidebar() {
    setCollapsed((current) => {
      const next = !current;
      localStorage.setItem("jarvis.sidebar", next ? "collapsed" : "open");
      return next;
    });
  }

  return (
    <aside className={`sidebar os-sidebar ${collapsed ? "collapsed" : ""}`}>
      {/* Per chi ha solo lo Studio, il marchio dice la verità: la sua app è
          la fabbrica creativa, e «Jarvis e-commerce OS» sarebbe l'insegna di
          un negozio in cui non può entrare. */}
      <div className="brand os-brand">
        <span className="logo">{piano === "ads_ai" || piano === "dev" ? "▶" : "◈"}</span>
        <span className="brand-copy">
          <span className="name">{piano === "ads_ai" || piano === "dev" ? "Studio" : "Jarvis"}</span>
          <span className="tag">{piano === "ads_ai" || piano === "dev" ? t("fabbrica creativa") : "e-commerce OS"}</span>
        </span>
        <button className="sidebar-toggle" type="button" onClick={toggleSidebar}
          aria-label={collapsed ? t("Apri navigazione") : t("Chiudi navigazione")} aria-expanded={!collapsed}>
          {collapsed ? "›" : "‹"}
        </button>
      </div>

      <nav className="os-nav" aria-label={t("Navigazione principale")}>
        {nav.map((section, i) => (
          <div className="os-nav-section" key={section.group || `top-${i}`}>
            {section.group && <div className="nav-group">{t(section.group)}</div>}

            {section.items.map((item) => {
              const parentActive = isActive(item.href, item.esatta) || active === item.label;
              const inBranch = item.children?.some((c) => isActive(c.href)) ?? false;
              // Chiuse per difetto: si aprono quando sei dentro quel ramo, o
              // quando lo apri tu. Una sidebar sempre tutta espansa non è un
              // indice, è un muro.
              const expanded = open[item.label] ?? (parentActive || inBranch);

              if (!item.children) {
                return (
                  <Link key={item.label} className={`nav-item ${parentActive ? "active" : ""}`}
                    href={item.href} title={collapsed ? t(item.label) : undefined}>
                    <span className="ic">{item.ic}</span>
                    <span className="nav-label">{t(item.label)}</span>
                    {item.badge && <span className="nav-badge">{t(item.badge)}</span>}
                  </Link>
                );
              }

              return (
                <div key={item.label}>
                  <div className="nav-row">
                    <Link className={`nav-item grow ${parentActive ? "active" : ""}`} href={item.href}
                      title={collapsed ? t(item.label) : undefined}>
                      <span className="ic">{item.ic}</span>
                      <span className="nav-label">{t(item.label)}</span>
                      {item.badge && <span className="nav-badge">{t(item.badge)}</span>}
                    </Link>
                    <button className={`nav-burger ${expanded ? "open" : ""}`} type="button"
                      aria-label={`${expanded ? t("Chiudi") : t("Apri")} ${t(item.label)}`} aria-expanded={expanded}
                      onClick={() => setOpen({ [item.label]: !expanded })}>
                      ⌄
                    </button>
                  </div>
                  {expanded && !collapsed && (
                    <div className="nav-sub">
                      {item.children.map((child) => (
                        <Link key={child.href} className={`nav-item sub ${isActive(child.href) ? "active" : ""}`}
                          href={child.href}>
                          <span className="nav-label">{t(child.label)}</span>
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

      {/* Una riga, non un blocco: il vecchio piede decorativo si mangiava
          centoventi pixel di navigazione, ed erano le ultime voci del menu. */}
      {/* Il brand VERO, non «ONYX» scritto nel codice: questo piede lo leggeva
          anche il cliente di un altro tenant. */}
      <div className="os-tagline"><span className="os-tagline-b">
        {piano === "ads_ai" || piano === "dev" ? "Studio" : "Jarvis"}{marca ? ` · ${marca.toUpperCase()}` : ""}
      </span></div>
    </aside>
  );
}
