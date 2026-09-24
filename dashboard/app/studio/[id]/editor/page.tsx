import Link from "next/link";
import StudioEditor from "@/components/StudioEditor";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { normalizzaMontaggio, type Montaggio } from "@/lib/studio/montaggio";
import { scenePerMontaggio } from "@/lib/studio/montaggio-dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Montaggio — Studio" };

// L'editor di montaggio di un'ad: la pagina è solo il carico dei dati, la
// decisione vive nel componente e il documento in `studio_projects.montaggio`.
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  // Le scene con la durata MISURATA dei file e le parole coi loro tempi: la
  // stessa lettura del render, così l'anteprima non mente sul video.
  const [pRes, dati] = await Promise.all([
    supabase.from("studio_projects").select("id, name, aspect_ratio, montaggio, vo_url").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    scenePerMontaggio(BRAND, pid),
  ]);
  const prog = pRes.data as { id: number; name: string; aspect_ratio: string | null; montaggio: unknown; vo_url: string | null } | null;
  if (!prog) {
    // Anche il vicolo cieco ha un'uscita: un box d'errore senza un link
    // lascia il tasto «indietro» del browser come unica strada.
    return (
      <main className="main">
        <div className="ve-vuoto">
          <p>Questa ad non esiste, o non è di questo brand.</p>
          <Link className="tk-btn" href="/studio">Torna allo Studio →</Link>
        </div>
      </main>
    );
  }
  const scene = dati.scene;

  // Un'ad senza scene non si monta: e la risposta giusta non è un editor
  // vuoto con una timeline di zero secondi — è dire dove si va a farle. Un
  // editor che si apre su niente sembra rotto, e chi lo apre pensa di aver
  // sbagliato pagina invece di aver saltato un passo.
  if (scene.length === 0) {
    return (
      <main className="main">
        <div className="ve-vuoto">
          <h1 className="tc-title">{prog.name}</h1>
          <p>Questa ad non ha ancora nessuna scena: non c&apos;è niente da montare.</p>
          <p className="tk-muted">
            Le scene nascono dal copione, e il montaggio è l&apos;ultimo passo — dopo che le
            clip esistono. Il montaggio si apre quando c&apos;è del materiale da mettere in fila.
          </p>
          <Link className="tk-btn" href={`/studio/${pid}`}>Vai allo storyboard →</Link>
        </div>
      </main>
    );
  }

  // Le scene ci sono ma nessuna ha una clip: si può montare lo stesso — nel
  // render diventano card di testo — ma va detto adesso, non scoperto
  // guardando l'MP4.
  const senzaClip = scene.every((s) => !s.video_url);

  // Il montaggio salvato si normalizza QUI, contro le scene di adesso: un
  // segmento su una scena eliminata non deve arrivare al browser.
  const montaggio: Montaggio | null = prog.montaggio
    ? normalizzaMontaggio(prog.montaggio, scene).montaggio
    : null;

  return (
    <StudioEditor
      progettoId={prog.id}
      nome={prog.name}
      formato={prog.aspect_ratio ?? "9:16"}
      scene={scene}
      montaggioIniziale={montaggio}
      voceUnica={!!prog.vo_url}
      voceUrl={prog.vo_url}
      parole={dati.parole}
      senzaClip={senzaClip}
    />
  );
}
