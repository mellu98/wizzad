import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { accredita, storna } from "@/lib/crediti";

export const dynamic = "force-dynamic";

// Le leve dell'utilizzo: il tetto giornaliero di un tenant e la cassa dei suoi
// crediti. Riservate al superadmin, perché accreditare valore è la stessa cosa
// che stampare soldi — e alzare un tetto è dare il permesso di spenderli.
//
// Ogni movimento passa dal libro mastro: non esiste una via che scriva un
// saldo direttamente, e non deve esistere.

const TIPI = ["acquisto", "bonus", "premio", "rimborso", "correzione"] as const;
type Tipo = (typeof TIPI)[number];

export async function POST(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const io = guardia.sessione;
  const attore = io?.email ?? "superadmin";
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const brand = (body.brand as string) || null;

  try {
    // ── Il tetto giornaliero ────────────────────────────────────────────────
    //
    // Limita la velocità di spesa, non il totale: è il saldo a limitare il
    // totale. Tenerli separati serve a dare la risposta giusta quando una
    // generazione viene rifiutata — «alza il tetto» a chi ha finito i crediti
    // è un consiglio che non funziona.
    if (azione === "tetto") {
      const tetto = Number(body.tetto);
      if (!brand || !(tetto >= 0)) {
        return NextResponse.json({ ok: false, error: "brand e tetto (≥ 0) obbligatori" }, { status: 400 });
      }
      const supabase = getServerSupabase();
      // Origine 'manuale': è una scelta del superadmin, e la spia
      // «tetto fuori piano» deve tacere su una divergenza voluta.
      const { error } = await supabase.from("ai_budget")
        .upsert({ brand, weekly_cap: tetto, origine: "manuale" }, { onConflict: "brand" });
      if (error) throw error;
      // Rilettura: una scrittura non verificata è una speranza.
      const { data } = await supabase.from("ai_budget").select("weekly_cap").eq("brand", brand).maybeSingle();
      await registra({
        brand, attore, ruolo: io?.ruolo ?? "superadmin", azione: "limite_cambiato",
        oggetto: `tetto_ai:${brand}`, dettaglio: { tetto }, ip: ipDi(req),
      });
      return NextResponse.json({
        ok: true, verified: Number((data as { weekly_cap: number } | null)?.weekly_cap ?? -1) === tetto,
      });
    }

    // ── Accredito e storno ──────────────────────────────────────────────────
    if (azione === "accredita" || azione === "storna") {
      const importo = Number(body.importo);
      const tipo = String(body.tipo ?? "correzione") as Tipo;
      if (!brand || !(importo > 0)) {
        return NextResponse.json({ ok: false, error: "brand e importo positivo obbligatori" }, { status: 400 });
      }
      if (!TIPI.includes(tipo)) {
        return NextResponse.json({ ok: false, error: `tipo non valido: ${tipo}` }, { status: 400 });
      }
      const nota = (body.nota as string) || (azione === "storna" ? "storno manuale" : "accredito manuale");
      const r = azione === "storna"
        ? await storna({ brand, importo, tipo, nota, attore })
        : await accredita({ brand, importo, tipo, nota, attore });
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 500 });
      await registra({
        brand, attore, ruolo: io?.ruolo ?? "superadmin", azione: "pagamento_aggiornato",
        oggetto: `crediti:${brand}`,
        dettaglio: { movimento: azione, importo, tipo, nota, saldo: r.saldo }, ip: ipDi(req),
      });
      return NextResponse.json({ ok: true, saldo: r.saldo });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
