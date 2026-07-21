import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { isExecutorAuthorized } from "@/lib/hermes/auth";
import { DEFAULT_PERMISSIONS, PERMISSION_KEYS, getHermesPermissions } from "@/lib/hermes/permissions";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json({ ok: true, settings: await getHermesPermissions() }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 }); }
}

export async function POST(req: Request) {
  if (!isExecutorAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "Non autorizzato" }, { status: 401 });
  }
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ ok: false, error: "Input non valido" }, { status: 400 });
  const record = body as Record<string, unknown>;
  const allowed = ["full_access", ...PERMISSION_KEYS];
  if (Object.keys(record).some((key) => !allowed.includes(key)) || allowed.some((key) => typeof record[key] !== "boolean")) {
    return NextResponse.json({ ok: false, error: "Sono accettati esclusivamente i toggle booleani Hermes" }, { status: 400 });
  }
  const values = { ...DEFAULT_PERMISSIONS, ...record, id: true, updated_at: new Date().toISOString() };
  const db = getServerSupabase();
  const { error } = await db.from("hermes_executor_settings").upsert(values, { onConflict: "id" });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const { data, error: verifyError } = await db.from("hermes_executor_settings").select("*").eq("id", true).maybeSingle();
  if (verifyError || !data) return NextResponse.json({ ok: false, error: verifyError?.message ?? "Verifica impostazioni fallita" }, { status: 500 });
  return NextResponse.json({ ok: true, settings: data, verified: true }, { headers: { "Cache-Control": "no-store" } });
}
