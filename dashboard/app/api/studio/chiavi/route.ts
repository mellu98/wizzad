import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

// Crea o revoca una chiave MCP. Il token viene mostrato UNA volta: da lì in
// poi resta solo nel database e nel client che lo usa.
export async function POST(req: Request) {
  let body: { azione?: string; nome?: string; scrittura?: boolean; id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const supabase = getServerSupabase();

  if (body.azione === "revoca") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("mcp_keys").update({ revoked: true }).eq("id", body.id).eq("brand", (await brandAttivo()));
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const nome = (body.nome ?? "Claude Desktop").trim().slice(0, 60) || "Claude Desktop";
  const token = "jvs_" + randomBytes(32).toString("base64url");
  const scopes = body.scrittura ? ["read", "write"] : ["read"];
  const { data, error } = await supabase.from("mcp_keys")
    .insert({ brand: (await brandAttivo()), name: nome, token, scopes })
    .select("id, name, scopes, created_at").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, chiave: data, token });
}
