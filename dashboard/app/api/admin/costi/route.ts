import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { scordaListino } from "@/lib/costi-listino";
import { riconcilia } from "@/lib/costi";
import { csv, num } from "@/lib/costi-conti";

export const dynamic = "force-dynamic";

/**
 * Il costo per tipo di output: export e manutenzione del listino.
 *
 * GET  ?formato=csv        → la tabella costo-per-output, pronta da mandare
 * POST azione=prezzo       → una nuova riga di listino (chiude la precedente)
 * POST azione=riconcilia   → confronta un periodo con la fattura del fornitore
 *
 * Tutto sotto superadmin: qui si vedono i costi di ogni tenant, ed è la stessa
 * ragione per cui la plancia creativa non esiste fuori da /admin.
 */

type Corpo = {
  azione?: "prezzo" | "chiudi_prezzo" | "riconcilia";
  // prezzo
  fornitore?: string; unita?: string;
  prezzo_eur?: number; prezzo_origine?: number; valuta_origine?: string; cambio?: number;
  valid_from?: string; fonte?: string; nota?: string;
  id?: number; valid_to?: string;
  // riconciliazione
  da?: string; a?: string; soglia?: number;
  righe?: { external_id?: string | null; importo?: number; descrizione?: string | null }[];
};

export async function GET(req: Request) {
  const g = await soloSuperadmin();
  if (!g.ok) return NextResponse.json({ ok: false, error: g.motivo ?? "non autorizzato" }, { status: 403 });

  const url = new URL(req.url);
  const supabase = getServerSupabase();
  const quale = url.searchParams.get("tabella") ?? "output";

  const vista = quale === "progetti" ? "v_costo_progetto"
    : quale === "brand" ? "v_costo_brand_mese"
    : quale === "piani" ? "v_margine_piano"
    : "v_costo_output";

  const { data, error } = await supabase.from(vista).select("*");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const righe = (data as Record<string, unknown>[]) ?? [];
  if (url.searchParams.get("formato") !== "csv") {
    return NextResponse.json({ ok: true, righe });
  }
  if (righe.length === 0) {
    return NextResponse.json({ ok: false, error: "Non c'è ancora niente da esportare." }, { status: 404 });
  }

  // Le colonne escono nell'ordine della vista, non in ordine alfabetico: la
  // vista è già scritta per essere letta da sinistra a destra, e riordinarle
  // qui vorrebbe dire mantenere due volte la stessa decisione.
  const colonne = Object.keys(righe[0]);
  const testo = csv(
    colonne,
    righe.map((r) => colonne.map((c) => {
      const v = r[c];
      return typeof v === "number" ? num(v, c.includes("pct") || c.includes("quota") ? 4 : 5) : v;
    })),
  );

  // Il BOM serve a Excel: senza, gli accenti diventano caratteri strani e il
  // primo che apre il file pensa che i dati siano rotti.
  return new NextResponse("﻿" + testo, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="costo-${quale}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

export async function POST(req: Request) {
  const g = await soloSuperadmin();
  if (!g.ok) return NextResponse.json({ ok: false, error: g.motivo ?? "non autorizzato" }, { status: 403 });

  let b: Corpo;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (b.azione === "riconcilia") {
    if (!b.fornitore || !b.da || !b.a) {
      return NextResponse.json({ ok: false, error: "Servono fornitore, data da e data a." }, { status: 400 });
    }
    const righe = (Array.isArray(b.righe) ? b.righe : [])
      .map((r) => ({
        external_id: r.external_id ? String(r.external_id).trim() : null,
        importo: Number(r.importo) || 0,
        descrizione: r.descrizione ? String(r.descrizione).slice(0, 300) : null,
      }))
      .filter((r) => r.importo > 0 || r.external_id);
    if (righe.length === 0) {
      return NextResponse.json({ ok: false, error: "Nessuna riga di fattura leggibile." }, { status: 400 });
    }
    const esito = await riconcilia({
      fornitore: b.fornitore, da: b.da, a: b.a, righe,
      valuta: b.valuta_origine ?? null, cambio: b.cambio ?? null,
      soglia: b.soglia, attore: g.sessione?.email ?? null,
    });
    return NextResponse.json(esito, { status: esito.ok ? 200 : 500 });
  }

  if (b.azione === "chiudi_prezzo") {
    const id = Number(b.id);
    if (!id || !b.valid_to) return NextResponse.json({ ok: false, error: "Servono id e data di fine." }, { status: 400 });
    const { error } = await supabase.from("listino_fornitori").update({ valid_to: b.valid_to }).eq("id", id);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    scordaListino();
    return NextResponse.json({ ok: true });
  }

  // Un prezzo nuovo NON aggiorna quello vecchio: lo affianca con una data di
  // inizio. È tutta la differenza fra avere una storia e riscriverla — il
  // costo di marzo deve restare quello di marzo anche dopo un ritocco ad
  // agosto, o il margine su cui hai deciso un listino non è più verificabile.
  const fornitore = String(b.fornitore ?? "").trim();
  const unita = String(b.unita ?? "credito").trim();
  const prezzo = Number(b.prezzo_eur);
  const da = String(b.valid_from ?? "").trim();
  if (!fornitore || !unita || !(prezzo >= 0) || !/^\d{4}-\d{2}-\d{2}$/.test(da)) {
    return NextResponse.json({ ok: false, error: "Servono fornitore, unità, prezzo e data di inizio (YYYY-MM-DD)." }, { status: 400 });
  }

  // La riga aperta precedente si chiude il giorno prima: due prezzi validi
  // insieme sono due costi per la stessa generazione.
  const giornoPrima = new Date(new Date(da + "T00:00:00Z").getTime() - 86400000).toISOString().slice(0, 10);
  await supabase.from("listino_fornitori")
    .update({ valid_to: giornoPrima })
    .eq("fornitore", fornitore).eq("unita", unita).is("valid_to", null).lt("valid_from", da);

  const { data, error } = await supabase.from("listino_fornitori").insert({
    fornitore, unita, prezzo_eur: prezzo,
    prezzo_origine: b.prezzo_origine ?? null,
    valuta_origine: b.valuta_origine ? String(b.valuta_origine).slice(0, 8) : null,
    cambio: b.cambio ?? null,
    valid_from: da,
    fonte: b.fonte ? String(b.fonte).slice(0, 300) : null,
    nota: b.nota ? String(b.nota).slice(0, 600) : null,
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  scordaListino();
  return NextResponse.json({ ok: true, id: (data as { id: number }).id });
}
