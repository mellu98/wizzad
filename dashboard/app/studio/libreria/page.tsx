import StudioLibreria from "@/components/StudioLibreria";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { tradutt } from "@/lib/i18n/attiva";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

/** Quante righe disegna la pagina. Il pacchetto e l'indice le portano tutte. */
const LIMITE = 600;

// Tutte le generazioni dello Studio in un posto solo, attraverso i progetti.
// La pagina non calcola niente: legge studio_assets e i job ancora in corsa,
// il filtro sta nel client.
export default async function StudioLibreriaPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [assetRes, progRes, avRes, jobRes] = await Promise.all([
    supabase.from("studio_assets")
      // Le colonne della scheda b-roll viaggiano con l'asset: sono quelle che
      // dicono se una clip può entrare in un montaggio, e senza di loro la
      // card può mostrare il file ma non sa dire se è utilizzabile.
      // La scheda del montatore viaggia anche lei: senza, quello che si
      // scrive nella «Scheda» spariva alla prima ricarica (il campo si
      // riapriva vuoto) e le cartelle non avrebbero niente da leggere.
      .select("id, project_id, scene_id, avatar_id, kind, url, prompt, style, model, source, op, meta, created_at, titolo, tag, durata_s, larghezza, altezza, parlato, diritti, archiviata, tipologia, girata_il, luogo, soggetto, angolo, copione, qualita, stato")
      .eq("brand", (await brandAttivo())).order("id", { ascending: false }).limit(LIMITE),
    supabase.from("studio_projects").select("id, name").eq("brand", (await brandAttivo())),
    supabase.from("studio_avatars").select("id, name").eq("brand", (await brandAttivo())),
    supabase.from("studio_jobs")
      .select("id, kind, project_id, cost_estimate, created_at")
      .eq("brand", (await brandAttivo())).in("status", ["queued", "running"]).order("id", { ascending: false }),
  ]);

  type Riga = { id: number; name: string };
  const progetti = Object.fromEntries((((progRes.data as Riga[]) ?? [])).map((p) => [p.id, p.name]));
  const avatars = Object.fromEntries((((avRes.data as Riga[]) ?? [])).map((a) => [a.id, a.name]));

  // Il job dietro ogni asset generato: lì stanno motore, tempi di sviluppo,
  // crediti e costo. L'asset porta il collegamento in meta.job_id.
  const assets = (assetRes.data as { meta: { job_id?: number } | null }[] | null) ?? [];
  const jobIds = [...new Set(assets.map((a) => a.meta?.job_id).filter((x): x is number => typeof x === "number"))];
  const dettRes = jobIds.length > 0
    ? await supabase.from("studio_jobs")
        .select("id, provider, model, status, input, output, cost_estimate, cost_actual, created_at, finished_at").eq("brand", BRAND)
        .in("id", jobIds)
    : { data: [] };
  const jobDettagli = Object.fromEntries((((dettRes.data as { id: number }[]) ?? [])).map((j) => [j.id, j]));

  // Le parole di ogni clip stanno nella scena, non nel prompt: nei formati a
  // voce narrante la clip nasce muta e il testo va sopra in montaggio. La
  // scheda deve mostrarle comunque — sono il motivo per cui la clip esiste.
  const sceneIds = [...new Set(
    ((assetRes.data as { scene_id: number | null }[] | null) ?? [])
      .map((a) => a.scene_id).filter((x): x is number => typeof x === "number")
  )];
  const scRes = sceneIds.length > 0
    ? await supabase.from("studio_scenes").select("id, idx, beat, speech, duration_s").eq("brand", BRAND).in("id", sceneIds)
    : { data: [] };
  const scene = Object.fromEntries((((scRes.data as { id: number }[]) ?? [])).map((s) => [s.id, s]));

  const t = await tradutt();

  return (
    <>
      <Testata titolo={t("Libreria")} aiuto={<><b>{t("Tutto il tuo materiale, in cartelle da solo")}</b>{" — "}{t("Carica le clip che hai: si classificano da sole e finiscono nella cartella del loro uso (talking head per chi appare, b-roll per luogo, prodotto, prove). Le cartelle si leggono dalla scheda: correggi la scheda e la clip cambia cartella. Da qui esce anche il pacchetto per chi compra il brand.")}</>} />

      <section style={{ marginBottom: 24 }}>
        <StudioLibreria
          assets={(assetRes.data as Parameters<typeof StudioLibreria>[0]["assets"]) ?? []}
          progetti={progetti}
          avatars={avatars}
          jobAttivi={(jobRes.data as Parameters<typeof StudioLibreria>[0]["jobAttivi"]) ?? []}
          jobDettagli={jobDettagli as Parameters<typeof StudioLibreria>[0]["jobDettagli"]}
          scene={scene as Parameters<typeof StudioLibreria>[0]["scene"]}
          troncata={(assetRes.data?.length ?? 0) >= LIMITE}
        />
      </section>
    </>
  );
}
