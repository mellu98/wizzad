import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { sincronizza, credenziali, chiamateFatte } from "@/lib/adlibrary/client";
import { statoTetto, paesiUtili, statoToken, PAESI_COMMERCIALI } from "@/lib/adlibrary/conti";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// L'Ad Library di Meta dentro il Brandtracker.
//
// `stato` non chiama nessuna API esterna: dice se il collegamento c'è e quante
// chiamate restano nell'ora. Si guarda a costo zero.
// `pagina_aggiungi` registra una pagina Meta da seguire.
// `sincronizza` scarica — ed è l'unica azione che consuma il tetto.

type Corpo = {
  azione?: "stato" | "pagina_aggiungi" | "pagina_togli" | "sincronizza";
  page_id?: string;
  nome?: string;
  paesi?: string[];
  ref_brand_id?: number | null;
  id?: number;
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  let body: Corpo;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "corpo non valido" }, { status: 400 }); }

  if (body.azione === "stato") {
    const cred = await credenziali();
    const tetto = statoTetto(await chiamateFatte(), cred?.tetto);
    const { data: pagine } = await supabase.from("ref_pagine")
      .select("id, page_id, nome, paesi, attiva, ultimo_sync, ultimo_esito, ads_viste")
      .eq("brand", BRAND).order("id");
    // La scadenza del token si legge qui senza chiamare nessuno: e' stata
    // scritta all'ultima verifica. Dirla e' il punto — un token che muore in
    // silenzio si scopre dalla sincronizzazione che smette di funzionare, e
    // quel messaggio manda a cercare nel posto sbagliato.
    return NextResponse.json({
      ok: true, collegata: cred != null, tetto,
      token: cred ? statoToken(cred.scadeIl, new Date().toISOString()) : null,
      pagine: pagine ?? [], paesiValidi: PAESI_COMMERCIALI,
    });
  }

  if (body.azione === "pagina_aggiungi") {
    const pid = String(body.page_id ?? "").trim();
    if (!/^\d{5,}$/.test(pid)) {
      return NextResponse.json({
        ok: false,
        error: "Il page id è il numero della pagina Meta, non il suo nome: si legge nell'URL dell'Ad Library o in «Informazioni sulla pagina».",
      }, { status: 400 });
    }
    const p = paesiUtili(body.paesi?.length ? body.paesi : ["IT"]);
    if (!p.vale) {
      return NextResponse.json({
        ok: false,
        error: `Nessuno dei paesi scelti espone le ads commerciali (${p.muti.join(", ")}): l'archivio le pubblica solo per UE e Regno Unito.`,
      }, { status: 400 });
    }
    const { error } = await supabase.from("ref_pagine").upsert({
      brand: BRAND, page_id: pid, nome: (body.nome ?? "").trim() || null,
      paesi: p.utili, ref_brand_id: body.ref_brand_id ?? null, attiva: true,
    }, { onConflict: "brand,page_id" });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // Rilettura: la scrittura si verifica, non si dà per fatta.
    const { data } = await supabase.from("ref_pagine")
      .select("id, page_id, paesi").eq("brand", BRAND).eq("page_id", pid).maybeSingle();
    return NextResponse.json({ ok: true, verified: data != null, pagina: data, muti: p.muti });
  }

  if (body.azione === "pagina_togli") {
    if (!Number.isFinite(Number(body.id))) {
      return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    }
    const { error } = await supabase.from("ref_pagine")
      .delete().eq("brand", BRAND).eq("id", Number(body.id));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "sincronizza") {
    const { data: pagine } = await supabase.from("ref_pagine")
      .select("page_id, paesi").eq("brand", BRAND).eq("attiva", true).limit(10);
    const righe = (pagine as { page_id: string; paesi: string[] }[] | null) ?? [];
    if (righe.length === 0) {
      return NextResponse.json({
        ok: false,
        error: "Non stai seguendo nessuna pagina Meta: aggiungine una col suo page id.",
      }, { status: 400 });
    }
    // I paesi si uniscono: l'API li accetta insieme, e una chiamata sola per
    // dieci pagine costa un decimo del tetto rispetto a dieci chiamate.
    const paesi = [...new Set(righe.flatMap((r) => r.paesi ?? ["IT"]))];
    const esito = await sincronizza({ pagine: righe.map((r) => r.page_id), paesi });

    if (esito.ok) {
      await supabase.from("ref_pagine")
        .update({ ultimo_sync: new Date().toISOString(), ultimo_esito: `${esito.trovate} ads` })
        .eq("brand", BRAND).in("page_id", righe.map((r) => r.page_id));
    }
    return NextResponse.json(esito, { status: esito.ok ? 200 : 502 });
  }

  return NextResponse.json({ ok: false, error: "azione non riconosciuta" }, { status: 400 });
}
