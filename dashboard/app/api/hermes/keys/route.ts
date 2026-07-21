import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function mask(k: string) { return k && k.length > 6 ? "····" + k.slice(-4) : "····"; }

export async function GET() {
  const supabase = getServerSupabase();
  const [keysRes, spendRes] = await Promise.all([
    supabase.from("claude_keys").select("id, name, model, is_active, api_key, created_at").order("id"),
    supabase.from("v_key_spend").select("credential, runs, tokens, cost_eur"),
  ]);
  const keys = ((keysRes.data as { id: number; name: string; model: string; is_active: boolean; api_key: string; created_at: string }[]) ?? [])
    .map((k) => ({ id: k.id, name: k.name, model: k.model, is_active: k.is_active, key_tail: mask(k.api_key) }));
  return NextResponse.json({ ok: true, keys, spend: spendRes.data ?? [] });
}

// POST { action: "add"|"activate"|"delete"|"update", ... }
export async function POST(req: Request) {
  let b: { action?: string; id?: number; name?: string; api_key?: string; model?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (b.action === "add") {
    if (!b.name?.trim() || !b.api_key?.trim()) return NextResponse.json({ ok: false, error: "Nome e chiave richiesti" }, { status: 400 });
    const { count } = await supabase.from("claude_keys").select("id", { count: "exact", head: true });
    const first = (count ?? 0) === 0;
    const { data, error } = await supabase.from("claude_keys").insert({ name: b.name.trim(), api_key: b.api_key.trim(), model: b.model?.trim() || "claude-sonnet-5", is_active: first }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (b.action === "activate") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    await supabase.from("claude_keys").update({ is_active: false }).neq("id", b.id);
    await supabase.from("claude_keys").update({ is_active: true }).eq("id", b.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "update") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    const patch: Record<string, unknown> = {};
    if (b.name?.trim()) patch.name = b.name.trim();
    if (b.model?.trim()) patch.model = b.model.trim();
    if (b.api_key?.trim()) patch.api_key = b.api_key.trim();
    await supabase.from("claude_keys").update(patch).eq("id", b.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "delete") {
    if (!b.id) return NextResponse.json({ ok: false, error: "id richiesto" }, { status: 400 });
    const wasActive = await supabase.from("claude_keys").select("is_active").eq("id", b.id).maybeSingle();
    await supabase.from("claude_keys").delete().eq("id", b.id);
    if ((wasActive.data as { is_active: boolean } | null)?.is_active) {
      const next = await supabase.from("claude_keys").select("id").order("id").limit(1).maybeSingle();
      const nid = (next.data as { id: number } | null)?.id;
      if (nid) await supabase.from("claude_keys").update({ is_active: true }).eq("id", nid);
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "Azione non valida" }, { status: 400 });
}
