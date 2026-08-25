import { NextResponse } from "next/server";
import { avviaPilota, statoPilota } from "@/lib/studio/pilota";
import { accodaProgetto } from "@/lib/studio/coda";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La prova pilota di un'ad appena creata.
//
// Tre azioni, e sono i tre momenti di una decisione: si prova (una immagine),
// si guarda (stato), si procede (il resto). L'ordine non è un dettaglio — è
// ciò che sposta la scoperta di un errore da dopo venti pagamenti a dopo uno.
export async function POST(req: Request) {
  let body: { azione?: string; progetto_id?: number; rifai?: boolean; fase?: "frame" | "tutto" };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  if (body.azione === "avvia") {
    const r = await avviaPilota(pid, { rifai: body.rifai === true });
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }

  if (body.azione === "stato") {
    const s = await statoPilota(pid);
    return s
      ? NextResponse.json({ ok: true, ...s })
      : NextResponse.json({ ok: false, error: "L'ad non ha scene" }, { status: 404 });
  }

  if (body.azione === "procedi") {
    // Il default è `frame` e non `tutto`, di proposito: la revisione che salta
    // il conto più grosso è quella fra i frame e le clip — otto immagini da
    // rivedere costano centesimi, otto clip mezzo euro l'una. Il pilota
    // sposta indietro la prima verifica, non toglie la seconda.
    const r = await accodaProgetto(pid, { fase: body.fase === "tutto" ? "tutto" : "frame" });
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}
