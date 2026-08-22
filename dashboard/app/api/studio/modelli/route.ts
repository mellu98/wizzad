import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { soloSuperadmin } from "@/lib/auth";
import { vetrina, oltreIlTetto, unisci, tettiDelPiano } from "@/lib/studio/modelli";
import type { Modello, TipoModello } from "@/lib/studio/modelli";

export const dynamic = "force-dynamic";

/**
 * I modelli da risviluppare: card con un video di riferimento.
 *
 * Lettura: chiunque abbia accesso al brand vede le card di piattaforma più le
 * sue, tagliate al tetto del suo piano.
 * Scrittura: solo il superadmin per le card di piattaforma — sono il catalogo
 * che curi tu e valgono per tutti i clienti.
 *
 * Il taglio del piano si fa QUI, non nel browser: un tetto applicato in pagina
 * è un tetto che si aggira con gli strumenti da sviluppatore.
 */

type Corpo = {
  azione?: "crea" | "aggiorna" | "elimina";
  id?: number;
  tipo?: TipoModello;
  nome?: string;
  descrizione?: string | null;
  video_url?: string | null;
  cover_url?: string | null;
  fonte?: string | null;
  flow?: string | null;
  durata_s?: number | null;
  tag?: string[];
  attivo?: boolean;
  sort?: number;
  note?: string | null;
};

const testo = (v: unknown, max = 400): string | null => {
  const t = String(v ?? "").trim();
  return t ? t.slice(0, max) : null;
};

export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const url = new URL(req.url);
  // Il superadmin che sta curando deve vedere anche le bozze senza video:
  // sono il suo lavoro in corso, e nascondergliele renderebbe la pagina
  // di curatela inutilizzabile.
  const tutto = url.searchParams.get("tutto") === "1" && (await soloSuperadmin()).ok;

  const campi = "id, brand, tipo, nome, descrizione, video_url, cover_url, fonte, flow, durata_s, tag, attivo, sort";
  const [piattaformaR, brandR, accR] = await Promise.all([
    supabase.from("studio_modelli").select(campi).is("brand", null),
    supabase.from("studio_modelli").select(campi).eq("brand", BRAND),
    supabase.from("accounts").select("plan").eq("brand", BRAND).maybeSingle(),
  ]);
  if (piattaformaR.error) return NextResponse.json({ ok: false, error: piattaformaR.error.message }, { status: 500 });

  const tutti = unisci(
    (piattaformaR.data as Modello[]) ?? [],
    (brandR.data as Modello[]) ?? [],
  );

  if (tutto) {
    return NextResponse.json({ ok: true, curatela: true, modelli: tutti.sort((a, b) => (a.sort - b.sort) || (a.id - b.id)) });
  }

  // Il tetto viene dal piano dell'account. Piano assente o senza tetti = tutte:
  // un limite che non è stato deciso non è un limite, e mostrare zero card a
  // chi non ha ancora un piano sarebbe un prodotto rotto invece che protetto.
  const piano = (accR.data as { plan: string | null } | null)?.plan ?? null;
  const pianoR = piano
    ? await supabase.from("billing_plans").select("max_modelli_organici, max_modelli_ads").eq("slug", piano).maybeSingle()
    : { data: null };
  const tetti = tettiDelPiano(pianoR.data as { max_modelli_organici: number | null; max_modelli_ads: number | null } | null);

  return NextResponse.json({
    ok: true,
    organici: vetrina(tutti, "organico", tetti.organico),
    ads: vetrina(tutti, "ads", tetti.ads),
    oltre: {
      organico: oltreIlTetto(tutti, "organico", tetti.organico),
      ads: oltreIlTetto(tutti, "ads", tetti.ads),
    },
    tetti,
  });
}

export async function POST(req: Request) {
  // Curare il catalogo è un mestiere solo: le card di piattaforma le vedono
  // tutti i clienti, e chi può scriverle decide cosa vede tutta la piattaforma.
  const g = await soloSuperadmin();
  if (!g.ok) return NextResponse.json({ ok: false, error: g.motivo ?? "non autorizzato" }, { status: 403 });

  const supabase = getServerSupabase();
  let b: Corpo;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  if (b.azione === "elimina") {
    const id = Number(b.id);
    if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_modelli").delete().eq("id", id).is("brand", null);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const nome = testo(b.nome, 120);
  if (!nome) return NextResponse.json({ ok: false, error: "Serve un nome" }, { status: 400 });
  const tipo: TipoModello = b.tipo === "ads" ? "ads" : "organico";

  const campi = {
    tipo, nome,
    descrizione: testo(b.descrizione, 600),
    video_url: testo(b.video_url, 800),
    cover_url: testo(b.cover_url, 800),
    fonte: testo(b.fonte, 200),
    flow: testo(b.flow, 60),
    durata_s: Number(b.durata_s) || null,
    tag: (Array.isArray(b.tag) ? b.tag : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 8),
    // Pubblicare senza video non serve a niente: la card resta una bozza
    // finché il riferimento non c'è, e lo si dice invece di lasciarlo scoprire.
    attivo: b.attivo === true && !!testo(b.video_url, 800),
    sort: Number.isFinite(Number(b.sort)) ? Number(b.sort) : 100,
    note: testo(b.note, 600),
    updated_at: new Date().toISOString(),
  };

  if (b.azione === "aggiorna") {
    const id = Number(b.id);
    if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_modelli").update(campi).eq("id", id).is("brand", null);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id, pubblicata: campi.attivo });
  }

  const { data, error } = await supabase.from("studio_modelli")
    .insert({ ...campi, brand: null }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: (data as { id: number }).id, pubblicata: campi.attivo });
}
