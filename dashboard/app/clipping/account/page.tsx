import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import ClipAccount from "@/components/ClipAccount";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account seguiti — Clipping" };

export default async function ClipAccountPage() {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("clip_accounts")
    .select("id, piattaforma, handle, nome, ogni_ore, attivo")
    .eq("brand", (await brandAttivo())).order("id");

  return <ClipAccount account={(data ?? []) as never[]} />;
}
