import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { urlPubblico } from "@/lib/archivio";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { pathDelBrand } from "@/lib/wizzad/crea";
import { leggiLink, riconosciFormato } from "@/lib/wizzad/sorgente";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// La sorgente di un'ad: un file già caricato (`path`) oppure un link. Si
// trascrive (ElevenLabs, abbonamento: 0 € di generazione) e si propone il
// formato. Le clip di partenza restano materiale di studio: qui non si salva
// niente, e nessun file di un altro finisce in onda.
export async function POST(req: Request) {
  let body: { path?: string; link?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  let url: string;
  let esterno = false;
  let tipo = "file";
  if (body.path) {
    const path = String(body.path);
    if (!pathDelBrand(path, await brandAttivo())) return NextResponse.json({ ok: false, error: "Il file non è di questo progetto." }, { status: 400 });
    url = urlPubblico(path);
  } else {
    const l = leggiLink(String(body.link ?? ""));
    if (!l.ok) return NextResponse.json({ ok: false, error: l.errore }, { status: 400 });
    if (!l.trascrivibile) return NextResponse.json({ ok: false, error: l.nota ?? "Questo link non si può trascrivere." }, { status: 400 });
    url = l.url; esterno = true; tipo = l.tipo;
  }

  const tr = await trascrivi(url, { linkEsterno: esterno, parlanti: true, eventi: false });
  if (!tr.ok) {
    const come = esterno ? "Scarica il video e caricalo, oppure incolla il copione a mano." : "Puoi incollare il copione a mano.";
    return NextResponse.json({ ok: false, error: `Non sono riuscito a trascriverlo (${tr.error ?? "nessuna risposta"}). ${come}` }, { status: 502 });
  }
  const testo = String(tr.testo ?? "").trim();
  const parlanti = new Set((tr.parole ?? []).map((p) => p.parlante).filter(Boolean)).size || null;
  const analisi = riconosciFormato(testo, { durata: tr.durata ?? null, parlanti, lingua: tr.lingua ?? null });
  return NextResponse.json({ ok: true, tipo, testo, analisi });
}
