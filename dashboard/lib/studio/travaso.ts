import "server-only";
import { createHash } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";

/**
 * Il travaso: il materiale pagato passa dal host TEMPORANEO del fornitore al
 * nostro storage.
 *
 * Gli URL dei provider scadono da soli — è scritto nelle regole del montaggio,
 * ed era gestito solo lì: il pacchetto Remotion scarica gli asset prima del
 * render. Ma la libreria, lo storyboard e la tab Finale mostrano gli URL così
 * come stanno in tabella: quando il fornitore li spegne, frame e clip pagati
 * spariscono dalle pagine. Il danno non è il render — è €8 di materiale che
 * evapora in silenzio.
 *
 * Due momenti, stessa funzione:
 *  - alla CONSEGNA (`concludiJob`): il file appena arrivato si travasa subito,
 *    così asset e scena nascono già col nostro URL. Best-effort con timeout:
 *    se il travaso non ce la fa, si scrive l'URL del fornitore com'era prima
 *    e lo sweep lo riprende;
 *  - allo SWEEP (`/api/cron/travaso`): la rete sotto — backfill dello storico
 *    e ripresa dei travasi falliti. Idempotente: il percorso nello storage è
 *    l'hash dell'URL d'origine, ritrasferire non duplica niente.
 *
 * Il travaso NON cancella mai nulla dal fornitore e non tocca gli URL già
 * nostri: riscrive solo le righe che puntano fuori.
 */

const DIM_MAX = 200 * 1024 * 1024; // oltre, qualcosa non torna: non è una clip

const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov",
  "audio/mpeg": "mp3", "audio/wav": "wav", "audio/mp4": "m4a",
};

/** L'URL è già nel nostro storage? */
export function urlNostro(url: string): boolean {
  const base = process.env.SUPABASE_URL ?? "";
  try { return !!base && new URL(url).host === new URL(base).host; } catch { return false; }
}

/** L'URL è un candidato al travaso: http(s), non nostro, non vuoto. */
export function daTravasare(url: string | null | undefined): url is string {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  return !urlNostro(url);
}

function estensione(contentType: string | null, url: string): string {
  const ct = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (EXT[ct]) return EXT[ct];
  const m = url.split("?")[0].match(/\.([a-z0-9]{2,4})$/i);
  return m ? m[1].toLowerCase() : "bin";
}

/**
 * Scarica l'URL del fornitore e lo carica nel bucket `studio`.
 * Ritorna il nostro URL pubblico, o null se il travaso non riesce (timeout,
 * URL già morto, storage pieno): chi chiama decide se tenere l'originale.
 */
export async function travasa(
  url: string,
  brand: string,
  opts: { timeoutMs?: number } = {},
): Promise<string | null> {
  if (!daTravasare(url)) return null;
  const supabase = getServerSupabase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 60_000);
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length === 0 || bytes.length > DIM_MAX) return null;
    const ct = r.headers.get("content-type");
    const ext = estensione(ct, url);
    // Il percorso è l'hash dell'ORIGINE: lo stesso file travasato due volte
    // finisce nello stesso posto, e `upsert` chiude ogni corsa.
    const hash = createHash("sha1").update(url).digest("hex");
    const path = `travaso/${brand}/${hash}.${ext}`;
    const up = await supabase.storage.from("studio").upload(path, bytes, {
      contentType: ct ?? undefined, upsert: true,
    });
    if (up.error) return null;
    return supabase.storage.from("studio").getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type EsitoSweep = {
  esaminati: number; travasati: number; falliti: number;
  righe_aggiornate: number;
};

/**
 * Lo sweep: trova le righe che puntano ancora al fornitore e le travasa,
 * al massimo `limite` FILE per giro (un file può aggiornare più righe: la
 * stessa clip sta nella scena e nella libreria).
 *
 * Ordine: prima le scene (sono l'ad), poi la libreria, poi i riferimenti
 * degli avatar (sono l'identità: persi quelli, l'avatar non genera più
 * lo stesso volto).
 */
export async function sweepTravaso(limite = 12): Promise<EsitoSweep> {
  const supabase = getServerSupabase();
  const esito: EsitoSweep = { esaminati: 0, travasati: 0, falliti: 0, righe_aggiornate: 0 };
  // Mappa URL fornitore → nostro URL, per riscrivere ogni riga che lo usa.
  const fatti = new Map<string, string>();
  let budget = limite;

  const trasferisci = async (url: string, brand: string): Promise<string | null> => {
    if (fatti.has(url)) return fatti.get(url)!;
    if (budget <= 0) return null;
    budget -= 1;
    esito.esaminati += 1;
    const nuovo = await travasa(url, brand);
    if (nuovo) { fatti.set(url, nuovo); esito.travasati += 1; }
    else esito.falliti += 1;
    return nuovo;
  };

  // 1) Le scene. La query prende tutto ciò che è http e la selezione fine la
  //    fa `daTravasare`: un filtro «non nostro» in SQL cadrebbe nella logica
  //    a tre valori sulle colonne NULL e scarterebbe righe buone.
  // audit-tenant: ok — sweep di manutenzione su tutti i brand: riscrive URL, non espone dati a nessun tenant
  const { data: scRes } = await supabase.from("studio_scenes")
    .select("id, brand, start_image_url, end_image_url, video_url")
    .or("start_image_url.like.http%,end_image_url.like.http%,video_url.like.http%")
    .order("id", { ascending: false }).limit(400);
  for (const s of ((scRes as { id: number; brand: string; start_image_url: string | null; end_image_url: string | null; video_url: string | null }[]) ?? [])) {
    if (budget <= 0) break;
    const patch: Record<string, string> = {};
    for (const campo of ["start_image_url", "end_image_url", "video_url"] as const) {
      const v = s[campo];
      if (daTravasare(v)) {
        const nuovo = await trasferisci(v, s.brand);
        if (nuovo) patch[campo] = nuovo;
      }
    }
    if (Object.keys(patch).length > 0) {
      await supabase.from("studio_scenes").update(patch).eq("id", s.id);
      esito.righe_aggiornate += 1;
    }
  }

  // 2) La libreria. Qui il filtro «non nostro» sta in SQL: `url` non è mai
  //    NULL su un asset, quindi la logica a tre valori non morde — e senza
  //    questo filtro la finestra del limite si riempie di righe già a posto
  //    e le più vecchie non vengono mai raggiunte (successo dal vivo: lo
  //    sweep dichiarava «finito» con 254 file ancora fuori).
  // audit-tenant: ok — stessa manutenzione cross-brand, nessuna lettura verso un tenant
  const nostroHost = (() => { try { return new URL(process.env.SUPABASE_URL ?? "").host; } catch { return ""; } })();
  let asQ = supabase.from("studio_assets")
    .select("id, brand, url").like("url", "http%")
    .order("id", { ascending: false }).limit(400);
  if (nostroHost) asQ = asQ.not("url", "ilike", `%${nostroHost}%`);
  const { data: asRes } = await asQ;
  for (const a of ((asRes as { id: number; brand: string; url: string }[]) ?? [])) {
    if (budget <= 0) break;
    if (!daTravasare(a.url)) continue;
    const nuovo = await trasferisci(a.url, a.brand);
    if (nuovo) {
      // Tutte le righe con lo stesso URL, in un colpo: la stessa clip può
      // stare in più posti e non deve restare mezza vecchia e mezza nuova.
      // Del SUO brand: un URL di generazione non attraversa i tenant, e il
      // confine si scrive comunque.
      await supabase.from("studio_assets").update({ url: nuovo }).eq("url", a.url).eq("brand", a.brand);
      esito.righe_aggiornate += 1;
    }
  }

  // 3) I volti. audit-tenant: ok — manutenzione cross-brand dei riferimenti, nessuna lettura verso un tenant
  const { data: avRes } = await supabase.from("studio_avatars")
    .select("id, brand, reference_urls").limit(200);
  for (const av of ((avRes as { id: number; brand: string; reference_urls: string[] | null }[]) ?? [])) {
    if (budget <= 0) break;
    const refs = av.reference_urls ?? [];
    if (!refs.some((u) => daTravasare(u))) continue;
    const nuovi: string[] = [];
    let cambiato = false;
    for (const u of refs) {
      if (daTravasare(u)) {
        const nuovo = await trasferisci(u, av.brand);
        if (nuovo) { nuovi.push(nuovo); cambiato = true; continue; }
      }
      nuovi.push(u);
    }
    if (cambiato) {
      await supabase.from("studio_avatars").update({ reference_urls: nuovi, updated_at: new Date().toISOString() }).eq("id", av.id);
      esito.righe_aggiornate += 1;
    }
  }

  return esito;
}
