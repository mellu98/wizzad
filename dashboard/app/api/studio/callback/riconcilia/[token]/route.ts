import { NextResponse } from "next/server";
import { riconciliaTuttiIBrand } from "@/lib/studio/jobs";
import { tokenCallbackValido } from "@/lib/studio/callback";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// La riconciliazione periodica, su TUTTI i brand.
//
// Il collettore copre il caso normale: il fornitore finisce e ci chiama. Questa
// rotta copre i casi in cui il callback non arriva — una consegna persa, un
// deploy nel mezzo, un task creato prima che il collettore esistesse — e i job
// di un cliente che ha chiuso la scheda e non tornerà a riaprirla.
//
// Sta sotto `/api/studio/callback` di proposito: è lo stesso prefisso escluso
// dal Basic Auth e usa lo stesso token derivato dal segreto di firma, perché ha
// lo stesso problema — la chiama una macchina, che non ha una sessione. Un
// GET per farla richiamare da qualunque scheduler senza corpo da costruire.
//
// Non filtra per brand attivo, e questo è il punto: `aggiornaJobInCorso` lo fa
// (giusto, quando la chiama una pagina), e per questo i job di un altro cliente
// restavano `running` finché qualcuno non apriva *quel* brand.

async function esegui(token: string) {
  if (!tokenCallbackValido(token)) return NextResponse.json({ ok: false }, { status: 404 });
  const r = await riconciliaTuttiIBrand(60);
  return NextResponse.json({ ok: true, ...r });
}

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return esegui((await ctx.params).token);
}

export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return esegui((await ctx.params).token);
}
