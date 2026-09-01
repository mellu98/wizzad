import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

// L'UNICA porta verso l'API di Claude.
//
// Prima ogni file faceva la sua fetch a api.anthropic.com e — quando andava
// bene — scriveva a mano una riga in ai_usage col totale dei token: un numero
// imprezzabile (l'output costa 5 volte l'input), senza brand e senza costo.
// Dodici scritture diverse sono dodici modi di dimenticarne una.
//
// Da qui passa tutto: la chiamata, i token REALI restituiti dal provider,
// il costo calcolato dal listino in tabella (llm_prezzi — i prezzi non si
// hardcodano, stessa regola di cost_rules), il brand che paga e la fonte che
// ha speso. Un modello fuori listino produce costo NULL, mai inventato: un
// numero finto è peggio di un buco dichiarato.
//
// Il registro non deve mai rompere il lavoro: se l'insert fallisce, la
// risposta del modello arriva lo stesso e l'errore finisce nei log.

export type UsoClaude = {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
};

type Listino = Map<string, { eur_in: number; eur_out: number }>;
let listino: Listino | null = null;
let listinoLetto = 0;
const LISTINO_TTL = 5 * 60_000;

async function leggiListino(): Promise<Listino> {
  if (listino && Date.now() - listinoLetto < LISTINO_TTL) return listino;
  const { data } = await getServerSupabase().from("llm_prezzi").select("model, eur_in, eur_out");
  listino = new Map(((data as { model: string; eur_in: number; eur_out: number }[]) ?? [])
    .map((r) => [r.model, { eur_in: Number(r.eur_in), eur_out: Number(r.eur_out) }]));
  listinoLetto = Date.now();
  return listino;
}

/**
 * Costo in € dal listino: token reali × prezzo per milione.
 * `null` quando il modello non è a listino — dichiarato, non inventato.
 * I token letti dalla cache costano un decimo dell'input pieno.
 */
export async function costoClaude(model: string, uso: UsoClaude): Promise<number | null> {
  const p = (await leggiListino()).get(model);
  if (!p) return null;
  const inPieni = Number(uso.input_tokens ?? 0);
  const cacheW = Number(uso.cache_creation_input_tokens ?? 0);
  const cacheR = Number(uso.cache_read_input_tokens ?? 0);
  const out = Number(uso.output_tokens ?? 0);
  const eur = ((inPieni + cacheW * 1.25 + cacheR * 0.1) / 1e6) * p.eur_in + (out / 1e6) * p.eur_out;
  return Math.round(eur * 1e5) / 1e5;
}

/**
 * Chiama /v1/messages e registra la spesa in ai_usage.
 *
 * `fonte` è la voce del registro («studio-flow-scrivi», «tool:ugc-script»):
 * è quello che rende leggibile «quanto sto spendendo, per ogni singola
 * cosa». `ref` aggancia la riga alla risorsa (progetto, run, scena).
 * Il tipo di ritorno lo dichiara il chiamante, che conosce la forma della
 * risposta che si aspetta; usage ed error sono comuni a tutte.
 */
export async function chiamaClaude<T extends { usage?: UsoClaude; error?: { message?: string } }>(opts: {
  fonte: string;
  apiKey: string;
  body: Record<string, unknown>;
  brand?: string;
  ref?: string | number | null;
}): Promise<T> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": opts.apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(opts.body),
  });
  const json = (await res.json()) as T;

  // Si registra solo ciò che il provider ha fatturato: una chiamata rifiutata
  // non ha usage e non ha costo. Fire-and-forget: il registro non blocca.
  if (json.usage) {
    void registra(opts, String(opts.body.model ?? ""), json.usage).catch((e) => {
      console.error("[claude] registro spesa fallito:", e instanceof Error ? e.message : e);
    });
  }
  return json;
}

async function registra(
  opts: { fonte: string; brand?: string; ref?: string | number | null },
  model: string,
  uso: UsoClaude,
): Promise<void> {
  const brand = opts.brand ?? (await brandAttivo());
  const inTok = Number(uso.input_tokens ?? 0) + Number(uso.cache_creation_input_tokens ?? 0) + Number(uso.cache_read_input_tokens ?? 0);
  const outTok = Number(uso.output_tokens ?? 0);
  await getServerSupabase().from("ai_usage").insert({
    provider: "claude",
    action: opts.fonte,
    model,
    brand,
    tokens: inTok + outTok,
    input_tokens: inTok,
    output_tokens: outTok,
    cost_eur: await costoClaude(model, uso),
    ref: opts.ref != null ? String(opts.ref) : null,
    // Chi ha fatto partire questa chiamata. Le spese di sistema (cron, coda,
    // callback del fornitore) non hanno una sessione e restano senza nome: la
    // view le dichiara «(non tracciato)» invece di attribuirle a qualcuno.
    attore: await attore(),
  });
}

/** L'email di chi sta usando il sistema adesso, quando c'e' una sessione. */
async function attore(): Promise<string | null> {
  try {
    const { utenteCorrente } = await import("@/lib/auth");
    const u = await utenteCorrente();
    return (u?.email ?? "").trim() || null;
  } catch {
    return null;
  }
}
