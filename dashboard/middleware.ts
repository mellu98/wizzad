import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Basic Auth opzionale: se DASHBOARD_PASSWORD non è impostata la dashboard
// resta aperta (ok in locale, sconsigliato su Vercel: è il tuo P&L).
export function middleware(req: NextRequest) {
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
