import Link from "next/link";
import { notFound } from "next/navigation";
import AvatarLibreria from "@/components/AvatarLibreria";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { tradutt } from "@/lib/i18n/attiva";
import Testata from "@/components/Testata";

export const dynamic = "force-dynamic";

// La libreria di UN avatar, per intero. Sulla card della directory sta solo
// l'anteprima: novanta generazioni non si scorrono in una colonna condivisa —
// si aprono nella loro pagina, dove c'è spazio per animare, ispezionare e
// buttare.

export default async function AvatarLibreriaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const avatarId = Number(id);
  if (!avatarId) notFound();

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const t = await tradutt();

  const [avRes, clipRes] = await Promise.all([
    supabase.from("studio_avatars").select("id, name, description").eq("id", avatarId).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_assets")
      .select("id, avatar_id, kind, url, prompt, style, created_at")
      .eq("brand", BRAND).eq("avatar_id", avatarId)
      .order("id", { ascending: false }).limit(400),
  ]);
  const avatar = avRes.data as { id: number; name: string; description: string | null } | null;
  if (!avatar) notFound();

  const clip = (clipRes.data as { id: number; avatar_id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string }[]) ?? [];
  const linguaContenuti = await linguaBrand(BRAND);

  return (
    <div className="pagina-fade">
      {/* Il «← Avatar» era l'occhiello del riquadro: e' navigazione, non
          spiegazione, quindi resta visibile invece di finire dietro il «?». */}
      <p className="pgt-torna"><Link className="day-link" href="/studio/avatar">← {t("Avatar")}</Link></p>
      <Testata
        titolo={<>{t("Libreria di")} {avatar.name}</>}
        aiuto={<>{clip.length} {t("scene e clip fatte con questo personaggio. Da qui si animano, si ispezionano e si buttano — l'identità (le foto di riferimento) non si tocca.")}</>}
      />

      <AvatarLibreria avatarId={avatar.id} clip={clip} lingua={linguaContenuti} />
    </div>
  );
}
