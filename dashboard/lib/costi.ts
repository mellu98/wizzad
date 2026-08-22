import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { allarmeMargine, verdetto, abbina, type Allarme, type RigaFattura, type RigaNostra } from "@/lib/costi-conti";

/**
 * Quanto costa fare una cosa.
 *
 * È la quarta domanda dei soldi, e sta accanto alle altre tre senza
 * sovrapporsi: **Crescita** è quanto entra, **Pagamenti** è come entra,
 * **Utilizzo** è quanto esce per ogni cliente. Qui la domanda è per
 * **prodotto**: quanto costa una clip da 8 secondi, quanto una VSL intera,
 * quanto ci mangiano i fallimenti. Senza questo numero ogni prezzo di listino
 * è un'ipotesi con un simbolo dell'euro davanti.
 *
 * Questo file attraversa il confine fra tenant DI PROPOSITO — è la plancia del
 * superadmin, come `lib/utilizzo.ts` e `lib/superadmin.ts` — ed è dichiarato
 * fra le esenzioni di `scripts/audit-tenant.py`. Un'esenzione scritta vale più
 * di un audit che tace per caso.
 *
 * Niente qui calcola un costo: i costi stanno nelle view (`v_costo_generazione`
 * e le sue aggregate), come il resto del P&L. Qui si legge e si mette in fila.
 */

export type RigaOutput = {
  tipo_output: string; model: string;
  generazioni: number; riuscite: number; fallite: number;
  costo_medio: number | null; costo_mediano: number | null;
  costo_min: number | null; costo_max: number | null;
  costo_totale: number | null; costo_bruciato: number | null;
  righe_reali: number; righe_stimate: number;
  latenza_media_s: number | null; durata_media_s: number | null;
  dal: string | null; al: string | null;
};

export type RigaProgetto = {
  project_id: number; brand: string; formato: string;
  generazioni: number; clip: number; immagini: number; fallite: number;
  secondi_video: number | null; costo_eur: number | null; costo_bruciato: number | null;
  iniziato: string | null;
};

export type RigaBrandMese = {
  brand: string; nome: string | null; piano: string | null; mese: string;
  generazioni: number; costo_eur: number | null; costo_bruciato: number | null;
  righe_stimate: number; ricavo_mese: number | null; quota_ricavo: number | null;
};

export type RigaPiano = {
  piano: string; nome_piano: string | null; account: number;
  ricavo_medio: number | null; costo_medio: number | null;
  margine_medio: number | null; margine_pct: number | null;
  costo_totale: number | null; bruciato_totale: number | null;
};

export type VoceListino = {
  id: number; fornitore: string; unita: string; prezzo_eur: number;
  valuta_origine: string | null; prezzo_origine: number | null; cambio: number | null;
  valid_from: string; valid_to: string | null; fonte: string | null; nota: string | null;
};

export type Riconciliazione = {
  id: number; fornitore: string; periodo_da: string; periodo_a: string;
  totale_fornitore_eur: number | null; totale_interno_eur: number | null;
  righe_fornitore: number; righe_agganciate: number;
  scarto_pct: number | null; stato: string; nota: string | null; creato_il: string;
};

export type RigaCoda = {
  brand: string; in_volo: number; immagini: number; clip: number;
  attesa_max_s: number | null; appesi: number; progetti: number;
};

export type RigaRitmo = {
  kind: string; campioni: number; mediana_s: number | null;
  p90_s: number | null; max_s: number | null;
};

export type Quadro = {
  output: RigaOutput[];
  progetti: RigaProgetto[];
  brand: RigaBrandMese[];
  piani: RigaPiano[];
  listino: VoceListino[];
  riconciliazioni: Riconciliazione[];
  allarmi: (Allarme & { nome: string | null; costo: number; ricavo: number | null; mese: string })[];
  /** cosa sta girando adesso, per brand */
  coda: RigaCoda[];
  /** quanto ci mette una generazione, misurato */
  ritmo: RigaRitmo[];
  /** quanto del totale è ancora prenotazione invece che costo verificato */
  solidita: { totale: number; reale: number; stimato: number; quotaReale: number | null };
  bruciato: { euro: number; generazioni: number; senzaAddebito: number };
  errore?: string;
};

const n = (v: unknown) => (v == null ? null : Number(v));

/** Il mese corrente su Europe/Rome, come tutte le aggregazioni del sistema. */
export function meseCorrente(): string {
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit" })
    .format(new Date());
  return `${ym}-01`;
}

/**
 * Il quadro completo. Una lettura sola per la pagina.
 *
 * `sogliaAllarme` è la quota del canone oltre la quale un cliente va guardato.
 * Non è una costante nel codice perché dipende da quanto margine vuoi tenere,
 * ed è una decisione da CEO, non da programmatore.
 */
export async function leggiCosti(sogliaAllarme = 0.5): Promise<Quadro> {
  const vuoto: Quadro = {
    output: [], progetti: [], brand: [], piani: [], listino: [], riconciliazioni: [],
    coda: [], ritmo: [],
    allarmi: [], solidita: { totale: 0, reale: 0, stimato: 0, quotaReale: null },
    bruciato: { euro: 0, generazioni: 0, senzaAddebito: 0 },
  };

  let supabase: ReturnType<typeof getServerSupabase>;
  try { supabase = getServerSupabase(); }
  catch (e) { return { ...vuoto, errore: e instanceof Error ? e.message : String(e) }; }

  const [out, prj, brd, pia, lst, ric, sol, bru, cod, rit] = await Promise.all([
    supabase.from("v_costo_output").select("*"),
    supabase.from("v_costo_progetto").select("*").order("costo_eur", { ascending: false }).limit(60),
    supabase.from("v_costo_brand_mese").select("*").order("costo_eur", { ascending: false }).limit(120),
    supabase.from("v_margine_piano").select("*"),
    supabase.from("listino_fornitori").select("*").order("fornitore").order("valid_from", { ascending: false }),
    supabase.from("riconciliazioni").select("*").order("periodo_a", { ascending: false }).limit(20),
    supabase.from("v_costo_generazione").select("costo_eur, fonte_costo"),
    supabase.from("v_costo_generazione").select("costo_eur, a_vuoto").eq("a_vuoto", true),
    supabase.from("v_coda_stato").select("*"),
    supabase.from("v_ritmo_generazione").select("*"),
  ]);

  if (out.error) return { ...vuoto, errore: out.error.message };

  const output = ((out.data as Record<string, unknown>[]) ?? []).map((r) => ({
    tipo_output: String(r.tipo_output), model: String(r.model),
    generazioni: Number(r.generazioni), riuscite: Number(r.riuscite), fallite: Number(r.fallite),
    costo_medio: n(r.costo_medio), costo_mediano: n(r.costo_mediano),
    costo_min: n(r.costo_min), costo_max: n(r.costo_max),
    costo_totale: n(r.costo_totale), costo_bruciato: n(r.costo_bruciato),
    righe_reali: Number(r.righe_reali), righe_stimate: Number(r.righe_stimate),
    latenza_media_s: n(r.latenza_media_s), durata_media_s: n(r.durata_media_s),
    dal: (r.dal as string) ?? null, al: (r.al as string) ?? null,
  })).sort((a, b) => (b.costo_totale ?? 0) - (a.costo_totale ?? 0));

  const brand = ((brd.data as Record<string, unknown>[]) ?? []).map((r) => ({
    brand: String(r.brand), nome: (r.nome as string) ?? null, piano: (r.piano as string) ?? null,
    mese: String(r.mese), generazioni: Number(r.generazioni),
    costo_eur: n(r.costo_eur), costo_bruciato: n(r.costo_bruciato),
    righe_stimate: Number(r.righe_stimate),
    ricavo_mese: n(r.ricavo_mese), quota_ricavo: n(r.quota_ricavo),
  }));

  // Gli allarmi guardano il mese CORRENTE: un cliente che ha eroso il margine
  // a marzo non è un problema aperto, e tenerlo in cima nasconde chi lo sta
  // erodendo adesso.
  const mese = meseCorrente();
  const allarmi = brand
    .filter((b) => b.mese === mese)
    .map((b) => ({
      ...allarmeMargine(b.brand, b.costo_eur ?? 0, b.ricavo_mese, sogliaAllarme),
      nome: b.nome, costo: b.costo_eur ?? 0, ricavo: b.ricavo_mese, mese: b.mese,
    }))
    .filter((a) => a.livello !== "ok")
    .sort((a, b) => (b.quota ?? Infinity) - (a.quota ?? Infinity));

  // La solidità si somma qui e non in una view perché è una lettura sola su
  // tutti i tenant: una view in più per un conto che si fa in due righe
  // sarebbe una view da mantenere in cambio di niente.
  let reale = 0, stimato = 0;
  for (const r of ((sol.data as { costo_eur: number | null; fonte_costo: string }[]) ?? [])) {
    const c = Number(r.costo_eur ?? 0);
    if (r.fonte_costo === "listino" || r.fonte_costo === "fornitore") reale += c;
    else if (r.fonte_costo === "stima") stimato += c;
  }
  const totale = reale + stimato;

  const bruciateRighe = (bru.data as { costo_eur: number | null }[]) ?? [];
  const bruciatoEuro = bruciateRighe.reduce((s, r) => s + Number(r.costo_eur ?? 0), 0);

  return {
    coda: ((cod.data as Record<string, unknown>[]) ?? []).map((r) => ({
      brand: String(r.brand), in_volo: Number(r.in_volo), immagini: Number(r.immagini),
      clip: Number(r.clip), attesa_max_s: n(r.attesa_max_s), appesi: Number(r.appesi),
      progetti: Number(r.progetti),
    })),
    ritmo: ((rit.data as Record<string, unknown>[]) ?? []).map((r) => ({
      kind: String(r.kind), campioni: Number(r.campioni), mediana_s: n(r.mediana_s),
      p90_s: n(r.p90_s), max_s: n(r.max_s),
    })),
    output,
    progetti: ((prj.data as Record<string, unknown>[]) ?? []).map((r) => ({
      project_id: Number(r.project_id), brand: String(r.brand), formato: String(r.formato),
      generazioni: Number(r.generazioni), clip: Number(r.clip), immagini: Number(r.immagini),
      fallite: Number(r.fallite), secondi_video: n(r.secondi_video),
      costo_eur: n(r.costo_eur), costo_bruciato: n(r.costo_bruciato),
      iniziato: (r.iniziato as string) ?? null,
    })),
    brand,
    piani: ((pia.data as Record<string, unknown>[]) ?? []).map((r) => ({
      piano: String(r.piano), nome_piano: (r.nome_piano as string) ?? null,
      account: Number(r.account), ricavo_medio: n(r.ricavo_medio), costo_medio: n(r.costo_medio),
      margine_medio: n(r.margine_medio), margine_pct: n(r.margine_pct),
      costo_totale: n(r.costo_totale), bruciato_totale: n(r.bruciato_totale),
    })),
    listino: ((lst.data as Record<string, unknown>[]) ?? []).map((r) => ({
      id: Number(r.id), fornitore: String(r.fornitore), unita: String(r.unita),
      prezzo_eur: Number(r.prezzo_eur), valuta_origine: (r.valuta_origine as string) ?? null,
      prezzo_origine: n(r.prezzo_origine), cambio: n(r.cambio),
      valid_from: String(r.valid_from), valid_to: (r.valid_to as string) ?? null,
      fonte: (r.fonte as string) ?? null, nota: (r.nota as string) ?? null,
    })),
    riconciliazioni: ((ric.data as Record<string, unknown>[]) ?? []).map((r) => ({
      id: Number(r.id), fornitore: String(r.fornitore),
      periodo_da: String(r.periodo_da), periodo_a: String(r.periodo_a),
      totale_fornitore_eur: n(r.totale_fornitore_eur), totale_interno_eur: n(r.totale_interno_eur),
      righe_fornitore: Number(r.righe_fornitore), righe_agganciate: Number(r.righe_agganciate),
      scarto_pct: n(r.scarto_pct), stato: String(r.stato), nota: (r.nota as string) ?? null,
      creato_il: String(r.creato_il),
    })),
    allarmi,
    solidita: {
      totale: Math.round(totale * 1e4) / 1e4,
      reale: Math.round(reale * 1e4) / 1e4,
      stimato: Math.round(stimato * 1e4) / 1e4,
      quotaReale: totale > 0 ? Math.round((reale / totale) * 1e4) / 1e4 : null,
    },
    bruciato: {
      euro: Math.round(bruciatoEuro * 1e4) / 1e4,
      generazioni: bruciateRighe.length,
      // I fallimenti che non hanno nemmeno addebitato: tempo perso, non soldi.
      // Tenerli insieme ai soldi bruciati gonfierebbe il danno.
      senzaAddebito: bruciateRighe.filter((r) => !Number(r.costo_eur ?? 0)).length,
    },
  };
}

/**
 * La riconciliazione con la fattura di un fornitore.
 *
 * Il totale che chiude non basta, ed è la ragione per cui questa funzione
 * aggancia riga per riga: due errori di segno opposto chiudono benissimo, e la
 * differenza fra «il conto torna» e «ogni generazione torna» è tutta lì. Le
 * righe della fattura che non si agganciano a nessuna nostra generazione sono
 * spesa che esiste e che il sistema non sa di aver fatto — si conservano.
 */
export async function riconcilia(args: {
  fornitore: string;
  da: string; a: string;
  righe: RigaFattura[];
  /** cambio verso l'euro se la fattura è in un'altra valuta */
  valuta?: string | null;
  cambio?: number | null;
  soglia?: number;
  attore?: string | null;
}): Promise<{ ok: boolean; id?: number; scarto?: number | null; stato?: string; orfane?: number; error?: string }> {
  const supabase = getServerSupabase();
  const cambio = args.cambio && args.cambio > 0 ? args.cambio : 1;

  const { data, error } = await supabase
    .from("v_costo_generazione")
    .select("external_id, spend_id, job_id, costo_eur")
    .eq("provider", args.fornitore)
    .gt("costo_eur", 0)
    .gte("day", args.da).lte("day", args.a);
  if (error) return { ok: false, error: error.message };

  // Solo le generazioni che ci risultano PAGATE entrano nel confronto. Una
  // prenotazione rilasciata è costata zero e sulla fattura non c'è: tenerla
  // dentro riempirebbe l'elenco delle «non fatturate» di centinaia di righe
  // che non sono un problema, e il problema vero — la generazione che
  // pensiamo di aver pagato e che la fattura non conosce — sparirebbe dentro.
  const nostre = ((data as RigaNostra[]) ?? []).map((r) => ({ ...r, costo_eur: Number(r.costo_eur ?? 0) }));
  const esito = abbina(args.righe, nostre);

  const totaleInterno = nostre.reduce((s, r) => s + Number(r.costo_eur ?? 0), 0);
  const totaleFornitore = args.righe.reduce((s, r) => s + Number(r.importo ?? 0), 0);
  const totaleFornitoreEur = totaleFornitore / cambio;
  const v = verdetto(totaleInterno, totaleFornitoreEur, args.soglia ?? 0.03);

  const { data: testa, error: e2 } = await supabase.from("riconciliazioni").insert({
    fornitore: args.fornitore, periodo_da: args.da, periodo_a: args.a,
    valuta: args.valuta ?? null,
    totale_fornitore: totaleFornitore,
    totale_fornitore_eur: Math.round(totaleFornitoreEur * 1e4) / 1e4,
    totale_interno_eur: Math.round(totaleInterno * 1e4) / 1e4,
    righe_fornitore: args.righe.length,
    righe_agganciate: esito.agganciate.length,
    scarto_pct: v.scarto, stato: v.stato, attore: args.attore ?? null,
    nota: esito.orfane.length > 0
      ? `${esito.orfane.length} righe della fattura non corrispondono a nessuna generazione registrata.`
      : null,
  }).select("id").single();
  if (e2) return { ok: false, error: e2.message };

  const id = (testa as { id: number }).id;
  const righe = [
    ...esito.agganciate.map((r) => ({
      riconciliazione_id: id, external_id: r.external_id, importo: r.fattura,
      importo_eur: Math.round((r.fattura / cambio) * 1e5) / 1e5,
      job_id: r.job_id, spend_id: r.spend_id, esito: "agganciata",
      nota: r.nostro != null ? `nostro: ${r.nostro} €` : null,
    })),
    ...esito.orfane.map((r) => ({
      riconciliazione_id: id, external_id: r.external_id,
      descrizione: r.descrizione ?? null, importo: r.importo,
      importo_eur: Math.round((r.importo / cambio) * 1e5) / 1e5,
      esito: "orfana",
      nota: "la fattura la conosce, il sistema no",
    })),
  ];
  if (righe.length > 0) await supabase.from("riconciliazione_righe").insert(righe);

  return { ok: true, id, scarto: v.scarto, stato: v.stato, orfane: esito.orfane.length };
}
