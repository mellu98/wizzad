import VoceClone from "@/components/VoceClone";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { PRESET_VOCE } from "@/lib/voce/preset";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";
export const metadata = { title: "La tua voce — Studio" };

// Niente guscio qui: `app/studio/layout.tsx` monta già StudioNav+StudioRail
// (piano completo) o Sidebar (piano solo-Studio). Questa era l'unica pagina
// che si avvolgeva DA SOLA in un secondo <div className="shell"><Sidebar…>,
// e il risultato era una barra doppia — quella del layout e quella qui.
export default async function VocePage() {
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("voice_clones")
    .select("id, nome, status, errore, provider_voice_id, sample_duration_sec, consent_at")
    .eq("brand", BRAND).order("id", { ascending: false });

  return (
    <>
      <Testata titolo={<>La tua voce</>} aiuto={<><b>Perché si senta che sei tu</b>{" — "}Una voce sintetica che non ti somiglia è il motivo numero uno per cui un video
          resta nel cassetto: si sente che è finta, e nessun copy lo salva. Qui si clona la
          tua — una volta sola — e da quel momento ogni scena la usa in automatico.</>} />

      <section>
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
      </section>
    </>
  );
}
