import { NextResponse } from "next/server";
import { tokenCallbackValido } from "@/lib/studio/callback";
import { prendiRender, consegnaRender } from "@/lib/studio/render";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// La porta del WORKER di render: la chiama una macchina, non una persona.
//
// Sta sotto `/api/studio/callback` come il collettore e la riconciliazione,
// per la stessa ragione: stesso prefisso fuori dal gate, stesso token
// derivato dal segreto di firma. Il worker è `scripts/render-worker.mjs`:
// gira su una macchina qualunque con Node e ffmpeg — reclama, renderizza,
// carica l'MP4 con l'upload firmato che riceve qui, consegna.
//
// La consegna non si crede sulla parola: la piattaforma rilegge lo storage
// e accetta solo un MP4 che esiste davvero.

type Corpo = {
  azione?: "prendi" | "consegna";
  nome?: string;
  job_id?: number;
  esito?: "fatto" | "errore";
  errore?: string;
  public_url?: string;
};

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!tokenCallbackValido(token)) return NextResponse.json({ ok: false }, { status: 404 });

  let corpo: Corpo;
  try { corpo = (await req.json()) as Corpo; } catch { corpo = {}; }

  if (corpo.azione === "consegna") {
    const jid = Number(corpo.job_id);
    if (!jid) return NextResponse.json({ ok: false, error: "job_id mancante" }, { status: 400 });
    const r = await consegnaRender(jid, corpo.esito === "fatto" && corpo.public_url
      ? { ok: true, publicUrl: String(corpo.public_url) }
      : { ok: false, errore: String(corpo.errore ?? "errore non dichiarato dal worker") });
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }

  // prendi (default)
  const r = await prendiRender(String(corpo.nome ?? "worker"));
  if (!r.ok) return NextResponse.json(r, { status: 500 });
  if (!r.job) return NextResponse.json({ ok: true, job: null });
  return NextResponse.json({ ok: true, job: r.job, files: r.files, upload: r.upload });
}
