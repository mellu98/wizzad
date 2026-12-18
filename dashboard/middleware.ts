import { CASA, rimbalzoWizzad } from "@/lib/wizzad/casa";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PREFISSI_SITO } from "@/lib/sito/rotte";
import { COOKIE_SESSIONE, segretoSessione, verifica } from "@/lib/sessione";
import { moduloDiRotta, copreModulo } from "@/lib/moduli";
import { nelPerimetro, perimetroChiuso } from "@/lib/perimetro";

/**
 * Fuori perimetro non esiste niente: un'API risponde 404 (un 403 direbbe che
 * la rotta c'è), una pagina rimanda allo Studio. Nessun corpo, nessun indizio
 * su cosa ci fosse.
 */
function nonEsiste(req: NextRequest, path: string): NextResponse {
  if (path.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "non trovato" }, { status: 404 });
  }
  return NextResponse.redirect(new URL(CASA, req.url));
}

/**
 * Confronto a tempo costante: con `===` il tempo di risposta dice quanti
 * caratteri iniziali della password sono giusti. Sull'edge non c'è
 * `node:crypto`, quindi si scorre tutto sempre, qualunque sia la differenza.
 */
function uguali(a: string, b: string): boolean {
  const n = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Per chi non ha lo Studio (ospite, coach) a perimetro chiuso non c'è una casa. */
function sospeso(path: string): NextResponse {
  if (path.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "non trovato" }, { status: 404 });
  }
  return new NextResponse("Questa area non è disponibile.", {
    status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// Chi entra, e da dove.
//
// Track'em vive sul sito del cliente: lo script e il collector devono
// rispondere al browser di chiunque. Non espongono dati — uno serve
// JavaScript statico, l'altro accetta solo scritture.
const PUBBLICI = ["/api/trackem/script", "/api/trackem/collect"];

// Il webhook di Whop lo chiama Whop, che non ha una sessione. Non è aperto: ha
// la sua autenticazione, ed è più forte di una password — ogni richiesta porta
// una firma HMAC sul corpo esatto, e senza segreto configurato la rotta
// rifiuta tutto invece di fidarsi.
const FIRMATI = ["/api/webhooks/whop"];

// L'MCP ha la sua autenticazione a token: Claude Desktop non sa mandare altro.
// La vetrina è marketing: statica, senza dati, fatta per chi NON ha accesso.
// Le sue rotte stanno in un elenco solo (`lib/sito/rotte`), condiviso con
// topbar e dock: una pagina nuova non può essere pubblica qui e coperta
// dall'interfaccia dell'app di là.
// Il collettore dello Studio: lo chiama KIE a generazione finita, e KIE non ha
// né cookie né password del browser. Ha la sua autenticazione nel path — un
// token derivato dal segreto di firma — e non restituisce dati: accetta un
// `taskId` e va a chiedere al fornitore com'è andata.
// I cron li chiama lo scheduler di Vercel, che non ha una sessione: senza
// questa esclusione il gate rispondeva 401 PRIMA del loro controllo, e
// l'erogazione non sarebbe mai potuta girare nemmeno con CRON_SECRET a posto.
// Ogni rotta cron fa rispettare da sé il suo segreto (lib/cron-auth.ts), e
// senza CRON_SECRET rifiutano tutte: lavorano per conto di tutti i brand.
const PREFISSI_PUBBLICI = ["/api/mcp", "/api/auth", "/api/studio/callback", "/api/cron", ...PREFISSI_SITO];

// La radice è la vetrina: pubblica per costruzione.
const PAGINE_PUBBLICHE = ["/"];

// Dove può arrivare un ospite: le procedure, e la rotta che le serve. Basta.
// Un elenco chiuso e non un elenco di divieti, perché i divieti dimenticano
// sempre la pagina scritta dopo.
const OSPITE_PUO = ["/procedure", "/api/kb"];

// Il coach: i suoi studenti, e il manuale che gli serve per condurre. Il
// manuale è dentro le procedure, quindi il suo elenco contiene quello
// dell'ospite più il proprio — e non il contrario: un ospite invitato a una
// cartella di documenti non deve vedere gli studenti di nessuno.
const COACH_PUO = ["/coach", "/api/coach", ...OSPITE_PUO];

/**
 * L'interruttore dell'accesso per utente.
 *
 * Deve essere esplicito, e il motivo è concreto: il segreto di firma esiste
 * già in produzione (lo usa l'executor), quindi dedurre da lì che l'accesso
 * sia configurato chiuderebbe fuori il primo giorno, prima che esista un
 * utente con cui rientrare. Si accende quando hai creato il tuo utente e hai
 * provato che l'accesso funziona — non un minuto prima.
 */
const chiuso = () => process.env.ACCESSO_UTENTE === "1";

/**
 * Il codice d'invito viaggia nell'URL e va ricordato subito.
 *
 * Sta qui e non nella pagina perche' la vetrina e' statica: catturarlo in un
 * componente significherebbe renderla dinamica per tutti, e chi arriva da un
 * link d'invito e' una minoranza. Novanta giorni: il tempo fra «ho visto il
 * link di un amico» e «apro l'account» si misura in settimane, non in ore.
 */
function ricordaInvito(req: NextRequest, res: NextResponse): NextResponse {
  const ref = req.nextUrl.searchParams.get("ref");
  if (!ref || req.cookies.get("jarvis_ref")?.value === ref) return res;
  res.cookies.set("jarvis_ref", ref.slice(0, 24).toUpperCase(), {
    path: "/", maxAge: 60 * 60 * 24 * 90, sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (FIRMATI.includes(path)) return NextResponse.next();
  if (PUBBLICI.includes(path) || PAGINE_PUBBLICHE.includes(path)) {
    return ricordaInvito(req, NextResponse.next());
  }
  if (PREFISSI_PUBBLICI.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.next();

  // 0. Il perimetro (lib/perimetro.ts): prima di sessione, password e ruoli.
  //    Vale per chiunque — superadmin, password di emergenza, ambiente aperto
  //    — perché quello che c'è fuori (ordini, clienti, margini, compensi,
  //    trascrizioni) non deve rispondere a nessuno finché non viene riaperto.
  if (!nelPerimetro(path)) return nonEsiste(req, path);

  // 1. La sessione per utente è la strada normale, e vale sempre — anche
  //    prima che l'interruttore sia acceso, così la puoi provare davvero.
  const sessione = await verifica(req.cookies.get(COOKIE_SESSIONE)?.value, segretoSessione());
  if (sessione) {
    // L'ospite: invitato a delle procedure, non al software.
    //
    // È il confine più stretto del sistema, e vive QUI perché è l'unico posto
    // che sta davanti a tutto: una pagina dimenticata, una rotta scritta
    // domani, un link vecchio in una email finiscono comunque di fronte a
    // questa riga. Il permesso sul singolo spazio lo decide poi `lib/kb`;
    // questa è la porta di casa, quello è la porta della stanza.
    // A perimetro chiuso l'ospite e il coach non hanno stanze: le procedure
    // e il delivery sono fuori. Non si rimbalza fra due redirect: si chiude.
    if ((sessione.ruolo === "ospite" || sessione.ruolo === "coach") && perimetroChiuso()) {
      return sospeso(path);
    }

    if (sessione.ruolo === "ospite" && !OSPITE_PUO.some((p) => path === p || path.startsWith(p + "/"))) {
      if (path.startsWith("/api/")) {
        return NextResponse.json({ ok: false, error: "accesso limitato alle procedure" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/procedure", req.url));
    }

    // Il coach: gli studenti che segue e il manuale con cui li segue. Non il
    // P&L, non lo Studio, non gli altri coach, non i compensi — nemmeno i
    // propri: quelli si guardano insieme a chi paga, non in autonomia.
    if (sessione.ruolo === "coach" && !COACH_PUO.some((p) => path === p || path.startsWith(p + "/"))) {
      if (path.startsWith("/api/")) {
        return NextResponse.json({ ok: false, error: "accesso limitato al delivery" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/coach", req.url));
    }

    // La plancia superadmin è solo del superadmin, anche indovinando l'URL.
    if (path.startsWith("/admin") && sessione.ruolo !== "superadmin") {
      return NextResponse.redirect(new URL(perimetroChiuso() ? CASA : "/panoramica", req.url));
    }

    // Per chi ha solo lo Studio la casa È lo Studio: /panoramica è il salotto
    // del piano completo, e arrivarci — dal logo, da un segnalibro, da un
    // vecchio link — sbatteva il cliente in un guscio che non è il suo, con
    // metriche che il suo piano non ha. I moduli stanno nel biglietto firmato,
    // quindi la decisione non costa una query.
    if (path === "/panoramica" && Array.isArray(sessione.moduli)
        && !copreModulo(sessione.moduli, "numeri") && copreModulo(sessione.moduli, "studio")) {
      return NextResponse.redirect(new URL(CASA, req.url));
    }

    // I moduli del piano, fatti rispettare QUI: un link diretto a /hermes su
    // un piano solo-Studio non deve nemmeno far nascere la pagina. I moduli
    // stanno nel biglietto firmato — niente database sull'edge — e valgono
    // per chiunque, superadmin compreso: dentro un brand si vede quello che
    // vede il cliente. Un biglietto vecchio senza il campo passa: si aggiorna
    // al prossimo login o cambio brand.
    const rimbalzo = rimbalzoWizzad(path);
    if (rimbalzo && sessione.ruolo !== "ospite" && sessione.ruolo !== "coach") {
      return NextResponse.redirect(new URL(rimbalzo, req.url));
    }

    const modulo = moduloDiRotta(path);
    if (modulo && !copreModulo(sessione.moduli, modulo)) {
      if (path.startsWith("/api/")) {
        return NextResponse.json({ ok: false, error: `modulo non incluso nel piano: ${modulo}` }, { status: 403 });
      }
      const casa = sessione.moduli?.includes("studio") ? CASA : "/impostazioni";
      return NextResponse.redirect(new URL(casa, req.url));
    }

    return NextResponse.next();
  }

  // 2. La Basic Auth resta come rete di sicurezza finché esiste la password:
  //    è quello che ti fa rientrare il giorno in cui la sessione non va.
  const password = process.env.DASHBOARD_PASSWORD;
  if (password) {
    const header = req.headers.get("authorization") ?? "";
    if (header.startsWith("Basic ")) {
      const decoded = atob(header.slice(6));
      const pwd = decoded.slice(decoded.indexOf(":") + 1);
      if (uguali(pwd, password)) return NextResponse.next();
    }
  }

  // 3. Accesso per utente acceso: da qui non si passa senza sessione.
  if (chiuso()) {
    if (path.startsWith("/api/")) {
      return NextResponse.json({ ok: false, error: "sessione assente" }, { status: 401 });
    }
    const vai = new URL("/accedi", req.url);
    vai.searchParams.set("da", path);
    return NextResponse.redirect(vai);
  }

  // 4. Interruttore spento ma password impostata: comportamento di prima.
  if (password) {
    return new NextResponse("Autenticazione richiesta", {
      status: 401, headers: { "WWW-Authenticate": 'Basic realm="Jarvis"' },
    });
  }

  // 5. Né sessione, né password, né interruttore: l'ambiente è ancora aperto,
  //    esattamente com'era prima di questa modifica. L'interfaccia lo dichiara
  //    in rosso invece di lasciarlo scoprire.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
