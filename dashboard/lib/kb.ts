import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import {
  permesso, spaziVisibili, albero, avanzamento, slug,
  type Accesso, type Chi, type Pagina, type Spazio,
} from "./kb-conti";

// Le procedure del team, lato server.
//
// Ogni lettura passa da qui e da qui soltanto, ed è voluto: il confine di
// questa funzione è «un ospite vede il suo spazio e nient'altro», e un
// confine che si fa rispettare in tre posti diversi prima o poi si fa
// rispettare in due.
//
// Le decisioni stanno in `kb-conti.ts` (puro, con le prove): qui si legge il
// database e si applica quella decisione.

export type SpazioConStato = Spazio & {
  pagine: number;
  invitati: number;
  /** a che punto è CHI STA GUARDANDO, sui percorsi */
  lette: number;
};

/** Chi sta guardando, nella forma che serve a decidere. */
export async function chiGuarda(): Promise<Chi> {
  const s = await utenteCorrente();
  const brand = await brandAttivo();
  return { email: s?.email ?? null, ruolo: s?.ruolo ?? null, brand: s?.brand ?? brand };
}

/** Gli spazi che questa persona può aprire, con i numeri per sceglierne uno. */
export async function elencoSpazi(): Promise<{ brand: string; chi: Chi; spazi: SpazioConStato[] }> {
  const brand = await brandAttivo();
  const chi = await chiGuarda();
  const supabase = getServerSupabase();

  const [sp, ac, pg, le] = await Promise.all([
    supabase.from("kb_spazi").select("*").eq("brand", brand).order("ordine"),
    supabase.from("kb_accessi").select("spazio_id, email, ruolo").eq("brand", brand),
    supabase.from("kb_pagine").select("id, spazio_id, pubblicata").eq("brand", brand),
    chi.email
      ? supabase.from("kb_letture").select("pagina_id").eq("brand", brand).ilike("email", chi.email)
      : Promise.resolve({ data: [] }),
  ]);

  const accessi = ((ac.data as Accesso[]) ?? []);
  const pagine = ((pg.data as { id: number; spazio_id: number; pubblicata: boolean }[]) ?? []);
  const lette = new Set(((le.data as { pagina_id: number }[]) ?? []).map((x) => x.pagina_id));

  const visibili = spaziVisibili(chi, ((sp.data as Spazio[]) ?? []), accessi, brand);
  return {
    brand, chi,
    spazi: visibili.map((s) => {
      const sue = pagine.filter((p) => p.spazio_id === s.id && p.pubblicata);
      return {
        ...s,
        pagine: sue.length,
        invitati: accessi.filter((a) => a.spazio_id === s.id).length,
        lette: sue.filter((p) => lette.has(p.id)).length,
      };
    }),
  };
}

export type SpazioAperto = {
  spazio: Spazio;
  indice: ReturnType<typeof albero>;
  avanzamento: ReturnType<typeof avanzamento>;
  puoScrivere: boolean;
  lette: Set<number>;
};

/**
 * Uno spazio aperto, o `null` se questa persona non può vederlo.
 *
 * `null` e non un errore: chi non ha accesso non deve nemmeno sapere che lo
 * spazio esiste — un 403 su uno slug è comunque la conferma che quello slug
 * c'è, e in una piattaforma multi-cliente è un'informazione che non spetta.
 */
export async function apriSpazio(slugSpazio: string): Promise<SpazioAperto | null> {
  const brand = await brandAttivo();
  const chi = await chiGuarda();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("kb_spazi")
    .select("*").eq("brand", brand).eq("slug", slugSpazio).maybeSingle();
  const spazio = data as Spazio | null;
  if (!spazio) return null;

  const { data: ac } = await supabase.from("kb_accessi")
    .select("spazio_id, email, ruolo").eq("brand", brand).eq("spazio_id", spazio.id);
  const p = permesso(chi, spazio, ((ac as Accesso[]) ?? []), brand);
  if (!p.puoLeggere) return null;

  const [pg, le] = await Promise.all([
    supabase.from("kb_pagine")
      .select("id, spazio_id, parent_id, titolo, slug, ordine, pubblicata")
      .eq("brand", brand).eq("spazio_id", spazio.id).order("ordine"),
    chi.email
      ? supabase.from("kb_letture").select("pagina_id").eq("brand", brand).ilike("email", chi.email)
      : Promise.resolve({ data: [] }),
  ]);
  const pagine = ((pg.data as Pagina[]) ?? []);
  const lette = new Set(((le.data as { pagina_id: number }[]) ?? []).map((x) => x.pagina_id));

  return {
    spazio,
    // Chi scrive vede anche le bozze: sono suo lavoro in corso. Chi legge no.
    indice: albero(pagine, { soloPubblicate: !p.puoScrivere }),
    avanzamento: avanzamento(pagine, lette),
    puoScrivere: p.puoScrivere,
    lette,
  };
}

/** Una pagina, con lo stesso confine dello spazio che la contiene. */
export async function apriPagina(slugSpazio: string, slugPagina: string): Promise<
  { spazio: Spazio; pagina: Pagina & { corpo: string; aggiornato_il: string }; puoScrivere: boolean } | null
> {
  const aperto = await apriSpazio(slugSpazio);
  if (!aperto) return null;
  const brand = await brandAttivo();
  const { data } = await getServerSupabase().from("kb_pagine")
    .select("*").eq("brand", brand).eq("spazio_id", aperto.spazio.id).eq("slug", slugPagina).maybeSingle();
  const pagina = data as (Pagina & { corpo: string; aggiornato_il: string }) | null;
  if (!pagina) return null;
  if (!pagina.pubblicata && !aperto.puoScrivere) return null;
  return { spazio: aperto.spazio, pagina, puoScrivere: aperto.puoScrivere };
}

/**
 * Segna una pagina come letta.
 *
 * Una volta sola per persona: è «l'ho vista», non un contatore di visite —
 * quello sarebbe sorveglianza, e non servirebbe a niente. Un errore qui non
 * blocca la lettura: sapere a che punto è qualcuno vale meno che leggere.
 */
export async function segnaLetta(pagina_id: number): Promise<void> {
  const chi = await chiGuarda();
  if (!chi.email) return;
  await getServerSupabase().from("kb_letture")
    .insert({ brand: await brandAttivo(), pagina_id, email: chi.email.toLowerCase() })
    .then(() => null, () => null);
}

/** Uno slug libero dentro lo spazio: due pagine non possono avere lo stesso. */
export async function slugLibero(spazio_id: number, titolo: string, brand: string): Promise<string> {
  const base = slug(titolo);
  const { data } = await getServerSupabase().from("kb_pagine")
    .select("slug").eq("brand", brand).eq("spazio_id", spazio_id);
  const presi = new Set(((data as { slug: string }[]) ?? []).map((x) => x.slug));
  if (!presi.has(base)) return base;
  for (let i = 2; i < 200; i += 1) if (!presi.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now()}`;
}

export type Invito = {
  email: string;
  ruolo: "lettore" | "redattore";
  nota: string | null;
  invitato_il: string;
  invitato_da: string | null;
  /** quante pagine di questo spazio ha letto: è ciò che rende l'invito verificabile */
  lette: number;
};

/**
 * Chi è stato invitato in questo spazio, e a che punto è.
 *
 * Solo per chi possiede l'account: l'elenco delle persone invitate è un dato
 * dell'azienda, non del documento — un redattore invitato può scrivere le
 * procedure senza per questo dover sapere chi altro le legge.
 */
export async function elencoInviti(spazio_id: number): Promise<Invito[] | null> {
  const chi = await chiGuarda();
  if (chi.ruolo !== "owner" && chi.ruolo !== "superadmin") return null;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const [inv, pag] = await Promise.all([
    supabase.from("kb_accessi")
      .select("email, ruolo, nota, invitato_il, invitato_da")
      .eq("brand", brand).eq("spazio_id", spazio_id).order("invitato_il"),
    supabase.from("kb_pagine").select("id").eq("brand", brand).eq("spazio_id", spazio_id),
  ]);
  const ids = ((pag.data as { id: number }[]) ?? []).map((p) => p.id);
  const { data: let_ } = ids.length
    ? await supabase.from("kb_letture").select("email, pagina_id").eq("brand", brand).in("pagina_id", ids)
    : { data: [] as { email: string; pagina_id: number }[] };

  const conta = new Map<string, number>();
  for (const l of ((let_ as { email: string }[]) ?? [])) {
    const k = l.email.toLowerCase();
    conta.set(k, (conta.get(k) ?? 0) + 1);
  }
  return ((inv.data as Omit<Invito, "lette">[]) ?? [])
    .map((i) => ({ ...i, lette: conta.get(i.email.toLowerCase()) ?? 0 }));
}
