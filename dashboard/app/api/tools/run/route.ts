import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { findTool } from "@/lib/tools/registry";
import { categoriaConcessa } from "@/lib/tools/concesso";
import { runTool } from "@/lib/tools/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST { category, tool, values } — esegue un tool del catalogo e salva la run.
export async function POST(req: Request) {
  let body: { category?: string; tool?: string; values?: Record<string, string>; client_ref?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.category || !body.tool) {
    return NextResponse.json({ ok: false, error: "category e tool richiesti" }, { status: 400 });
  }
  const spec = findTool(body.category, body.tool);
  // Fuori piano (o fuori perimetro) un tool non esiste: stessa risposta.
  if (!spec || !(await categoriaConcessa(body.category, await brandAttivo()))) {
    return NextResponse.json({ ok: false, error: "Tool inesistente" }, { status: 404 });
  }

  // Un brief incompleto NON ferma il lavoro. I campi vuoti si prendono dal
  // brand o li deduce il modello dichiarando cosa ha dedotto: un tool che si
  // rifiuta di partire per una riga non compilata è un tool che non si usa.
  //
  // L'unica eccezione è il MATERIALE — l'ad da smontare, le recensioni da
  // leggere, i numeri da interpretare. Lì non c'è niente da dedurre: senza,
  // il tool inventerebbe l'ad da riscrivere e poi la riscriverebbe.
  const values = body.values ?? {};
  const senzaMateriale = spec.fields
    .filter((f) => f.materiale && !(values[f.name] ?? "").trim())
    .map((f) => f.label);
  if (senzaMateriale.length > 0) {
    return NextResponse.json({
      ok: false,
      error: `Incolla ${senzaMateriale.join(" e ")}: è il materiale su cui lavoro. Tutto il resto, se lo lasci vuoto, lo prendo dal brand.`,
    }, { status: 400 });
  }

  const result = await runTool(spec, values, body.client_ref);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
