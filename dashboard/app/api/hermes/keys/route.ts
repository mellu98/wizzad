import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Le chiavi Anthropic dell'account.
//
// Ogni brand ha le sue: paga il proprio consumo, e non deve vedere né usare
// quelle di un altro. Prima queste query non filtravano per brand — con un
// tenant solo era invisibile, con due sarebbe stato il cliente che vede (e
// spende) la chiave di qualcun altro.
//
// Attenzione al dettaglio che rende la cosa insidiosa: anche `activate` e
// `delete` toccavano tutte le righe della tabella. Disattivare la propria
// chiave avrebbe disattivato quella di tutti.

function mask(k: string) { return k && k.length > 6 ? "····" + k.slice(-4) : "····"; }

export async function GET() {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const [keysRes, spendRes] = await Promise.all([
    supabase.from("claude_keys")
      .select("id, name, model, is_active, api_key, created_at")
      .eq("brand", BRAND).order("id"),
    supabase.from("v_key_spend").select("credential, runs, tokens, cost_eur"),
  ]);
  const keys = ((keysRes.data as { id: number; name: string; model: string; is_active: boolean; api_key: string; created_at: string }[]) ?? [])
    // La chiave non esce mai in chiaro: solo la coda, per riconoscerla.
    .map((k) => ({ id: k.id, name: k.name, model: k.model, is_active: k.is_active, key_tail: mask(k.api_key) }));
  return NextResponse.json({ ok: true, keys, spend: spendRes.data ?? [] });
}

// POST { action: "add"|"activate"|"delete"|"update", ... }
export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let b: { action?: string; id?: number; name?: string; api_key?: string; model?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  // Ogni azione su una chiave esistente passa da qui: se quell'id non è del
  // tuo brand, per te non esiste.
  const tua = async (id: number) => {
    const { data } = await supabase.from("claude_keys")
      .select("id, is_active").eq("id", id).eq("brand", BRAND).maybeSingle();
    return data as { id: number; is_active: boolean } | null;
  };

  if (b.action === "add") {
    if (!b.name?.trim() || !b.api_key?.trim()) return NextResponse.json({ ok: false, error: "Nome e chiave richiesti" }, { status: 400 });
    const { count } = await supabase.from("claude_keys")
      .select("id", { count: "exact", head: true }).eq("brand", BRAND);
    const first = (count ?? 0) === 0;
    const { data, error } = await supabase.from("claude_keys").insert({
      brand: BRAND, name: b.name.trim(), api_key: b.api_key.trim(),
      model: b.model?.trim() || "claude-sonnet-5", is_active: first,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (b.action === "activate") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    if (!(await tua(b.id))) return NextResponse.json({ ok: false, error: "chiave non trovata" }, { status: 404 });
    await supabase.from("claude_keys").update({ is_active: false }).eq("brand", BRAND).neq("id", b.id);
    await supabase.from("claude_keys").update({ is_active: true }).eq("brand", BRAND).eq("id", b.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "update") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    if (!(await tua(b.id))) return NextResponse.json({ ok: false, error: "chiave non trovata" }, { status: 404 });
    const patch: Record<string, unknown> = {};
    if (b.name?.trim()) patch.name = b.name.trim();
    if (b.model?.trim()) patch.model = b.model.trim();
    if (b.api_key?.trim()) patch.api_key = b.api_key.trim();
    await supabase.from("claude_keys").update(patch).eq("brand", BRAND).eq("id", b.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "delete") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    const riga = await tua(b.id);
    if (!riga) return NextResponse.json({ ok: false, error: "chiave non trovata" }, { status: 404 });
    await supabase.from("claude_keys").delete().eq("brand", BRAND).eq("id", b.id);
    // Se era quella attiva, ne resta una accesa: senza, l'account smette di
    // lavorare senza che nessuno abbia chiesto di fermarlo.
    if (riga.is_active) {
      const next = await supabase.from("claude_keys")
        .select("id").eq("brand", BRAND).order("id").limit(1).maybeSingle();
      const nid = (next.data as { id: number } | null)?.id;
      if (nid) await supabase.from("claude_keys").update({ is_active: true }).eq("brand", BRAND).eq("id", nid);
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "Azione non valida" }, { status: 400 });
}
