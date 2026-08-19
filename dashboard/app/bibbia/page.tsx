import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import BibbiaDaLanding from "@/components/BibbiaDaLanding";
import TipoAttivitaPicker from "@/components/TipoAttivitaPicker";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";


const GROUPS: { slug: string; label: string; ic: string; desc: string }[] = [
  { slug: "00-brand-core",    label: "Brand Core",    ic: "◈", desc: "Identità, posizionamento, tono" },
  { slug: "01-product",       label: "Prodotto",      ic: "◫", desc: "Fonte, caratteristiche, benefici" },
  { slug: "02-avatar",        label: "Avatar",        ic: "◔", desc: "Chi compra, pain points, gap emotivo" },
  { slug: "03-competitor",    label: "Competitor",    ic: "◧", desc: "Analisi, mercato, monitoraggio" },
  { slug: "04-strategia",     label: "Strategia",     ic: "◑", desc: "Angle, ads, funnel, landing" },
  { slug: "05-art-direction", label: "Art Direction", ic: "✎", desc: "Regole visive, divieti, compliance" },
  { slug: "06-base-dati",     label: "Base Dati",     ic: "▦", desc: "Dati canonici, decisioni, lezioni" },
];

type Row = { section_group: string; content: string; locked: boolean };

export default async function BibbiaPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  let rows: Row[] = [];
  let error: string | null = null;
  const res = await supabase
    .from("bibbia_sections")
    .select("section_group, content, locked")
    .eq("brand", BRAND);
  if (res.error) error = res.error.message;
  else rows = (res.data as Row[]) ?? [];

  // Che cosa è questo account: la risposta entra in tutti i prompt.
  const acc = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const tipo = ((acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita) ?? null;

  const stat = (slug: string) => {
    const s = rows.filter((r) => r.section_group === slug);
    return { total: s.length, filled: s.filter((r) => r.content.trim().length > 0).length,
             locked: s.some((r) => r.locked) };
  };

  return (
    <div className="shell">
      <Sidebar active="Bibbia" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span>
            <span className="cur">Bibbia · {(await brandAttivo()).toUpperCase()}</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            <p className="sim-note" style={{ marginTop: 0 }}>
              La Bibbia è la fonte di verità del brand: gli agenti Hermes la leggono,
              non la scrivono mai. Le sezioni 🔒 lock si modificano solo qui (approvazione umana).
              Compila le sezioni cliccando sul gruppo.
            </p>

            {/* Che cosa sei: la risposta adatta il contesto di tutta l'AI. */}
            <TipoAttivitaPicker corrente={tipo} />

            {/* La strada corta: la landing del prodotto compila le sezioni. */}
            <BibbiaDaLanding />

            <div className="kpis">
              {GROUPS.map((g) => {
                const s = stat(g.slug);
                const done = s.total > 0 && s.filled === s.total;
                return (
                  <Link key={g.slug} href={`/bibbia/${g.slug}`} className="kpi"
                    style={{ ["--kpi-accent" as string]: done ? "var(--good)" : s.filled > 0 ? "var(--series-2)" : "var(--border)", textDecoration: "none" }}>
                    <div className="head">
                      <span className="label">{g.ic} {g.label}{s.locked ? " 🔒" : ""}</span>
                    </div>
                    <div className="value">{s.filled}/{s.total}</div>
                    <div className="detail">{g.desc}</div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
