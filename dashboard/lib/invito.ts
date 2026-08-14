import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { quote } from "@/lib/ruota";

// Quello che vede il CLIENTE del programma inviti.
//
// Sta in un file suo e non insieme alla plancia: `lib/crescita.ts` aggrega
// tutti i tenant di proposito ed e' esente dall'audit del confine, mentre
// queste query devono restare sotto controllo. Tenerle nello stesso file
// significava che una query scritta di fretta qui non sarebbe mai stata
// segnalata.

/** Quello che vede il cliente: il suo link, i suoi inviti, i suoi giri. */
export async function leggiInvito(brand: string) {
  const supabase = getServerSupabase();
  const [codRes, refRes, tickRes, premRes, spinRes, prizeRes] = await Promise.all([
    supabase.from("referral_codes").select("codice, attivo").eq("brand", brand).eq("attivo", true).limit(1).maybeSingle(),
    supabase.from("referrals").select("id, invitato_email, invitato_brand, stato, creato_il, convertito_il").eq("referrer_brand", brand).order("id", { ascending: false }).limit(50),
    supabase.from("wheel_tickets").select("id, motivo, creato_il").eq("brand", brand).is("usato_il", null),
    supabase.from("premi_assegnati").select("id, tipo, nome, descrizione, stato, creato_il").eq("brand", brand).order("id", { ascending: false }).limit(30),
    supabase.from("wheel_spins").select("id, prize_nome, prize_tipo, creato_il").eq("brand", brand).order("id", { ascending: false }).limit(10),
    // Al cliente si mostrano i premi e le loro probabilità reali: una ruota che
    // non dichiara le probabilità è un gioco, non una promozione.
    //
    // I premi di piattaforma più i suoi: senza il filtro vedrebbe anche quelli
    // creati su misura per un altro cliente — e le probabilità mostrate non
    // corrisponderebbero a quelle con cui gira davvero.
    supabase.from("wheel_prizes").select("id, nome, descrizione, tipo, valore_eur, peso, stock, attivo, colore")
      .or(`brand.is.null,brand.eq.${brand}`).order("sort"),
  ]);

  const premi = ((prizeRes.data as Record<string, unknown>[]) ?? []).map((p) => ({
    id: Number(p.id), nome: String(p.nome), tipo: String(p.tipo),
    valore_eur: Number(p.valore_eur), peso: Number(p.peso),
    stock: p.stock === null ? null : Number(p.stock), attivo: !!p.attivo,
    descrizione: (p.descrizione as string) ?? null, colore: (p.colore as string) ?? null,
  }));

  return {
    codice: (codRes.data as { codice: string } | null)?.codice ?? null,
    inviti: ((refRes.data as Record<string, unknown>[]) ?? []),
    ticket: ((tickRes.data as { id: number; motivo: string }[]) ?? []).length,
    premi: quote(premi).map((q, i) => ({ ...q, colore: premi[i].colore, descrizione: premi[i].descrizione })),
    miei: ((premRes.data as Record<string, unknown>[]) ?? []),
    giri: ((spinRes.data as Record<string, unknown>[]) ?? []),
  };
}
