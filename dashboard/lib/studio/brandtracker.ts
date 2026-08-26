import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { callTool } from "@/lib/agents";
import { chiaveClaude, leggiRiferimento, type Struttura } from "./statiche";

// Il Brandtracker — i brand che studi, le loro ads, cosa se ne impara.
//
// Il modello mentale, e il motivo per cui non è una cartella di screenshot:
//
//   1. **la durata è il segnale.** Nessuno tiene in aria per sei settimane
//      un'inserzione che non paga. Ma la durata si misura solo guardando più
//      volte, quindi un avvistamento è una RIGA e non l'aggiornamento di un
//      contatore: senza la storia, «da quanto gira» non è più rispondibile;
//   2. **l'insight è una lettura datata.** Un'ad ritoccata rileggiuta non deve
//      cancellare cosa diceva prima — quel confronto è metà del valore;
//   3. **la struttura letta qui è la stessa che usano le statiche.** Un'ad
//      studiata è già pronta a diventare un lotto, senza ripagare la lettura
//      cara (l'unica chiamata che guarda l'immagine).
//
// Nessuno scraping: le librerie ads non hanno un accesso pubblico lecito per
// le inserzioni commerciali. Le ads si incollano o si importano, e ogni riga
// dichiara la sua `fonte`. È la stessa posizione già presa per gli account
// seguiti nel Clipping — dichiararla è meglio che lasciar credere a una
// raccolta che non c'è.

export type Insight = {
  angolo?: string;
  leva?: string;
  promessa?: string;
  pubblico?: string;
  meccanismo?: string;
};

const MODELLO_INSIGHT = "claude-sonnet-5";

/**
 * L'ad, letta due volte con costi diversi.
 *
 * La prima chiamata GUARDA l'immagine ed è quella cara: restituisce la
 * struttura, nella stessa forma che le statiche sanno già riusare. La seconda
 * non vede niente — riceve la struttura come testo e ne ricava l'angolo, la
 * leva, la promessa. Costa millesimi, e separarle vuol dire poter rileggere
 * l'interpretazione senza ripagare lo sguardo.
 */
export async function studiaAd(opts: {
  brand: string; adId: number; url: string; marca: string;
}): Promise<{ ok: true; struttura: Struttura; insight: Insight } | { ok: false; error: string }> {
  const supabase = getServerSupabase();
  const k = await chiaveClaude();
  if (!k.ok) return { ok: false, error: k.error };

  const letto = await leggiRiferimento(opts.url, k.apiKey);
  if (!letto.ok) {
    // Il fallimento lascia una riga: un'ad che «non si legge» deve dire
    // perché, o resta indistinguibile da un'ad che nessuno ha mai aperto.
    await supabase.from("ref_letture").insert({
      brand: opts.brand, ref_ad_id: opts.adId, modello: MODELLO_INSIGHT, errore: letto.error.slice(0, 500),
    });
    return { ok: false, error: letto.error };
  }

  const r = await callTool({
    apiKey: k.apiKey, model: MODELLO_INSIGHT, maxTokens: 900,
    fonte: "brandtracker-insight", ref: opts.adId, brand: opts.brand,
    system: [
      "Ricavi la STRATEGIA da un'ad che gira già, per capire su cosa punta il brand.",
      "Non giudicare il prodotto e non riscrivere l'ad: dici solo su quale leva fa forza.",
      "L'angolo è di due o tre parole, in italiano, e deve poter essere confrontato con quello di altre ads dello stesso brand.",
      "Se un campo non si ricava da quello che hai, ometti il campo invece di inventarlo.",
    ].join(" "),
    userMsg: `Brand osservato: ${opts.marca}.\nStruttura letta dall'immagine:\n${JSON.stringify(letto.struttura).slice(0, 6000)}`,
    tool: {
      name: "insight",
      description: "Su cosa punta questa ad.",
      input_schema: {
        type: "object",
        properties: {
          angolo: { type: "string", description: "due o tre parole: la leva principale (es. «prezzo», «paura del dolore», «prova sociale»)" },
          leva: { type: "string", description: "una riga: perché quella leva dovrebbe funzionare su questo pubblico" },
          promessa: { type: "string", description: "la promessa esplicita, letterale se c'è" },
          pubblico: { type: "string", description: "a chi parla, dedotto da linguaggio e riferimenti" },
          meccanismo: { type: "string", description: "il perché-funziona che dichiarano (ingrediente, tecnologia, metodo), se c'è" },
        },
        required: ["angolo"],
      },
    },
  });

  const insight = (r.ok ? (r.input ?? {}) : {}) as Insight;
  const { error } = await supabase.from("ref_letture").insert({
    brand: opts.brand, ref_ad_id: opts.adId, struttura: letto.struttura,
    angolo: insight.angolo ?? null, leva: insight.leva ?? null,
    promessa: insight.promessa ?? null, pubblico: insight.pubblico ?? null,
    meccanismo: insight.meccanismo ?? null, modello: MODELLO_INSIGHT,
    errore: r.ok ? null : (r.error ?? "interpretazione fallita").slice(0, 500),
  });
  if (error) throw error;
  return { ok: true, struttura: letto.struttura, insight };
}

/**
 * La fotografia di oggi.
 *
 * Aggiunge una riga e sposta `ultima_vista` — le due cose insieme, perché la
 * data sull'ad è una comodità di lettura e gli avvistamenti sono la verità.
 * Rifotografare due volte nello stesso giorno non aggiunge storia: lo dice
 * l'indice unico, e qui si dichiara invece di far finta di aver registrato.
 */
export async function fotografa(opts: {
  brand: string; adId: number; attiva: boolean; fonte?: string; nota?: string;
}): Promise<{ nuova: boolean }> {
  const supabase = getServerSupabase();
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const { error } = await supabase.from("ref_avvistamenti").insert({
    brand: opts.brand, ref_ad_id: opts.adId, il: oggi,
    attiva: opts.attiva, fonte: opts.fonte ?? "manuale", nota: opts.nota ?? null,
  });
  // 23505 = già fotografata oggi. Non è un errore: è la stessa fotografia.
  const nuova = !error;
  if (error && error.code !== "23505") throw error;

  // `prima_vista` non si tocca mai: è l'unica data che non può crescere, e
  // spostarla accorcerebbe una durata già guadagnata.
  await supabase.from("ref_ads")
    .update({ ultima_vista: oggi, attiva: opts.attiva })
    .eq("id", opts.adId).eq("brand", opts.brand);
  return { nuova };
}

/**
 * La struttura già pagata per un'immagine, se esiste.
 *
 * È il ponte col lotto di statiche: un'ad studiata nel tracker non va riletta
 * quando diventa il riferimento di un blocco. La lettura cara si paga una
 * volta per immagine, non una volta per funzione.
 */
export async function strutturaGiaLetta(brand: string, url: string): Promise<Struttura | null> {
  const supabase = getServerSupabase();
  const { data } = await supabase
    .from("ref_letture")
    .select("struttura, ref_ads!inner(url, brand)")
    .eq("brand", brand).eq("ref_ads.url", url)
    .not("struttura", "is", null)
    .order("letta_il", { ascending: false }).limit(1).maybeSingle();
  const dalTracker = ((data as { struttura: Struttura } | null)?.struttura) ?? null;
  if (dalTracker) return dalTracker;

  // Seconda memoria: l'immagine in libreria. Un riferimento che non viene dal
  // Brandtracker — caricato, incollato, generato — la sua lettura la tiene
  // sull'asset, che è già il posto dove quell'immagine vive. Senza, la
  // chiamata cara si ripagherebbe a ogni lotto sulla stessa immagine.
  // Il filtro sul campo jsonb si fa QUI e non nella query: la sintassi
  // PostgREST per «meta->struttura non è null» è facile da scrivere in un modo
  // che il server accetta e ignora, e un filtro ignorato non fallisce — fa
  // finta. Cinque righe lette e controllate in memoria costano niente.
  const { data: a } = await supabase.from("studio_assets")
    .select("meta").eq("brand", brand).eq("url", url)
    .order("id", { ascending: false }).limit(5);
  for (const r of ((a as { meta: { struttura?: Struttura } | null }[]) ?? [])) {
    if (r.meta?.struttura) return r.meta.struttura;
  }
  return null;
}

/** La lettura di un'immagine di libreria si ricorda dove l'immagine vive. */
export async function ricordaStruttura(brand: string, url: string, struttura: Struttura): Promise<void> {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("studio_assets")
    .select("id, meta").eq("brand", brand).eq("url", url)
    .order("id", { ascending: false }).limit(1).maybeSingle();
  const a = data as { id: number; meta: Record<string, unknown> | null } | null;
  if (!a) return; // un URL esterno senza asset: niente dove ricordarlo, e va bene
  await supabase.from("studio_assets")
    .update({ meta: { ...(a.meta ?? {}), struttura } })
    .eq("id", a.id).eq("brand", brand);
}
