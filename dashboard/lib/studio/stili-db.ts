import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { STILI_AD, stileById, STILE_DEFAULT, type StileAd } from "./styles";

// Il catalogo effettivo degli stili: codice più quello che ci hai messo sopra.
//
// La regola è una sola e vale per tutto:
//
//   catalogo del codice  →  la base, versionata col software, uguale per tutti
//   riga nel database    →  con lo stesso slug SOSTITUISCE, con slug nuovo AGGIUNGE
//
// Non c'è migrazione: gli stili che funzionano restano dove sono, e il
// database contiene solo ciò che è stato davvero cambiato. È anche la ragione
// per cui questa funzione non fallisce mai in modo rumoroso — se il database
// non risponde si lavora col catalogo, che è sempre completo.

export type StileEffettivo = StileAd & {
  /** da dove viene la definizione che stai guardando */
  fonte: "catalogo" | "database";
  /** l'id della riga, se è stato modificato o creato */
  rowId?: number;
  versione?: number;
  attivo?: boolean;
  /** null = di piattaforma */
  brand?: string | null;
  origine?: string;
  note?: string | null;
  aggiornato?: string;
};

type Riga = {
  id: number; slug: string; brand: string | null; nome: string; icon: string;
  tagline: string | null; quando: string | null; immagine: string; video: string;
  serve_avatar: boolean; famiglia: string | null; fisicita: string | null; camera: string | null;
  moto: StileAd["moto"]; errori: StileAd["errori"]; motori: StileAd["motori"];
  origine: string; base_slug: string | null; attivo: boolean; versione: number;
  note: string | null; updated_at: string;
};

const daRiga = (r: Riga): StileEffettivo => {
  // I flag STRUTTURALI (testo in scena, prodotto come volto) non stanno nel
  // database: sono protocollo di produzione, e viaggiano col catalogo del
  // codice anche quando una riga DB sostituisce i testi dello stile.
  const cat = STILI_AD.find((s) => s.id === r.slug);
  return {
    id: r.slug, nome: r.nome, icon: r.icon, tagline: r.tagline ?? "", quando: r.quando ?? "",
    immagine: r.immagine, video: r.video, serveAvatar: r.serve_avatar,
    famiglia: r.famiglia ?? undefined, fisicita: r.fisicita ?? undefined, camera: r.camera ?? undefined,
    moto: r.moto ?? [], errori: r.errori ?? [], motori: r.motori ?? {},
    // `dueVoci` sta qui e non nel database per la stessa ragione degli altri
    // due: dire che un formato è un DIALOGO è protocollo di produzione, non
    // estetica. Uno stile riscritto dal brand cambia le parole del prompt, non
    // il fatto che l'intervista abbia due persone — e se si perdesse qui, il
    // copy tornerebbe a essere un monologo senza che nessun errore lo dica.
    testoInScena: cat?.testoInScena, prodottoComeVolto: cat?.prodottoComeVolto, dueVoci: cat?.dueVoci,
    fonte: "database", rowId: r.id, versione: r.versione, attivo: r.attivo,
    brand: r.brand, origine: r.origine, note: r.note, aggiornato: r.updated_at,
  };
};

/** Le righe che valgono per questo brand: le sue, più quelle di piattaforma. */
async function righe(brand: string | null): Promise<Riga[]> {
  try {
    const supabase = getServerSupabase();
    // audit-tenant: ok — il filtro è nella riga sotto (`.or(brand.is.null,brand.eq…)`):
    // qui la query è ancora un pezzo, non una lettura.
    const q = supabase.from("studio_styles").select("*").order("slug");
    const { data } = brand ? await q.or(`brand.is.null,brand.eq.${brand}`) : await q.is("brand", null);
    const tutte = (data as Riga[]) ?? [];
    // La riga del brand vince su quella di piattaforma con lo stesso slug:
    // una regola scritta per un cliente è più specifica di una generale.
    const perSlug = new Map<string, Riga>();
    for (const r of tutte) {
      const gia = perSlug.get(r.slug);
      if (!gia || (r.brand && !gia.brand)) perSlug.set(r.slug, r);
    }
    return [...perSlug.values()];
  } catch {
    return [];
  }
}

/** Il catalogo completo per questo brand, in ordine: prima il codice, poi le aggiunte. */
export async function stiliEffettivi(brand: string | null): Promise<StileEffettivo[]> {
  const db = await righe(brand);
  const perSlug = new Map(db.map((r) => [r.slug, r]));

  const dalCodice: StileEffettivo[] = STILI_AD.map((s) => {
    const r = perSlug.get(s.id);
    return r ? daRiga(r) : { ...s, fonte: "catalogo" as const, attivo: true };
  });
  const soloDb = db
    .filter((r) => !STILI_AD.some((s) => s.id === r.slug))
    .map(daRiga);

  return [...dalCodice, ...soloDb];
}

/**
 * Lo stile da usare per una generazione.
 *
 * Uno stile disattivato non sparisce dai progetti che lo usano già — torna al
 * catalogo di codice se esiste, altrimenti al predefinito. Spegnere una regola
 * non deve far fallire una clip in coda.
 */
export async function stileEffettivo(id: string | null | undefined, brand: string | null): Promise<StileAd> {
  const slug = id ?? STILE_DEFAULT;
  const db = await righe(brand);
  const r = db.find((x) => x.slug === slug && x.attivo);
  return r ? daRiga(r) : stileById(slug);
}
