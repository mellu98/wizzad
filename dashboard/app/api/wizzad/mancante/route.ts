import { NextResponse } from "next/server";
import { contestoDi, costiDi } from "@/lib/wizzad/scena-server";
import { pianoMancante } from "@/lib/wizzad/scene-avanzate";
import { accodaProgetto } from "@/lib/studio/coda";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

// D8, «genera quello che manca», per chi si fida. `piano` dice cosa partirebbe
// e quanto costa e non spende; `avvia` mette in coda i fotogrammi e le clip
// mancanti SOLO con `conferma_euro` uguale al totale mostrato. La coda lavora
// dal server: si può chiudere la pagina. Nella ripresa unica (due parti fisse,
// la seconda parte dalla prima) il piano dice qual è il passo successivo e la
// pagina lo avvia con «Fai la ripresa» / «Fai l'allungamento».
export async function POST(req: Request) {
  let b: { azione?: string; ad_id?: number; conferma_euro?: number };
  try { b = await req.json(); } catch { return no("JSON non valido"); }
  const id = Number(b.ad_id);
  if (!id) return no("ad_id mancante");
  const c = await contestoDi({ adId: id });
  if ("errore" in c) return no(c.errore, c.status);
  const costi = await costiDi(c);
  const piano = pianoMancante(c.scene, costi, { ripresa: !!c.ripresa, vecchia: c.vecchia });

  if (b.azione === "piano") return NextResponse.json({ ok: true, ...piano, ripresa: !!c.ripresa });

  if (b.azione === "avvia") {
    if (c.vecchia) return no("Ad fatta prima di wizzad: qui non si rifà.", 409);
    if (c.ripresa) return no("La ripresa unica si avvia una parte alla volta, dalla scena.", 409);
    if (!piano.passi.length) return no("Non manca niente da generare.");
    if (piano.totale == null) return no("Non so dire quanto costa tutto: niente è partito.");
    if (typeof b.conferma_euro !== "number" || Math.abs(b.conferma_euro - piano.totale) > 0.005) return no("Il conto è cambiato o manca la conferma: rileggilo e conferma di nuovo.", 409);
    const r = await accodaProgetto(id);
    return r.ok ? NextResponse.json({ ok: true, immagini: r.immagini, clip: r.clip, totale: r.totale, capienza: r.capienza ?? null }) : no(r.error, 500);
  }
  return no("Azione sconosciuta.");
}
