import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { daFare, posizione, chiaveQuota, type Azione } from "@/lib/erogazione-conti";

/**
 * Il rubinetto, lato server: apre la quota della settimana e chiude quella
 * scaduta.
 *
 * Due scritture, e l'ordine conta: **prima si fa scadere, poi si eroga**.
 * Invertirle regalerebbe una settimana di sovrapposizione a ogni cliente —
 * per qualche secondo i due secchi coesisterebbero, e il consumo di quel
 * momento pescherebbe dal vecchio invece di consumarlo.
 *
 * La scadenza è una **riga negativa**, non un filtro sulla somma. Filtrare via
 * i positivi scaduti lascerebbe scoperti i negativi del consumo già fatto, e
 * il cliente si troverebbe un saldo sotto zero senza aver speso niente in più.
 * È la stessa regola dello storno: si aggiunge una riga, non si cancella.
 */

export type Esito = {
  brand: string;
  scaduto: number;
  erogato: number;
  chiave: string | null;
  motivo: string | null;
};

type Riga = {
  brand: string; status: string; plan: string | null;
  ciclo_iniziato_il: string | null;
};

/** Il giorno di oggi su Europe/Rome, come tutte le aggregazioni del sistema. */
export function oggiRoma(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date());
}

/**
 * Fa scadere il residuo della settimana precedente.
 *
 * Il residuo è **tutto** il secchio erogato: le quote non sono cumulabili,
 * quindi al massimo una è viva alla volta e quello che resta lì è per
 * definizione la quota vecchia non consumata.
 */
async function faiScadere(brand: string, chiave: string): Promise<number> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("v_credit_bucket")
    .select("erogato_residuo").eq("brand", brand).maybeSingle();
  const residuo = Number((data as { erogato_residuo: number } | null)?.erogato_residuo ?? 0);
  if (!(residuo > 0)) return 0;

  const { error } = await supabase.from("credit_ledger").insert({
    brand, tipo: "scaduto", importo_eur: -residuo, ciclo: chiave,
    nota: "fine settimana: i crediti erogati non si accumulano",
  });
  // L'indice unico su (brand, ciclo) per le scadenze è la garanzia: due giri
  // del cron nello stesso minuto non stornano due volte.
  if (error) return /duplicate key|unique/i.test(error.message) ? 0 : 0;
  return residuo;
}

/** Le chiavi già erogate a questo account, per non ripagare la stessa settimana. */
async function giaErogate(brand: string): Promise<string[]> {
  const { data } = await getServerSupabase().from("credit_ledger")
    .select("ciclo").eq("brand", brand).eq("tipo", "erogazione").not("ciclo", "is", null)
    .order("id", { ascending: false }).limit(60);
  return ((data as { ciclo: string }[]) ?? []).map((r) => r.ciclo);
}

/**
 * Apre il rubinetto per un account, se è ora.
 *
 * `oggi` arriva come parametro anche qui: è quello che rende la funzione
 * provabile con una data finta, e serve davvero — «ha funzionato lunedì» non
 * si verifica aspettando lunedì.
 */
export async function erogaPer(brand: string, oggi = oggiRoma()): Promise<Esito> {
  const supabase = getServerSupabase();
  const vuoto: Esito = { brand, scaduto: 0, erogato: 0, chiave: null, motivo: null };

  const { data: acc } = await supabase.from("accounts")
    .select("brand, status, plan, ciclo_iniziato_il").eq("brand", brand).maybeSingle();
  const a = acc as Riga | null;
  if (!a) return { ...vuoto, motivo: "account inesistente" };

  const { data: pd } = a.plan
    ? await supabase.from("billing_plans")
      .select("crediti_settimane, ciclo_giorni, attivo").eq("slug", a.plan).maybeSingle()
    : { data: null };
  const piano = pd as { crediti_settimane: number[]; ciclo_giorni: number; attivo: boolean } | null;
  const settimane = (piano?.crediti_settimane ?? []).map(Number);

  const azione: Azione = daFare({
    inizio: a.ciclo_iniziato_il,
    oggi,
    settimane,
    cicloGiorni: piano?.ciclo_giorni ?? 28,
    gia: await giaErogate(brand),
    attivo: a.status === "active" && piano?.attivo !== false,
  });

  if (azione.tipo === "niente") return { ...vuoto, motivo: azione.motivo };

  // 1) Prima si chiude quello di prima. La chiave della scadenza è quella
  //    della quota NUOVA: identifica il momento in cui si è chiuso, e
  //    l'indice unico impedisce di stornare due volte lo stesso passaggio.
  const scaduto = await faiScadere(brand, azione.chiave);

  // 2) Poi si apre la nuova.
  const { error } = await supabase.from("credit_ledger").insert({
    brand, tipo: "erogazione", importo_eur: azione.importo,
    ciclo: azione.chiave, scade_il: `${azione.scadeIl}T00:00:00Z`,
    nota: `settimana ${azione.settimana} del ciclo`,
  });
  if (error) {
    if (/duplicate key|unique/i.test(error.message)) {
      return { ...vuoto, scaduto, motivo: "erogata da un altro giro nello stesso momento" };
    }
    return { ...vuoto, scaduto, motivo: error.message };
  }

  return { brand, scaduto, erogato: azione.importo, chiave: azione.chiave, motivo: null };
}

/**
 * Il giro completo: tutti gli account attivi.
 *
 * Non si ferma al primo errore. Un account con un piano mal configurato non
 * deve bloccare il rubinetto di tutti gli altri: il suo motivo finisce
 * nell'esito e il giro continua.
 */
export async function eroga(oggi = oggiRoma()): Promise<{ esiti: Esito[]; erogato: number; scaduto: number }> {
  const { data } = await getServerSupabase().from("accounts")
    .select("brand").eq("status", "active").not("plan", "is", null);
  const brands = ((data as { brand: string }[]) ?? []).map((r) => r.brand);

  const esiti: Esito[] = [];
  for (const b of brands) {
    try { esiti.push(await erogaPer(b, oggi)); }
    catch (e) { esiti.push({ brand: b, scaduto: 0, erogato: 0, chiave: null, motivo: e instanceof Error ? e.message : String(e) }); }
  }
  return {
    esiti,
    erogato: esiti.reduce((s, e) => s + e.erogato, 0),
    scaduto: esiti.reduce((s, e) => s + e.scaduto, 0),
  };
}

/**
 * Lo stato del rubinetto per un account: cosa ha, cosa scade, quando arriva
 * la prossima quota. Serve alla pagina, non al cron.
 */
export async function statoRubinetto(brand: string, oggi = oggiRoma()) {
  const supabase = getServerSupabase();
  const [accRes, bucketRes] = await Promise.all([
    supabase.from("accounts").select("plan, ciclo_iniziato_il, status").eq("brand", brand).maybeSingle(),
    supabase.from("v_credit_bucket").select("*").eq("brand", brand).maybeSingle(),
  ]);
  const a = accRes.data as { plan: string | null; ciclo_iniziato_il: string | null; status: string } | null;
  const b = bucketRes.data as Record<string, unknown> | null;

  const { data: pd } = a?.plan
    ? await supabase.from("billing_plans").select("crediti_settimane, ciclo_giorni").eq("slug", a.plan).maybeSingle()
    : { data: null };
  const piano = pd as { crediti_settimane: number[]; ciclo_giorni: number } | null;
  const settimane = (piano?.crediti_settimane ?? []).map(Number);

  const p = a?.ciclo_iniziato_il
    ? posizione(a.ciclo_iniziato_il, oggi, piano?.ciclo_giorni ?? 28, settimane.length || 4)
    : null;

  return {
    settimane,
    attivo: settimane.length > 0,
    posizione: p,
    chiave: p ? chiaveQuota(p) : null,
    erogatoResiduo: Number(b?.erogato_residuo ?? 0),
    compratoResiduo: Number(b?.comprato_residuo ?? 0),
    saldo: Number(b?.saldo ?? 0),
    scadutoTotale: Math.abs(Number(b?.scaduto ?? 0)),
  };
}
