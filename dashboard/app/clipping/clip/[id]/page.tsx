import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ClipEditor from "@/components/ClipEditor";
import { paroleNellaFinestra, type ParolaTempo } from "@/lib/clipping/sottotitoli";

export const dynamic = "force-dynamic";
export const metadata = { title: "Editor — Clipping" };

// L'editor di una clip. Le parole arrivano GIÀ rebasate sulla finestra: il
// componente non deve sapere dove stava il taglio dentro la sorgente, solo
// cosa si dice e quando, contando da zero.
export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mid = Number(id);
  if (!mid) notFound();

  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const mo = await supabase.from("clip_moments")
    .select("id, project_id, da, a, titolo, template, editor")
    .eq("id", mid).eq("brand", BRAND).maybeSingle();
  const m = mo.data as {
    id: number; project_id: number; da: number; a: number;
    titolo: string | null; template: string | null; editor: unknown;
  } | null;
  if (!m) notFound();

  const pr = await supabase.from("clip_projects")
    .select("name, source_url, parole, editor")
    .eq("id", m.project_id).eq("brand", BRAND).maybeSingle();
  const prog = pr.data as { name: string; source_url: string | null; parole: ParolaTempo[]; editor: unknown } | null;
  if (!prog?.source_url) notFound();

  const dentro = paroleNellaFinestra((prog.parole ?? []) as ParolaTempo[], Number(m.da), Number(m.a));

  // Il montaggio della clip, altrimenti quello del progetto: lo stile si
  // imposta una volta per sorgente e vale per tutti i suoi tagli.
  const salvato = Object.keys((m.editor ?? {}) as object).length ? m.editor : prog.editor;
  const montaggio = { ...(salvato as object ?? {}), ...(m.titolo ? { titolo: m.titolo } : {}) };

  return (
    <ClipEditor
      momentoId={m.id}
      nome={m.titolo || prog.name}
      sorgente={prog.source_url}
      da={Number(m.da)}
      a={Number(m.a)}
      parole={dentro}
      montaggio={montaggio}
      template={m.template}
    />
  );
}
