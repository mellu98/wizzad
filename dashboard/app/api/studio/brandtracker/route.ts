import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { studiaAd, fotografa } from "@/lib/studio/brandtracker";
import { haFunzione } from "@/lib/funzioni";
import { RELAZIONI } from "@/lib/studio/reftracker-conti";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il Brandtracker: brand seguiti, loro ads, fotografie e letture.
//
// Ogni scrittura passa da qui e porta il brand attivo: le tabelle `ref_*` sono
// brand-scoped come tutto il resto, e un'ad di riferimento di un cliente non
// deve comparire nel tracker di un altro.

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const testo = (k: string) => (body[k] as string)?.trim() || null;

  // Il gate sta sulla ROTTA e non sui bottoni: un tasto sparito lascia
  // credere che la funzione non esista, un no dichiarato dice che esiste e
  // come si prende. `metatracker` era un'etichetta scritta nei piani che non
  // accendeva niente — è questa la funzione che nominava.
  if (!(await haFunzione("metatracker", BRAND))) {
    return NextResponse.json({
      ok: false,
      error: "Il Brandtracker è dei piani con il metatracker. Col tuo piano puoi comunque partire da un'ad che hai visto tu: incollala in Statiche in blocco o nel wizard di una nuova ad.",
    }, { status: 403 });
  }

  try {
    // ── Un brand da seguire ────────────────────────────────────────────────
    if (azione === "brand_crea") {
      const nome = String(body.nome ?? "").trim();
      if (!nome) return NextResponse.json({ ok: false, error: "Serve il nome del brand" }, { status: 400 });
      // La relazione arriva dal browser, quindi si valida contro il catalogo:
      // un valore inventato non fallirebbe — finirebbe nel conto sbagliato, e
      // un angolo di un indiretto letto come diretto e' esattamente
      // l'informazione che questa colonna esiste per non perdere.
      const rel = RELAZIONI.some((r) => r.id === body.relazione) ? String(body.relazione) : "diretto";
      const { data, error } = await supabase.from("ref_brands").insert({
        brand: BRAND, nome, sito: testo("sito"), mercato: testo("mercato"),
        library_url: testo("library_url"), perche: testo("perche"),
        relazione: rel, categoria: testo("categoria"),
      }).select("id").single();
      if (error) {
        // 23505 = lo stesso brand è già seguito. Dirlo è più utile di
        // crearne un secondo con lo stesso nome e due storie separate.
        if (error.code === "23505") return NextResponse.json({ ok: false, error: `«${nome}» è già fra i brand seguiti.` }, { status: 409 });
        throw error;
      }
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "brand_aggiorna") {
      const id = Number(body.id);
      const patch: Record<string, unknown> = {};
      for (const c of ["nome", "sito", "mercato", "library_url", "perche", "categoria"]) {
        if (c in body) patch[c] = testo(c);
      }
      if ("relazione" in body && RELAZIONI.some((r) => r.id === body.relazione)) {
        patch.relazione = String(body.relazione);
      }
      if ("attivo" in body) patch.attivo = body.attivo !== false;
      const { error } = await supabase.from("ref_brands").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "brand_elimina") {
      const id = Number(body.id);
      const { error } = await supabase.from("ref_brands").delete().eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      const { data } = await supabase.from("ref_brands").select("id").eq("id", id).eq("brand", BRAND).maybeSingle();
      return NextResponse.json({ ok: true, verified: !data });
    }

    // ── Un'ad ──────────────────────────────────────────────────────────────
    // Aggiungerla È già la prima fotografia: senza, l'ad nascerebbe con zero
    // avvistamenti e la sua durata non comincerebbe mai a contare.
    if (azione === "ad_crea") {
      const refBrandId = Number(body.ref_brand_id);
      const url = String(body.url ?? "").trim();
      if (!refBrandId || !url) return NextResponse.json({ ok: false, error: "Servono il brand e l'immagine dell'ad" }, { status: 400 });
      const { data: b } = await supabase.from("ref_brands").select("id").eq("id", refBrandId).eq("brand", BRAND).maybeSingle();
      if (!b) return NextResponse.json({ ok: false, error: "Brand seguito inesistente" }, { status: 404 });

      const { data, error } = await supabase.from("ref_ads").insert({
        brand: BRAND, ref_brand_id: refBrandId, url,
        asset_id: Number(body.asset_id) || null,
        tipo: body.tipo === "video" ? "video" : "statica",
        formato: testo("formato"), titolo: testo("titolo"), destinazione: testo("destinazione"),
        // La data che il CEO dichiara di averla vista per la prima volta: se
        // l'ha notata tre settimane fa, quella durata è già guadagnata.
        prima_vista: testo("prima_vista") ?? undefined,
        fonte: testo("fonte") ?? "manuale", note: testo("note"),
      }).select("id").single();
      if (error) throw error;
      const id = (data as { id: number }).id;
      await fotografa({ brand: BRAND, adId: id, attiva: true, fonte: "creazione" });
      return NextResponse.json({ ok: true, id });
    }

    if (azione === "ad_elimina") {
      const id = Number(body.id);
      const { error } = await supabase.from("ref_ads").delete().eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── La fotografia: gira ancora, oggi? ──────────────────────────────────
    if (azione === "fotografa") {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Boolean);
      if (ids.length === 0) return NextResponse.json({ ok: false, error: "Nessuna ad da fotografare" }, { status: 400 });
      const attiva = body.attiva !== false;
      let nuove = 0;
      for (const id of ids) {
        const r = await fotografa({ brand: BRAND, adId: id, attiva, nota: testo("nota") ?? undefined });
        if (r.nuova) nuove += 1;
      }
      return NextResponse.json({
        ok: true, nuove,
        nota: nuove < ids.length ? "Alcune erano già state fotografate oggi: la stessa giornata è la stessa fotografia." : null,
      });
    }

    // ── La lettura: cosa insegna questa ad ─────────────────────────────────
    if (azione === "studia") {
      const id = Number(body.id);
      const { data } = await supabase.from("ref_ads")
        .select("id, url, ref_brands!inner(nome)").eq("id", id).eq("brand", BRAND).maybeSingle();
      const ad = data as { id: number; url: string | null; ref_brands: { nome: string } | { nome: string }[] } | null;
      if (!ad) return NextResponse.json({ ok: false, error: "Ad inesistente" }, { status: 404 });
      // La lettura cara GUARDA l'immagine. Un'ad arrivata dall'archivio non ce
      // l'ha — l'API restituisce una pagina, non il file — e lanciare la
      // lettura su un url vuoto produrrebbe un errore del fornitore invece del
      // motivo vero, che e' governabile in dieci secondi.
      if (!ad.url) {
        return NextResponse.json({
          ok: false,
          error: "Questa ad viene dall'archivio e non ha un'immagine: aprila su Meta, fai una schermata e incollala qui. Il copy c'è già, ma la lettura guarda il creativo.",
        }, { status: 400 });
      }
      const marca = Array.isArray(ad.ref_brands) ? ad.ref_brands[0]?.nome : ad.ref_brands?.nome;
      const r = await studiaAd({ brand: BRAND, adId: ad.id, url: ad.url, marca: marca ?? "" });
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 400 });
      return NextResponse.json({ ok: true, insight: r.insight });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
