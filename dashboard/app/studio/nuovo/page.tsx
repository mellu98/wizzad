import NuovoGuidato from "@/components/NuovoGuidato";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { kieConfig, stimaCosto } from "@/lib/studio/providers";
import { chiaveClaude } from "@/lib/studio/statiche";
import { linguaBrand } from "@/lib/lingua-attiva";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nuova ad — Studio" };

// L'ingresso unico: una ricetta, il materiale che serve, la prima scena.
//
// Lo stato del brand si legge QUI, una volta: cosa manca (motore, Claude,
// tetto, volti con foto) si dice prima di scegliere, non alla prima scena
// che fallisce.
export default async function NuovoPage({ searchParams }: { searchParams: Promise<{ ricetta?: string }> }) {
  const { ricetta } = await searchParams;
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [avRes, cfg, claude, budRes, costoImg, costoClip, linguaDelBrand, angRes, cartRes, recentiRes] = await Promise.all([
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND).order("id", { ascending: false }).limit(50),
    kieConfig(),
    chiaveClaude().catch(() => ({ ok: false as const, error: "" })),
    supabase.from("v_pool_settimana").select("weekly_cap, residuo").eq("brand", BRAND).maybeSingle(),
    stimaCosto("image"),
    stimaCosto("video"),
    linguaBrand(BRAND),
    supabase.from("bibbia_sections").select("content").eq("brand", BRAND).eq("path", "04-strategia/angle").is("folder_id", null).maybeSingle(),
    supabase.from("studio_folders").select("id, name").eq("brand", BRAND).order("created_at"),
    supabase.from("studio_projects").select("style").eq("brand", BRAND).order("id", { ascending: false }).limit(8),
  ]);

  const avatars = ((avRes.data as { id: number; name: string; reference_urls: string[] | null }[]) ?? []);
  const bud = budRes.data as { weekly_cap: number | string; residuo: number | string } | null;
  const budgetOk = Number(bud?.weekly_cap ?? 0) > 0 && Number(bud?.residuo ?? 0) > 0;

  // Gli angoli e le cartelle servono solo al wizard completo («Decido tutto
  // io»): sono gli stessi della home.
  const angoli = [...new Set(
    (((angRes.data as { content: string | null } | null)?.content ?? "")
      .split("\n")
      .map((r) => r.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter((r) => r.length > 12 && r.length < 220 && !r.startsWith("#")))
  )].slice(0, 12);
  const recenti: Record<string, number> = {};
  for (const p of ((recentiRes.data as { style: string | null }[]) ?? [])) {
    if (p.style) recenti[p.style] = (recenti[p.style] ?? 0) + 1;
  }

  return (
    <NuovoGuidato
      avatars={avatars}
      stato={{ kie: !!cfg, claude: claude.ok, budgetOk, avatarConFoto: avatars.filter((a) => (a.reference_urls ?? []).length > 0).length }}
      costoImg={costoImg} costoClip={costoClip}
      linguaBrand={linguaDelBrand}
      angoli={angoli}
      cartelle={((cartRes.data as { id: number; name: string }[]) ?? [])}
      recenti={recenti}
      iniziale={ricetta ?? null}
    />
  );
}
