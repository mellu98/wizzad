// Dove sta un file dell'archivio — le regole, senza rete.
//
// L'archivio di video e foto ha due case possibili: il bucket `studio` di
// Supabase (dove sta tutto quello che è stato caricato finora) e un bucket
// S3 su AWS, che diventa la casa dei file NUOVI quando le chiavi ci sono. I
// file vecchi non si spostano da soli: restano leggibili dove sono, e ogni
// funzione che deve sapere «è un file nostro?» o «dove lo cancello?» chiede
// a questo file, non a una regex sparsa nel codice. Prima erano tre: una
// guardava l'host di Supabase, una il prefisso `/storage/v1/object/public/`,
// una il segmento `/studio/` — e un file su S3 sarebbe risultato «non
// nostro» per tutte e tre, cioè da riscaricare all'infinito.
//
// Puro: nessuna query, nessuna rete, l'ambiente arriva come parametro.
// Prove in `scripts/prova-archivio.ts`.

export type ConfS3 = {
  bucket: string;
  regione: string;
  /** Dove si leggono i file: CloudFront o un dominio tuo, oppure l'indirizzo diretto del bucket. */
  base: string;
};

export type ConfArchivio = {
  /** Dove vanno i file NUOVI. */
  scrive: "s3" | "supabase";
  s3: ConfS3 | null;
  /** L'indirizzo del progetto Supabase: i file di prima stanno lì. */
  supabaseBase: string;
  /**
   * S3 dichiarato a metà. Non si ripiega su Supabase in silenzio: chi ha
   * messo il nome del bucket vuole S3, e un file scritto nel posto
   * sbagliato si scopre solo il giorno in cui si cerca nel posto giusto.
   */
  errore: string | null;
};

type Env = Record<string, string | undefined>;

const BUCKET = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const REGIONE = /^[a-z]{2}(-[a-z]+)+-\d$/;

const pulita = (s: string | undefined) => (s ?? "").trim();

/**
 * La configurazione dall'ambiente del server.
 *
 * I nomi sono NOSTRI (`ARCHIVIO_S3_*`), non quelli standard di AWS, e non è
 * pignoleria: su Vercel le funzioni girano su AWS Lambda, che imposta da sé
 * `AWS_REGION` e le chiavi `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` del
 * proprio runtime — e Vercel quei nomi li riserva. Leggendo quelli, ogni
 * funzione in produzione avrebbe visto «S3 a metà» e rifiutato i
 * caricamenti. Nessuna è `NEXT_PUBLIC_`: il browser non sa dove sta
 * l'archivio, riceve URL già fatti.
 */
export function leggiConf(env: Env): ConfArchivio {
  const supabaseBase = pulita(env.SUPABASE_URL).replace(/\/+$/, "");
  const bucket = pulita(env.ARCHIVIO_S3_BUCKET);
  const regione = pulita(env.ARCHIVIO_S3_REGIONE);
  const pubblico = pulita(env.ARCHIVIO_S3_URL_PUBBLICO).replace(/\/+$/, "");
  const chiave = pulita(env.ARCHIVIO_S3_ACCESS_KEY_ID);
  const segreto = pulita(env.ARCHIVIO_S3_SECRET_ACCESS_KEY);

  if (!bucket && !pubblico && !chiave && !segreto) {
    return { scrive: "supabase", s3: null, supabaseBase, errore: null };
  }

  const mancano: string[] = [];
  if (!bucket) mancano.push("ARCHIVIO_S3_BUCKET");
  if (!regione) mancano.push("ARCHIVIO_S3_REGIONE");
  if (!chiave) mancano.push("ARCHIVIO_S3_ACCESS_KEY_ID");
  if (!segreto) mancano.push("ARCHIVIO_S3_SECRET_ACCESS_KEY");
  const errori: string[] = [];
  if (mancano.length) errori.push(`mancano ${mancano.join(", ")}`);
  if (bucket && !BUCKET.test(bucket)) errori.push(`«${bucket}» non è un nome di bucket valido`);
  if (regione && !REGIONE.test(regione)) errori.push(`«${regione}» non è una regione AWS (es. eu-south-1)`);
  if (pubblico && !/^https:\/\/[a-z0-9.-]+(\/[\w./-]*)?$/i.test(pubblico)) {
    errori.push("ARCHIVIO_S3_URL_PUBBLICO deve essere un indirizzo https senza parametri");
  }
  if (errori.length) {
    return {
      scrive: "s3", s3: null, supabaseBase,
      errore: `Archivio AWS configurato a metà: ${errori.join("; ")}. I file nuovi non si caricano finché non è completo.`,
    };
  }
  return {
    scrive: "s3",
    s3: { bucket, regione, base: pubblico || `https://${bucket}.s3.${regione}.amazonaws.com` },
    supabaseBase,
    errore: null,
  };
}

/**
 * Un percorso dentro l'archivio è accettabile solo se non esce dalla sua
 * radice e non porta caratteri che cambiano significato in un URL. I
 * percorsi li costruisce il server, ma un percorso letto da un URL arriva
 * da una riga che qualcuno ha scritto.
 */
/**
 * Il percorso di un file nuovo: `cartella/brand/[nome-]token.ext`.
 *
 * L'archivio si legge da indirizzi pubblici — li devono leggere il browser,
 * i fornitori di generazione e il render — quindi l'unica cosa che tiene un
 * file di un cliente lontano dagli occhi di un altro è che il suo indirizzo
 * **non si indovini**. `render/onyx/66-123.mp4` si indovinava: bastava
 * contare. Il token è casuale (almeno 24 cifre esadecimali, cioè ~96 bit) e
 * lo genera chi chiama (`percorsoPrivato` in `archivio.ts`), così questa
 * funzione resta pura e si prova.
 *
 * Il nome serve a chi guarda il bucket, non alla sicurezza: si pulisce e si
 * accorcia. Un percorso che non torna valido è `null`, mai «quasi giusto».
 */
export function percorsoNuovo(o: { cartella: string; brand: string; ext: string; token: string; nome?: string | null }): string | null {
  if (!/^[a-f0-9]{24,64}$/.test(o.token)) return null;
  if (!/^[a-z0-9_-]{1,32}$/.test(o.brand)) return null;
  if (!/^[a-z0-9]{1,5}$/.test(o.ext)) return null;
  if (!/^[a-z][a-z0-9_-]{0,31}$/.test(o.cartella)) return null;
  const nome = (o.nome ?? "").replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const path = `${o.cartella}/${o.brand}/${nome ? `${nome}-` : ""}${o.token}.${o.ext}`;
  return percorsoValido(path) ? path : null;
}

export function percorsoValido(path: string): boolean {
  return /^[\w][\w./-]*$/.test(path) && !path.split("/").some((s) => s === ".." || s === ".") && !path.endsWith("/");
}

/**
 * Un percorso letto da un URL: più largo di `percorsoValido`, perché i file
 * caricati prima che i nomi venissero ripuliti possono avere spazi o
 * accenti — e restano nostri. Quello che non passa mai è un segmento che
 * risale (`..`), una barra rovesciata o un carattere di controllo.
 */
function percorsoLetto(path: string): boolean {
  return path.length > 0 && !/[\\\u0000-\u001f]/.test(path)
    && !path.split("/").some((s) => s === ".." || s === "." || s === "");
}

const codifica = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/** L'URL pubblico di un file su S3. */
export function urlS3(s3: ConfS3, path: string): string {
  return `${s3.base}/${codifica(path)}`;
}

/** Le radici da cui un URL è «del nostro S3»: il dominio pubblico e i due indirizzi diretti del bucket. */
function radiciS3(s3: ConfS3): string[] {
  return [...new Set([
    s3.base,
    `https://${s3.bucket}.s3.${s3.regione}.amazonaws.com`,
    `https://${s3.bucket}.s3.amazonaws.com`,
  ])];
}

export type Posizione = { archivio: "s3" | "supabase"; path: string };

/**
 * Dove sta il file dietro un URL — o `null` se non è nostro.
 *
 * Su Supabase si riconosce sia l'URL pubblico sia quello firmato. Su S3 sia
 * il dominio pubblico (CloudFront) sia l'indirizzo diretto del bucket: un
 * file caricato prima di aggiungere CloudFront ha ancora quello, e resta
 * nostro.
 */
export function posizione(url: string | null | undefined, conf: ConfArchivio): Posizione | null {
  if (!url) return null;
  const senza = url.split("#")[0].split("?")[0];
  const decodifica = (p: string) => { try { return decodeURIComponent(p); } catch { return null; } };

  if (conf.s3) {
    for (const r of radiciS3(conf.s3)) {
      if (senza.startsWith(`${r}/`)) {
        const p = decodifica(senza.slice(r.length + 1));
        return p && percorsoLetto(p) ? { archivio: "s3", path: p } : null;
      }
    }
  }
  if (conf.supabaseBase && senza.startsWith(`${conf.supabaseBase}/storage/v1/object/`)) {
    const m = /^\/storage\/v1\/object\/(?:public|sign)\/studio\/(.+)$/.exec(senza.slice(conf.supabaseBase.length));
    const p = m ? decodifica(m[1]) : null;
    return p && percorsoLetto(p) ? { archivio: "supabase", path: p } : null;
  }
  return null;
}

export const eNostro = (url: string | null | undefined, conf: ConfArchivio): boolean => posizione(url, conf) !== null;

/** Gli host su cui stanno i nostri file: servono ai filtri SQL «non ancora nostro». */
export function hostNostri(conf: ConfArchivio): string[] {
  const host = (u: string) => { try { return new URL(u).host; } catch { return ""; } };
  const tutti = [conf.supabaseBase, ...(conf.s3 ? radiciS3(conf.s3) : [])].map(host).filter(Boolean);
  return [...new Set(tutti)];
}
