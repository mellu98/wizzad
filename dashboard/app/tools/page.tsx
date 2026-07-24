import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { TOOL_CATEGORIES, toolsByCategory } from "@/lib/tools/registry";

export const dynamic = "force-dynamic";

export default function ToolsPage() {
  return (
    <div className="shell">
      <Sidebar active="Tools" />
      <main className="main">
        <Topbar />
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
      </main>
    </div>
  );
}
