import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { contestoDi, costiDi, MOTIVO_VECCHIA_SRV } from "@/lib/wizzad/scena-server";
import { generaImmagineScena } from "@/lib/studio/genera-scena";
import { costoCandidati, dopoTenere, puoiTenere, quantiCandidati } from "@/lib/wizzad/scene-avanzate";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

// D3: da 2 a 4 fotogrammi della stessa scena, poi «tieni questo». I candidati
// non toccano la scena: restano in libreria (op «candidato») finché uno non
// viene scelto. `preventivo` dice il costo e non spende; `genera` spende solo
// con `conferma_euro` uguale al preventivo che la persona ha letto.
export async function POST(req: Request) {
  let b: { azione?: string; scena_id?: number; n?: number; conferma_euro?: number; asset_id?: number };
  try { b = await req.json(); } catch { return no("JSON non valido"); }
  const sid = Number(b.scena_id);
  if (!sid) return no("scena_id mancante");
  const c = await contestoDi({ scenaId: sid });
  if ("errore" in c) return no(c.errore, c.status);
  if (c.vecchia) return no(MOTIVO_VECCHIA_SRV, 409);
  const s = c.scene.find((x) => x.id === sid);
  if (!s) return no("Questa non è una scena madre dell'ad.", 404);
  if (c.ripresa) return no("La ripresa unica parte dal volto, non da un fotogramma: qui non ci sono fotogrammi da scegliere.", 409);
  const sb = getServerSupabase();

  if (b.azione === "preventivo" || b.azione === "genera") {
    const n = quantiCandidati(b.n);
    const costi = await costiDi(c);
    const totale = costoCandidati(costi.immagine, n);
    if (b.azione === "preventivo") return NextResponse.json({ ok: true, n, euro_uno: costi.immagine, euro: totale });
    if (totale == null) return no("Non so dire quanto costa: niente è partito.");
    if (typeof b.conferma_euro !== "number" || Math.abs(b.conferma_euro - totale) > 0.005) return no("Il preventivo è cambiato o manca la conferma: rileggilo e conferma di nuovo.", 409);
    const partiti: number[] = [];
    let errore: string | null = null;
    for (let k = 0; k < n; k++) {
      const r = await generaImmagineScena(sid, { candidato: true });
      if (!r.ok) { errore = r.error; break; }
      partiti.push(Number(r.job_id));
    }
    if (!partiti.length) return no(errore ?? "Non è partito niente.");
    return NextResponse.json({ ok: true, partiti: partiti.length, chiesti: n, job_ids: partiti, avviso: errore ? `Ne sono partiti ${partiti.length} su ${n}: ${errore}` : null });
  }

  if (b.azione === "tieni") {
    const { data } = await sb.from("studio_assets").select("id, url, scene_id, op").eq("id", Number(b.asset_id)).eq("brand", c.brand).maybeSingle();
    const cand = data as { id: number; url: string; scene_id: number | null; op: string | null } | null;
    const err = puoiTenere(cand, sid);
    if (err) return no(err, 400);
    const eff = dopoTenere(s, cand!.url);
    if (eff.cambia) {
      const up = await sb.from("studio_scenes").update({ start_image_url: cand!.url, updated_at: new Date().toISOString() }).eq("id", sid).eq("brand", c.brand).select("start_image_url");
      if (up.error || !up.data?.length) return no(up.error?.message ?? "Non si è salvato.", 500);
    }
    return NextResponse.json({ ok: true, start_image_url: cand!.url, clipVecchia: eff.clipVecchia });
  }

  return no("Azione sconosciuta.");
}
