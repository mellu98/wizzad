import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PREFISSI_SITO } from "@/lib/sito/rotte";

// Basic Auth opzionale: se DASHBOARD_PASSWORD non è impostata la dashboard
// resta aperta (ok in locale, sconsigliato su Vercel: è il tuo P&L).
// Track'em vive sul sito del cliente: lo script e il collector devono
// rispondere al browser di chiunque, senza Basic Auth. Non espongono dati —
// uno serve JavaScript statico, l'altro accetta solo scritture.
const PUBBLICI = ["/api/trackem/script", "/api/trackem/collect"];

// L'MCP ha la sua autenticazione a token: il Basic Auth del browser lo
// bloccherebbe, e Claude Desktop non sa mandarlo. Il prefisso resta comunque
// protetto — semplicemente da una chiave in `mcp_keys` invece che dalla password.
// La vetrina è marketing: statica, senza dati, fatta per essere vista da chi
// NON ha la password. Le sue rotte stanno in un elenco solo (`lib/sito/rotte`),
// condiviso con topbar e dock: una pagina nuova non può essere pubblica qui e
// coperta dall'interfaccia dell'app di là.
const PREFISSI_PUBBLICI = ["/api/mcp", ...PREFISSI_SITO];

// La radice è la vetrina: pubblica per costruzione, come le sue risorse.
const PAGINE_PUBBLICHE = ["/"];

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBBLICI.includes(path) || PAGINE_PUBBLICHE.includes(path)) return NextResponse.next();
  if (PREFISSI_PUBBLICI.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.next();

  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();

  const header = req.headers.get("authorization") ?? "";

  if (header.startsWith("Basic ")) {
    const decoded = atob(header.slice(6));
    const pwd = decoded.slice(decoded.indexOf(":") + 1);
    if (pwd === password) return NextResponse.next();
  }

  return new NextResponse("Autenticazione richiesta", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Jarvis P&L"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
