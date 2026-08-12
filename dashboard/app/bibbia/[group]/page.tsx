import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import BibbiaEditor from "@/components/BibbiaEditor";
import ProdottoShots from "@/components/ProdottoShots";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";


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

export default async function BibbiaGroupPage({ params, searchParams }: { params: Promise<{ group: string }>; searchParams: Promise<{ cartella?: string }> }) {
  const { group } = await params;
  // La Bibbia di una cartella: stessa struttura, contenuto suo. L'AI dei
  // progetti in quella cartella legge SOLO queste sezioni.
  const { cartella } = await searchParams;
  const folderId = Number(cartella) || null;
  const label = LABELS[group];
  if (!label) notFound();

  const supabase = getServerSupabase();
  const brandCorrente = await brandAttivo();
  let sections: Section[] = [];
  let error: string | null = null;
  let resQ = supabase
    .from("bibbia_sections")
    .select("path, title, hint, locked, content, updated_at")
    .eq("brand", brandCorrente)
    .eq("section_group", group);
  resQ = folderId ? resQ.eq("folder_id", folderId) : resQ.is("folder_id", null);
  const res = await resQ.order("path");

  let nomeCartella: string | null = null;
  if (folderId) {
    const f = await supabase.from("studio_folders").select("name").eq("id", folderId).eq("brand", brandCorrente).maybeSingle();
    nomeCartella = (f.data as { name: string } | null)?.name ?? null;
  }
  if (res.error) error = res.error.message;
  else sections = (res.data as Section[]) ?? [];

  // Le foto del prodotto, solo per il gruppo che le mostra.
  type FotoProdotto = { id: number; shot_id: string; url: string; note: string | null };
  let fotoProdotto: FotoProdotto[] = [];
  if (group === "01-product") {
    const fRes = await supabase.from("product_shots")
      .select("id, shot_id, url, note").eq("brand", (await brandAttivo())).order("id", { ascending: false });
    fotoProdotto = (fRes.data as FotoProdotto[]) ?? [];
  }

  return (
    <div className="shell">
      <Sidebar active="Bibbia" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><span>Hermes</span><span>/</span>
            <Link href="/bibbia" className="day-link">Bibbia</Link><span>/</span>
            <span className="cur">{label}</span>
            {folderId && (
              <span className="sb-meta-chip" title="Stai scrivendo la Bibbia di questa cartella: l'AI dei suoi progetti legge SOLO queste sezioni, non quelle del brand">
                🗂 cartella «{nomeCartella ?? folderId}»
              </span>
            )}
          </div>
        </div>

        {error ? (
          <div className="error-box"><strong>Errore:</strong> {error}</div>
        ) : (
          <section>
            {/* Nel gruppo Prodotto, prima del testo, le foto REALI: sono la
                referenza che tiene il prodotto vero dentro le generazioni. */}
            {group === "01-product" && (
              <div className="panel" style={{ marginBottom: 16 }}>
                <div className="panel-head"><h3>Referenze visuali — le foto vere del prodotto</h3></div>
                <p className="sim-note">
                  Ogni shot dice <b>perché serve</b> e <b>come scattarlo</b> (basta il telefono, fatto
                  bene). Le tre referenze d&apos;identità entrano in automatico nelle generazioni dello
                  Studio con il prodotto: senza, il modello ne inventa uno che non è il tuo.
                </p>
                <ProdottoShots iniziali={fotoProdotto} />
              </div>
            )}
            {sections.map((s) => (
              <BibbiaEditor key={s.path} brand={brandCorrente} folderId={folderId} section={s} />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
