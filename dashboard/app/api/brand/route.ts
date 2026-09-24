import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo, brandConsentiti, BRAND_COOKIE, BRAND_DEFAULT } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { moduliEffettivi } from "@/lib/moduli";
import { COOKIE_SESSIONE, firma, segretoSessione } from "@/lib/sessione";
import { registra, ipDi } from "@/lib/audit";
import { perimetroChiuso } from "@/lib/perimetro";

export const dynamic = "force-dynamic";

// Lo switcher del brand attivo.
//
// GET: gli account su cui hai un posto — è la lista del menu in topbar. Il
// superadmin li vede tutti; gli altri vedono i propri, e vedere il nome di un
// tenant che non è tuo è già dire troppo.
//
// POST: cambia il brand attivo scrivendo il cookie. Si accettano solo brand
// che esistono, sono attivi, **e sono tuoi**: un cookie non può inventare un
// tenant né rubarne uno.

type Account = { brand: string; name: string; plan: string; status: string };

export async function GET() {
  const supabase = getServerSupabase();
  const [attivo, consentiti, res] = await Promise.all([
    brandAttivo(),
    brandConsentiti(),
    supabase.from("accounts").select("brand, name, plan, status").eq("status", "active").order("id"),
  ]);
  const tutti = (res.data as Account[]) ?? [];
  const accounts = consentiti === null ? tutti : tutti.filter((a) => consentiti.includes(a.brand));
  const corrente =
    accounts.find((a) => a.brand === attivo) ??
    accounts.find((a) => a.brand === BRAND_DEFAULT) ??
    accounts[0] ??
    null;
  return NextResponse.json({
    ok: true,
    attivo: corrente?.brand ?? attivo,
    piano: corrente?.plan ?? "pro",
    // A perimetro chiuso l'interfaccia monta solo la navigazione dello
    // Studio, qualunque sia il piano: è il middleware a fare il confine, qui
    // si evita soltanto di disegnare link a stanze che non rispondono.
    perimetro: perimetroChiuso() ? "studio" : "completo",
    accounts,
  });
}

export async function POST(req: Request) {
  let body: { brand?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const brand = String(body.brand ?? "").trim();
  if (!/^[a-z0-9_-]{1,32}$/.test(brand)) return NextResponse.json({ ok: false, error: "brand non valido" }, { status: 400 });

  // Il confine prima dell'esistenza: se non è tuo, non deve nemmeno sapere
  // se esiste.
  const consentiti = await brandConsentiti();
  const io = await utenteCorrente();
  if (consentiti !== null && !consentiti.includes(brand)) {
    // Un tentativo di uscire dal proprio recinto vale la pena di saperlo.
    await registra({ brand, attore: io?.email, ruolo: io?.ruolo, azione: "brand_negato",
                     oggetto: brand, esito: "negato", ip: ipDi(req) });
    return NextResponse.json({ ok: false, error: "Questo brand non è nel tuo account" }, { status: 403 });
  }

  const supabase = getServerSupabase();
  const { data } = await supabase.from("accounts").select("brand, name, plan, moduli").eq("brand", brand).eq("status", "active").maybeSingle();
  const acc = data as Account | null;
  if (!acc) return NextResponse.json({ ok: false, error: "Account inesistente o non attivo" }, { status: 404 });

  await registra({ brand, attore: io?.email, ruolo: io?.ruolo, azione: "brand_cambiato", oggetto: brand, ip: ipDi(req) });

  const res = NextResponse.json({ ok: true, attivo: brand, piano: acc.plan, perimetro: perimetroChiuso() ? "studio" : "completo" });

  // Il biglietto si rifirma coi moduli del brand in cui stai entrando: da qui
  // in poi il middleware fa rispettare I SUOI confini — anche al superadmin,
  // che dentro un brand deve vedere quello che vede il cliente, altrimenti
  // «controllo che combaci» non controlla niente.
  if (io) {
    const { data: bp } = await supabase.from("billing_plans")
      .select("moduli").eq("slug", String(acc.plan)).maybeSingle();
    // Lo sblocco per account vince sul piano anche qui: entrando in un brand
    // si prendono i SUOI confini, non quelli del suo listino.
    const moduli = [...moduliEffettivi(
      String(acc.plan),
      (bp as { moduli: string[] } | null)?.moduli,
      (acc as unknown as { moduli?: string[] }).moduli,
    )];
    const biglietto = await firma({ ...io, brand, moduli }, segretoSessione());
    res.cookies.set(COOKIE_SESSIONE, biglietto, {
      path: "/", httpOnly: true, sameSite: "lax",
      maxAge: Math.max(io.exp - Math.floor(Date.now() / 1000), 60),
      secure: process.env.NODE_ENV === "production",
    });
  }
  res.cookies.set(BRAND_COOKIE, brand, {
    path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
