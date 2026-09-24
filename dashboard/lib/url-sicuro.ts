// Quali indirizzi il server può andare a leggere per conto di qualcuno.
//
// File PURO nelle regole (`indirizzoPubblico`), prove in
// `scripts/prova-url-sicuro.ts`; `fetchPubblico` è il solo pezzo con I/O.
//
// Tre funzioni leggono una pagina scelta da chi usa l'app — la Bibbia che si
// compila dal sito, Hermes che studia un link, i campioni di una voce. Un
// server che scarica «un indirizzo qualunque» è una porta sulla rete di chi
// lo ospita: `http://localhost`, `http://169.254.169.254` (i metadati del
// cloud), un IP privato. Qui si dice no a quelli, e si ricontrolla a OGNI
// redirect: una pagina pubblica che rimanda a un indirizzo interno è il modo
// classico di passare un controllo fatto solo sul primo indirizzo.
//
// Non copre il DNS che risolve un nome pubblico su un IP privato (rebinding):
// per quello servirebbe risolvere il nome prima di connettersi, che
// l'ambiente serverless non espone. Il perimetro reale resta: niente nomi
// interni, niente IP interni, solo http/https, solo porte standard.

const HOST_VIETATI = /^(localhost|localhost\.localdomain|ip6-localhost|ip6-loopback|metadata|metadata\.google\.internal)$/i;
const SUFFISSI_VIETATI = [".localhost", ".local", ".internal", ".intranet", ".lan", ".home.arpa"];

function ipv4Privato(h: string): boolean | null {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, b, Number(m[3]), Number(m[4])].some((n) => n > 255)) return true;
  return a === 0 || a === 10 || a === 127
    || (a === 100 && b >= 64 && b <= 127)   // CGNAT
    || (a === 169 && b === 254)             // link-local, metadati del cloud
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0)
    || (a === 198 && (b === 18 || b === 19))
    || a >= 224;                            // multicast e riservati
}

function ipv6Privato(h: string): boolean | null {
  const x = h.replace(/^\[|\]$/g, "").toLowerCase();
  if (!x.includes(":")) return null;
  if (x === "::" || x === "::1") return true;
  if (/^f[cd]/.test(x)) return true;          // unique local
  if (/^fe[89ab]/.test(x)) return true;       // link-local
  const mapped = x.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return ipv4Privato(mapped[1]) ?? true;
  // L'URL normalizza `::ffff:127.0.0.1` in `::ffff:7f00:1`: stessa cosa in esadecimale.
  const hex = x.match(/::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const [p, q] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
    return ipv4Privato(`${p >> 8}.${p & 255}.${q >> 8}.${q & 255}`) ?? true;
  }
  return false;
}

/** `null` se l'indirizzo si può leggere, altrimenti il motivo. */
export function indirizzoPubblico(grezzo: string): string | null {
  let u: URL;
  try { u = new URL(String(grezzo ?? "").trim()); } catch { return "indirizzo non valido"; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "solo indirizzi http o https";
  if (u.username || u.password) return "indirizzo con credenziali dentro";
  if (u.port && u.port !== "80" && u.port !== "443") return "porta non standard";
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!h) return "indirizzo senza host";
  if (HOST_VIETATI.test(h) || SUFFISSI_VIETATI.some((s) => h.endsWith(s))) return "indirizzo interno";
  // Un numero nudo (`http://2130706433`) è un IPv4 scritto in un'altra forma.
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return "indirizzo IP in forma numerica";
  const v4 = ipv4Privato(h);
  if (v4 === true) return "indirizzo IP privato";
  const v6 = ipv6Privato(h);
  if (v6 === true) return "indirizzo IP privato";
  if (v4 === null && v6 === null && !h.includes(".")) return "nome senza dominio";
  return null;
}

/**
 * `fetch` verso un indirizzo pubblico, seguendo i redirect a mano (al massimo
 * cinque) e ricontrollando ogni tappa. Lancia con il motivo se un indirizzo
 * non passa: chi chiama ha già un ramo d'errore.
 */
export async function fetchPubblico(url: string, init: RequestInit = {}, maxRedirect = 5): Promise<Response> {
  let corrente = url;
  for (let i = 0; i <= maxRedirect; i++) {
    const no = indirizzoPubblico(corrente);
    if (no) throw new Error(`${no}: non lo leggo`);
    const r = await fetch(corrente, { ...init, redirect: "manual" });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      corrente = new URL(r.headers.get("location") as string, corrente).toString();
      continue;
    }
    return r;
  }
  throw new Error("troppi redirect");
}
