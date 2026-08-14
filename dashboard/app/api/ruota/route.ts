import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { estrai, quote, type Premio } from "@/lib/ruota";
import { randomInt } from "node:crypto";

export const dynamic = "force-dynamic";

// Il giro.
//
// L'estrazione avviene QUI e da nessun'altra parte. Il browser riceve il
// premio già deciso e lo anima: una ruota che gira nel client è una ruota che
// si vince aprendo la console.
//
// L'ordine delle operazioni non è estetico — è quello che impedisce di
// regalare due volte lo stesso premio:
//
//   1. si consuma il biglietto, con una condizione sul suo essere ancora
//      libero. Se due richieste arrivano insieme, una sola lo prende;
//   2. si estrae;
//   3. si scala lo stock;
//   4. si scrive il giro con la fotografia delle probabilità di adesso;
//   5. si crea il premio, e solo per i coupon si applica da solo.
//
// Se qualcosa fallisce dopo il punto 1, il biglietto viene restituito.

/** Un numero casuale in [0,1) da sorgente crittografica: `Math.random` non basta per soldi veri. */
function caso(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

export async function POST(req: Request) {
  const io = await utenteCorrente();
  if (!io) return NextResponse.json({ ok: false, error: "Serve una sessione" }, { status: 401 });
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  // 1) Il biglietto. La condizione `is("usato_il", null)` è la serratura: due
  //    richieste in parallelo non possono prendere lo stesso.
  const { data: libero } = await supabase.from("wheel_tickets")
    .select("id").eq("brand", BRAND).is("usato_il", null).order("id").limit(1).maybeSingle();
  const ticket = (libero as { id: number } | null)?.id;
  if (!ticket) {
    return NextResponse.json({
      ok: false,
      error: "Nessun giro disponibile. I giri si guadagnano: ne arriva uno per ogni invito che diventa cliente.",
    }, { status: 400 });
  }
  const preso = await supabase.from("wheel_tickets")
    .update({ usato_il: new Date().toISOString() })
    .eq("id", ticket).is("usato_il", null).select("id").maybeSingle();
  if (!preso.data) {
    return NextResponse.json({ ok: false, error: "Quel giro è appena stato usato." }, { status: 409 });
  }

  const rendi = async (motivo: string, stato = 400) => {
    await supabase.from("wheel_tickets").update({ usato_il: null }).eq("id", ticket);
    return NextResponse.json({ ok: false, error: motivo }, { status: stato });
  };

  try {
    // 2) L'estrazione, sui premi di piattaforma più quelli di questo brand.
    const { data: righe } = await supabase.from("wheel_prizes")
      .select("id, nome, descrizione, tipo, valore_eur, sconto_pct, sconto_periodi, peso, stock, attivo, colore")
      .or(`brand.is.null,brand.eq.${BRAND}`).order("sort");
    const premi = ((righe as Record<string, unknown>[]) ?? []).map((p): Premio => ({
      id: Number(p.id), nome: String(p.nome), tipo: String(p.tipo),
      valore_eur: Number(p.valore_eur), peso: Number(p.peso),
      stock: p.stock === null ? null : Number(p.stock), attivo: !!p.attivo,
    }));
    const dettaglio = Object.fromEntries(((righe as Record<string, unknown>[]) ?? []).map((p) => [Number(p.id), p]));

    const esito = estrai(premi, caso());
    if (!esito.ok) return await rendi(esito.error);
    const vinto = esito.premio;
    const d = dettaglio[vinto.id] as Record<string, unknown>;

    // 3) Lo stock, con la stessa serratura del biglietto: `gt(stock, 0)`. Senza,
    //    l'ultima consulenza si vince due volte.
    if (vinto.stock !== null) {
      const sceso = await supabase.from("wheel_prizes")
        .update({ stock: vinto.stock - 1 }).eq("id", vinto.id).gt("stock", 0).select("id").maybeSingle();
      if (!sceso.data) return await rendi("Quel premio è appena finito. Il giro non è stato consumato.", 409);
    }

    // 4) Il giro, con le probabilità di ADESSO. Cambiare un peso domani non
    //    deve poter riscrivere con che probabilità è uscito questo premio.
    const q = quote(premi);
    const { data: spin } = await supabase.from("wheel_spins").insert({
      brand: BRAND, ticket_id: ticket, prize_id: vinto.id,
      prize_nome: vinto.nome, prize_tipo: vinto.tipo,
      probabilita: Number(vinto.p.toFixed(6)),
      pesi: q.map((x) => ({ id: x.id, nome: x.nome, peso: x.peso, p: Number(x.p.toFixed(6)) })),
      attore: io.email,
    }).select("id").single();
    const spinId = (spin as { id: number } | null)?.id ?? null;

    // 5) Il premio. Il coupon si applica da solo perché è automatizzabile per
    //    intero; due creative e una consulenza le fa una persona, quindi
    //    restano aperte finché qualcuno non le consegna.
    let premioId: number | null = null;
    if (vinto.tipo !== "niente") {
      const { data: pr } = await supabase.from("premi_assegnati").insert({
        brand: BRAND, spin_id: spinId, tipo: vinto.tipo, nome: vinto.nome,
        descrizione: (d?.descrizione as string) ?? null, valore_eur: vinto.valore_eur,
        stato: vinto.tipo === "coupon" ? "riscattato" : "aperto",
        chiuso_il: vinto.tipo === "coupon" ? new Date().toISOString() : null,
      }).select("id").single();
      premioId = (pr as { id: number } | null)?.id ?? null;

      if (vinto.tipo === "coupon" && d?.sconto_pct) {
        await supabase.from("billing_coupons").insert({
          brand: BRAND, percentuale: Number(d.sconto_pct),
          periodi: Number(d.sconto_periodi ?? 1),
          motivo: `ruota: ${vinto.nome}`, origine: "ruota", origine_ref: spinId,
        });
      }
    }

    await registra({
      brand: BRAND, attore: io.email, ruolo: io.ruolo, azione: "ruota_girata",
      oggetto: vinto.nome,
      dettaglio: { spin: spinId, premio: premioId, tipo: vinto.tipo, probabilita: Number(vinto.p.toFixed(6)) },
      ip: ipDi(req),
    });

    return NextResponse.json({
      ok: true, verified: !!spinId,
      premio: {
        id: vinto.id, nome: vinto.nome, tipo: vinto.tipo,
        descrizione: (d?.descrizione as string) ?? null,
        colore: (d?.colore as string) ?? null,
        probabilita: vinto.p,
      },
      // Le probabilità di quel momento tornano al client: chi ha appena perso
      // ha diritto di sapere contro cosa giocava.
      quote: q.map((x) => ({ id: x.id, nome: x.nome, p: x.p })),
    });
  } catch (e) {
    return await rendi((e as Error).message, 500);
  }
}
