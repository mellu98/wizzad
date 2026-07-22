import { NextResponse } from "next/server";
import { isExecutorAuthorized } from "@/lib/hermes/auth";
import { executeHermesTool } from "@/lib/hermes/executor";
import { assertHermesSelfImprovementAllowed, assertHermesToolAllowed } from "@/lib/hermes/permissions";
import { parseToolCall } from "@/lib/hermes/contracts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isExecutorAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  try {
    const call = parseToolCall(body);
    await assertHermesToolAllowed(call.name);
    if (call.name === "create_agent" || call.name === "update_agent") await assertHermesSelfImprovementAllowed(call.input);
    return NextResponse.json(await executeHermesTool(call));
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
