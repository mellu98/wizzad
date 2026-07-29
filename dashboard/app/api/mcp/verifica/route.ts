import { NextResponse } from "next/server";
import { verificaToken, gestisciMessaggio } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

// «Ho collegato bene?» — la domanda che ogni setup lascia in sospeso.
//
// Questo endpoint risponde con un fatto invece che con un'istruzione: prende il
// token, lo valida con lo STESSO codice del server MCP, e chiede la lista
// strumenti come farebbe Claude. Se torna un numero, il collegamento funziona.
export async function POST(req: Request) {
  let body: { token?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const token = (body.token ?? "").trim();
  if (!token) return NextResponse.json({ ok: false, error: "Incolla il token da verificare" }, { status: 400 });

  const chiave = await verificaToken(token);
  if (!chiave) {
    return NextResponse.json({
      ok: false,
      error: "Token non valido o revocato. Genera una chiave nuova: quella vecchia non torna più.",
    }, { status: 401 });
  }

  // La stessa chiamata che fa Claude appena si collega.
  const lista = await gestisciMessaggio({ jsonrpc: "2.0", id: 1, method: "tools/list" }, chiave) as
    { result?: { tools?: { name: string }[] } } | null;
  const tools = lista?.result?.tools ?? [];
  const scrittura = chiave.scopes?.includes("write") === true;

  return NextResponse.json({
    ok: true,
    chiave: chiave.name,
    scrittura,
    strumenti: tools.length,
    nomi: tools.map((t) => t.name),
    messaggio: `Collegamento funzionante: la chiave «${chiave.name}» vede ${tools.length} strumenti` +
      (scrittura ? " e può scrivere." : " in sola lettura (gli strumenti di scrittura non compaiono nemmeno)."),
  });
}
