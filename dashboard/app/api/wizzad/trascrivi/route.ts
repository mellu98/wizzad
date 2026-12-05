import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { urlPubblico } from "@/lib/archivio";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { pathDelBrand } from "@/lib/wizzad/crea";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// La trascrizione del video di partenza, prima che l'ad esista: serve al
// passo del copy (stessa struttura, parole nostre). La fa ElevenLabs, coi
// crediti dell'abbonamento. Le clip di partenza restano materiale di studio.
export async function POST(req: Request) {
  let body: { path?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const path = String(body.path ?? "");
  if (!pathDelBrand(path, await brandAttivo())) return NextResponse.json({ ok: false, error: "Il file non è di questo progetto." }, { status: 400 });
  const tr = await trascrivi(urlPubblico(path));
  if (!tr.ok) return NextResponse.json({ ok: false, error: "Non sono riuscito a trascriverlo. Puoi incollare il copione a mano." }, { status: 502 });
  return NextResponse.json({ ok: true, testo: tr.testo ?? "", durata: tr.durata ?? null });
}
