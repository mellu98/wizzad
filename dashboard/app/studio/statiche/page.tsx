import StaticheBlocco from "@/components/StaticheBlocco";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { linguaBrand } from "@/lib/lingua-attiva";
import { stiliEffettivi } from "@/lib/studio/stili-db";
import { listaModelli } from "@/lib/studio/models";
import { leggiBudget } from "@/lib/studio/budget";

export const dynamic = "force-dynamic";

export const metadata = { title: "Statiche in blocco — Studio" };

// Le ad statiche in blocco.
//
// La pagina non calcola niente: raccoglie ciò che serve per decidere — quali
// ad di partenza esistono, con quale stile e quale volto, in quante lingue — e
// il resto lo fa la rotta, che è l'unica che può prenotare budget.

export default async function StatichePage() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const [assetRes, avRes, lottiRes, itemRes, stili, modelli, budget, ling] = await Promise.all([
    // Le ad di partenza: tutto ciò che è entrato come immagine, generato o
    // caricato. Un'ad di riferimento è un'immagine come le altre — la
    // differenza la fa l'uso che ne fai adesso.
    supabase.from("studio_assets")
      .select("id, url, kind, source, op, prompt, created_at")
      .eq("brand", BRAND).eq("kind", "image").order("id", { ascending: false }).limit(120),
    supabase.from("studio_avatars").select("id, name, reference_urls").eq("brand", BRAND).order("id"),
    supabase.from("studio_static_batches").select("*").eq("brand", BRAND).order("id", { ascending: false }).limit(20),
    supabase.from("studio_static_items")
      .select("id, batch_id, ref_url, lingua, variante, stato, errore, asset_id, copy, esito, nota, rigenerata_da")
      .eq("brand", BRAND).order("id").limit(600),
    stiliEffettivi(BRAND),
    listaModelli("image"),
    leggiBudget(),
    linguaBrand(BRAND),
  ]);

  // Le ads del Brandtracker: sono riferimenti che hai già scelto di studiare, e
  // di molte la struttura è GIÀ stata letta e pagata. Non comparivano fra le
  // sorgenti di un lotto — e la lettura cara si sarebbe pagata due volte per la
  // stessa immagine.
  const [{ data: refAds }, { data: refLette }] = await Promise.all([
    supabase.from("ref_ads")
      .select("id, url, titolo, ref_brand_id").eq("brand", BRAND).eq("tipo", "statica")
      .order("id", { ascending: false }).limit(60),
    supabase.from("ref_letture")
      .select("ref_ad_id").eq("brand", BRAND).not("struttura", "is", null),
  ]);
  const gia = new Set(((refLette as { ref_ad_id: number }[]) ?? []).map((r) => r.ref_ad_id));

  type Item = { id: number; batch_id: number; asset_id: number | null };
  const items = (itemRes.data as Item[]) ?? [];

  // L'immagine prodotta da ogni riga: l'item punta all'asset, l'asset ha l'URL.
  const assetIds = [...new Set(items.map((i) => i.asset_id).filter((x): x is number => !!x))];
  const urlRes = assetIds.length
    ? await supabase.from("studio_assets").select("id, url").eq("brand", BRAND).in("id", assetIds)
    : { data: [] };
  const urlDi = Object.fromEntries((((urlRes.data as { id: number; url: string }[]) ?? [])).map((a) => [a.id, a.url]));

  return (
    <StaticheBlocco
      riferimenti={((assetRes.data as { id: number; url: string; op: string | null; source: string; created_at: string }[]) ?? [])
        .map((a) => ({ id: a.id, url: a.url, op: a.op, source: a.source }))}
      avatars={((avRes.data as { id: number; name: string; reference_urls: string[] }[]) ?? [])
        .map((a) => ({ id: a.id, name: a.name, refs: (a.reference_urls ?? []).length }))}
      stili={stili.filter((s) => s.attivo !== false).map((s) => ({ id: s.id, nome: s.nome, icon: s.icon }))}
      // Un motore senza riferimenti non serve qui: tutto il lotto nasce da
      // un'immagine di partenza, e chi non la accetta produrrebbe altro.
      // Qui il testo va DENTRO l'immagine, ed è l'unico posto dello Studio dove
      // è così: per le clip le scritte sono un livello del montaggio. Il motore
      // che sbaglia una lettera in un hook rende l'immagine impubblicabile, per
      // questo davanti va quello che scrive — resta cambiabile, e la scelta è
      // dichiarata, non nascosta in un default.
      modelli={modelli.filter((m) => m.enabled && m.ref_field)
        .sort((a, b) => Number(b.model_id.startsWith("gpt-image")) - Number(a.model_id.startsWith("gpt-image")))
        .map((m) => ({ id: m.id, label: m.label, model_id: m.model_id, stima: m.stima }))}
      lotti={((lottiRes.data as Record<string, unknown>[]) ?? []).map((l) => ({
        id: Number(l.id), nome: String(l.nome), stato: String(l.stato),
        lingue: (l.lingue as string[]) ?? [], varianti: Number(l.varianti),
        stima: l.stima_eur === null ? null : Number(l.stima_eur),
        creato: String(l.creato_il),
      }))}
      righe={((itemRes.data as Record<string, unknown>[]) ?? []).map((i) => ({
        id: Number(i.id), lotto: Number(i.batch_id), lingua: String(i.lingua),
        variante: Number(i.variante), stato: String(i.stato),
        errore: (i.errore as string) ?? null,
        url: i.asset_id ? (urlDi[Number(i.asset_id)] ?? null) : null,
        ref: String(i.ref_url),
        copy: (i.copy as { blocchi?: { ruolo: string; testo: string }[] } | null) ?? null,
        esito: (i.esito as "tenuta" | "scartata" | null) ?? null,
        rigenerataDa: i.rigenerata_da === null || i.rigenerata_da === undefined ? null : Number(i.rigenerata_da),
      }))}
      tracciate={((refAds as { id: number; url: string; titolo: string | null }[]) ?? [])
        .map((a) => ({ url: a.url, titolo: a.titolo, letta: gia.has(a.id) }))}
      linguaCasa={ling}
      residuo={budget.residuo}
    />
  );
}
