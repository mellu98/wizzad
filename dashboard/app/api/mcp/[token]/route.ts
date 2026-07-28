import { gestisciRichiesta } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Stessa cosa, ma con il token nell'URL: serve ai client MCP che non sanno
// mandare header personalizzati. Il token vale esattamente quanto quello
// nell'header, quindi l'URL va trattato come un segreto.
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return gestisciRichiesta(req, token);
}

export async function GET() {
  return Response.json({ server: "jarvis-mcp", transport: "http", protocol: "2025-06-18" });
}
