import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Basic Auth opzionale: se DASHBOARD_PASSWORD non è impostata la dashboard
// resta aperta (ok in locale, sconsigliato su Vercel: è il tuo P&L).
// Track'em vive sul sito del cliente: lo script e il collector devono
// rispondere al browser di chiunque, senza Basic Auth. Non espongono dati —
// uno serve JavaScript statico, l'altro accetta solo scritture.
const PUBBLICI = ["/api/trackem/script", "/api/trackem/collect"];

// L'MCP ha la sua autenticazione a token: il Basic Auth del browser lo
// bloccherebbe, e Claude Desktop non sa mandarlo. Il prefisso resta comunque
// protetto — semplicemente da una chiave in `mcp_keys` invece che dalla password.
// La vetrina è una pagina di marketing: statica, senza dati, fatta per essere
// vista da chi NON ha la password.
const PREFISSI_PUBBLICI = ["/api/mcp", "/sito"];

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBBLICI.includes(path)) return NextResponse.next();
  if (PREFISSI_PUBBLICI.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.next();

  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();

  const header = req.headers.get("authorization") ?? "";

  // La porta principale: chi arriva su / senza credenziali vede la VETRINA,
  // non un prompt di password. L'app si apre da «Entra», che porta alla
  // scelta dell'account. Solo la radice ha questo comportamento: le altre
  // rotte protette chiedono le credenziali come sempre.
  if (path === "/" && !header.startsWith("Basic ")) {
    return NextResponse.redirect(new URL("/sito", req.url));
  }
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
