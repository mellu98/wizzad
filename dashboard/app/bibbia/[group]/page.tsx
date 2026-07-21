import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import BibbiaEditor from "@/components/BibbiaEditor";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const BRAND = "onyx";

const LABELS: Record<string, string> = {
  "00-brand-core": "Brand Core",
  "01-product": "Prodotto",
  "02-avatar": "Avatar",
  "03-competitor": "Competitor",
  "04-strategia": "Strategia",
  "05-art-direction": "Art Direction",
  "06-base-dati": "Base Dati",
};

type Section = {
  path: string;
  title: string;
  hint: string | null;
  locked: boolean;
  content: string;
  updated_at: string;
};

export default async function BibbiaGroupPage({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const label = LABELS[group];
  if (!label) notFound();

  const supabase = getServerSupabase();
  let sections: Section[] = [];
  let error: string | null = null;
  const res = await supabase
    .from("bibbia_sections")
    .select("path, title, hint, locked, content, updated_at")
    .eq("brand", BRAND)
    .eq("section_group", group)
    .order("path");
  if (res.error) error = res.error.message;
  else sections = (res.data as Section[]) ?? [];

  return (
    <div className="shell">
      <Sidebar active="Bibbia" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span>
            <Link href="/bibbia" className="day-link">Bibbia</Link><span>/</span>
            <span className="cur">{label}</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            {sections.map((s) => (
              <BibbiaEditor key={s.path} brand={BRAND} section={s} />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
