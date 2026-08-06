import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { TOOL_CATEGORIES, toolsByCategory } from "@/lib/tools/registry";

export const dynamic = "force-dynamic";

export default function ToolsPage() {
  return (
    <div className="shell">
      <Sidebar active="Tools" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span className="cur">Tools</span></div>
        </div>

        <div className="tc-head">
          <div className="tc-kicker">CATALOGO STRUMENTI</div>
          <h1 className="tc-title">Tutto quello che ti serve per vendere e scalare.</h1>
          <p className="tc-sub">
            Ogni tool è un&apos;applicazione dedicata, non una chat. Scegli la categoria, scegli il tool,
            compili il brief: in pochi minuti hai il materiale pronto.
          </p>
        </div>

        <section className="tc-grid">
          {TOOL_CATEGORIES.map((cat) => {
            const tools = toolsByCategory(cat.id);
            return (
              <Link className="tc-card" key={cat.id} href={`/tools/${cat.id}`}>
                <div className="tc-card-top">
                  <span className="tc-ic">{cat.icon}</span>
                  <span className="tc-count">{tools.length} TOOL</span>
                </div>
                <h2 className="tc-card-title">
                  {cat.name}
                  {cat.badge && <span className="tc-badge">{cat.badge}</span>}
                </h2>
                <p className="tc-card-sub">{cat.tagline}</p>
                <ul className="tc-list">
                  {tools.slice(0, 3).map((t) => <li key={t.id}>· {t.name}</li>)}
                  {tools.length > 3 && <li className="tc-more">+ altri {tools.length - 3}</li>}
                </ul>
                <span className="tc-open">Apri categoria →</span>
              </Link>
            );
          })}
        </section>

        {/* Non tutto quello che serve è un prompt. Queste sono applicazioni
            vere, con la loro logica: stavano sparse in tre rami diversi del
            menu e trovarle era il problema. Un tool è un tool. */}
        <div className="tc-head" style={{ marginTop: 34 }}>
          <div className="tc-kicker">APPLICAZIONI</div>
          <h2 className="tc-title" style={{ fontSize: 22 }}>Non solo AI: gli strumenti che calcolano.</h2>
          <p className="tc-sub">
            Qui non c&apos;è un modello che scrive: c&apos;è un calcolo che gira sui tuoi numeri.
          </p>
        </div>

        <section className="tc-grid">
          {APP_TOOLS.map((a) => (
            <Link className="tc-card" key={a.href} href={a.href}>
              <div className="tc-card-top">
                <span className="tc-ic">{a.icon}</span>
                <span className="tc-count">{a.tipo}</span>
              </div>
              <h2 className="tc-card-title">
                {a.name}
                {a.badge && <span className="tc-badge">{a.badge}</span>}
              </h2>
              <p className="tc-card-sub">{a.sub}</p>
              <ul className="tc-list">
                {a.punti.map((p) => <li key={p}>· {p}</li>)}
              </ul>
              <span className="tc-open">Apri →</span>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}

const APP_TOOLS: {
  href: string; icon: string; name: string; sub: string; tipo: string; badge?: string; punti: string[];
}[] = [
  {
    href: "/piano/simulatore", icon: "◱", name: "Simulatore cassa & stock", tipo: "CALCOLO",
    sub: "Alzi la spesa e vedi dove finisci: il giorno in cui resti senza pezzi e quello in cui resti senza cassa.",
    punti: ["Scaletta di spesa giorno per giorno", "Punto di riordino e copertura", "Card, COD e cancellazioni separate"],
  },
  {
    href: "/trackem/soglie", icon: "◴", name: "Soglie CPA", tipo: "CALCOLO",
    sub: "Fino a quanto puoi pagare un ordine: target e break-even, con la resa della consegna già dentro il numero.",
    punti: ["CPA target sul margine che vuoi", "CPA break-even: il muro", "Sensibilità alla resa di consegna"],
  },
  {
    href: "/trackem/ads", icon: "◎", name: "Verdetti inserzioni", tipo: "DECISIONE",
    sub: "Scala, tieni, modifica, stacca — con la probabilità di sbagliare scritta accanto.",
    punti: ["Tre CPA a confronto: Meta, reale, consegnato", "Leva diagnostica sulla mediana del brand", "Il verdetto si ricalcola, non si salva"],
  },
  {
    href: "/studio", icon: "▶", name: "Studio", tipo: "APPLICAZIONE", badge: "A PARTE",
    sub: "La fabbrica creativa: flow di vendita, avatar coerente, clip, voce unica e pacchetto di montaggio.",
    punti: ["Si apre come tool a sé", "Budget AI prenotato prima di spendere", "Esce un progetto Remotion pronto"],
  },
];
