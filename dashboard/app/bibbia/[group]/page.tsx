import Link from "next/link";
import { notFound } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import BibbiaEditor from "@/components/BibbiaEditor";
import ProdottoShots from "@/components/ProdottoShots";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { nonPertinente } from "@/lib/bibbia/struttura";
import { assicuraStrutturaBibbia } from "@/lib/bibbia/assicura";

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
  // Cosa vende il brand decide quali referenze visuali ha senso chiedergli.
  const accTipo = await supabase.from("accounts").select("tipo_attivita").eq("brand", brandCorrente).maybeSingle();
  const tipoAttivita = (accTipo.data as { tipo_attivita: string | null } | null)?.tipo_attivita ?? null;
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

  // Le sezioni di questo gruppo, nell'ordine che serve: prima quelle del tipo
  // di business, poi quelle di un altro tipo che però sono state compilate —
  // dichiarate come tali. Le non pertinenti e VUOTE non si mostrano: sono
  // caselle che a questo brand non servono, e una casella inutile in pagina
  // è una casella che qualcuno prova a riempire.
  if (!folderId) await assicuraStrutturaBibbia(brandCorrente, tipoAttivita);
  const fuori = (s: Section) => nonPertinente(s.path, tipoAttivita);
  sections = sections
    .filter((s) => !fuori(s) || (s.content ?? "").trim().length > 0)
    .sort((a, b) => Number(fuori(a)) - Number(fuori(b)));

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
                <div className="panel-head"><h3>{
                  tipoAttivita === "personal-brand" ? "Referenze visuali — tu e i tuoi materiali"
                    : tipoAttivita === "digitale" ? "Referenze visuali — il prodotto sullo schermo"
                      : tipoAttivita === "infobusiness" ? "Referenze visuali — cosa si vede di ciò che vendi"
                        : "Referenze visuali — le foto vere del prodotto"
                }</h3></div>
                <p className="sim-note">
                  Ogni scatto dice <b>perché serve</b> e <b>come farlo</b> (basta il telefono o uno
                  screenshot, fatto bene). Le referenze d&apos;identità entrano in automatico nelle
                  generazioni dello Studio: senza, il modello inventa la cosa sbagliata — e lo scopri
                  dopo averla pagata.
                </p>
                <ProdottoShots iniziali={fotoProdotto} tipo={tipoAttivita} />
              </div>
            )}
            {sections.map((s) => (
              <div key={s.path}>
                {nonPertinente(s.path, tipoAttivita) && (
                  <p className="sim-note bib-fuori">
                    Questa sezione non fa parte di ciò che vendi oggi: resta qui perché l&apos;hai compilata.
                  </p>
                )}
                <BibbiaEditor brand={brandCorrente} folderId={folderId} section={s} />
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
