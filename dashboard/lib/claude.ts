import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { bloccoUscita, linguaSbagliata, insistenzaLingua, USCITA_DEFAULT, type Uscita } from "@/lib/lingua-uscita";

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
//
// Da qui passa anche la LINGUA. Otto chiamanti su venti non dicevano in che
// lingua rispondere, e con un input in inglese (un'ad di riferimento, una
// trascrizione) il modello rispondeva in inglese. Ora ogni chiamata dichiara
// l'uscita (`italiano` è il default, `{ pubblico }` per il contenuto,
// `motore` per i prompt dei modelli — `lib/lingua-uscita.ts`), il blocco
// APRE il system prompt, e sull'uscita italiana la risposta si LEGGE: se è
// uscita in un'altra lingua si riprova una volta, insistendo, e la seconda
// chiamata resta nel registro con la sua fonte marcata. Un'istruzione non è
// una garanzia; una rilettura sì.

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
export async function chiamaClaude<T extends { usage?: UsoClaude; error?: { message?: string }; content?: unknown }>(opts: {
  fonte: string;
  apiKey: string;
  body: Record<string, unknown>;
  brand?: string;
  ref?: string | number | null;
  /** in che lingua deve uscire la risposta: `italiano` se non dichiarato */
  uscita?: Uscita;
}): Promise<T> {
  const uscita = opts.uscita ?? USCITA_DEFAULT;
  const body = { ...opts.body, system: conBlocco(opts.body.system, bloccoUscita(uscita)) };

  const primo = await unaChiamata<T>({ ...opts, body });
  const esame = linguaSbagliata(uscita, primo.content);
  if (!esame.sbagliata || !esame.rilevata) return primo;

  // La risposta è uscita nella lingua sbagliata, e si vede: si riprova UNA
  // volta insistendo. La seconda spesa è reale e resta nel registro con la
  // fonte marcata, così quanto costa questa rete si legge in ai_usage.
  console.warn(`[claude] ${opts.fonte}: risposta in «${esame.rilevata}» invece che in italiano — riprovo`);
  const corpoInsistito = { ...body, system: conBlocco(body.system, insistenzaLingua(esame.rilevata)) };
  const secondo = await unaChiamata<T>({ ...opts, fonte: `${opts.fonte}:riprova-lingua`, body: corpoInsistito });
  if (secondo.error) return primo;
  const riesame = linguaSbagliata(uscita, secondo.content);
  if (riesame.sbagliata) console.error(`[claude] ${opts.fonte}: ancora in «${riesame.rilevata}» dopo il secondo tentativo`);
  return secondo;
}

/** Il blocco di lingua APRE il system prompt: in coda il modello lo tratta come una nota. */
function conBlocco(system: unknown, blocco: string): unknown {
  if (system == null || system === "") return blocco;
  if (typeof system === "string") return `${blocco}\n\n${system}`;
  if (Array.isArray(system)) return [{ type: "text", text: blocco }, ...system];
  return blocco;
}

async function unaChiamata<T extends { usage?: UsoClaude; error?: { message?: string } }>(opts: {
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
