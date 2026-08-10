import Link from "next/link";
import { headers } from "next/headers";
import CopyBlock from "@/components/CopyBlock";
import McpKeys from "@/components/McpKeys";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";

type Key = { id: number; name: string; scopes: string[]; last_used_at: string | null; uses: number; revoked: boolean };

export default async function StudioCollegamentiPage() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "il-tuo-dominio.vercel.app";
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${proto}://${host}`;

  const supabase = getServerSupabase();
  const keyRes = await supabase.from("mcp_keys")
    .select("id, name, scopes, last_used_at, uses, revoked")
    .eq("brand", (await brandAttivo())).order("id", { ascending: false });
  const chiavi = (keyRes.data as Key[]) ?? [];

  const config = `{
  "mcpServers": {
    "jarvis": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${base}/api/mcp",
        "--header", "Authorization: Bearer IL_TUO_TOKEN"
      ]
    }
  }
}`;

  return (
    <>
      <div className="hm-hero">
        <div className="hm-greet">Il ragionamento lo paga il tuo abbonamento, non il budget di Jarvis</div>
        <h1 className="hm-titolo">Claude via MCP</h1>
        <p className="hm-sub">
          Genera una chiave e incollala in Claude Desktop: da lì vede numeri veri, Bibbia e Studio,
          e può far partire generazioni con la spesa <b>prenotata sul tetto</b> prima di partire.
          Il collegamento guidato in tre passi, con anche Higgsfield ed ElevenLabs, sta in{" "}
          <Link className="day-link" href="/integrazioni/mcp">Integrazioni → Collegamenti MCP</Link>.
        </p>
      </div>

      <section>
        <div className="panel">
          <div className="panel-head"><h3>Le tue chiavi</h3></div>
          <p className="sim-note">
            Il token si vede <b>una volta sola</b>. La colonna «usata» è la diagnosi più rapida:
            una chiave a zero usi dopo aver collegato Claude significa che Claude non è stato
            riavviato, o che legge un altro file di configurazione.
          </p>
          <McpKeys chiavi={chiavi} base={base} />
        </div>
      </section>

      <section style={{ marginTop: 18, marginBottom: 24 }}>
        <div className="panel">
          <div className="panel-head"><h3>Configurazione per Claude Desktop</h3></div>
          <p className="sim-note">
            File <code>claude_desktop_config.json</code> (Impostazioni → Sviluppatore). Sostituisci{" "}
            <code>IL_TUO_TOKEN</code> e riavvia Claude. In alternativa usa{" "}
            <code>{base}/api/mcp/&lt;token&gt;</code> come connettore remoto: il token nell&apos;URL
            vale quanto una password.
          </p>
          <CopyBlock code={config} />
        </div>
      </section>
    </>
  );
}
