import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import {
  costruisciQuery, mappaAd, statoTetto, traduciErrore, CHIAMATE_ORA,
  type Richiesta, type RigaApi, type AdMappata,
} from "./conti";

// La chiamata vera all'Ad Library API, e la sua ingestione.
//
// Tutto quello che si può decidere senza rete sta in `conti.ts` ed è provato.
// Qui c'è solo ciò che la rete impone: il token, il tetto orario condiviso,
// l'upsert idempotente.
//
// ── Il token è di piattaforma, e non è una scorciatoia ────────────────────
//
// `resolveCreds` presta le credenziali di piattaforma solo ai due motori
// generativi, e la regola accanto dice «Shopify, Meta e WiDrop restano fuori
// per sempre: quelli sono i dati di un'azienda». Questa è una terza categoria
// e va tenuta distinta, non infilata in quella lista:
//
//   il connettore `meta` tiene il token dell'account pubblicitario DEL CLIENTE
//   — dati privati di un'azienda, mai condivisibili;
//
//   il connettore `adlibrary` tiene il token della NOSTRA app verso un
//   archivio che il DSA obbliga Meta a pubblicare. Non contiene dati privati
//   di nessuno, e la verifica d'identità che serve per averlo è sulla nostra
//   società, non sul tenant.
//
// Per questo il token dell'Ad Library si presta a tutti senza condizioni,
// mentre quello di `meta` non si presta mai.

const BASE = "https://graph.facebook.com/v21.0/ads_archive";

/** Il brand che tiene le credenziali di piattaforma. */
const PIATTAFORMA = process.env.BRAND_DEFAULT || "onyx";

export type Credenziali = { token: string; tetto: number; scadeIl: string | null };

/**
 * Il token dell'Ad Library: quello del brand, se ce l'ha, altrimenti quello di
 * piattaforma — che è il caso normale, perché l'accesso lo ottiene la società
 * che gestisce l'app, non ogni cliente.
 */
export async function credenziali(): Promise<Credenziali | null> {
  const { secrets, config } = await resolveCreds("adlibrary");
  let token = (secrets.access_token ?? "").trim();
  let tetto = Number(config.chiamate_ora ?? 0) || CHIAMATE_ORA;
  // La scadenza non si chiede a Meta a ogni lettura: e' stata scritta
  // all'ultima verifica. Serve a dirla in pagina PRIMA che il token muoia —
  // un token scaduto in silenzio si scopre dalla sincronizzazione che smette
  // di funzionare, e quel messaggio manda a cercare nel posto sbagliato.
  let scadeIl = (config.scade_il ?? "").trim() || null;

  if (!token) {
    const { data } = await getServerSupabase().from("integration_settings")
      .select("secrets, config").eq("brand", PIATTAFORMA).eq("connector", "adlibrary").maybeSingle();
    const r = data as { secrets: Record<string, string>; config: Record<string, string> } | null;
    token = (r?.secrets?.access_token ?? "").trim();
    tetto = Number(r?.config?.chiamate_ora ?? 0) || CHIAMATE_ORA;
    scadeIl = (r?.config?.scade_il ?? "").trim() || null;
  }
  return token ? { token, tetto, scadeIl } : null;
}

/** Quante chiamate sono state fatte nell'ora in corso, da chiunque. */
export async function chiamateFatte(): Promise<number> {
  const { data } = await getServerSupabase()
    .from("v_adlibrary_tetto").select("fatte_ultima_ora").maybeSingle();
  return Number((data as { fatte_ultima_ora: number } | null)?.fatte_ultima_ora ?? 0);
}

export type EsitoSync =
  | { ok: true; trovate: number; nuove: number; aggiornate: number; chiamate: number; avvisi: string[] }
  | { ok: false; error: string; leva: string; chiamate: number };

type Risposta = {
  data?: RigaApi[];
  paging?: { next?: string };
  error?: { message?: string; code?: number };
};

/**
 * Scarica le ads di una o più pagine Meta e le scrive.
 *
 * Idempotente sulla chiave naturale `(brand, ad_archive_id)`, come ogni
 * ingestione del progetto: rieseguire non duplica, aggiorna. Ed è importante
 * che aggiorni davvero — la data di FINE arriva solo quando l'ad si spegne, e
 * senza una risincronizzazione un'ad spenta resterebbe «in aria» per sempre.
 */
export async function sincronizza(
  r: Richiesta,
  opts: { pagineMax?: number; brandPerPagina?: Record<string, number> } = {},
): Promise<EsitoSync> {
  const brand = await brandAttivo();
  const supabase = getServerSupabase();

  const q = costruisciQuery(r);
  if (!q.ok) return { ok: false, error: q.error, leva: "Correggi la richiesta.", chiamate: 0 };

  const cred = await credenziali();
  if (!cred) {
    return {
      ok: false,
      error: "L'Ad Library non è collegata.",
      leva: "Serve un'app Meta con l'accesso all'archivio: Integrazioni → Ad Library.",
      chiamate: 0,
    };
  }

  const tetto = statoTetto(await chiamateFatte(), cred.tetto);
  if (tetto.esaurito) {
    return {
      ok: false,
      error: `Tetto orario esaurito: ${tetto.fatte} chiamate nell'ultima ora.`,
      leva: "Riparte da solo quando l'ora scala. Il tetto è dell'app, quindi è condiviso fra tutti i brand.",
      chiamate: 0,
    };
  }

  const pagineMax = Math.max(1, Math.min(opts.pagineMax ?? 4, tetto.paginePossibili));
  const righe: AdMappata[] = [];
  let chiamate = 0;
  let url = `${BASE}?${new URLSearchParams({ ...q.params, access_token: cred.token }).toString()}`;

  for (let i = 0; i < pagineMax; i++) {
    let j: Risposta;
    try {
      const res = await fetch(url, { cache: "no-store" });
      j = (await res.json()) as Risposta;
    } catch (e) {
      const t = traduciErrore(null, e instanceof Error ? e.message : String(e));
      await registra(brand, r, chiamate, 0, 0, 0, "errore", t.testo);
      return { ok: false, error: t.testo, leva: t.leva, chiamate };
    }
    chiamate++;

    if (j.error) {
      const t = traduciErrore(j.error.code ?? null, j.error.message ?? "");
      await registra(brand, r, chiamate, 0, 0, 0, "errore", t.testo);
      return { ok: false, error: t.testo, leva: t.leva, chiamate };
    }

    for (const riga of j.data ?? []) {
      const m = mappaAd(riga);
      if (m) righe.push(m);
    }
    if (!j.paging?.next) break;
    url = `${j.paging.next}`;
  }

  // ── La scrittura, riga per riga sulla chiave naturale ──────────────────
  const oggi = new Date().toISOString().slice(0, 10);
  let nuove = 0, aggiornate = 0;
  const scartate: string[] = [];

  for (const m of righe) {
    // Ogni ad appartiene a un brand seguito, ed e' il brand a portare la
    // RELAZIONE (diretto, indiretto, riferimento). Un'ad senza brand non
    // finirebbe in nessuna delle tre popolazioni dell'arena: sparirebbe
    // dall'unica lettura per cui esiste.
    const refBrandId = opts.brandPerPagina?.[m.page_id ?? ""] ?? null;
    if (!refBrandId) { scartate.push(m.page_id ?? "?"); continue; }

    const { data: gia } = await supabase.from("ref_ads")
      .select("id, prima_vista").eq("brand", brand).eq("ad_archive_id", m.ad_archive_id).maybeSingle();
    const esistente = gia as { id: number; prima_vista: string | null } | null;

    const patch = {
      brand,
      ref_brand_id: refBrandId,
      ad_archive_id: m.ad_archive_id,
      page_id: m.page_id,
      page_name: m.page_name,
      snapshot_url: m.snapshot_url,
      corpo: m.corpo,
      titoli: m.titoli,
      descrizioni: m.descrizioni,
      piattaforme: m.piattaforme,
      lingue: m.lingue,
      reach_eu: m.reach_eu,
      inizio_reale: m.inizio_reale,
      fine_reale: m.fine_reale,
      attiva: m.attiva,
      target: m.target,
      pagante: m.pagante,
      // `titolo` e' il campo che l'interfaccia mostra: senza un nome scritto a
      // mano, la prima riga del corpo e' la cosa piu' utile da leggere.
      titolo: (m.corpo ?? "").split("\n")[0].slice(0, 140) || m.page_name,
      // Nessun `url`: l'API non da' l'immagine, solo una pagina da aprire.
      // L'ad esiste lo stesso — copy, data di partenza, pubblico — e per
      // studiarla visivamente si incolla la schermata.
      fonte: "api",
      // `prima_vista` resta quella vera: se l'ad c'era gia' non si sovrascrive,
      // altrimenti e' oggi. NON si copia `inizio_reale` qui — sono due fatti
      // diversi, e sovrapporli cancellerebbe la differenza fra «quando e'
      // partita» e «da quando la seguiamo».
      prima_vista: esistente?.prima_vista ?? oggi,
      ultima_vista: oggi,
      sync_il: new Date().toISOString(),
    };

    // L'esito della scrittura si CONTROLLA. Contare senza guardare produceva
    // «12 nuove» su dodici insert falliti — e un rapporto che mente e' peggio
    // di un errore, perche' nessuno va a cercare il problema.
    if (esistente) {
      const { error } = await supabase.from("ref_ads").update(patch).eq("id", esistente.id).eq("brand", brand);
      if (error) scartate.push(`${m.ad_archive_id}: ${error.message}`);
      else aggiornate++;
    } else {
      const { error } = await supabase.from("ref_ads").insert(patch);
      if (error) scartate.push(`${m.ad_archive_id}: ${error.message}`);
      else nuove++;
    }
  }

  const avvisi = [...q.avvisi];
  if (scartate.length) {
    avvisi.push(`${scartate.length} ads non scritte: ${scartate.slice(0, 3).join(" · ")}${scartate.length > 3 ? " …" : ""}`);
  }
  await registra(brand, r, chiamate, righe.length, nuove, aggiornate, scartate.length ? "parziale" : "ok",
                 scartate.length ? scartate.slice(0, 5).join(" | ").slice(0, 500) : null);
  return { ok: true, trovate: righe.length, nuove, aggiornate, chiamate, avvisi };
}

async function registra(
  brand: string, r: Richiesta, chiamate: number,
  trovate: number, nuove: number, aggiornate: number,
  esito: string, errore: string | null,
): Promise<void> {
  // Il registro non deve poter far fallire la sincronizzazione: senza, un
  // errore di scrittura del log butterebbe via ads gia' scaricate e pagate in
  // chiamate contro il tetto.
  try {
    await getServerSupabase().from("ref_sync").insert({
      brand, page_id: (r.pagine ?? [])[0] ?? null,
      chiamate, trovate, nuove, aggiornate, esito, errore,
    });
  } catch (e) {
    console.error("[adlibrary] registro fallito:", e instanceof Error ? e.message : e);
  }
}
