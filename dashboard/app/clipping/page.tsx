import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ClipHome from "@/components/ClipHome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clipping — Jarvis" };

export default async function ClippingPage() {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("clip_projects")
    .select("id, name, source_kind, durata_s, status, created_at")
    .eq("brand", (await brandAttivo()))
    .order("id", { ascending: false }).limit(60);

  return <ClipHome progetti={(data ?? []) as never[]} />;
}
