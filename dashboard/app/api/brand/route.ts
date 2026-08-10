import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo, BRAND_COOKIE, BRAND_DEFAULT } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Lo switcher del brand attivo.
//
// GET: gli account reali dal DB, col piano — è la lista del menu in topbar.
// POST: cambia il brand attivo scrivendo il cookie di sessione. Si accettano
// solo brand che esistono in accounts con status active: un cookie non può
// inventare un tenant.

type Account = { brand: string; name: string; plan: string; status: string };

export async function GET() {
  const supabase = getServerSupabase();
  const [attivo, res] = await Promise.all([
    brandAttivo(),
    supabase.from("accounts").select("brand, name, plan, status").eq("status", "active").order("id"),
  ]);
  const accounts = (res.data as Account[]) ?? [];
  const corrente = accounts.find((a) => a.brand === attivo) ?? accounts.find((a) => a.brand === BRAND_DEFAULT) ?? null;
  return NextResponse.json({ ok: true, attivo, piano: corrente?.plan ?? "pro", accounts });
}

export async function POST(req: Request) {
  let body: { brand?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const brand = String(body.brand ?? "").trim();
  if (!/^[a-z0-9_-]{1,32}$/.test(brand)) return NextResponse.json({ ok: false, error: "brand non valido" }, { status: 400 });

  const supabase = getServerSupabase();
  const { data } = await supabase.from("accounts").select("brand, name, plan").eq("brand", brand).eq("status", "active").maybeSingle();
  const acc = data as Account | null;
  if (!acc) return NextResponse.json({ ok: false, error: "Account inesistente o non attivo" }, { status: 404 });

  const res = NextResponse.json({ ok: true, attivo: brand, piano: acc.plan });
  res.cookies.set(BRAND_COOKIE, brand, {
    path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
