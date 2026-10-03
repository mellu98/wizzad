/**
 * Le prove delle regole dell'archivio (Supabase oggi, S3 su AWS quando le chiavi ci sono).
 *
 * `npx tsx scripts/prova-archivio.ts`. Nessuna rete.
 */

import { leggiConf, posizione, eNostro, hostNostri, urlS3, percorsoValido } from "../lib/archivio-conti";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const sezione = (t: string) => console.log(`\n${t}`);

const SUPA = "https://abcd.supabase.co";
const AWS = {
  SUPABASE_URL: SUPA, ARCHIVIO_S3_BUCKET: "wizzadd-archivio", ARCHIVIO_S3_REGIONE: "eu-south-1",
  ARCHIVIO_S3_ACCESS_KEY_ID: "AKIAESEMPIO", ARCHIVIO_S3_SECRET_ACCESS_KEY: "segreto-di-prova",
};

sezione("LA CONFIGURAZIONE");
const solo = leggiConf({ SUPABASE_URL: `${SUPA}/` });
prova("senza variabili AWS si scrive su Supabase, come prima", solo.scrive === "supabase" && solo.s3 === null && solo.errore === null);
prova("la barra finale di SUPABASE_URL non conta", solo.supabaseBase === SUPA);
const s3 = leggiConf(AWS);
prova("con bucket, regione e chiavi si scrive su S3", s3.scrive === "s3" && s3.s3?.bucket === "wizzadd-archivio" && s3.errore === null);
prova("senza dominio pubblico si legge dall'indirizzo diretto del bucket",
  s3.s3?.base === "https://wizzadd-archivio.s3.eu-south-1.amazonaws.com");
// Su Vercel il runtime Lambda imposta da sé queste tre: non devono accendere niente.
const LAMBDA = { AWS_REGION: "us-east-1", AWS_ACCESS_KEY_ID: "ASIALAMBDA", AWS_SECRET_ACCESS_KEY: "del-runtime" };
const soloLambda = leggiConf({ SUPABASE_URL: SUPA, ...LAMBDA });
prova("le variabili AWS del runtime Lambda non accendono S3 né bloccano i caricamenti", soloLambda.scrive === "supabase" && soloLambda.errore === null);
prova("…e non si mescolano con le nostre", leggiConf({ ...AWS, ...LAMBDA }).s3?.regione === "eu-south-1");
const cf = leggiConf({ ...AWS, ARCHIVIO_S3_URL_PUBBLICO: "https://media.wizzadd.ai/" });
prova("con CloudFront si legge da lì (barra finale tolta)", cf.s3?.base === "https://media.wizzadd.ai");
const meta = leggiConf({ SUPABASE_URL: SUPA, ARCHIVIO_S3_BUCKET: "wizzadd-archivio" });
prova("S3 a metà non ripiega su Supabase: scrive dice S3 e c'è l'errore", meta.scrive === "s3" && meta.s3 === null && !!meta.errore);
prova("…e l'errore nomina cosa manca", !!meta.errore?.includes("ARCHIVIO_S3_REGIONE") && !!meta.errore?.includes("ARCHIVIO_S3_SECRET_ACCESS_KEY"));
prova("il segreto non finisce mai nel messaggio", !leggiConf({ ...AWS, ARCHIVIO_S3_REGIONE: "italia" }).errore?.includes("segreto-di-prova"));
prova("un nome di bucket non valido è un errore", !!leggiConf({ ...AWS, ARCHIVIO_S3_BUCKET: "Bucket_Mio" }).errore);
prova("una regione inventata è un errore", !!leggiConf({ ...AWS, ARCHIVIO_S3_REGIONE: "italia" }).errore);
prova("un dominio pubblico in http è un errore", !!leggiConf({ ...AWS, ARCHIVIO_S3_URL_PUBBLICO: "http://media.x.it" }).errore);

sezione("L'URL DI UN FILE NUOVO");
prova("il percorso si codifica pezzo per pezzo, le barre restano",
  urlS3(s3.s3!, "upload/onyx/1 2.mp4") === "https://wizzadd-archivio.s3.eu-south-1.amazonaws.com/upload/onyx/1%202.mp4");
prova("un percorso costruito dal server è valido", percorsoValido("upload/onyx/1700000-abc123.mp4"));
prova("«..» non è un percorso valido", !percorsoValido("upload/../segreti.txt"));
prova("una barra iniziale non è un percorso valido", !percorsoValido("/upload/a.mp4"));
prova("uno spazio non è un percorso da scrivere", !percorsoValido("upload/a b.mp4"));

sezione("DI CHI È UN URL");
const vecchio = `${SUPA}/storage/v1/object/public/studio/upload/onyx/123-abc.mp4`;
prova("un file di prima su Supabase resta nostro anche con S3 acceso", posizione(vecchio, s3)?.archivio === "supabase" && posizione(vecchio, s3)?.path === "upload/onyx/123-abc.mp4");
prova("l'URL firmato di Supabase è nostro, senza il token", posizione(`${SUPA}/storage/v1/object/sign/studio/render/onyx/1.mp4?token=x`, solo)?.path === "render/onyx/1.mp4");
prova("un file su S3 è nostro", posizione("https://wizzadd-archivio.s3.eu-south-1.amazonaws.com/travaso/onyx/ab.png", s3)?.archivio === "s3");
prova("…anche dall'indirizzo senza regione", posizione("https://wizzadd-archivio.s3.amazonaws.com/a/b.png", s3)?.path === "a/b.png");
prova("con CloudFront resta nostro anche l'indirizzo diretto di prima",
  eNostro("https://wizzadd-archivio.s3.eu-south-1.amazonaws.com/a/b.png", cf) && eNostro("https://media.wizzadd.ai/a/b.png", cf));
prova("il percorso si decodifica", posizione("https://media.wizzadd.ai/upload/onyx/1%202.mp4", cf)?.path === "upload/onyx/1 2.mp4");
prova("un altro bucket non è nostro", !eNostro("https://altro.s3.eu-south-1.amazonaws.com/a.png", s3));
prova("il dominio di un fornitore non è nostro", !eNostro("https://tempfile.aiquickdraw.com/x.mp4", s3));
prova("un dominio che inizia come il nostro non è nostro", !eNostro("https://media.wizzadd.ai.attacco.com/a.png", cf));
prova("un percorso che risale non è nostro", posizione("https://media.wizzadd.ai/a/%2E%2E/b.png", cf) === null);
prova("un altro bucket di Supabase non è il nostro archivio", !eNostro(`${SUPA}/storage/v1/object/public/altro/a.png`, solo));
prova("senza S3 configurato un URL S3 non è nostro", !eNostro("https://wizzadd-archivio.s3.eu-south-1.amazonaws.com/a.png", solo));
prova("vuoto e null non sono nostri", !eNostro("", s3) && !eNostro(null, s3));

sezione("GLI HOST PER I FILTRI");
prova("senza S3 c'è solo Supabase", hostNostri(solo).join() === "abcd.supabase.co");
prova("con CloudFront ci sono tutti e quattro, senza doppioni",
  hostNostri(cf).length === 4 && hostNostri(cf).includes("media.wizzadd.ai") && hostNostri(cf).includes("wizzadd-archivio.s3.amazonaws.com"));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko\n`);
process.exit(ko === 0 ? 0 : 1);
