import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import ToolRunner from "@/components/ToolRunner";
import { findCategory, findTool } from "@/lib/tools/registry";

export const dynamic = "force-dynamic";

export default async function ToolPage({ params }: { params: Promise<{ category: string; tool: string }> }) {
  const { category, tool } = await params;
  const cat = findCategory(category);
  const spec = findTool(category, tool);
  if (!cat || !spec) notFound();

  return (
    <div className="shell">
      <Sidebar active="Tools" />
      <main className="main">
        <Topbar />
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><Link href="/tools">Tools</Link><span>/</span>
            <Link href={`/tools/${cat.id}`}>{cat.name}</Link><span>/</span>
            <span className="cur">{spec.name}</span>
          </div>
        </div>

        <Link className="tc-back" href={`/tools/${cat.id}`}>← {cat.name.toUpperCase()}</Link>

        <div className="tp-head">
          <span className="tc-ic big">{spec.icon}</span>
          <div className="tp-head-copy">
            <div className="tc-kicker">TOOL SPECIALIST</div>
            <h1 className="tc-title">{spec.name}</h1>
            <p className="tc-sub">{spec.description}</p>
            <div className="tp-meta">
              <span>◷ ~{spec.minutes} MIN</span>
              <span className={`tp-kind ${spec.kind}`}>{spec.kind === "analysis" ? "ANALISI" : "GENERAZIONE"}</span>
              {spec.useWeb && <span className="tp-web">WEB ATTIVO</span>}
              {spec.useBrand && <span className="tp-brand">USA LA BIBBIA</span>}
            </div>
          </div>
        </div>

        <ToolRunner spec={spec} />
      </main>
    </div>
  );
}
