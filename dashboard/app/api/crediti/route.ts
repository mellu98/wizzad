import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { apriIntento, richiedi, modoCrediti, type TipoRichiesta } from "@/lib/crediti";
import { registra } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Quello che il cliente può fare dalla pagina Crediti.
 *
 * `checkout`  → scrive l'intento e restituisce dove andare a pagare
 * `richiesta` → deposita una richiesta che decide il CEO
 *
 * Il brand NON arriva dal browser: si legge dalla sessione. Un id che arriva
 * dal client non è un confine, e qui il confine separa il portafoglio di un
 * cliente da quello di un altro.
 */

type Corpo = { azione?: "checkout" | "richiesta"; pack?: string; tipo?: string; nota?: string };

const TIPI: TipoRichiesta[] = ["passa_a_jarvis", "torna_a_chiave", "ricarica_manuale"];

export async function POST(req: Request) {
  const sessione = await utenteCorrente();
  if (!sessione) return NextResponse.json({ ok: false, error: "serve l'accesso" }, { status: 401 });

  const BRAND = await brandAttivo();
  let b: Corpo;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  if (b.azione === "richiesta") {
    const tipo = TIPI.find((t) => t === b.tipo);
    if (!tipo) return NextResponse.json({ ok: false, error: "richiesta non riconosciuta" }, { status: 400 });
    const esito = await richiedi({ brand: BRAND, tipo, nota: b.nota ?? null, email: sessione.email });
    if (!esito.ok) return NextResponse.json(esito, { status: 500 });
    // Nel registro finisce anche la richiesta gia' aperta: sapere che qualcuno
    // ha ripremuto e' un'informazione — vuol dire che sta ancora aspettando.
    await registra({
      brand: BRAND, azione: "crediti_richiesta", attore: sessione.email, ruolo: sessione.ruolo,
      oggetto: tipo, dettaglio: { gia_aperta: esito.gia === true },
    });
    return NextResponse.json(esito);
  }

  // Comprare crediti ha senso solo se le generazioni girano sul nostro pool:
  // in modo «chiave tua» il fornitore lo paga il cliente, e un saldo qui non
  // verrebbe consumato da niente. Si dice, invece di vendere qualcosa che non
  // si consuma.
  if ((await modoCrediti(BRAND)) !== "jarvis") {
    return NextResponse.json({
      ok: false,
      error: "Questo account paga il fornitore con la propria chiave: i crediti wizzadd.ai non verrebbero consumati da niente. Chiedi il passaggio ai crediti wizzadd.ai e li attiviamo.",
    }, { status: 409 });
  }

  const pack = String(b.pack ?? "").trim();
  if (!pack) return NextResponse.json({ ok: false, error: "manca il pacchetto" }, { status: 400 });

  const esito = await apriIntento({ brand: BRAND, packSlug: pack, email: sessione.email });
  if (!esito.ok) return NextResponse.json(esito, { status: 400 });

  await registra({
    brand: BRAND, azione: "crediti_checkout", attore: sessione.email, ruolo: sessione.ruolo,
    oggetto: pack, dettaglio: { riferimento: esito.riferimento, whop_collegato: !!esito.url },
  });
  return NextResponse.json(esito);
}
