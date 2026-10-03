import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { conBrand } from "@/lib/brand";
import { MCP_TOOLS, eseguiTool } from "./tools";
import { leggiConto } from "@/lib/account";
import { toolConcesso } from "@/lib/perimetro";

/**
 * I moduli dell'account della chiave. Una chiave MCP porta il brand, non il
 * piano: senza questa lettura `stato_business`, `soglie_cpa`, `ads_verdetti`,
 * `trackem_dati` e `domande` rispondevano a qualunque chiave — anche di un
 * piano solo-Studio, e anche a perimetro chiuso. Se il conto non si legge,
 * nessun modulo: si nega, non si concede.
 */
async function moduliChiave(brand: string): Promise<Set<string>> {
  try {
    const conto = await leggiConto(brand);
    return new Set(conto.errore ? [] : conto.moduli ?? []);
  } catch { return new Set(); }
}
import { istruzioneTipo } from "@/lib/tipo-attivita";

// Server MCP (Model Context Protocol) su HTTP.
//
// Parla JSON-RPC 2.0: il client manda `initialize`, poi `tools/list`, poi
// `tools/call`. Non serve SSE perché non mandiamo mai messaggi non richiesti.
//
// L'autenticazione è un token in `mcp_keys`: può arrivare nell'header
// Authorization oppure nel path, perché non tutti i client MCP sanno mandare
// header personalizzati.

const PROTOCOL_DEFAULT = "2025-06-18";
const PROTOCOL_SUPPORTATI = ["2025-06-18", "2025-03-26", "2024-11-05"];

// La chiave porta il brand: è l'unica identità che una richiesta MCP ha.
// Claude Desktop non manda cookie, quindi il brand della sessione qui non
// esiste — dedurlo dal predefinito significherebbe servire i dati di un
// tenant a chiunque abbia una chiave.
export type Chiave = { id: number; name: string; scopes: string[]; brand: string };

export async function verificaToken(token: string | null): Promise<Chiave | null> {
  if (!token || token.length < 16) return null;
  const supabase = getServerSupabase();
  const { data } = await supabase.from("mcp_keys")
    .select("id, name, scopes, revoked, uses, brand").eq("token", token).maybeSingle();
  const k = data as { id: number; name: string; scopes: string[]; revoked: boolean; uses: number; brand: string } | null;
  if (!k || k.revoked) return null;
  // Una chiave senza brand non è «una chiave che vede tutto»: è una chiave
  // rotta, e si rifiuta. Il brand è l'unica identità della richiesta.
  if (!k.brand || !/^[a-z0-9_-]{1,32}$/.test(k.brand)) return null;
  // Traccia l'uso senza bloccare la risposta.
  void supabase.from("mcp_keys")
    .update({ last_used_at: new Date().toISOString(), uses: (k.uses ?? 0) + 1 })
    .eq("id", k.id).then(() => undefined, () => undefined);
  return { id: k.id, name: k.name, scopes: k.scopes ?? ["read"], brand: k.brand };
}

export function estraiToken(req: Request, dalPath?: string): string | null {
  if (dalPath) return dalPath;
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const alt = req.headers.get("x-api-key");
  return alt ? alt.trim() : null;
}

type RpcRequest = { jsonrpc?: string; id?: number | string | null; method?: string; params?: Record<string, unknown> };

function risultato(id: number | string | null | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}
function errore(id: number | string | null | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

/**
 * Gestisce un messaggio JSON-RPC. Restituisce `null` per le notifiche, che
 * per protocollo non hanno risposta.
 */
export async function gestisciMessaggio(msg: RpcRequest, chiave: Chiave): Promise<unknown | null> {
  const { method, id, params } = msg;

  if (method === "initialize") {
    const richiesto = String((params?.protocolVersion as string) ?? "");
    const versione = PROTOCOL_SUPPORTATI.includes(richiesto) ? richiesto : PROTOCOL_DEFAULT;
    // L'identità la porta l'ACCOUNT della chiave, non il codice: il prompt
    // diceva «store DTC italiano ONYX, bite anti-russamento» al Claude di
    // ogni cliente della piattaforma — la stessa famiglia del copy engine
    // che scriveva per un prodotto non suo. Cosa vende il brand lo dice la
    // sua Bibbia, e Claude la legge con bibbia_leggi.
    const { data: acc } = await getServerSupabase().from("accounts")
      .select("name, tipo_attivita").eq("brand", chiave.brand).maybeSingle();
    const nome = String((acc as { name?: string } | null)?.name ?? chiave.brand);
    const numeri = toolConcesso("stato_business", await moduliChiave(chiave.brand));
    const rigaTipo = istruzioneTipo((acc as { tipo_attivita?: string | null } | null)?.tipo_attivita);
    return risultato(id, {
      protocolVersion: versione,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "jarvis", title: `wizzadd.ai — ${nome}`, version: "1.0.0" },
      instructions:
        `wizzadd.ai è il sistema operativo del brand «${nome}». Questa chiave lavora SOLO sui dati di questo account: ` +
        (rigaTipo ? `${rigaTipo} ` : "") +
        "cosa vende, a chi e con che posizionamento lo dice la sua Bibbia — leggila con bibbia_leggi prima di produrre qualsiasi cosa. " +
        (numeri
          ? "Parti da stato_business per sapere dove sta il brand. Le soglie (soglie_cpa) dicono quanto puoi pagare un ordine: " +
            "il break-even è il muro, il target è l'obiettivo, e tutto è normalizzato per ordine ACQUISITO perché la resa della consegna è già dentro i numeri. "
          : "") +
        "Per produrre creatività usa lo Studio: registra o riusa un avatar, crea il progetto, scrivi lo storyboard, poi genera prima le immagini e solo dopo i video. " +
        "L'avatar non va descritto nel prompt: si allega come riferimento, ed è l'unico modo per avere lo stesso volto in tutte le clip. " +
        "Ogni generazione consuma il budget AI giornaliero: controllalo con budget_ai prima di lanciare lavoro. " +
        "Non dichiarare mai fatto qualcosa che non hai verificato con studio_stato.",
    });
  }

  if (method === "notifications/initialized" || method?.startsWith("notifications/")) return null;

  if (method === "ping") return risultato(id, {});

  if (method === "tools/list") {
    const soloLettura = !chiave.scopes.includes("write");
    const moduli = await moduliChiave(chiave.brand);
    const tools = MCP_TOOLS
      .filter((t) => (soloLettura ? !t.scrittura : true))
      .filter((t) => toolConcesso(t.name, moduli))
      .map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
    return risultato(id, { tools });
  }

  if (method === "resources/list") return risultato(id, { resources: [] });
  if (method === "prompts/list") return risultato(id, { prompts: [] });

  if (method === "tools/call") {
    const nome = String(params?.name ?? "");
    const args = (params?.arguments as Record<string, unknown>) ?? {};
    const def = MCP_TOOLS.find((t) => t.name === nome);
    // Uno strumento fuori piano non esiste: stessa risposta di uno inventato.
    if (!def || !toolConcesso(nome, await moduliChiave(chiave.brand))) return errore(id, -32602, `Strumento sconosciuto: ${nome}`);
    if (def.scrittura && !chiave.scopes.includes("write")) {
      return risultato(id, {
        content: [{ type: "text", text: `La chiave "${chiave.name}" è in sola lettura: "${nome}" richiede permessi di scrittura.` }],
        isError: true,
      });
    }
    try {
      // conBrand: il brand della chiave vale per TUTTA la catena — anche per
      // gli helper (budget, prenotazioni, credenziali, voce) che risolvono
      // brandAttivo() in fondo e che, senza cookie, cadrebbero sul default.
      const testo = await conBrand(chiave.brand, () => eseguiTool(nome, args, chiave.brand));
      return risultato(id, { content: [{ type: "text", text: testo }] });
    } catch (e) {
      // L'errore vero, non un messaggio di cortesia: serve a capire cosa è rotto.
      return risultato(id, {
        content: [{ type: "text", text: `Errore in ${nome}: ${e instanceof Error ? e.message : String(e)}` }],
        isError: true,
      });
    }
  }

  return errore(id, -32601, `Metodo non supportato: ${method}`);
}

/** Punto d'ingresso comune alle due varianti di autenticazione. */
export async function gestisciRichiesta(req: Request, tokenDalPath?: string): Promise<Response> {
  const token = estraiToken(req, tokenDalPath);
  const chiave = await verificaToken(token);
  if (!chiave) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Token MCP non valido o revocato" } }), {
      status: 401,
      headers: { "content-type": "application/json", "www-authenticate": "Bearer" },
    });
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return Response.json(errore(null, -32700, "JSON non valido"), { status: 400 }); }

  // Il protocollo ammette anche i batch.
  if (Array.isArray(body)) {
    const out: unknown[] = [];
    for (const m of body as RpcRequest[]) {
      const r = await gestisciMessaggio(m, chiave);
      if (r !== null) out.push(r);
    }
    return out.length === 0 ? new Response(null, { status: 202 }) : Response.json(out);
  }

  const r = await gestisciMessaggio(body as RpcRequest, chiave);
  if (r === null) return new Response(null, { status: 202 });
  return Response.json(r);
}
