// Prove di `lib/url-sicuro.ts`: quali indirizzi il server accetta di leggere.
//
// `npx tsx scripts/prova-url-sicuro.ts` dalla cartella dashboard.

import { indirizzoPubblico } from "../lib/url-sicuro";

let ok = 0, ko = 0;
const prova = (n: string, c: boolean) => { c ? (ok++, console.log(`  ✓ ${n}`)) : (ko++, console.log(`  ✗ ${n}`)); };
const passa = (u: string) => indirizzoPubblico(u) === null;

console.log("\nPASSANO");
for (const u of [
  "https://www.onyx-sleep.it/products/bite", "http://esempio.com/pagina?x=1", "https://www.youtube.com/watch?v=abc",
  "https://fpmdjyibriirwkvuweua.supabase.co/storage/v1/object/public/studio/voce/a.mp3", "https://8.8.8.8/", "https://esempio.com:443/",
]) prova(u, passa(u));

console.log("\nNON PASSANO");
const no: [string, string][] = [
  ["http://localhost:3000/api", "localhost"],
  ["http://127.0.0.1/", "loopback"],
  ["http://169.254.169.254/latest/meta-data/", "metadati del cloud"],
  ["http://metadata.google.internal/computeMetadata/v1/", "metadati Google"],
  ["http://10.0.0.5/", "rete privata 10/8"],
  ["http://172.20.1.1/", "rete privata 172.16/12"],
  ["http://192.168.1.1/admin", "rete privata 192.168/16"],
  ["http://100.64.0.1/", "CGNAT"],
  ["http://0.0.0.0/", "indirizzo zero"],
  ["http://[::1]/", "loopback IPv6"],
  ["http://[fd00::1]/", "IPv6 unique local"],
  ["http://[::ffff:127.0.0.1]/", "IPv4 mappato in IPv6"],
  ["http://2130706433/", "IPv4 in forma decimale"],
  ["http://0x7f000001/", "IPv4 in forma esadecimale"],
  ["http://servizio.internal/", "nome interno"],
  ["http://stampante.local/", "mDNS"],
  ["http://intranet/", "nome senza dominio"],
  ["file:///etc/passwd", "protocollo file"],
  ["ftp://esempio.com/", "protocollo ftp"],
  ["https://utente:segreto@esempio.com/", "credenziali nell'indirizzo"],
  ["https://esempio.com:8080/", "porta non standard"],
  ["non è un url", "testo qualunque"],
];
for (const [u, perche] of no) prova(`${perche}: ${u}`, !passa(u));

console.log(`\n${ko === 0 ? "TUTTE PASSATE" : "CI SONO ERRORI"} — ${ok} ok, ${ko} ko`);
process.exit(ko === 0 ? 0 : 1);
