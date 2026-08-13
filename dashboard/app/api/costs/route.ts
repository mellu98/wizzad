import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Gestione costi: ricorrenti (abbonamenti) e una tantum (manual_costs).
// POST { kind:'recurring'|'manual', action:'add'|'update'|'delete', ...campi }

type Body = {
  kind?: "recurring" | "manual";
  action?: "add" | "update" | "delete";
  id?: number;
  // recurring
  name?: string;
  billing_day?: number;
  active_from?: string;
  active_to?: string | null;
  // comuni
  category?: string;
  amount?: number;
  date?: string;
  note?: string | null;
};

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }
  const supabase = getServerSupabase();
  const table = b.kind === "recurring" ? "recurring_costs" : "manual_costs";

  if (b.action === "delete") {
    if (!b.id) return NextResponse.json({ error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from(table).delete().eq("id", b.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (b.kind === "recurring") {
    if (!b.name || b.amount == null || !b.billing_day || !b.active_from) {
      return NextResponse.json({ error: "Campi obbligatori mancanti" }, { status: 400 });
    }
    const row = {
      brand: BRAND,
      name: b.name.trim(),
      category: b.category?.trim() || "subscription",
      amount: b.amount,
      billing_day: b.billing_day,
      active_from: b.active_from,
      active_to: b.active_to || null,
      note: b.note ?? null,
    };
    if (b.action === "update" && b.id) {
      const { error } = await supabase.from(table).update(row).eq("id", b.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    } else {
      const { error } = await supabase.from(table).insert(row);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  // manual (una tantum)
  if (!b.date || b.amount == null || !b.category) {
    return NextResponse.json({ error: "Campi obbligatori mancanti" }, { status: 400 });
  }
  const row = {
    brand: BRAND,
    date: b.date,
    category: b.category.trim(),
    amount: b.amount,
    note: b.note ?? null,
  };
  if (b.action === "update" && b.id) {
    const { error } = await supabase.from(table).update(row).eq("id", b.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await supabase.from(table).insert(row);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
