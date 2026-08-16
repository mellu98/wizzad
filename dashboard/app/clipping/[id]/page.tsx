import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ClipProgetto from "@/components/ClipProgetto";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getServerSupabase();
  const { data } = await supabase.from("clip_projects").select("name")
    .eq("id", Number(id)).eq("brand", (await brandAttivo())).maybeSingle();
  return { title: `${(data as { name: string } | null)?.name ?? "Clip"} — Clipping` };
}

export default async function ClipProgettoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  if (!pid) notFound();

  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [pRes, mRes] = await Promise.all([
    supabase.from("clip_projects").select("*").eq("id", pid).eq("brand", BRAND).maybeSingle(),
    supabase.from("clip_moments").select("*").eq("project_id", pid).eq("brand", BRAND).order("idx"),
  ]);
  if (!pRes.data) notFound();

  return <ClipProgetto progetto={pRes.data as never} momenti={(mRes.data ?? []) as never[]} />;
}
