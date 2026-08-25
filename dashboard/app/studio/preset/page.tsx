import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { tradutt } from "@/lib/i18n/attiva";
import Testata from "@/components/Testata";
import PresetBrand from "@/components/PresetBrand";

export const dynamic = "force-dynamic";

// «Come si gira qui»: il posto dove un brand decide una volta come nascono le
// sue ads. È anche l'onboarding vero — un brand che compila questa pagina ha
// già impostato ogni ad futura.
export default async function Pagina() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [av, lu, mo] = await Promise.all([
    supabase.from("studio_avatars").select("id, name").eq("brand", BRAND).order("id"),
    supabase.from("studio_luoghi").select("id, name").eq("brand", BRAND).order("id"),
    supabase.from("ai_models").select("id, kind, label, stima").eq("brand", BRAND).eq("enabled", true).order("kind"),
  ]);
  const t = await tradutt();

  return (
    <>
      <Testata titolo={t("Come si gira qui")}
        aiuto={<><b>{t("Deciso una volta, vale per ogni ad")}</b>{" — "}{t("Su trentuno ads reali il formato era sempre lo stesso, il set mancava in ventinove e l'ambiente in tutte: ogni impostazione era o sempre uguale, e allora chiederla ogni volta è rumore, o sempre vuota, e allora è il buco della coerenza. Qui si riempie una volta; sulla singola ad si cambia tutto.")}</>} />
      <section>
        <div className="panel">
          <PresetBrand
            avatars={(av.data as { id: number; name: string }[]) ?? []}
            luoghi={(lu.data as { id: number; name: string }[]) ?? []}
            modelli={(mo.data as { id: number; kind: string; label: string; stima: number }[]) ?? []}
          />
        </div>
      </section>
    </>
  );
}
