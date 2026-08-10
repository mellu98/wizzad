import AvatarManager from "@/components/AvatarManager";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Avatar = { id: number; name: string; description: string | null; reference_urls: string[]; voice_id: string | null };
type Clip = { id: number; avatar_id: number; kind: string; url: string; prompt: string | null; style: string | null; created_at: string };

export default async function StudioAvatarPage() {
  const supabase = getServerSupabase();
  const [avRes, clipRes] = await Promise.all([
    supabase.from("studio_avatars").select("id, name, description, reference_urls, voice_id").eq("brand", (await brandAttivo())).order("id"),
    supabase.from("studio_assets").select("id, avatar_id, kind, url, prompt, style, created_at")
      .eq("brand", (await brandAttivo())).not("avatar_id", "is", null).order("id", { ascending: false }).limit(200),
  ]);

  const avatars = (avRes.data as Avatar[]) ?? [];
  const clip = (clipRes.data as Clip[]) ?? [];

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">Lo stesso volto in tutte le clip</div>
        <h1 className="hm-titolo">Avatar</h1>
        <p className="hm-sub">
          L&apos;avatar non è una descrizione nel prompt: è un personaggio con <b>foto di riferimento
          bloccate</b>, allegate a ogni generazione. Le foto tengono il volto; la <b>libreria</b>
          {" "}raccoglie tutte le scene fatte con lui, pronte da animare o da riusare in un&apos;ad.
        </p>
      </div>

      <section>
        <div className="panel">
          <div className="panel-head">
            <h3>I personaggi ricorrenti</h3>
            <span className="tk-muted">{clip.length} scene e clip in libreria</span>
          </div>
          <AvatarManager avatars={avatars} clip={clip} />
        </div>
      </section>
    </>
  );
}
