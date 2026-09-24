import Brandtracker from "@/components/Brandtracker";
import AdLibraryPannello from "@/components/AdLibraryPannello";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { haFunzione } from "@/lib/funzioni";

export const dynamic = "force-dynamic";
export const metadata = { title: "Brandtracker — Studio" };

// Il Brandtracker.
//
// La pagina non calcola niente: le durate stanno nelle view, il giudizio su
// quanto vale una durata sta in `reftracker-conti.ts` (puro). Qui si raccoglie
// e si passa — compreso il giorno di oggi, che una funzione pura non può
// chiedere da sola.

type BrandStato = {
  id: number; nome: string; sito: string | null; mercato: string | null;
  library_url: string | null; perche: string | null; attivo: boolean;
  relazione: string; categoria: string | null;
  ads: number; ads_attive: number; giorni_max: number;
  ultima_fotografia: string | null; ads_lette: number; mai_fotografata: boolean;
};
type AdRiga = {
  id: number; ref_brand_id: number; url: string | null; tipo: string; titolo: string | null;
  snapshot_url: string | null; corpo: string | null; inizio_reale: string | null; fonte: string;
  attiva: boolean; prima_vista: string; ultima_vista: string;
  giorni: number; avvistamenti: number; letture: number; angolo: string | null;
};
type AngoloRiga = { ref_brand_id: number; angolo: string; ads: number; giorni_totali: number; giorni_max: number };
// L'arena: lo stesso angolo, contato separatamente fra diretti, indiretti e
// riferimenti. La lettura la fa `arena()` (pura); qui si passa e basta.
type ArenaRiga = {
  angolo: string; ads_dirette: number; ads_indirette: number; ads_riferimento: number;
  brand_diretti: number; brand_indiretti: number;
  giorni_max_diretti: number; giorni_max_indiretti: number; giorni_max: number;
};

export default async function BrandtrackerPage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const [abilitato, brandsRes, adsRes, angoliRes, arenaRes, letRes] = await Promise.all([
    haFunzione("metatracker", BRAND),
    supabase.from("v_ref_brand_stato").select("*").eq("brand", BRAND).order("giorni_max", { ascending: false }),
    supabase.from("v_ref_ad_longevita").select("*").eq("brand", BRAND).order("giorni", { ascending: false }).limit(400),
    supabase.from("v_ref_angoli").select("*").eq("brand", BRAND),
    supabase.from("v_ref_arena").select("*").eq("brand", BRAND),
    // L'ultima lettura per ad: è l'insight che si mostra sotto la miniatura.
    supabase.from("ref_letture").select("ref_ad_id, angolo, leva, promessa, pubblico, meccanismo, letta_il, errore")
      .eq("brand", BRAND).order("letta_il", { ascending: false }).limit(600),
  ]);

  const letture = new Map<number, { angolo: string | null; leva: string | null; promessa: string | null; pubblico: string | null; meccanismo: string | null; errore: string | null }>();
  for (const l of ((letRes.data as Record<string, unknown>[]) ?? [])) {
    const k = Number(l.ref_ad_id);
    if (letture.has(k)) continue; // la prima è la più recente: l'ordine è già quello
    letture.set(k, {
      angolo: (l.angolo as string) ?? null, leva: (l.leva as string) ?? null,
      promessa: (l.promessa as string) ?? null, pubblico: (l.pubblico as string) ?? null,
      meccanismo: (l.meccanismo as string) ?? null, errore: (l.errore as string) ?? null,
    });
  }

  return (
    <>
      {/* L'archivio ufficiale, subito sotto il titolo: e' la fonte che rende
          la durata un fatto invece di un'inferenza sugli avvistamenti. Sopra
          il titolo, la pagina si apriva su un pannello di configurazione. */}
      <Brandtracker
      archivio={abilitato ? <AdLibraryPannello /> : null}
      brands={((brandsRes.data as BrandStato[]) ?? [])}
      ads={((adsRes.data as AdRiga[]) ?? [])}
      angoli={((angoliRes.data as AngoloRiga[]) ?? [])}
      arena={((arenaRes.data as ArenaRiga[]) ?? [])}
      letture={Object.fromEntries(letture)}
      oggi={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })}
      abilitato={abilitato}
      />
    </>
  );
}
