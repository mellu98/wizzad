import "server-only";
import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getServerSupabase } from "@/lib/supabase";
import { randomBytes } from "node:crypto";
import { leggiConf, posizione, eNostro, hostNostri, urlS3, percorsoValido, percorsoNuovo, type ConfArchivio } from "@/lib/archivio-conti";

// L'archivio di video, foto e audio — la sola porta.
//
// Prima ogni file del server parlava col bucket `studio` di Supabase per
// conto suo: nove punti che caricavano, firmavano, leggevano e cancellavano,
// e tre che riconoscevano «un file nostro» ognuno a modo suo. Ora passano
// tutti da qui, e dove vanno i file NUOVI lo decide l'ambiente:
//
//   * senza variabili AWS → Supabase, esattamente come prima;
//   * con `ARCHIVIO_S3_BUCKET`, `ARCHIVIO_S3_REGIONE` e le due chiavi → S3;
//   * con S3 dichiarato a metà → nessun caricamento, con l'errore che dice
//     cosa manca. Non si ripiega in silenzio su Supabase.
//
// I file di prima non si spostano: restano su Supabase e restano nostri —
// si leggono, si riconoscono, si cancellano da dove sono. Le regole stanno
// in `archivio-conti.ts` (puro, prove in `scripts/prova-archivio.ts`).

const BUCKET_SUPABASE = "studio";

let confCache: ConfArchivio | null = null;
export function confArchivio(): ConfArchivio {
  if (!confCache) confCache = leggiConf(process.env);
  return confCache;
}

let client: S3Client | null = null;
function s3(): S3Client {
  const c = confArchivio();
  if (!c.s3) throw new Error(c.errore ?? "archivio S3 non configurato");
  // Le chiavi si passano esplicite, dai NOSTRI nomi: lasciate all'SDK,
  // su Vercel prenderebbe quelle del runtime Lambda (che non hanno accesso
  // al bucket). Restano nella memoria del processo: mai in un log, mai in
  // una risposta.
  if (!client) {
    client = new S3Client({
      region: c.s3.regione,
      credentials: {
        accessKeyId: (process.env.ARCHIVIO_S3_ACCESS_KEY_ID ?? "").trim(),
        secretAccessKey: (process.env.ARCHIVIO_S3_SECRET_ACCESS_KEY ?? "").trim(),
      },
    });
  }
  return client;
}

type Esito<T> = ({ ok: true } & T) | { ok: false; error: string };

/** L'URL pubblico di un file NUOVO, nell'archivio che scrive adesso. */
export function urlPubblico(path: string): string {
  const c = confArchivio();
  if (c.scrive === "s3" && c.s3) return urlS3(c.s3, path);
  return getServerSupabase().storage.from(BUCKET_SUPABASE).getPublicUrl(path).data.publicUrl;
}

/**
 * Carica dei byte e restituisce l'URL pubblico.
 *
 * `sovrascrivi: false` (il default di Supabase) rifiuta un file che esiste
 * già: su S3 è la scrittura condizionata `If-None-Match: *`, così due
 * caricamenti che si incrociano non si mangiano a vicenda.
 */
export async function carica(
  path: string,
  bytes: Uint8Array | Buffer | Blob | ArrayBuffer,
  opts: { contentType?: string; sovrascrivi?: boolean } = {},
): Promise<Esito<{ url: string }>> {
  const c = confArchivio();
  if (c.errore) return { ok: false, error: c.errore };
  if (!percorsoValido(path)) return { ok: false, error: `percorso non valido: ${path}` };
  if (c.scrive === "s3" && c.s3) {
    try {
      const corpo = bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer())
        : bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes;
      await s3().send(new PutObjectCommand({
        Bucket: c.s3.bucket, Key: path, Body: corpo,
        ContentType: opts.contentType,
        ...(opts.sovrascrivi ? {} : { IfNoneMatch: "*" }),
      }));
      return { ok: true, url: urlS3(c.s3, path) };
    } catch (e) {
      return { ok: false, error: `S3: ${(e as Error).name ?? "errore"} — ${(e as Error).message}` };
    }
  }
  const supabase = getServerSupabase();
  const up = await supabase.storage.from(BUCKET_SUPABASE).upload(path, bytes, {
    contentType: opts.contentType, upsert: !!opts.sovrascrivi,
  });
  if (up.error) return { ok: false, error: up.error.message };
  return { ok: true, url: supabase.storage.from(BUCKET_SUPABASE).getPublicUrl(path).data.publicUrl };
}

/**
 * Un indirizzo dove il BROWSER carica il file da solo, senza passare dal
 * server (le funzioni serverless hanno un tetto di pochi MB sul corpo).
 *
 * Il browser fa sempre lo stesso gesto, un PUT col file: un URL firmato di
 * Supabase e uno di S3 si usano allo stesso modo, quindi le schermate che
 * caricano non cambiano. Il tipo del file non entra nella firma: ogni
 * schermata manda il suo `Content-Type`, e S3 lo conserva.
 */
export async function firmaCaricamento(path: string): Promise<Esito<{ url: string; path: string; pubblico: string }>> {
  const c = confArchivio();
  if (c.errore) return { ok: false, error: c.errore };
  if (!percorsoValido(path)) return { ok: false, error: `percorso non valido: ${path}` };
  if (c.scrive === "s3" && c.s3) {
    try {
      const url = await getSignedUrl(s3(), new PutObjectCommand({ Bucket: c.s3.bucket, Key: path }), { expiresIn: 2 * 60 * 60 });
      return { ok: true, url, path, pubblico: urlS3(c.s3, path) };
    } catch (e) {
      return { ok: false, error: `S3: ${(e as Error).message}` };
    }
  }
  const supabase = getServerSupabase();
  const { data, error } = await supabase.storage.from(BUCKET_SUPABASE).createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: error?.message ?? "firma non riuscita" };
  return { ok: true, url: data.signedUrl, path, pubblico: supabase.storage.from(BUCKET_SUPABASE).getPublicUrl(path).data.publicUrl };
}

/** Il file dietro questo URL esiste davvero nell'archivio? (`null` se l'URL non è nostro.) */
export async function esiste(url: string): Promise<boolean | null> {
  const c = confArchivio();
  const p = posizione(url, c);
  if (!p) return null;
  if (p.archivio === "s3") {
    if (!c.s3) return null;
    try {
      await s3().send(new HeadObjectCommand({ Bucket: c.s3.bucket, Key: p.path }));
      return true;
    } catch (e) {
      const stato = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (stato === 404) return false;
      throw e;
    }
  }
  const dir = p.path.split("/").slice(0, -1).join("/");
  const nome = p.path.split("/").pop()!;
  const { data, error } = await getServerSupabase().storage.from(BUCKET_SUPABASE).list(dir, { search: nome });
  if (error) throw new Error(error.message);
  return (data ?? []).some((f) => f.name === nome);
}

/** Toglie dall'archivio il file dietro un URL, dovunque stia. Un URL non nostro non si tocca. */
export async function rimuovi(url: string): Promise<Esito<{ rimosso: boolean }>> {
  const c = confArchivio();
  const p = posizione(url, c);
  if (!p) return { ok: true, rimosso: false };
  if (p.archivio === "s3") {
    if (!c.s3) return { ok: false, error: "il file sta su S3 ma S3 non è configurato" };
    try {
      await s3().send(new DeleteObjectCommand({ Bucket: c.s3.bucket, Key: p.path }));
      return { ok: true, rimosso: true };
    } catch (e) {
      return { ok: false, error: `S3: ${(e as Error).message}` };
    }
  }
  const { error } = await getServerSupabase().storage.from(BUCKET_SUPABASE).remove([p.path]);
  return error ? { ok: false, error: error.message } : { ok: true, rimosso: true };
}

/** L'URL sta già nel nostro archivio (Supabase di prima o S3)? */
export const eNostroArchivio = (url: string | null | undefined): boolean => eNostro(url, confArchivio());

/** Gli host dei nostri file, per i filtri SQL «non ancora nostro». */
export const hostArchivio = (): string[] => hostNostri(confArchivio());

/** Dove si scrive adesso, detto per chi guarda le impostazioni. Mai le chiavi. */
export function statoArchivio(): { dove: "AWS S3" | "Supabase"; bucket: string | null; base: string | null; errore: string | null } {
  const c = confArchivio();
  return {
    dove: c.scrive === "s3" ? "AWS S3" : "Supabase",
    bucket: c.s3?.bucket ?? (c.scrive === "supabase" ? BUCKET_SUPABASE : null),
    base: c.s3?.base ?? null,
    errore: c.errore,
  };
}

/**
 * Il percorso di un file nuovo, che nessuno può indovinare: cartella, brand,
 * un nome leggibile facoltativo e 128 bit casuali. Ogni file che si scrive
 * nell'archivio nasce da qui (regole in `percorsoNuovo`).
 */
export function percorsoPrivato(cartella: string, brand: string, ext: string, nome?: string | null): string {
  const p = percorsoNuovo({ cartella, brand, ext: ext.toLowerCase(), nome, token: randomBytes(16).toString("hex") });
  if (!p) throw new Error(`Percorso d'archivio non valido (${cartella}, ${brand}, ${ext})`);
  return p;
}
