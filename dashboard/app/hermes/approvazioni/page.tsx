import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import ApprovalCenter from "@/components/ApprovalCenter";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

export default async function ApprovazioniPage() {
  const supabase = getServerSupabase();

  // Stato di completamento della Bibbia: quanto manca e cosa aspetta l'IA.
  const { data } = await supabase
    .from("bibbia_sections")
    .select("path, title, locked, content")
    .eq("brand", BRAND)
    .order("path");
  const sections = (data as { path: string; title: string; locked: boolean; content: string | null }[] | null) ?? [];
  const filled = sections.filter((s) => (s.content ?? "").trim().length > 30);
  const empty = sections.filter((s) => (s.content ?? "").trim().length <= 30);
  const pct = sections.length ? Math.round((filled.length / sections.length) * 100) : 0;

  return (
    <div className="shell">
      <Sidebar active="Approvazioni" />
      <main className="main">
        <Topbar />
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Hermes</span><span>/</span><span className="cur">Approvazioni</span></div>
        </div>

        <div className="tc-head">
          <div className="tc-kicker">CENTRO APPROVAZIONI</div>
          <h1 className="tc-title">Il lavoro dell&apos;IA che aspetta il tuo sì.</h1>
          <p className="tc-sub">
            Gli agenti lavorano da soli, ma le modifiche strutturali le decidi tu. Qui vedi cosa vogliono
            scrivere, dove, e perché: approvi e viene applicato davvero.
          </p>
        </div>

        <section className="ac-progress">
          <div className="ac-prog-head">
            <span className="ac-prog-title">Completamento Bibbia</span>
            <span className="ac-prog-n">{filled.length}/{sections.length} sezioni · {pct}%</span>
          </div>
          <div className="ac-prog-bar"><div className="ac-prog-fill" style={{ width: `${pct}%` }} /></div>
          {empty.length > 0 && (
            <div className="ac-prog-empty">
              <span className="ac-prog-lbl">Ancora da compilare:</span>
              {empty.slice(0, 10).map((s) => <code key={s.path}>{s.path}</code>)}
              {empty.length > 10 && <span className="ac-prog-more">+{empty.length - 10}</span>}
            </div>
          )}
        </section>

        <ApprovalCenter />
      </main>
    </div>
  );
}
