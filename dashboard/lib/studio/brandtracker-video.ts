import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { callTool } from "@/lib/agents";
import { chiaveClaude } from "./statiche";
import { trascrivi } from "./elevenlabs";
import { eNostroStorage } from "./elevenlabs-audio";
import { senzaTracciaAudio } from "./classifica-clip";
import { LIVELLI } from "./consapevolezza";
import { RELAZIONI } from "./reftracker-conti";
import {
  normalizzaLetturaVideo, eItaliano, dossier, testoDossier, REGOLE_TRASFERIMENTO,
  type Dossier, type LetturaVideo, type RigaStudio,
} from "./studio-concorrenti";

// Le ads VIDEO dei concorrenti: trascritte, lette, contate insieme.
//
// Il Brandtracker leggeva solo immagini (la struttura di una statica). Un'ad
// video non si capisce guardando un fotogramma: si capisce da cosa DICE, in
// che ordine, e su quale obiezione chiude. Quindi due passi con due costi:
//
//   1. la trascrizione (Scribe, l'abbonamento flat di ElevenLabs): si fa una
//      volta e resta sull'ad — è una proprietà del file;
//   2. la lettura (Claude, testo, un paio di centesimi): gancio, angolo,
//      consapevolezza, beat, prove, obiezioni, e cosa ce ne possiamo portare
//      via secondo la relazione. Si può rifare senza ritrascrivere.
//
// Nessuno scraping: i video li carica chi li ha guardati, o arrivano da un
// link che Scribe sa aprire. E il video di un altro resta materiale di
// studio: non entra nella libreria del girato, quindi non può finire in
// un'ad nostra per sbaglio.

const MODELLO_LETTURA = "claude-sonnet-5";

type AdVideo = {
  id: number; url: string | null; tipo: string; titolo: string | null; corpo: string | null;
  trascrizione: string | null; trascrizione_it: string | null; lingua_audio: string | null;
  ref_brands: { nome: string; relazione: string; mercato: string | null; categoria: string | null } | { nome: string; relazione: string; mercato: string | null; categoria: string | null }[] | null;
};

async function leggiAd(brand: string, adId: number): Promise<AdVideo | null> {
  const { data, error } = await getServerSupabase().from("ref_ads")
    .select("id, url, tipo, titolo, corpo, trascrizione, trascrizione_it, lingua_audio, ref_brands!inner(nome, relazione, mercato, categoria)")
    .eq("id", adId).eq("brand", brand).maybeSingle();
  if (error) throw new Error(`Lettura dell'ad non riuscita: ${error.message}`);
  return data as AdVideo | null;
}

const unoSolo = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

/**
 * La trascrizione dell'ad, salvata sull'ad.
 *
 * Il file sta nel nostro storage (caricato dalla pagina) e Scribe lo legge da
 * lì; un link esterno — TikTok, YouTube, una pagina — va come `source_url`.
 * Un'ad senza parlato (solo musica e scritte) non è un errore: si dichiara, e
 * la lettura userà il testo dell'inserzione se c'è.
 */
export async function trascriviAd(brand: string, adId: number): Promise<
  { ok: true; testo: string; lingua: string | null; durata: number | null } | { ok: false; error: string }
> {
  const ad = await leggiAd(brand, adId);
  if (!ad) return { ok: false, error: "Ad inesistente" };
  if (!ad.url) return { ok: false, error: "L'ad non ha né un file né un link da trascrivere." };
  const r = await trascrivi(ad.url, { linkEsterno: !eNostroStorage(ad.url), eventi: false });
  // Un video senza traccia audio (solo immagini e scritte) Scribe lo rifiuta
  // come «non riproducibile»: non è un errore, è un'ad muta. Si scrive la
  // trascrizione vuota, e la lettura userà il testo dell'inserzione.
  if (!r.ok && senzaTracciaAudio(r.error)) {
    await getServerSupabase().from("ref_ads").update({ trascrizione: "", trascrizione_it: null, lingua_audio: null })
      .eq("id", adId).eq("brand", brand);
    return { ok: true, testo: "", lingua: null, durata: null };
  }
  if (!r.ok) return { ok: false, error: `Trascrizione non riuscita: ${r.error ?? "Scribe non ha risposto"}` };
  const testo = String(r.testo ?? "").trim();
  const ultima = r.parole?.length ? r.parole[r.parole.length - 1].a : null;
  const { data, error } = await getServerSupabase().from("ref_ads").update({
    trascrizione: testo, lingua_audio: r.lingua ?? null,
    durata_s: r.durata ?? ultima ?? null,
    // Una trascrizione nuova rende vecchia la traduzione di prima.
    trascrizione_it: null,
  }).eq("id", adId).eq("brand", brand).select("id");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: "Trascrizione fatta ma non salvata: l'ad non c'è più." };
  return { ok: true, testo, lingua: r.lingua ?? null, durata: r.durata ?? ultima ?? null };
}

/** Chi siamo noi, in poche righe: senza, «cosa ci portiamo via» non ha un punto d'arrivo. */
async function chiSiamo(brand: string): Promise<string> {
  const supabase = getServerSupabase();
  const [acc, core] = await Promise.all([
    supabase.from("accounts").select("name").eq("brand", brand).maybeSingle(),
    supabase.from("bibbia_sections").select("content").eq("brand", brand).eq("path", "00-brand-core/brand-core").is("folder_id", null).maybeSingle(),
  ]);
  const nome = (acc.data as { name: string | null } | null)?.name ?? brand;
  const testo = String((core.data as { content: string | null } | null)?.content ?? "").replace(/\s+/g, " ").trim().slice(0, 900);
  return `${nome}${testo ? ` — ${testo}` : ""}`;
}

/**
 * La lettura dell'ad, dalla trascrizione.
 *
 * Il fallimento lascia una riga, come per le immagini: un'ad che «non si
 * legge» deve dire perché, o resta indistinguibile da una mai aperta.
 */
export async function studiaVideoAd(brand: string, adId: number): Promise<
  { ok: true; lettura: LetturaVideo } | { ok: false; error: string }
> {
  const supabase = getServerSupabase();
  const ad = await leggiAd(brand, adId);
  if (!ad) return { ok: false, error: "Ad inesistente" };
  const parlato = String(ad.trascrizione ?? "").trim();
  const corpo = String(ad.corpo ?? "").trim();
  if (!parlato && !corpo) {
    return { ok: false, error: "In quest'ad nessuno parla e non c'è il testo dell'inserzione: incolla il testo che Meta mostra sopra il video, o carica la schermata come ad statica." };
  }
  const k = await chiaveClaude();
  if (!k.ok) return { ok: false, error: k.error };

  const b = unoSolo(ad.ref_brands);
  const rel = RELAZIONI.find((r) => r.id === b?.relazione) ?? RELAZIONI[0];
  const traduci = !eItaliano(ad.lingua_audio) && !!parlato;

  const r = await callTool({
    apiKey: k.apiKey, model: MODELLO_LETTURA, maxTokens: 7000,
    fonte: "brandtracker-video", ref: adId, brand,
    system: [
      "Studi un'ad video di un concorrente per capire su cosa punta e cosa possiamo imparare. Non la giudichi e non la riscrivi.",
      "Scrivi in italiano. Il gancio va riportato due volte: tradotto in italiano, e nella lingua originale parola per parola.",
      "L'angolo è di due-quattro parole in italiano, confrontabile con quello di altre ads (es. «qualità da dentista», «prezzo», «mal di testa al risveglio»).",
      `La consapevolezza è a quale livello di Schwartz parla l'ad: ${LIVELLI.map((l) => `${l.id} = ${l.nome}`).join("; ")}.`,
      "Le prove sono quelle che l'ad USA (numeri, studi, recensioni, garanzie, dimostrazioni), riportate come sono: servono a capire cosa regge l'argomento, non a ricopiarle.",
      "Le obiezioni sono quelle che l'ad CHIUDE, in due-cinque parole ciascuna (es. «è scomodo», «costa troppo», «non funziona»).",
      `Il concorrente è un ${rel.nome.toLowerCase()}: ${rel.cosa} Per «per_noi» applica queste regole:\n${REGOLE_TRASFERIMENTO}`,
      "Se un campo non si ricava da quello che hai, omettilo invece di inventarlo.",
    ].join("\n"),
    userMsg: [
      `NOI: ${await chiSiamo(brand)}`,
      `IL CONCORRENTE: ${b?.nome ?? "?"}${b?.categoria ? ` (${b.categoria})` : ""}${b?.mercato ? `, mercato ${b.mercato}` : ""}.`,
      parlato ? `COSA DICE L'AD (trascrizione${ad.lingua_audio ? `, lingua ${ad.lingua_audio}` : ""}):\n${parlato.slice(0, 9000)}` : "L'AD NON HA PARLATO.",
      corpo ? `IL TESTO DELL'INSERZIONE:\n${corpo.slice(0, 3000)}` : "",
      traduci ? "Traduci anche la trascrizione intera in italiano nel campo «traduzione», fedele, senza riassumere." : "",
    ].filter(Boolean).join("\n\n"),
    tool: {
      name: "lettura",
      description: "La lettura dell'ad video del concorrente.",
      input_schema: {
        type: "object",
        properties: {
          traduzione: { type: "string", description: "la trascrizione intera tradotta in italiano (solo se l'originale non è italiano)" },
          gancio: { type: "string", description: "la prima frase, quella che ferma chi scorre, tradotta in italiano" },
          gancio_originale: { type: "string", description: "la stessa frase nella lingua originale, parola per parola" },
          angolo: { type: "string", description: "due-quattro parole: la leva principale" },
          leva: { type: "string", description: "una riga: perché quella leva dovrebbe funzionare su questo pubblico" },
          promessa: { type: "string", description: "la promessa esplicita, in italiano" },
          pubblico: { type: "string", description: "a chi parla" },
          meccanismo: { type: "string", description: "il perché-funziona che dichiarano, se c'è" },
          consapevolezza: { type: "string", enum: LIVELLI.map((l) => l.id) },
          beat: {
            type: "array", description: "la costruzione dell'ad, in ordine",
            items: { type: "object", properties: { parte: { type: "string", description: "gancio, problema, causa, soluzioni fallite, meccanismo, prova, offerta, garanzia, invito…" }, cosa: { type: "string", description: "cosa dice in quel punto, in una riga" } }, required: ["parte", "cosa"] },
          },
          prove: { type: "array", items: { type: "string" } },
          obiezioni: { type: "array", items: { type: "string" } },
          cta: { type: "string", description: "l'invito finale" },
          per_noi: { type: "string", description: "cosa possiamo portarci via noi e cosa no, secondo le regole del trasferimento: tre-cinque frasi concrete, al massimo 900 caratteri" },
        },
        required: ["gancio", "angolo", "consapevolezza", "beat", "per_noi"],
      },
    },
  });

  if (!r.ok || !r.input) {
    const errore = (r.error ?? "La lettura non ha restituito niente").slice(0, 500);
    await supabase.from("ref_letture").insert({ brand, ref_ad_id: adId, fonte: "trascrizione", modello: MODELLO_LETTURA, errore });
    return { ok: false, error: errore };
  }
  const lettura = normalizzaLetturaVideo(r.input);
  const { error } = await supabase.from("ref_letture").insert({
    brand, ref_ad_id: adId, fonte: "trascrizione", modello: MODELLO_LETTURA,
    angolo: lettura.angolo, leva: lettura.leva, promessa: lettura.promessa,
    pubblico: lettura.pubblico, meccanismo: lettura.meccanismo,
    gancio: lettura.gancio, consapevolezza: lettura.consapevolezza,
    dettaglio: {
      gancio_originale: lettura.gancio_originale, beat: lettura.beat, prove: lettura.prove,
      obiezioni: lettura.obiezioni, cta: lettura.cta, per_noi: lettura.per_noi,
    },
  });
  if (error) return { ok: false, error: `Letta ma non salvata: ${error.message}` };
  if (traduci && lettura.traduzione) {
    await supabase.from("ref_ads").update({ trascrizione_it: lettura.traduzione }).eq("id", adId).eq("brand", brand);
  }
  return { ok: true, lettura };
}

/**
 * Le righe dello studio: ogni ad con l'ultima lettura che ha un angolo.
 * Si legge tutto il brand — fino a mille ads, che sono più di quante una
 * persona carichi — e i conti li fa la funzione pura.
 */
export async function leggiDossier(brand: string): Promise<Dossier> {
  const supabase = getServerSupabase();
  const [adsRes, letRes, brRes] = await Promise.all([
    supabase.from("v_ref_ad_longevita").select("id, ref_brand_id, giorni, attiva").eq("brand", brand).limit(1000),
    supabase.from("ref_letture")
      .select("ref_ad_id, angolo, gancio, consapevolezza, meccanismo, promessa, dettaglio, letta_il")
      .eq("brand", brand).not("angolo", "is", null).order("letta_il", { ascending: false }).limit(3000),
    supabase.from("ref_brands").select("id, nome, relazione, mercato").eq("brand", brand),
  ]);
  for (const r of [adsRes, letRes, brRes]) if (r.error) throw new Error(r.error.message);
  const brands = new Map(((brRes.data as { id: number; nome: string; relazione: string; mercato: string | null }[]) ?? []).map((b) => [b.id, b]));
  const ultima = new Map<number, Record<string, unknown>>();
  for (const l of ((letRes.data as Record<string, unknown>[]) ?? [])) {
    const k = Number(l.ref_ad_id);
    if (!ultima.has(k)) ultima.set(k, l);
  }
  const righe: RigaStudio[] = ((adsRes.data as { id: number; ref_brand_id: number; giorni: number; attiva: boolean }[]) ?? []).map((a) => {
    const b = brands.get(a.ref_brand_id);
    const l = ultima.get(a.id);
    const det = (l?.dettaglio ?? {}) as { obiezioni?: string[] };
    return {
      ad_id: a.id, marca: b?.nome ?? "?", relazione: b?.relazione ?? "diretto", mercato: b?.mercato ?? null,
      angolo: (l?.angolo as string) ?? null, gancio: (l?.gancio as string) ?? null,
      consapevolezza: (l?.consapevolezza as string) ?? null, meccanismo: (l?.meccanismo as string) ?? null,
      promessa: (l?.promessa as string) ?? null,
      obiezioni: Array.isArray(det.obiezioni) ? det.obiezioni.map(String) : [],
      giorni: Number(a.giorni) || 0, attiva: !!a.attiva,
    };
  });
  return dossier(righe);
}

/** Il dossier come evidenza per la caccia agli angoli: vuoto se non c'è niente di letto. */
export async function evidenzeConcorrenti(brand: string): Promise<string> {
  try {
    return testoDossier(await leggiDossier(brand));
  } catch {
    // Il dossier aiuta, non decide: se non si legge, la caccia parte dalla
    // Bibbia come prima.
    return "";
  }
}
