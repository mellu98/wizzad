import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { findCategory, toolsByCategory } from "@/lib/tools/registry";

export const dynamic = "force-dynamic";

export default async function ToolCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const cat = findCategory(category);
  if (!cat) notFound();
  const tools = toolsByCategory(category);

  return (
    <div className="shell">
      <Sidebar active="Tools" />
      <main className="main">
        <Topbar />
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><Link href="/tools">Tools</Link><span>/</span><span className="cur">{cat.name}</span>
          </div>
        </div>

        <Link className="tc-back" href="/tools">← TUTTI I TOOL</Link>

        <div className="tc-head">
          <div className="tc-cat-head">
            <span className="tc-ic big">{cat.icon}</span>
            <div>
              <h1 className="tc-title">{cat.name}</h1>
              <p className="tc-sub">{cat.description}</p>
              <div className="tc-kicker">{tools.length} TOOL DISPONIBILI</div>
            </div>
          </div>
        </div>

        <section className="tc-grid">
          {tools.map((tool) => (
            <Link className="tc-card tool" key={tool.id} href={`/tools/${cat.id}/${tool.id}`}>
              <div className="tc-card-top">
                <span className="tc-ic">{tool.icon}</span>
                {tool.useWeb && <span className="tc-badge web">WEB</span>}
              </div>
              <h2 className="tc-card-title">{tool.name}</h2>
              <p className="tc-card-sub">{tool.tagline}</p>
              <div className="tc-card-foot">
                <span className="tc-min">◷ ~{tool.minutes} MIN</span>
                <span className="tc-open">Apri →</span>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
