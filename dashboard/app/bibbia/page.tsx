import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import BibbiaDaLanding from "@/components/BibbiaDaLanding";
import BibbiaAngoli from "@/components/BibbiaAngoli";
import { FAMIGLIE, copertura as coperturaAngoli } from "@/lib/bibbia/angoli-conti";
import TipoAttivitaPicker from "@/components/TipoAttivitaPicker";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { assicuraStrutturaBibbia } from "@/lib/bibbia/assicura";
import { nonPertinente } from "@/lib/bibbia/struttura";

export const dynamic = "force-dynamic";


// Il gruppo del prodotto si chiama col nome di quello che vendi: «Prodotto»
// per una cosa fisica, «Offerta» per un corso, «Il prodotto» per un software.
// Una casella che porta il nome sbagliato non si compila.
const ETICHETTA_PRODOTTO: Record<string, { label: string; desc: string }> = {
  infobusiness: { label: "Offerta", desc: "Metodo, cosa include, risultati" },
  "personal-brand": { label: "Offerta", desc: "Metodo, cosa include, risultati" },
  digitale: { label: "Prodotto", desc: "Metodo, licenze, cosa include" },
};

const GROUPS: { slug: string; label: string; ic: string; desc: string }[] = [
  { slug: "00-brand-core",    label: "Brand Core",    ic: "◈", desc: "Identità, posizionamento, tono" },
  { slug: "01-product",       label: "Prodotto",      ic: "◫", desc: "Fonte, caratteristiche, benefici" },
  { slug: "02-avatar",        label: "Avatar",        ic: "◔", desc: "Chi compra, pain points, gap emotivo" },
  { slug: "03-competitor",    label: "Competitor",    ic: "◧", desc: "Analisi, mercato, monitoraggio" },
  { slug: "04-strategia",     label: "Strategia",     ic: "◑", desc: "Angle, ads, funnel, landing" },
  { slug: "05-art-direction", label: "Art Direction", ic: "✎", desc: "Regole visive, divieti, compliance" },
  { slug: "06-base-dati",     label: "Base Dati",     ic: "▦", desc: "Dati canonici, decisioni, lezioni" },
];

type Row = { section_group: string; path: string; content: string; locked: boolean };

export default async function BibbiaPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  let rows: Row[] = [];
  let error: string | null = null;
  const res = await supabase
    .from("bibbia_sections")
    .select("section_group, path, content, locked")
    .eq("brand", BRAND);
  if (res.error) error = res.error.message;
  else rows = (res.data as Row[]) ?? [];

  // Che cosa è questo account: la risposta entra in tutti i prompt E decide
  // quali sezioni esistono. Le righe mancanti nascono qui: chi sceglie
  // «Infobusiness» deve vedere comparire il metodo e i moduli, non aspettare
  // il prossimo deploy.
  const acc = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const tipo = ((acc.data as { tipo_attivita: string | null } | null)?.tipo_attivita) ?? null;
  const nate = await assicuraStrutturaBibbia(BRAND, tipo);
  if (nate.create.length > 0) {
    // Le righe appena create vanno contate: senza, il primo caricamento dopo
    // un cambio di tipo mostrerebbe la struttura vecchia.
    const ri = await supabase.from("bibbia_sections")
      .select("section_group, path, content, locked").eq("brand", BRAND);
    if (!ri.error) rows = (ri.data as Row[]) ?? [];
  }

  // Il conteggio è quello che il brand deve davvero compilare: le sezioni di
  // un altro tipo di business non gonfiano il denominatore — 0/5 quando le
  // caselle vere sono 3 è un traguardo che non arriva mai.
  const stat = (slug: string) => {
    const s = rows.filter((r) => r.section_group === slug
      && (!nonPertinente(r.path, tipo) || r.content.trim().length > 0));
    return { total: s.length, filled: s.filter((r) => r.content.trim().length > 0).length,
             locked: s.some((r) => r.locked) };
  };

  // Il banco angoli: quante famiglie copre, dai tag (lib/bibbia/angoli-conti).
  const banco = coperturaAngoli(rows.find((r) => r.path === "04-strategia/angle")?.content ?? "");

  return (
    <div className="shell">
      <Sidebar active="Bibbia" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Studio</span><span>/</span>
            <span className="cur">Bibbia · {(await brandAttivo()).toUpperCase()}</span>
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            <p className="sim-note" style={{ marginTop: 0 }}>
              La Bibbia è la fonte di verità del brand: ogni copy, regia e angolo dello Studio parte da qui.
              Le sezioni 🔒 si modificano solo con la tua approvazione. Compila le sezioni cliccando sul gruppo.
            </p>

            {/* Che cosa sei: la risposta adatta il contesto di tutta l'AI. */}
            <TipoAttivitaPicker corrente={tipo} />

            {/* La strada corta: la landing del prodotto compila le sezioni. */}
            <BibbiaDaLanding />

            {/* Gli angoli non escono dalla landing: si cercano. */}
            <BibbiaAngoli coperte={banco.presenti.length} totali={FAMIGLIE.length}
              mancanti={banco.mancanti.map((id) => FAMIGLIE.find((f) => f.id === id)?.nome ?? id)} />

            <div className="kpis">
              {GROUPS.map((g0) => {
                const alt = g0.slug === "01-product" ? ETICHETTA_PRODOTTO[tipo ?? ""] : undefined;
                const g = alt ? { ...g0, label: alt.label, desc: alt.desc } : g0;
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
