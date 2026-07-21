import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { DEFAULT_PERMISSIONS, PERMISSION_KEYS, getHermesPermissions } from "@/lib/hermes/permissions";

export const dynamic = "force-dynamic";
function protectedDashboard() { return Boolean(process.env.DASHBOARD_PASSWORD); }

export async function GET() {
  if (!protectedDashboard()) return NextResponse.json({ ok: false, error: "Configura DASHBOARD_PASSWORD prima di gestire i permessi Hermes" }, { status: 503 });
  try { return NextResponse.json({ ok: true, settings: await getHermesPermissions() }); }
  catch (error) { return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 500 }); }
}

export async function POST(req: Request) {
  if (!protectedDashboard()) return NextResponse.json({ ok: false, error: "Configura DASHBOARD_PASSWORD prima di gestire i permessi Hermes" }, { status: 503 });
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
  return NextResponse.json({ ok: true, settings: data, verified: true });
}
