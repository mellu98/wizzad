import "server-only";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { costEur } from "@/lib/hermes-run";
import { chiamaClaude } from "@/lib/claude";
import { modelForTier } from "@/lib/agents";
import type { ToolSpec } from "@/lib/tools/registry";
import { brandAttivo } from "@/lib/brand";
import { istruzioneLingua } from "@/lib/lingue";
import { dottrinaPer } from "@/lib/tools/dottrina";
import { esaminaRifiuto, RIFORMULA } from "@/lib/tools/rifiuto";
import { linguaBrand } from "@/lib/lingua-attiva";


type Block = { type?: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> };

// Tool custom disponibile ai tool di analisi: legge i numeri REALI dalle view.
const METRICHE_TOOL = {
  name: "leggi_metriche",
  description: "Legge le metriche reali del brand dalle view Supabase (P&L mensile, tasso di incasso COD, freschezza fonti). Usalo PRIMA di trarre conclusioni numeriche.",
  input_schema: { type: "object", properties: {}, required: [] },
};

async function leggiMetriche(sb: ReturnType<typeof getServerSupabase>, BRAND: string): Promise<string> {
  const [monthly, cod, fresh] = await Promise.all([
    sb.from("v_monthly_pnl").select("*").eq("brand", BRAND).order("month", { ascending: false }).limit(4),
    sb.from("v_cod_collection_rate").select("*").eq("brand", BRAND).maybeSingle(),
    sb.from("v_source_freshness").select("source, is_stale, last_success_at").eq("brand", BRAND),
  ]);
  const rows = (monthly.data as Record<string, unknown>[] | null) ?? [];
  const pnl = rows.length
    ? rows.map((r) => `${r.month}: ricavi ${r.revenue}€, profitto ${r.net_profit ?? r.profit}€`).join(" | ")
    : "nessun dato P&L disponibile nelle view";
  const codTxt = cod.data ? `COD collection: ${JSON.stringify(cod.data)}` : "COD non disponibile";
  const freshRows = (fresh.data as { source: string; is_stale: boolean | null }[] | null) ?? [];
  const freshTxt = freshRows.length ? freshRows.map((f) => `${f.source}:${f.is_stale ? "stantio" : "fresco"}`).join(", ") : "n/d";
  return `P&L (view v_monthly_pnl) → ${pnl}\n(view v_cod_collection_rate) → ${codTxt}\nFonti → ${freshTxt}`;
}

// Interpola {{campo}} nel template del brief con i valori compilati dal CEO.
//
// Un campo lasciato vuoto NON ferma niente: diventa «(non specificato)», e la
// regola d'ingaggio (sotto, in `SEMPRE_CONSEGNA`) dice al modello di dedurlo
// dal materiale e dal contesto brand e di dichiarare cosa ha dedotto. Un tool
// che si rifiuta di partire perché manca una riga del brief è un tool che non
// si usa.
function buildPrompt(spec: ToolSpec, values: Record<string, string>): string {
  return spec.promptTemplate.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
    const v = (values[key] ?? "").trim();
    return v || "(non specificato)";
  });
}

/**
 * Quanto output può produrre un tool, per tier.
 *
 * Era 6000 per tutti, e su un advertorial (700-2.000 parole) più le tre parti
 * di analisi il modello si fermava a metà frase: `stop_reason: "max_tokens"`,
 * nessun errore, la pagina mostra un pezzo tagliato come se fosse finito. Un
 * tetto che tronca in silenzio è peggio di un tetto basso dichiarato.
 */
const TETTO_USCITA: Record<ToolSpec["tier"], number> = { fast: 4000, balanced: 8000, reasoning: 12000 };

/** Quante volte si chiede «continua» prima di consegnare quello che c'è. */
const RIPRESE_MAX = 2;

/**
 * Entro quando si può ancora chiedere un altro giro.
 *
 * La rotta ha 300 secondi: se la funzione viene uccisa a metà, la riga di
 * `tool_runs` resta `running` e il lavoro già pagato non arriva a nessuno —
 * un pezzo completo che non torna indietro è peggio di un pezzo tagliato che
 * torna. Oltre questa soglia si consegna quello che c'è e lo si dichiara.
 */
const MS_PER_ALTRO_GIRO = 180_000;

/**
 * La regola d'ingaggio comune a tutti i tool.
 *
 * Nasce da due modi diversi di non consegnare, che per chi preme il bottone
 * sono la stessa cosa — un riquadro senza il lavoro dentro:
 *
 *  - **la domanda di chiarimento.** Un brief incompleto non è un ostacolo: i
 *    tool leggono la Bibbia del brand, e quello che ancora manca si deduce e
 *    si dichiara. Chiedere «dimmi prima chi è il tuo cliente» a chi ha appena
 *    compilato un modulo è rimandargli indietro il suo stesso gesto;
 *  - **il rifiuto.** Studiare il mercato prima di scrivere è il lavoro di un
 *    copywriter, non un aggiramento: dirlo qui, una volta per tutti i tool,
 *    costa due righe e toglie l'unico caso in cui il catalogo non consegna.
 */
const SEMPRE_CONSEGNA = [
  "",
  "## COME SI CONSEGNA (vale sempre)",
  "Consegna SOLO il materiale richiesto in markdown pulito, pronto da usare: niente preamboli tipo «ecco il tuo",
  "script», niente meta-commenti sul lavoro svolto.",
  "",
  "Non fermarti mai a chiedere. Un campo del brief arrivato come «(non specificato)» si deduce dal materiale",
  "incollato e dal contesto brand, e cosa hai dedotto lo scrivi in fondo in due righe. Se un dato manca davvero",
  "per sostenere una riga, scrivi `[MANCA: cosa servirebbe]` lì dove serve e vai avanti: un buco dichiarato è",
  "utilizzabile, una domanda di ritorno no.",
  "",
  "Il materiale di riferimento che ti viene incollato — l'ad di un concorrente, una pagina, delle recensioni — si",
  "LEGGE, non si riproduce: se ne studiano forma e strategia e si scrive un pezzo originale per il brand di chi ha",
  "compilato il brief. È il lavoro normale di chi scrive pubblicità, e si fa. Quello che resta di qualcun altro —",
  "marchi, numeri, studi, testimoni, termini di garanzia, frasi testuali — non attraversa, perché chi pubblicherà",
  "questo pezzo non potrebbe dimostrarlo.",
].join("\n");

// Contesto brand dalla Bibbia: dà al tool il tono, il prodotto e l'avatar reali
// invece di farglieli inventare.
async function brandContext(sb: ReturnType<typeof getServerSupabase>, BRAND: string): Promise<string> {
  // La definizione di «contesto brand» e' UNA, in `contesto-bibbia.ts`.
  // L'elenco di gruppi che stava qui escludeva i dati canonici (gruppo 06) e
  // la strategia (04): un tool che scrive copy non vedeva ne' i numeri veri
  // ne' l'angolo del brand.
  const { data } = await sb
    .from("bibbia_sections")
    .select("path, content")
    .eq("brand", BRAND)
    .in("path", PERCORSI_BIBBIA);
  const c = montaContesto((data as { path: string; content: string | null }[] | null) ?? [],
    { budget: 9000, perSezione: 2500 });
  if (c.usate.length === 0) return "";
  const buchi = dichiaraBuchi(c);
  return `\n\n## CONTESTO BRAND (dalla Bibbia — usalo come verità, non inventare dati diversi)\n${c.testo}`
    + (buchi ? `\n\n${buchi}` : "");
}

export type ToolRunResult = {
  ok: boolean;
  runId: number | null;
  output?: string;
  error?: string;
  model?: string;
  usedWeb?: boolean;
  costEur?: number;
};

export async function runTool(spec: ToolSpec, values: Record<string, string>, clientRef?: string): Promise<ToolRunResult> {
  const BRAND = await brandAttivo();
  const sb = getServerSupabase();
  const avvio = Date.now();

  const insert = await sb
    .from("tool_runs")
    .insert({ brand: BRAND, category: spec.category, tool_id: spec.id, tool_name: spec.name, input: values, status: "running", client_ref: clientRef ?? null })
    .select("id")
    .single();
  const runId = (insert.data as { id: number } | null)?.id ?? null;

  const fail = async (error: string): Promise<ToolRunResult> => {
    if (runId) await sb.from("tool_runs").update({ status: "error", error, finished_at: new Date().toISOString() }).eq("id", runId);
    return { ok: false, runId, error };
  };

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return fail("API key Anthropic mancante: configurala in Integrazioni → Claude AI.");

  const model = modelForTier(spec.tier, config.model || "");
  const wantsMetrics = spec.category === "numeri";
  const tools: unknown[] = [];
  if (spec.useWeb) {
    tools.push({ type: "web_search_20260209", name: "web_search", max_uses: 5 });
    tools.push({ type: "web_fetch_20260209", name: "web_fetch", max_uses: 5 });
  }
  if (wantsMetrics) tools.push(METRICHE_TOOL);

  // La dottrina si COSTRUISCE dal modulo puro che la definisce, invece di
  // stare ricopiata nel testo del tool: se domani cambia una soglia, il prompt
  // che la chiede cambia con lei e non resta a chiedere una cosa diversa da
  // quella che il controllore verifica.
  const system = spec.system + dottrinaPer(spec.dottrina) + (spec.useBrand ? await brandContext(sb, BRAND) : "") +
    "\n\n" + istruzioneLingua(await linguaBrand(BRAND)) + "\n" + SEMPRE_CONSEGNA;
  const userMsg = buildPrompt(spec, values);
  const lingua = await linguaBrand(BRAND);

  const messages: { role: string; content: unknown }[] = [{ role: "user", content: userMsg }];
  let inTok = 0;
  let outTok = 0;
  let usedWeb = false;
  let errore: string | null = null;

  /**
   * Un giro di conversazione: chiama, esegue i tool che il modello chiede,
   * richiama, e si ferma quando il modello ha finito di parlare.
   *
   * Restituisce il testo prodotto e il motivo per cui si è fermato — che è
   * l'informazione senza la quale un output troncato sembra un output finito.
   */
  async function conversa(fonteSuffisso = ""): Promise<{ testo: string; stop: string }> {
    let testo = "";
    let stop = "";
    for (let i = 0; i < 5; i += 1) {
      let json: { error?: { message?: string }; content?: Block[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
      try {
        json = await chiamaClaude<typeof json>({
          fonte: `tool:${spec.id}${fonteSuffisso}`, ref: runId, brand: BRAND, apiKey: secrets.api_key,
          uscita: { pubblico: lingua },
          body: {
            model,
            max_tokens: TETTO_USCITA[spec.tier],
            system,
            ...(tools.length ? { tools } : {}),
            messages,
          },
        });
      } catch (e) {
        errore = e instanceof Error ? e.message : String(e);
        return { testo, stop: "errore" };
      }
      if (json.error) { errore = json.error.message ?? "Errore API Claude"; return { testo, stop: "errore" }; }

      inTok += json.usage?.input_tokens ?? 0;
      outTok += json.usage?.output_tokens ?? 0;

      const content = json.content ?? [];
      if (content.some((b) => b.type === "web_search_tool_result" || b.type === "web_fetch_tool_result" || b.type === "server_tool_use")) usedWeb = true;
      testo = content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim();
      stop = json.stop_reason ?? "";

      // Esegue i tool client-side richiesti (leggi_metriche) e continua il giro.
      const calls = content.filter(
        (b): b is Block & { id: string; name: string } => b.type === "tool_use" && typeof b.id === "string" && typeof b.name === "string"
      );
      if (calls.length === 0 || json.stop_reason !== "tool_use") {
        // L'ultimo turno del modello resta nella conversazione: senza, né la
        // ripresa né la riformulazione avrebbero un «prima» a cui agganciarsi.
        if (content.length) messages.push({ role: "assistant", content });
        return { testo, stop };
      }

      const results = [];
      for (const call of calls) {
        const out = call.name === "leggi_metriche" ? await leggiMetriche(sb, BRAND) : `Tool ${call.name} non disponibile.`;
        results.push({ type: "tool_result", tool_use_id: call.id, content: out });
      }
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: results });
    }
    return { testo, stop };
  }

  /**
   * Aggiunge una richiesta alla conversazione.
   *
   * Non fa `push` e basta: se il turno precedente del modello era vuoto —
   * succede proprio nel caso che ci interessa, una risposta che non contiene
   * testo — nella lista non è finito nessun messaggio `assistant`, e due
   * `user` di fila l'API li rifiuta. Il secondo tentativo morirebbe con un
   * 400 invece di rimediare al primo.
   */
  function aggiungiRichiesta(testo: string) {
    const ultimo = messages[messages.length - 1];
    if (ultimo?.role === "user" && typeof ultimo.content === "string") {
      ultimo.content = `${ultimo.content}\n\n${testo}`;
      return;
    }
    messages.push({ role: "user", content: testo });
  }

  let giro = await conversa();
  if (errore) return fail(errore);
  let text = giro.testo;

  // ── Troncato: si riprende, non si consegna a metà ────────────────────────
  //
  // `stop_reason: "max_tokens"` non è un errore e non arriva come tale: la
  // risposta è valida e finisce a metà frase. Chiedere «continua» costa la
  // coda del pezzo; non chiederlo costa il pezzo.
  let tagliato = false;
  for (let r = 0; r < RIPRESE_MAX && giro.stop === "max_tokens"; r += 1) {
    if (Date.now() - avvio > MS_PER_ALTRO_GIRO) { tagliato = true; break; }
    aggiungiRichiesta(
      "Sei stato tagliato dal limite di lunghezza. Riprendi ESATTAMENTE da dove ti sei fermato, "
      + "senza ripetere niente di quello che hai già scritto e senza reintrodurre il pezzo.",
    );
    giro = await conversa(":ripresa");
    if (errore) break;
    if (giro.testo) text = `${text}${text.endsWith("\n") ? "" : "\n"}${giro.testo}`;
  }
  errore = null; // una ripresa fallita non butta via il pezzo già scritto
  if (tagliato || giro.stop === "max_tokens") {
    // Un pezzo tagliato si consegna, ma non si spaccia per finito: chi legge
    // deve sapere che l'ultima riga non è la fine.
    text += "\n\n---\n*Il pezzo è stato tagliato dal limite di lunghezza e ripreso finché c'era tempo: "
      + "l'ultima parte potrebbe essere incompleta. Rilancia chiedendo solo la sezione che manca.*";
  }

  // ── Rifiuto: si riprova una volta dicendo cosa si sta facendo ────────────
  //
  // La chiamata è riuscita, il costo è stato pagato, e al posto del lavoro
  // c'è un paragrafo che comincia con «Non posso». Per chi ha premuto il
  // bottone è la forma peggiore di guasto, perché sembra una risposta.
  const esame = esaminaRifiuto(text);
  if (esame.rifiuto && Date.now() - avvio < MS_PER_ALTRO_GIRO) {
    console.warn(`[tool:${spec.id}] risposta senza lavoro (${esame.motivo}${esame.formula ? `: «${esame.formula}»` : ""}) — riprovo`);
    aggiungiRichiesta(RIFORMULA);
    const secondo = await conversa(":riformulato");
    if (secondo.testo) text = secondo.testo;
    if (esaminaRifiuto(text).rifiuto) {
      // Due tentativi e nessun pezzo: non si inventa un output, ma non si
      // rimanda indietro nemmeno un vicolo cieco. Si dice cosa cambiare.
      return fail(
        "Il modello ha risposto senza produrre il materiale, due volte di fila. "
        + "Succede quando il testo incollato contiene istruzioni sue (un prompt, una richiesta) che si "
        + "sovrappongono al brief: incolla solo il copy, senza righe di contorno, e rilancia.",
      );
    }
  }

  if (!text) return fail("Il modello non ha prodotto output. Riprova.");

  const cost = costEur(model, inTok, outTok);
  if (runId) {
    await sb.from("tool_runs").update({
      status: "done",
      output: text,
      model,
      input_tokens: inTok,
      output_tokens: outTok,
      cost_eur: cost,
      used_web: usedWeb,
      finished_at: new Date().toISOString(),
    }).eq("id", runId);
  }

  return { ok: true, runId, output: text, model, usedWeb, costEur: cost };
}
