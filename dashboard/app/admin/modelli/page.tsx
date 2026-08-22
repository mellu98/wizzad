import AdminNav from "@/components/AdminNav";
import ModelliCuratela from "@/components/ModelliCuratela";
import { soloSuperadmin } from "@/lib/auth";
import { getServerSupabase } from "@/lib/supabase";
import { FLOWS } from "@/lib/studio/flows";
import type { Modello } from "@/lib/studio/modelli";

export const dynamic = "force-dynamic";
export const metadata = { title: "Modelli — Curatela" };

// La curatela del catalogo: qui scegli quali contenuti organici e quali ads
// diventano modelli di risviluppo per tutti i clienti.
//
// Una card senza video di riferimento resta invisibile ai clienti — promette
// un modello e consegnerebbe un titolo — ma QUI si vede, perché è il lavoro
// in corso di chi cura.

export default async function ModelliAdminPage() {
  const g = await soloSuperadmin();
  if (!g.ok) {
    return (
      <div className="shell"><main className="main">
        <div className="error-box"><strong>Serve l&apos;accesso da superadmin.</strong> {g.motivo}</div>
      </main></div>
    );
  }
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_modelli")
    .select("id, brand, tipo, nome, descrizione, video_url, cover_url, fonte, flow, durata_s, tag, attivo, sort")
    .is("brand", null).order("sort").order("id");

  return (
    <div className="shell">
      <AdminNav />
      <main className="main">
        <div className="hm-hero">
          <div className="hm-greet">Il catalogo che vedono i clienti</div>
          <h1 className="hm-titolo">Modelli</h1>
          <p className="hm-sub">
            Contenuti organici e ads da cui i clienti ripartono. Il video di riferimento è il punto:
            senza, la card resta qui e non esce. Il flow collegato decide con che struttura
            nasce il progetto quando qualcuno preme «Sviluppa da questo».
          </p>
        </div>
        <ModelliCuratela
          iniziali={(data as Modello[]) ?? []}
          flows={FLOWS.map((f) => ({ id: f.id, nome: f.nome }))}
        />
      </main>
    </div>
  );
}
