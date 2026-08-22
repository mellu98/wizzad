import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { descriviAmbiente } from "@/lib/studio/coerenza";

export const dynamic = "force-dynamic";

/**
 * Gli ambienti: vestiti + luogo + luce + inquadratura salvati insieme.
 *
 * Un'ad non si scolla perché cambia la faccia — quella la tengono le foto di
 * riferimento — si scolla perché nella clip 7 la camicia è di un altro azzurro,
 * la luce viene dall'altra parte e l'inquadratura è più stretta. Sono quattro
 * cose che nessuno ridichiara a ogni generazione, e il modello non ricorda
 * niente fra una chiamata e l'altra.
 *
 * Salvarle insieme è il punto: un ambiente si sceglie una volta sul progetto e
 * vale per tutte le scene, così venti clip nascono con lo stesso contesto senza
 * che nessuno lo riscriva venti volte.
 *
 * Il LUOGO resta in `studio_luoghi` e qui viene referenziato: lo stesso salotto
 * serve a più combinazioni di vestiti, e duplicarlo significherebbe due luoghi
 * che divergono.
 */

type Corpo = {
  azione?: "crea" | "aggiorna" | "elimina";
  id?: number;
  name?: string;
  luogo_id?: number | null;
  avatar_id?: number | null;
  outfit?: string | null;
  luce?: string | null;
  inquadratura?: string | null;
  reference_urls?: string[];
};

const testo = (v: unknown, max = 400): string | null => {
  const t = String(v ?? "").trim();
  return t ? t.slice(0, max) : null;
};

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const { data, error } = await supabase.from("studio_ambienti")
    .select("id, name, luogo_id, avatar_id, outfit, luce, inquadratura, reference_urls, studio_luoghi(name)")
    .eq("brand", BRAND).order("name");
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // L'anteprima del testo che finirà nel prompt: si legge PRIMA di pagare una
  // generazione, non dopo. È l'unico modo di accorgersi che un campo dice una
  // cosa diversa da quella che si aveva in testa.
  const ambienti = (data ?? []).map((a) => {
    const r = a as typeof a & { studio_luoghi?: { name: string } | null };
    return {
      ...r,
      anteprima: descriviAmbiente({
        nome: r.name, outfit: r.outfit, luce: r.luce,
        inquadratura: r.inquadratura, luogo: r.studio_luoghi?.name ?? null,
      }),
    };
  });
  return NextResponse.json({ ok: true, ambienti });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let b: Corpo;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const azione = b.azione ?? "crea";

  if (azione === "elimina") {
    const id = Number(b.id);
    if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    // Le scene che lo usavano restano: `on delete set null` le sgancia invece
    // di portarsele via. Un'ad già girata non deve sparire perché si è fatto
    // ordine nella libreria degli ambienti.
    const { error } = await supabase.from("studio_ambienti").delete().eq("id", id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const nome = testo(b.name, 80);
  if (!nome) return NextResponse.json({ ok: false, error: "Serve un nome: è così che lo riconoscerai fra dieci." }, { status: 400 });

  const campi = {
    name: nome,
    luogo_id: Number(b.luogo_id) || null,
    avatar_id: Number(b.avatar_id) || null,
    outfit: testo(b.outfit),
    luce: testo(b.luce),
    inquadratura: testo(b.inquadratura),
    reference_urls: (Array.isArray(b.reference_urls) ? b.reference_urls : [])
      .map((u) => String(u).trim()).filter(Boolean).slice(0, 6),
    updated_at: new Date().toISOString(),
  };

  if (azione === "aggiorna") {
    const id = Number(b.id);
    if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("studio_ambienti").update(campi).eq("id", id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id });
  }

  const { data, error } = await supabase.from("studio_ambienti")
    .insert({ ...campi, brand: BRAND }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: (data as { id: number }).id });
}
