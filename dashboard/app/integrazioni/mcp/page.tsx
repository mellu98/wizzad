import Link from "next/link";
import { headers } from "next/headers";
import Sidebar from "@/components/Sidebar";
import CopyBlock from "@/components/CopyBlock";
import { getServerSupabase } from "@/lib/supabase";
import { getSettings } from "@/lib/integrations";

export const dynamic = "force-dynamic";
const BRAND = "onyx";

// Tutte le strade per far entrare il tuo Claude nel lavoro creativo.
//
// La distinzione che conta non è tecnica, è di soldi: passando da Jarvis la
// spesa viene PRENOTATA sul tetto giornaliero prima di partire; andando dritto
// al provider, no. Entrambe le strade sono legittime — ma vanno scelte
// sapendo quale delle due sta dentro il budget.

export default async function McpPage() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "il-tuo-dominio.vercel.app";
  const proto = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  const base = `${proto}://${host}`;

  const supabase = getServerSupabase();
  const [keyRes, settings] = await Promise.all([
    supabase.from("mcp_keys").select("id, name, scopes, revoked").eq("brand", BRAND).eq("revoked", false),
    getSettings().catch(() => ({} as Record<string, { secrets?: Record<string, string> }>)),
  ]);
  const chiaviAttive = ((keyRes.data as unknown[]) ?? []).length;
  const haEleven = !!settings.elevenlabs?.secrets?.api_key;
  const haKie = !!settings.kie?.secrets?.api_key;
  const haHiggs = !!settings.higgsfield?.secrets?.api_key;

  const configJarvis = `{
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

  const configTutto = `{
  "mcpServers": {
    "jarvis": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "${base}/api/mcp",
        "--header", "Authorization: Bearer IL_TUO_TOKEN_JARVIS"
      ]
    },
    "higgsfield": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mcp.higgsfield.ai/mcp"]
    },
    "elevenlabs": {
      "command": "uvx",
      "args": ["elevenlabs-mcp"],
      "env": { "ELEVENLABS_API_KEY": "LA_TUA_CHIAVE_ELEVENLABS" }
    },
    "kie": {
      "command": "npx",
      "args": ["-y", "@felores/kie-ai-mcp-server"],
      "env": { "KIE_AI_API_KEY": "LA_TUA_CHIAVE_KIE" }
    }
  }
}`;

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span>
            <Link className="day-link" href="/integrazioni">Integrazioni</Link>
            <span>/</span><span className="cur">Collegamenti MCP</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🔌 Il tuo Claude come regista</div>
          <h1 style={{ fontSize: 24 }}>Collegamenti MCP</h1>
          <p className="sim-note" style={{ maxWidth: 760, marginTop: 8 }}>
            Mandi un prompt dal tuo Claude, lui decide dove entrare e cosa fare. Il ragionamento
            lo paga il <b>tuo abbonamento</b>; da qui passano solo dati e comandi.
          </p>
        </div>

        <section>
          <div className="panel mcp-avviso">
            <div className="panel-head"><h3>Due strade, e cambiano chi paga</h3></div>
            <div className="mcp-due">
              <div>
                <b>① Attraverso Jarvis</b> <span className="mcp-tag ok">dentro il budget</span>
                <p>
                  Claude chiama gli strumenti di Jarvis, che generano con KIE o Higgsfield. La spesa
                  viene <b>prenotata prima</b> sul tetto giornaliero: senza capienza il job non parte,
                  e un fallimento rilascia la prenotazione. Tutto finisce in libreria, con prompt e
                  modello che l&apos;hanno prodotto.
                </p>
              </div>
              <div>
                <b>② Dritto al provider</b> <span className="mcp-tag ko">fuori dal budget</span>
                <p>
                  Claude parla direttamente con Higgsfield o KIE. È più immediato per provare
                  un&apos;idea, ma <b>consuma i crediti del provider senza passare da</b>{" "}
                  <code>ai_budget</code>, e il risultato non entra nella libreria dello Studio:
                  resta nella chat.
                </p>
              </div>
            </div>
            <p className="sim-note" style={{ marginBottom: 0 }}>
              Consiglio operativo: collegali <b>tutti</b>, ma per il lavoro che finisce in un&apos;ad
              usa Jarvis — è l&apos;unica strada che lascia traccia e rispetta il tetto.
            </p>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="mcp-grid">

            <div className="panel mcp-card">
              <div className="panel-head">
                <h3>✦ Jarvis</h3>
                <span className={`mcp-stato ${chiaviAttive > 0 ? "on" : "off"}`}>
                  {chiaviAttive > 0 ? `${chiaviAttive} chiavi attive` : "nessuna chiave"}
                </span>
              </div>
              <p className="sim-note">
                Numeri veri, Bibbia, task, Studio. Genera la chiave in{" "}
                <Link className="day-link" href="/studio">Studio → Impostazioni</Link>. Due modi
                equivalenti: header <code>Authorization: Bearer</code>, oppure il token nell&apos;URL
                (<code>{base}/api/mcp/&lt;token&gt;</code>) per i client che non sanno mandare header.
                Il token nell&apos;URL vale quanto una password.
              </p>
              <CopyBlock code={configJarvis} />
              <p className="mt-nota">
                Con la chiave in sola lettura gli strumenti di scrittura <b>spariscono</b> da
                <code> tools/list</code>: non è una richiesta rifiutata, è un potere che non esiste.
              </p>
            </div>

            <div className="panel mcp-card">
              <div className="panel-head">
                <h3>🎭 Higgsfield</h3>
                <span className="mcp-stato on">server ospitato</span>
              </div>
              <p className="sim-note">
                Higgsfield ha un <b>MCP ospitato</b>: nessuna chiave da gestire, ci si autentica con
                il proprio account. In Claude: <b>Impostazioni → Connettori → Aggiungi</b>, nome
                &laquo;Higgsfield&raquo; e questo URL.
              </p>
              <CopyBlock code={`https://mcp.higgsfield.ai/mcp`} />
              <p className="mt-nota">
                Espone i suoi motori (Soul, Kling, Veo, Seedance, Nano Banana…). Le generazioni fatte
                così <b>consumano i tuoi crediti Higgsfield</b> e non passano dal budget di Jarvis.
                Per usarlo <i>dentro</i> Jarvis servono invece API key e secret in{" "}
                <Link className="day-link" href="/integrazioni">Integrazioni → Higgsfield</Link>
                {haHiggs ? " (già inserite)." : " (non ancora inserite)."}
              </p>
            </div>

            <div className="panel mcp-card">
              <div className="panel-head">
                <h3>🎙 ElevenLabs</h3>
                <span className={`mcp-stato ${haEleven ? "on" : "off"}`}>
                  {haEleven ? "chiave presente in Jarvis" : "chiave non inserita"}
                </span>
              </div>
              <p className="sim-note">
                Server MCP <b>ufficiale</b> di ElevenLabs, gira in locale con <code>uvx</code>: voci,
                cloni, trascrizione, sound design. Va la tua chiave ElevenLabs.
              </p>
              <CopyBlock code={`{
  "mcpServers": {
    "elevenlabs": {
      "command": "uvx",
      "args": ["elevenlabs-mcp"],
      "env": { "ELEVENLABS_API_KEY": "LA_TUA_CHIAVE" }
    }
  }
}`} />
              <p className="mt-nota">
                Se <code>uvx</code> non viene trovato, in Claude serve il percorso assoluto
                (<code>/opt/homebrew/bin/uvx</code> o simile). Nota: le voci delle clip dello Studio
                le fa già Jarvis con la stessa chiave — abbonamento flat, non tocca il budget AI.
              </p>
            </div>

            <div className="panel mcp-card">
              <div className="panel-head">
                <h3>🎬 KIE AI</h3>
                <span className={`mcp-stato ${haKie ? "on" : "off"}`}>
                  {haKie ? "chiave presente in Jarvis" : "chiave non inserita"}
                </span>
              </div>
              <p className="sim-note">
                KIE <b>non ha un MCP ufficiale</b>: quelli in giro sono di terze parti. Jarvis usa la
                sua API REST direttamente, ed è la strada consigliata — è quella che prenota il
                budget. Se vuoi comunque il collegamento diretto dalla chat:
              </p>
              <CopyBlock code={`{
  "mcpServers": {
    "kie": {
      "command": "npx",
      "args": ["-y", "@felores/kie-ai-mcp-server"],
      "env": { "KIE_AI_API_KEY": "LA_TUA_CHIAVE" }
    }
  }
}`} />
              <p className="mt-nota">
                Pacchetto di comunità (<code>@felores/kie-ai-mcp-server</code>, in alternativa{" "}
                <code>@andrewlwn77/kie-ai-mcp-server</code>): non è mantenuto da KIE, e le sue
                generazioni <b>non passano dal tetto giornaliero</b>.
              </p>
            </div>

          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Tutto insieme — <code>claude_desktop_config.json</code></h3></div>
            <p className="sim-note">
              Claude Desktop → Impostazioni → Sviluppatore → Modifica configurazione. Sostituisci i
              token e riavvia Claude.
            </p>
            <CopyBlock code={configTutto} />
          </div>
        </section>

        <section style={{ marginTop: 18, marginBottom: 24 }}>
          <div className="panel">
            <div className="panel-head"><h3>Il giro di un tuo prompt</h3></div>
            <ol className="mdl-catena">
              <li>Scrivi a Claude: <i>&laquo;fammi tre varianti dell&apos;hook per l&apos;ad russamento, stile podcast&raquo;</i>.</li>
              <li>Claude legge lo stato reale da Jarvis — <code>stato_business</code>, <code>bibbia_leggi</code>, <code>studio_stato</code>.</li>
              <li>Sceglie il motore: può chiedere <code>studio_modelli</code> e passare <code>modello: &quot;nano-banana-2&quot;</code>, oppure lasciare il predefinito.</li>
              <li>Jarvis <b>prenota il budget</b>, chiama KIE o Higgsfield, registra il job.</li>
              <li>Il risultato entra in libreria col prompt e il modello che l&apos;hanno prodotto, e lo ritrovi nello Studio.</li>
            </ol>
            <p className="sim-note" style={{ marginBottom: 0 }}>
              Il catalogo dei motori si gestisce in{" "}
              <Link className="day-link" href="/integrazioni/modelli">Integrazioni → Modelli</Link>.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
