import { CASA } from "@/lib/wizzad/casa";
import { NextResponse } from "next/server";
import { perimetroChiuso } from "@/lib/perimetro";
import { getServerSupabase } from "@/lib/supabase";
import { COOKIE_SESSIONE, DURATA_GIORNI, firma, segretoSessione } from "@/lib/sessione";
import { moduliEffettivi } from "@/lib/moduli";
import { utenteCorrente } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { ruoloPiuAlto } from "@/lib/ruoli";

export const dynamic = "force-dynamic";

// L'accesso.
//
// Due passaggi distinti, e la separazione è il punto:
//
// 1. **chi sei** lo dice Supabase Auth: la password viene verificata da lui,
//    noi non la vediamo, non la salviamo e non la sappiamo confrontare;
// 2. **cosa puoi fare** lo dice `account_members`: ruolo e brand di partenza.
//
// Un utente che esiste in Supabase ma non è in `account_members` non entra:
// avere una password non è avere un posto.

type Corpo = { email?: string; password?: string };

export async function POST(req: Request) {
  const { email, password } = (await req.json().catch(() => ({}))) as Corpo;
  if (!email || !password) {
    return NextResponse.json({ ok: false, error: "Email e password sono obbligatorie" }, { status: 400 });
  }

  const segreto = segretoSessione();
  if (!segreto) {
    return NextResponse.json({
      ok: false,
      error: "Manca HERMES_EXECUTOR_SECRET (o SESSIONE_SECRET) nelle variabili d'ambiente: senza, le sessioni non si possono firmare.",
    }, { status: 500 });
  }

  const url = process.env.SUPABASE_URL;
  // La chiave pubblicabile è quella giusta per l'accesso. Se non c'è, la
  // service role funziona come apikey su questo endpoint e resta comunque
  // server-side — ma va impostata SUPABASE_ANON_KEY appena possibile.
  const apikey = process.env.SUPABASE_ANON_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !apikey) {
    return NextResponse.json({ ok: false, error: "Config Supabase mancante" }, { status: 500 });
  }

  // 1. la password la verifica Supabase
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });

  if (!r.ok) {
    const dettaglio = await r.json().catch(() => ({}));
    const msg = String((dettaglio as { error_description?: string; msg?: string }).error_description
      ?? (dettaglio as { msg?: string }).msg ?? "Credenziali non valide");
    // Nessun dettaglio su quale metà è sbagliata: è la regola.
    await registra({ attore: email, azione: "accesso_negato", esito: "negato",
                     dettaglio: { motivo: "credenziali" }, ip: ipDi(req) });
    return NextResponse.json({ ok: false, error: msg.includes("Invalid") ? "Email o password non validi" : msg }, { status: 401 });
  }

  // 2. il posto lo dice il database — e i posti possono essere più d'uno:
  //    la stessa persona può stare su due account con ruoli diversi.
  const supabase = getServerSupabase();
  const { data: membri, error } = await supabase
    .from("account_members")
    .select("role, account_id, accounts(brand, name, status, plan)")
    .ilike("email", email.trim());

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  if (!membri || !membri.length) {
    await registra({ attore: email, azione: "accesso_negato", esito: "negato",
                     dettaglio: { motivo: "nessun posto" }, ip: ipDi(req) });
    return NextResponse.json({
      ok: false,
      error: "Questo utente non è associato a nessun account. Va aggiunto in account_members.",
    }, { status: 403 });
  }

  // La join annidata torna una lista anche quando la relazione è a uno:
  // normalizzo qui invece di fidarmi della forma.
  type Acc = { brand: string; name: string; status: string; plan?: string };
  const accountDi = (m: unknown): Acc | null => {
    const rel = (m as { accounts?: Acc[] | Acc | null }).accounts;
    return Array.isArray(rel) ? rel[0] ?? null : rel ?? null;
  };

  // Il ruolo più alto vince: se sei superadmin da qualche parte, lo sei.
  //
  // `membri[0].role` era un bug silenzioso: la query non ha un `order by`,
  // quindi con due posti — owner su un brand, coach su un altro — il ruolo
  // che arrivava era quello che il database restituiva per primo. Un confine
  // che dipende dall'ordine di una query non è un confine.
  const ruolo = ruoloPiuAlto(membri.map((m) => m.role)) ?? "member";
  const superadmin = ruolo === "superadmin";
  // A perimetro chiuso chi è ospite o coach non ha stanze (procedure e
  // delivery sono fuori): non si firma un biglietto per una casa che non
  // risponde. Stessa frase di un account sospeso, nessun dettaglio in più.
  if ((ruolo === "ospite" || ruolo === "coach") && perimetroChiuso()) {
    return NextResponse.json({ ok: false, error: "Account sospeso" }, { status: 403 });
  }

  const attivi = membri
    .map((m) => ({ ruolo: m.role, acc: accountDi(m) }))
    .filter((x): x is { ruolo: string; acc: Acc } => !!x.acc && x.acc.status === "active");

  if (!attivi.length && !superadmin) {
    return NextResponse.json({ ok: false, error: "Account sospeso" }, { status: 403 });
  }

  const brands = [...new Set(attivi.map((x) => x.acc.brand))];
  const account = attivi[0]?.acc ?? null;

  // I moduli del piano del brand di partenza, firmati nel biglietto: sono
  // quello che il middleware controllera' a ogni richiesta, senza database.
  const moduli = await (async () => {
    const piano = account?.plan ?? "pro";
    const [bp, acc] = await Promise.all([
      supabase.from("billing_plans").select("moduli").eq("slug", piano).maybeSingle(),
      // Lo sblocco per singolo account, deciso dal superadmin: vince sul piano.
      account?.brand
        ? supabase.from("accounts").select("moduli").eq("brand", account.brand).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    return [...moduliEffettivi(
      piano,
      (bp.data as { moduli: string[] } | null)?.moduli,
      (acc.data as { moduli: string[] } | null)?.moduli,
    )];
  })();

  const exp = Math.floor(Date.now() / 1000) + DURATA_GIORNI * 86400;
  const biglietto = await firma(
    { email: email.trim().toLowerCase(), ruolo, brand: account?.brand ?? null, brands, moduli, exp },
    segreto,
  );

  await registra({ brand: account?.brand ?? null, attore: email.trim().toLowerCase(), ruolo,
                   azione: "accesso", oggetto: account?.brand ?? null,
                   dettaglio: { brands }, ip: ipDi(req) });

  // Il superadmin entra dalla plancia: è la sua schermata, non un di più.
  // Chi ha un posto su più account passa da `/scegli`, che serve esattamente a
  // questo: prima nessuno ci arrivava, e la scelta veniva fatta al posto suo
  // prendendo il primo account dell'elenco.
  // Ognuno a casa propria: l'ospite alle procedure a cui è stato invitato,
  // il coach ai suoi studenti. Mandarli alla panoramica significherebbe
  // rimbalzarli subito, e un rimbalzo all'accesso sembra un accesso rotto.
  const destinazione = ruolo === "superadmin" ? "/admin"
    : ruolo === "ospite" ? "/procedure"
    : ruolo === "coach" ? "/coach"
    : brands.length > 1 ? "/scegli"
    : perimetroChiuso() ? CASA : "/panoramica";
  const risposta = NextResponse.json({ ok: true, ruolo, brand: account?.brand ?? null, destinazione });
  risposta.cookies.set(COOKIE_SESSIONE, biglietto, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURATA_GIORNI * 86400,
  });
  // Il brand attivo segue l'utente: senza, resterebbe quello di chi ha usato
  // il browser prima.
  if (account?.brand) {
    risposta.cookies.set("jarvis_brand", account.brand, { path: "/", maxAge: DURATA_GIORNI * 86400, sameSite: "lax" });
  }
  return risposta;
}

/** Uscire: si butta il biglietto. Nessuno stato da invalidare altrove. */
export async function DELETE(req: Request) {
  const io = await utenteCorrente();
  if (io) await registra({ brand: io.brand, attore: io.email, ruolo: io.ruolo, azione: "uscita", ip: ipDi(req) });
  const risposta = NextResponse.json({ ok: true });
  risposta.cookies.set(COOKIE_SESSIONE, "", { path: "/", maxAge: 0 });
  return risposta;
}
