import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Le scritture del mercato: aggiungere un concorrente, registrare una
// rilevazione, aprire o chiudere una lezione.
//
// Tutto passa da azioni nominate e da colonne dichiarate: niente SQL dal
// client, come per l'executor di Hermes. La rotta è riservata al superadmin —
// è la sua plancia, non un dato di tenant.

const CAMPI_COMPETITOR = [
  "slug", "nome", "categoria", "mercato", "sito", "fondatore", "descrizione", "modello",
  "prezzo_da", "prezzo_a", "valuta", "prezzo_note", "pubblico", "forza", "debolezza",
  "overlap", "minaccia", "cosa_impariamo", "fonte_url", "verificato_il", "attivo",
] as const;

function ripulisci(input: Record<string, unknown>, campi: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of campi) {
    if (input[k] !== undefined && input[k] !== "") out[k] = input[k];
  }
  return out;
}

export async function POST(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const supabase = getServerSupabase();
  const io = guardia.sessione;
  const traccia = (oggetto: string | null) =>
    registra({ attore: io?.email ?? "superadmin", ruolo: io?.ruolo ?? "superadmin",
               azione: "mercato_scritto", oggetto, dettaglio: { operazione: azione }, ip: ipDi(req) });

  try {
    if (azione === "competitor_salva") {
      const dati = ripulisci(body, CAMPI_COMPETITOR);
      if (!dati.slug || !dati.nome || !dati.categoria) {
        return NextResponse.json({ ok: false, error: "slug, nome e categoria sono obbligatori" }, { status: 400 });
      }
      dati.updated_at = new Date().toISOString();
      const { data, error } = await supabase
        .from("competitors").upsert(dati, { onConflict: "slug" }).select("id, slug").single();
      if (error) throw error;
      // Rilettura: una scrittura non verificata non è una scrittura.
      const { data: riletto } = await supabase.from("competitors").select("*").eq("id", data.id).single();
      await traccia(String(body.slug ?? body.titolo ?? body.competitor_id ?? ""));
      return NextResponse.json({ ok: true, verified: !!riletto, competitor: riletto });
    }

    if (azione === "rilevazione") {
      const riga = {
        competitor_id: Number(body.competitor_id),
        rilevato_il: String(body.rilevato_il || new Date().toISOString().slice(0, 10)),
        prezzo_da: body.prezzo_da === "" || body.prezzo_da === undefined ? null : Number(body.prezzo_da),
        prezzo_a: body.prezzo_a === "" || body.prezzo_a === undefined ? null : Number(body.prezzo_a),
        valuta: (body.valuta as string) || "USD",
        membri: body.membri === "" || body.membri === undefined ? null : Number(body.membri),
        follower: body.follower === "" || body.follower === undefined ? null : Number(body.follower),
        nota: (body.nota as string) || null,
        fonte_url: (body.fonte_url as string) || null,
      };
      if (!riga.competitor_id) {
        return NextResponse.json({ ok: false, error: "competitor_id mancante" }, { status: 400 });
      }
      const { error } = await supabase
        .from("competitor_snapshots").upsert(riga, { onConflict: "competitor_id,rilevato_il" });
      if (error) throw error;

      // Una rilevazione nuova aggiorna anche la scheda: il prezzo corrente è
      // l'ultimo rilevato, altrimenti la tabella e lo storico divergono.
      await supabase.from("competitors").update({
        prezzo_da: riga.prezzo_da, prezzo_a: riga.prezzo_a, valuta: riga.valuta,
        verificato_il: riga.rilevato_il, updated_at: new Date().toISOString(),
      }).eq("id", riga.competitor_id);

      const { data: riletto } = await supabase.from("competitor_snapshots")
        .select("*").eq("competitor_id", riga.competitor_id).eq("rilevato_il", riga.rilevato_il).single();
      await traccia(String(body.slug ?? body.titolo ?? body.competitor_id ?? ""));
      return NextResponse.json({ ok: true, verified: !!riletto, rilevazione: riletto });
    }

    if (azione === "lezione_salva") {
      const riga: Record<string, unknown> = {
        titolo: body.titolo, evidenza: body.evidenza,
        decisione: body.decisione || null,
        stato: body.stato || "aperta",
        competitor_id: body.competitor_id ? Number(body.competitor_id) : null,
        updated_at: new Date().toISOString(),
      };
      if (body.id) riga.id = Number(body.id);
      if (!riga.titolo || !riga.evidenza) {
        return NextResponse.json({ ok: false, error: "titolo ed evidenza sono obbligatori" }, { status: 400 });
      }
      const { data, error } = await supabase.from("mercato_lezioni").upsert(riga).select("*").single();
      if (error) throw error;
      await traccia(String(body.slug ?? body.titolo ?? body.competitor_id ?? ""));
      return NextResponse.json({ ok: true, verified: !!data, lezione: data });
    }

    if (azione === "lezione_stato") {
      const { data, error } = await supabase.from("mercato_lezioni")
        .update({ stato: String(body.stato), updated_at: new Date().toISOString() })
        .eq("id", Number(body.id)).select("id, stato").single();
      if (error) throw error;
      await traccia(String(body.slug ?? body.titolo ?? body.competitor_id ?? ""));
      return NextResponse.json({ ok: true, verified: !!data, lezione: data });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    // L'errore vero, non un fallback gentile.
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
