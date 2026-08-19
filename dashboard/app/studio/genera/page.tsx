import StudioGenera from "@/components/StudioGenera";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { listaModelli } from "@/lib/studio/models";
import { stiliEffettivi } from "@/lib/studio/stili-db";
import { fotoProdotto } from "@/lib/studio/prodotto-refs";
import { leggiBudget } from "@/lib/studio/budget";
import { linguaBrand } from "@/lib/lingua-attiva";
import { tradutt } from "@/lib/i18n/attiva";

export const dynamic = "force-dynamic";
export const metadata = { title: "Genera — Studio" };

// Il tavolo da disegno: immagini singole, da zero, col prompt e basta.
//
// Tutto il resto dello Studio produce dentro un'ad — scene, stile, avatar.
// Questa pagina è il posto per l'idea che non ha ancora un'ad: si prova, si
// guarda, e quello che funziona si anima o entra come riferimento. Dentro il
// budget e dentro la libreria, che è quello che un playground esterno non dà.
export default async function StudioGeneraPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [modelli, avRes, prodotto, feedRes, budget, lingua, t, stili] = await Promise.all([
    listaModelli("image"),
    supabase.from("studio_avatars").select("name, reference_urls").eq("brand", BRAND).order("id"),
    fotoProdotto(4),
    supabase.from("studio_assets")
      .select("id, kind, url, prompt, model, op, parent_id, created_at, meta")
      .eq("brand", BRAND).is("project_id", null).is("avatar_id", null)
      .in("kind", ["image", "video"])
      .order("id", { ascending: false }).limit(80),
    leggiBudget(),
    linguaBrand(),
    tradutt(),
    stiliEffettivi(BRAND),
  ]);

  // La prima foto di ogni avatar: è il volto, e qui serve come riferimento a
  // un clic — non tutta la libreria, che confonderebbe.
  const avatarRefs = (((avRes.data as { name: string; reference_urls: string[] | null }[]) ?? [])
    .filter((a) => (a.reference_urls?.length ?? 0) > 0)
    .map((a) => ({ url: a.reference_urls![0], eti: a.name })));

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">{t("Da zero, col prompt e basta")}</div>
        <h1 className="hm-titolo">{t("Genera")}</h1>
        <p className="hm-sub">
          {t("Immagini singole, senza stile e senza scena: il prompt è tuo parola per parola. La spesa si prenota sul tetto prima di partire, e ogni risultato resta in libreria col suo prompt — si rifà, si anima, entra in un'ad come riferimento.")}
        </p>
      </div>
      <StudioGenera
        modelli={modelli.filter((m) => m.enabled).map((m) => ({
          id: m.id, model_id: m.model_id, label: m.label,
          stima: m.stima, ref_max: m.ref_max, is_default: m.is_default,
        }))}
        avatarRefs={avatarRefs}
        prodottoRefs={prodotto.map((url, i) => ({ url, eti: `${t("prodotto")} ${i + 1}` }))}
        feedIniziale={(feedRes.data as never[]) ?? []}
        residuo={budget.residuo}
        lingua={lingua}
        stili={stili.map((s) => ({ id: s.id, nome: s.nome, icon: s.icon, skill: s.fonte === "database" }))}
      />
    </>
  );
}
