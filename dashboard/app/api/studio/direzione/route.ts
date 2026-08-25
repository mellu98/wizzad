import { NextResponse } from "next/server";
import { leggiDirezione, completaProgetto } from "@/lib/studio/direzione";

export const dynamic = "force-dynamic";

// La diagnosi della Direzione, e il gesto che la chiude. La logica sta in
// lib/studio/direzione.ts perché serve anche dove nessuno preme un bottone:
// subito dopo un import o dopo che l'AI ha scritto il copy.
export async function GET(req: Request) {
  const pid = Number(new URL(req.url).searchParams.get("progetto"));
  if (!pid) return NextResponse.json({ ok: false, error: "progetto mancante" }, { status: 400 });
  const letto = await leggiDirezione(pid);
  if (!letto) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  return NextResponse.json({ ok: true, ...letto.diagnosi });
}

export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  if (body.azione !== "completa") return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });

  const esito = await completaProgetto(pid);
  return NextResponse.json({
    ...esito,
    nota: esito.scritte === 0 && esito.resta === 0
      ? "Non manca niente: ogni scena ha già volto, luogo e mani."
      : esito.hostAllineato ? "Chi conduce è stato scritto sul progetto: vale anche per le scene nuove." : undefined,
  });
}
