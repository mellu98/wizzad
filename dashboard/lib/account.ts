import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { canone, prezzoDelPeriodo } from "@/lib/ruota";
import { statoAbbonamento, fineDelPeriodo, type Quadro } from "@/lib/abbonamento";
import { moduliEffettivi, TUTTI_I_MODULI } from "@/lib/moduli";

// L'account visto da chi lo possiede, non dal superadmin.
//
// La differenza non è cosmetica: qui si legge solo il proprio gruppo. Il
// gruppo è il brand principale più le sue posizioni, e si ricava da
// `owner_brand` — un legame, non una gerarchia: il livello è uno solo, e
// permetterne due farebbe nascere catene di fatturazione illeggibili.

const oggi = () => new Date().toISOString().slice(0, 10);

export type Posizione = {
  brand: string; name: string; principale: boolean; status: string; creato: string | null;
};

export type Membro = { id: number; email: string; role: string; brand: string };

export type Conto = {
  brand: string; name: string; plan: string; status: string;
  piano: { slug: string; nome: string; prezzo_mese: number; max_brand: number; max_utenti: number; prezzo_brand_extra: number; gratuito?: boolean } | null;
  posizioni: Posizione[];
  membri: Membro[];
  prova_fino_al: string | null; giorniProva: number | null;
  pagamento_stato: string; rinnovo_il: string | null;
  /** il canone: base, posizioni oltre l'incluso, totale */
  canone: { base: number; extra: number; oltre: number; totale: number };
  /** il prossimo addebito, dopo il primo sconto in coda */
  prossimo: number; scontoAttivo: number | null; couponInCoda: number;
  lingua: string; lingua_ui: string;
  crediti_modo: string;
  /** lo stato calcolato, con cosa si puo' fare da li' */
  quadro: Quadro;
  /** fin dove arriverebbe l'accesso disdicendo adesso */
  fineSeDisdici: { data: string; certa: boolean };
  pianoProssimo: string | null;
  disdettaIl: string | null;
  /** in cosa il cliente legge i prezzi, col tasso manuale del catalogo */
  valuta: string; tasso: number;
  tipoAttivita: string | null;
  /** i moduli del piano: cosa questo account vede e cosa no */
  moduli: string[];
  errore?: string;
};

/** Il brand che possiede l'abbonamento di questo brand: se stesso, o il suo owner. */
export async function proprietarioDi(brand: string): Promise<string> {
  const { data } = await getServerSupabase()
    .from("accounts").select("owner_brand").eq("brand", brand).maybeSingle();
  return (data as { owner_brand: string | null } | null)?.owner_brand || brand;
}

export async function leggiConto(brand: string): Promise<Conto> {
  const supabase = getServerSupabase();
  const base: Conto = {
    brand, name: brand, plan: "", status: "active", piano: null, posizioni: [], membri: [],
    prova_fino_al: null, giorniProva: null, pagamento_stato: "nessuno", rinnovo_il: null,
    canone: { base: 0, extra: 0, oltre: 0, totale: 0 }, prossimo: 0,
    scontoAttivo: null, couponInCoda: 0, lingua: "it", lingua_ui: "it", crediti_modo: "kie_diretto",
    quadro: statoAbbonamento({
      status: "active", pagamento_stato: "nessuno", prova_fino_al: null, rinnovo_il: null,
      disdetta_il: null, attivo_fino_al: null, piano_prossimo: null, chiuso_il: null,
    }, oggi()),
    fineSeDisdici: { data: oggi(), certa: false }, pianoProssimo: null, disdettaIl: null,
    valuta: "EUR", tasso: 1, tipoAttivita: null, moduli: [...TUTTI_I_MODULI],
  };
  try {
    // L'abbonamento è del proprietario: una posizione non ha un piano suo, e
    // mostrarle un prezzo proprio farebbe credere che si paghi due volte.
    const owner = await proprietarioDi(brand);

    const [accRes, gruppoRes, membriRes, coupRes] = await Promise.all([
      supabase.from("accounts").select("*").eq("brand", owner).maybeSingle(),
      supabase.from("accounts").select("brand, name, status, owner_brand, created_at")
        .or(`brand.eq.${owner},owner_brand.eq.${owner}`).order("created_at"),
      supabase.from("account_members").select("id, email, role, brand").eq("brand", owner).order("id"),
      supabase.from("billing_coupons").select("percentuale, valido_dal, scade_il")
        .eq("brand", owner).is("usato_il", null).order("percentuale", { ascending: false }),
    ]);

    const a = accRes.data as Record<string, unknown> | null;
    if (!a) return { ...base, errore: "Account inesistente" };

    const { data: pd } = await supabase.from("billing_plans")
      .select("slug, nome, prezzo_mese, max_brand, max_utenti, prezzo_brand_extra, gratuito, moduli")
      .eq("slug", String(a.plan)).maybeSingle();
    const piano = pd as Conto["piano"];

    const posizioni: Posizione[] = ((gruppoRes.data as Record<string, unknown>[]) ?? []).map((r) => ({
      brand: String(r.brand), name: String(r.name), status: String(r.status),
      principale: !r.owner_brand, creato: (r.created_at as string) ?? null,
    }));

    const c = piano
      ? canone({ prezzo_mese: piano.prezzo_mese, max_brand: piano.max_brand, prezzo_brand_extra: piano.prezzo_brand_extra }, posizioni.length)
      : { base: 0, extra: 0, oltre: 0, totale: 0 };

    const coda = ((coupRes.data as { percentuale: number; valido_dal: string; scade_il: string | null }[]) ?? [])
      .filter((x) => x.valido_dal <= oggi() && (!x.scade_il || x.scade_il >= oggi()));
    const { prezzo, applicato } = prezzoDelPeriodo(c.totale, coda);

    const fino = (a.prova_fino_al as string) ?? null;
    return {
      brand: owner, name: String(a.name), plan: String(a.plan), status: String(a.status),
      piano, posizioni,
      membri: ((membriRes.data as Membro[]) ?? []),
      prova_fino_al: fino,
      giorniProva: fino
        ? Math.round((new Date(fino + "T00:00:00Z").getTime() - new Date(oggi() + "T00:00:00Z").getTime()) / 86_400_000)
        : null,
      pagamento_stato: String(a.pagamento_stato ?? "nessuno"),
      rinnovo_il: (a.rinnovo_il as string) ?? null,
      canone: c, prossimo: prezzo, scontoAttivo: applicato, couponInCoda: coda.length,
      lingua: String(a.lingua ?? "it"), lingua_ui: String(a.lingua_ui ?? "it"),
      crediti_modo: String(a.crediti_modo ?? "kie_diretto"),
      quadro: statoAbbonamento({
        status: String(a.status), pagamento_stato: String(a.pagamento_stato ?? "nessuno"),
        prova_fino_al: (a.prova_fino_al as string) ?? null,
        rinnovo_il: (a.rinnovo_il as string) ?? null,
        disdetta_il: (a.disdetta_il as string) ?? null,
        attivo_fino_al: (a.attivo_fino_al as string) ?? null,
        piano_prossimo: (a.piano_prossimo as string) ?? null,
        chiuso_il: (a.chiuso_il as string) ?? null,
        gratuito: piano?.gratuito === true,
      }, oggi()),
      fineSeDisdici: fineDelPeriodo((a.rinnovo_il as string) ?? null, oggi()),
      pianoProssimo: (a.piano_prossimo as string) ?? null,
      disdettaIl: (a.disdetta_il as string) ?? null,
      valuta: String(a.valuta ?? "EUR"),
      tipoAttivita: (a.tipo_attivita as string) ?? null,
      moduli: [...moduliEffettivi(String(a.plan), (piano as unknown as { moduli?: string[] } | null)?.moduli, (a.moduli as string[] | null) ?? null)],
      tasso: await (async () => {
        const v = String(a.valuta ?? "EUR");
        if (v === "EUR") return 1;
        const { data: t } = await supabase.from("billing_valute").select("tasso").eq("codice", v).maybeSingle();
        return Number((t as { tasso: number } | null)?.tasso ?? 1);
      })(),
    };
  } catch (e) {
    return { ...base, errore: (e as Error).message };
  }
}
