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

// ── Il registro delle visite ──────────────────────────────────────────────
//
// `kb_letture` è una dichiarazione («l'ho letta»); questo è cosa è successo.
// I due numeri servono a domande diverse e non si sostituiscono: uno dice se
// una persona si è presa la responsabilità di aver letto, l'altro dice se ha
// aperto il documento e per quanto.

/** Apre una visita e restituisce il suo id. `null` se non c'è nessuno da tracciare. */
export async function apriVisita(
  spazio_id: number, pagina_id: number | null, ip: string | null, ua: string | null,
): Promise<number | null> {
  const chi = await chiGuarda();
  if (!chi.email) return null;
  const { data } = await getServerSupabase().from("kb_visite").insert({
    brand: await brandAttivo(), spazio_id, pagina_id,
    email: chi.email.toLowerCase(), ip, ua: ua?.slice(0, 300) ?? null,
  }).select("id").maybeSingle();
  return (data as { id: number } | null)?.id ?? null;
}

/**
 * Aggiorna i secondi di una visita.
 *
 * I secondi arrivano dal browser ed è l'unico posto da cui possono arrivare —
 * il server non sa se la scheda è davanti a qualcuno. Per questo si applica
 * un tetto: il battito è ogni 15 secondi, quindi un incremento più grande di
 * 60 è un client che mente o un orologio che è andato a dormire, e in
 * entrambi i casi non è lettura.
 */
export const BATTITO_MAX = 60;

export async function aggiornaVisita(id: number, secondi: number, azione: string | null): Promise<void> {
  const chi = await chiGuarda();
  if (!chi.email) return;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("kb_visite")
    .select("id, secondi, azioni, email").eq("brand", brand).eq("id", id).maybeSingle();
  const v = data as { id: number; secondi: number; azioni: string[]; email: string } | null;
  // La visita è di chi l'ha aperta: un id altrui non aggiorna niente.
  if (!v || v.email.toLowerCase() !== chi.email.toLowerCase()) return;

  const passo = Math.max(0, Math.min(BATTITO_MAX, Math.round(secondi)));
  const azioni = azione && !v.azioni.includes(azione) ? [...v.azioni, azione] : v.azioni;
  await supabase.from("kb_visite")
    .update({ secondi: v.secondi + passo, ultimo_il: new Date().toISOString(), azioni })
    .eq("id", id).eq("brand", brand);
}

export type Visita = {
  id: number; email: string; entrato_il: string; secondi: number;
  azioni: string[]; pagina_id: number | null; titolo?: string | null;
};

/** Chi è entrato in questo spazio, ultimo per primo. Solo per chi possiede l'account. */
export async function registroVisite(spazio_id: number, limite = 200): Promise<Visita[] | null> {
  const chi = await chiGuarda();
  if (chi.ruolo !== "owner" && chi.ruolo !== "superadmin") return null;
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("kb_visite")
    .select("id, email, entrato_il, secondi, azioni, pagina_id")
    .eq("brand", brand).eq("spazio_id", spazio_id)
    .order("entrato_il", { ascending: false }).limit(limite);
  const visite = ((data as Visita[]) ?? []);

  const ids = [...new Set(visite.map((v) => v.pagina_id).filter((x): x is number => !!x))];
  const { data: pg } = ids.length
    ? await supabase.from("kb_pagine").select("id, titolo").eq("brand", brand).in("id", ids)
    : { data: [] as { id: number; titolo: string }[] };
  const titoli = new Map(((pg as { id: number; titolo: string }[]) ?? []).map((p) => [p.id, p.titolo]));
  return visite.map((v) => ({ ...v, titolo: v.pagina_id ? titoli.get(v.pagina_id) ?? null : null }));
}

// ── I template ────────────────────────────────────────────────────────────

export type Template = {
  id: number; nome: string; tipo: string; corpo: string;
  quando: string | null; modello: string | null; allega: string | null;
  atteso: string | null; ordine: number; usato: number; pagina_id: number | null;
};

/** I template di una pagina, più quelli dello spazio che valgono ovunque. */
export async function templateDi(spazio_id: number, pagina_id: number | null): Promise<Template[]> {
  const brand = await brandAttivo();
  let q = getServerSupabase().from("kb_template")
    .select("id, nome, tipo, corpo, quando, modello, allega, atteso, ordine, usato, pagina_id")
    .eq("brand", brand).eq("spazio_id", spazio_id);
  // Quelli senza pagina valgono per tutto lo spazio: sono i messaggi che si
  // mandano sempre, non quelli di una procedura sola.
  q = pagina_id ? q.or(`pagina_id.eq.${pagina_id},pagina_id.is.null`) : q.is("pagina_id", null);
  const { data } = await q.order("ordine");
  return ((data as Template[]) ?? []);
}
