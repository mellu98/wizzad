import { gestisciRichiesta } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Endpoint MCP con token nell'header Authorization.
export async function POST(req: Request) {
  return gestisciRichiesta(req);
}

// Alcuni client sondano con GET prima di parlare: rispondiamo che siamo vivi
// senza rivelare nulla.
export async function GET() {
  return Response.json({ server: "jarvis-mcp", transport: "http", protocol: "2025-06-18" });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, GET, OPTIONS",
      "access-control-allow-headers": "content-type, authorization, x-api-key, mcp-protocol-version",
    },
  });
}
