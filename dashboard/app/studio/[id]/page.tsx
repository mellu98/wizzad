import Link from "next/link";
import { notFound } from "next/navigation";
import StudioBoard from "@/components/StudioBoard";
import StudioProjectFolder from "@/components/StudioProjectFolder";
import StudioRinomina from "@/components/StudioRinomina";
import { getServerSupabase } from "@/lib/supabase";
import { kieConfig } from "@/lib/studio/providers";
import { elevenConfig } from "@/lib/studio/elevenlabs";
import { stileById } from "@/lib/studio/styles";
import { listaModelli, risolviModello } from "@/lib/studio/models";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { brandAttivo } from "@/lib/brand";
import { haFunzione } from "@/lib/funzioni";

export const dynamic = "force-dynamic";

type Progetto = {
  id: number; name: string; angle: string | null; brief: string | null;
  aspect_ratio: string; avatar_id: number | null; voice_id: string | null; kie_voice_id?: string | null; status: string;
  style: string | null; reference_video_url: string | null; reference_transcript: string | null;
  reference_translation: string | null; reference_words: { testo: string; da: number; a: number }[] | null;
  image_model_id: number | null; video_model_id: number | null; flow: string | null;
  vo_url: string | null; vo_duration: number | null; folder_id: number | null;
  /** il set standard: la foto che tiene uguali vestiti, ambiente e luce */
  set_url: string | null; set_nota: string | null;
  audio_modo: string | null; voce_preset: string | null;
  /** l ambiente di serie: vestiti, luogo, luce e inquadratura di tutte le scene */
  ambiente_id: number | null;
  /** chi conduce, nei formati a due voci */
  host_avatar_id: number | null;
  /** la lingua parlata dell'ad: la usa il «Traduci» per proporre le altre */
  lingua: string | null;
};

export default async function StudioProgettoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  if (!pid) notFound();

  const supabase = getServerSupabase();
  const [pRes, sRes, aRes, bRes, avRes, cfg, eleven, mRes, angRes, cartRes] = await Promise.all([
    supabase.from("studio_projects").select("*").eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle(),
    supabase.from("studio_scenes").select("*").eq("project_id", pid).eq("brand", (await brandAttivo())).order("idx"),
    supabase.from("studio_assets")
      .select("id, kind, url, prompt, created_at, scene_id, meta, idx, style, op, parent_id, chosen_id")
      .eq("project_id", pid).eq("brand", (await brandAttivo())).order("id", { ascending: false }).limit(200),
    supabase.from("v_pool_settimana").select("weekly_cap, residuo, speso").eq("brand", (await brandAttivo())).maybeSingle(),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", (await brandAttivo())).order("id"),
    kieConfig(),
    elevenConfig(),
    listaModelli(),
    supabase.from("bibbia_sections").select("content").eq("brand", (await brandAttivo())).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle(),
    supabase.from("studio_folders").select("id, name, bibbia_mode").eq("brand", (await brandAttivo())).order("created_at"),
  ]);
  const modelli = mRes;

  // Gli angoli già scritti nella Bibbia: se non ne indichi uno, l'AI parte da qui
  // invece di inventarne uno nuovo a ogni ad.
  const angoliBibbia = [...new Set(
    (((angRes.data as { content: string | null } | null)?.content ?? "")
      .split("\n")
      .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
  )].slice(0, 12);
  const progetto = pRes.data as Progetto | null;
  if (!progetto) notFound();

  // La knowledge base segue la cartella: se il progetto vive in una cartella
  // con Bibbia propria, gli angoli arrivano da lì, non dal brand.
  const cartelle = (cartRes.data as { id: number; name: string; bibbia_mode: string }[]) ?? [];
  const cartellaDelProgetto = cartelle.find((c) => c.id === progetto.folder_id) ?? null;
  let angoli = angoliBibbia;
  if (cartellaDelProgetto?.bibbia_mode === "propria") {
    const angF = await supabase.from("bibbia_sections").select("content")
      .eq("brand", (await brandAttivo())).eq("path", "04-strategia/angle")
      .eq("folder_id", cartellaDelProgetto.id).maybeSingle();
    angoli = [...new Set(
      (((angF.data as { content: string | null } | null)?.content ?? "")
        .split("\n")
        .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
        .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
    )].slice(0, 12);
  }

  let avatarPronto = false;
  let avatarNome: string | null = null;
  if (progetto.avatar_id) {
    const av = await supabase.from("studio_avatars").select("name, reference_urls").eq("id", progetto.avatar_id).maybeSingle();
    const a = av.data as { name: string; reference_urls: string[] } | null;
    avatarNome = a?.name ?? null;
    avatarPronto = (a?.reference_urls?.length ?? 0) > 0;
  }

  const stile = stileById(progetto.style);
  // Lo stesso tetto che la prenotazione controlla: la settimana. Leggere
  // «oggi» qui e «settimana» nel polling dava un badge «Budget a zero» sotto
  // clip che uscivano regolarmente.
  const budRow = bRes.data as { weekly_cap: number; residuo: number; speso: number } | null;
  const budget = budRow ? { cap: Number(budRow.weekly_cap), residuo: Number(budRow.residuo), speso: Number(budRow.speso) } : null;
  const sceneRows = (sRes.data as { prompt: string | null }[] | null) ?? [];
  const conRegia = sceneRows.filter((x) => (x.prompt ?? "").trim()).length;

  // Il motore che verrà usato davvero da questa ad: la stima sui bottoni deve
  // essere la sua, non una media.
  const [mImg, mVid, refProdotto, spesaRes] = await Promise.all([
    risolviModello({ kind: "image", progettoId: pid }),
    risolviModello({ kind: "video", progettoId: pid }),
    fotoProdotto(3),
    supabase.from("v_studio_project_spend").select("*").eq("project_id", pid).eq("brand", (await brandAttivo())).maybeSingle(),
  ]);
  type Spesa = { immagini: number; clip: number; falliti: number; speso: number; prenotato: number; speso_immagini: number; speso_clip: number; prima_generazione: string | null; ultima_generazione: string | null };
  const spesa = (spesaRes.data as Spesa | null) ?? null;
  const motoreImg = mImg.ok ? mImg.modello : null;
  const motoreVid = mVid.ok ? mVid.modello : null;

  // Cosa manca per partire, calcolato sui fatti: ogni voce porta dove si sistema.
  const checklist = [
    { label: "KIE collegato", ok: !!cfg, href: "/integrazioni/kie", nota: cfg ? "" : "Serve la API key per generare immagini e clip" },
    {
      label: motoreImg ? `Motore immagini: ${motoreImg.label}` : "Motore immagini",
      ok: !!motoreImg?.ref_field,
      href: "/studio/motori",
      nota: motoreImg?.ref_field
        ? "Accetta le foto dell'avatar: il volto resta lo stesso"
        : "Questo modello NON accetta riferimenti: con un avatar la generazione viene rifiutata",
    },
    { label: "Budget AI", ok: Number(budget?.cap ?? 0) > 0 && Number(budget?.residuo ?? 0) > 0, href: "/studio/motori", nota: "Tetto a zero o finito = generazioni ferme" },
    {
      label: stile.serveAvatar ? "Avatar con foto" : "Avatar (facoltativo per questo stile)",
      ok: stile.serveAvatar ? avatarPronto : true,
      href: "/studio/avatar", nota: "Le foto di riferimento tengono lo stesso volto in tutte le clip",
    },
    {
      // Non è una condizione per partire: i modelli video generano l'audio da
      // soli dalla battuta nel prompt. ElevenLabs serve se vuoi una voce tua.
      label: "Voce ElevenLabs (facoltativa)",
      ok: true,
      nota: (progetto.voice_id || eleven?.voiceDefault)
        ? "Voce impostata: puoi sostituire l'audio nativo della clip"
        : "Non serve per partire: la clip parla già da sola. Serve solo per una voce tua o un clone.",
    },
    {
      label: "Foto del prodotto",
      ok: refProdotto.length > 0,
      href: "/bibbia/01-product",
      nota: refProdotto.length > 0
        ? "Le referenze reali entrano nelle scene col prodotto in mano"
        : "Senza le foto vere, il modello inventa un prodotto che non è il tuo — si caricano nella Bibbia",
    },
    { label: "Riferimento caricato", ok: !!progetto.reference_video_url, nota: "Facoltativo ma consigliato: tab Riferimento" },
    { label: `Regia scritta (${conRegia}/${sceneRows.length})`, ok: sceneRows.length > 0 && conRegia === sceneRows.length, nota: "Ogni scena deve avere il suo prompt" },
  ];

  return (
    <>
      <div className="topbar">
        <div className="breadcrumb">
          <Link className="day-link" href="/studio">Le tue ads</Link>
          <span>/</span><StudioRinomina id={pid} nome={progetto.name} />
        </div>
        <div className="sb-meta">
          {progetto.angle && <span className="sb-meta-angle">{progetto.angle}</span>}
          <span className="sb-meta-chip">{stile.icon} {stile.nome}</span>
          <span className="sb-meta-chip">{progetto.aspect_ratio}</span>
          {avatarNome && <span className="sb-meta-chip">👤 {avatarNome}{!avatarPronto && " ⚠"}</span>}
          {/* L'editor a un clic da qui: viveva solo dentro la Consegna, e per
              tagliare una clip bisognava sapere dove cercarlo. */}
          <Link className="sb-meta-chip" href={`/studio/${progetto.id}/editor`}
            title="Ordine, tagli, card e scritte: si decide con l'anteprima, a mano o con l'AI">
            ✂ Montaggio
          </Link>
          {cartellaDelProgetto?.bibbia_mode === "propria" && (
            <Link className="sb-meta-chip" href={`/bibbia/00-brand-core?cartella=${cartellaDelProgetto.id}`}
              title="Questa cartella ha una Bibbia propria: l'AI di questo progetto legge quella">
              ❖ Bibbia di «{cartellaDelProgetto.name}»
            </Link>
          )}
          <StudioProjectFolder progettoId={progetto.id}
            cartelle={cartelle.map((c) => ({ id: c.id, name: c.name }))}
            corrente={progetto.folder_id} />
        </div>
      </div>

      <StudioBoard
        progettoId={progetto.id}
        nomeProgetto={progetto.name}
        formato={progetto.aspect_ratio}
        voceProgetto={progetto.voice_id}
        voceKie={progetto.kie_voice_id ?? null}
        scene={(sRes.data as never[]) ?? []}
        assets={(aRes.data as never[]) ?? []}
        budget={budget}
        statoProgetto={progetto.status}
        autoediting={await haFunzione("autoediting", await brandAttivo())}
        stimaImmagine={motoreImg?.stima ?? cfg?.stimaImage ?? 0.05}
        stimaVideo={motoreVid?.stima ?? cfg?.stimaVideo ?? 0.5}
        maxPrompt={motoreVid?.prompt_max ?? null}
        hostAvatarId={progetto.host_avatar_id ?? null}
        dueVoci={stile.dueVoci ?? null}
        audioModo={progetto.audio_modo ?? null}
        ambienteId={progetto.ambiente_id ?? null}
        vocePreset={progetto.voce_preset ?? null}
        setUrl={progetto.set_url ?? null}
        setNota={progetto.set_nota ?? null}
        videoRiferimento={progetto.reference_video_url}
        transcript={progetto.reference_transcript}
        lingua={progetto.lingua ?? "it"}
        traduzione={progetto.reference_translation}
        parole={progetto.reference_words}
        stileNome={`${stile.icon} ${stile.nome}`}
        stileId={progetto.style}
        checklist={checklist}
        avatars={((avRes.data as { id: number; name: string; reference_urls: string[] }[]) ?? [])
          .map((a) => ({ id: a.id, name: a.name, conFoto: (a.reference_urls?.length ?? 0) > 0, foto: a.reference_urls?.[0] ?? null }))}
        modelli={modelli}
        imageModelId={progetto.image_model_id}
        videoModelId={progetto.video_model_id}
        flow={progetto.flow}
        angolo={progetto.angle}
        angoliBibbia={angoli}
        avatarId={progetto.avatar_id}
        voceUnica={progetto.vo_url ? { url: progetto.vo_url, durata: Number(progetto.vo_duration ?? 0) } : null}
        spesa={spesa}
      />
    </>
  );
}
