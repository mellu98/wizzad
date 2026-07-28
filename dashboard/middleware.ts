import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Basic Auth opzionale: se DASHBOARD_PASSWORD non è impostata la dashboard
// resta aperta (ok in locale, sconsigliato su Vercel: è il tuo P&L).
// Track'em vive sul sito del cliente: lo script e il collector devono
// rispondere al browser di chiunque, senza Basic Auth. Non espongono dati —
// uno serve JavaScript statico, l'altro accetta solo scritture.
const PUBBLICI = ["/api/trackem/script", "/api/trackem/collect"];

export function middleware(req: NextRequest) {
  if (PUBBLICI.some((p) => req.nextUrl.pathname === p)) return NextResponse.next();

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
