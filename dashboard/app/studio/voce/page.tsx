import Sidebar from "@/components/Sidebar";
import VoceClone from "@/components/VoceClone";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { PRESET_VOCE } from "@/lib/voce/preset";

export const dynamic = "force-dynamic";
export const metadata = { title: "La tua voce — Studio" };

export default async function VocePage() {
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("voice_clones")
    .select("id, nome, status, errore, provider_voice_id, sample_duration_sec, consent_at")
    .eq("brand", BRAND).order("id", { ascending: false });

  return (
    <div className="shell">
      <Sidebar active="Avatar" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb"><span>⌂</span><span>Studio</span><span>/</span><span className="cur">La tua voce</span></div>
        </div>

        <div className="hm-hero">
          <div className="hm-greet">Perché si senta che sei tu</div>
          <h1 className="hm-titolo">La tua voce</h1>
          <p className="hm-sub">
            Una voce sintetica che non ti somiglia è il motivo numero uno per cui un video
            resta nel cassetto: si sente che è finta, e nessun copy lo salva. Qui si clona la
            tua — una volta sola — e da quel momento ogni scena la usa in automatico.
          </p>
        </div>

        <VoceClone iniziali={(data as never[]) ?? []} />

        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-head"><h3>Come si parla, nelle ad</h3></div>
          <p className="sim-note">
            Il tono si sceglie per progetto, non scena per scena: una voce che cambia a metà
            si sente come un errore, non come una scelta. Questi sono i quattro modi.
          </p>
          <div className="vc-preset">
            {PRESET_VOCE.map((p) => (
              <div key={p.id} className="vc-preset-c">
                <b>{p.icon} {p.nome}</b>
                <em>{p.quando}</em>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
