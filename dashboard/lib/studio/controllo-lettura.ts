import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { kieConfig, higgsfieldConfig } from "./providers";
import { leggiPreset, contaPreset } from "./preset";
import { PERCORSI } from "./contesto-bibbia";
import { controllo, bibbiaMancante, riassunto, type Fatto, type Controllo } from "./controllo";

// La fotografia del brand da cui si calcola il controllo.
//
// Qui c'è solo lettura: ogni giudizio sta in `controllo.ts`, che è puro. Il
// motivo è quello di sempre — «quanto è controllato questo brand» non deve
// dare risposte diverse a seconda di chi lo chiede — ma qui ce n'è uno in più:
// questa lettura decide cosa si dice a qualcuno di andare a fare, e una
// funzione che tocca il database non si può provare con una fixture.

export type Quadro = Controllo & {
  brand: string;
  /** le sezioni indispensabili che mancano, col motivo di ognuna */
  bibbiaMancante: { path: string; perche: string }[];
  riassunto: string;
};

export async function leggiControllo(brand?: string): Promise<Quadro> {
  const BRAND = brand ?? (await brandAttivo());
  const supabase = getServerSupabase();

  const [kie, higgs, preset, modelli, avatarR, luoghiR, prodottiR, bibbiaR, refR, accR] = await Promise.all([
    kieConfig().catch(() => null),
    higgsfieldConfig().catch(() => null),
    leggiPreset(BRAND),
    supabase.from("ai_models").select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("enabled", true),
    supabase.from("studio_avatars").select("id, reference_urls, voice_id, kie_voice_id").eq("brand", BRAND),
    supabase.from("studio_luoghi").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    supabase.from("product_shots").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    // Solo i percorsi che il contesto usa davvero: chiedere tutto e filtrare
    // dopo e' come tornava il difetto di prima, con una query piu' grossa.
    supabase.from("bibbia_sections").select("path, content").eq("brand", BRAND)
      .is("folder_id", null).in("path", PERCORSI),
    supabase.from("ref_ads").select("id", { count: "exact", head: true }).eq("brand", BRAND),
    supabase.from("accounts").select("lingua").eq("brand", BRAND).maybeSingle(),
  ]);

  type Av = { id: number; reference_urls: string[] | null; voice_id: string | null; kie_voice_id: string | null };
  const avatar = ((avatarR.data as Av[] | null) ?? []);
  const conFoto = avatar.filter((a) => (a.reference_urls?.length ?? 0) > 0);
  const stato = contaPreset(preset);

  const f: Fatto = {
    motore: kie != null || higgs != null,
    modelli: modelli.count ?? 0,
    avatarConFoto: conFoto.length,
    avatarConVoce: conFoto.filter((a) => (a.voice_id ?? a.kie_voice_id ?? "").trim() !== "").length,
    luoghi: luoghiR.count ?? 0,
    fotoProdotto: prodottiR.count ?? 0,
    bibbia: ((bibbiaR.data as { path: string; content: string | null }[] | null) ?? [])
      .map((r) => ({ path: r.path, pieno: (r.content ?? "").trim() !== "" })),
    presetCompilati: stato.compilati,
    presetTotali: stato.totali,
    presetMancanti: stato.mancanti,
    lingua: (accR.data as { lingua: string | null } | null)?.lingua ?? null,
    refAds: refR.count ?? 0,
  };

  const c = controllo(f);
  return { ...c, brand: BRAND, bibbiaMancante: bibbiaMancante(f), riassunto: riassunto(c) };
}
