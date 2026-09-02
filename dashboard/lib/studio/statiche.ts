import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { callTool } from "@/lib/agents";
import { stileEffettivo } from "./stili-db";
import { promptStatica } from "./prompting";
import { descriviPersonaggio, etichettaRiferimenti } from "./formati";
import { fotoProdotto } from "./prodotto-refs";
import { avviaImmagine } from "./jobs";
import { lingua, istruzioneLingua } from "@/lib/lingue";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "./contesto-bibbia";

// Le ad statiche in blocco, partendo da ad che già funzionano.
//
// La logica è quella delle clip, applicata a un'immagine sola: si parte da un
// riferimento reale, si tiene ciò che lo fa funzionare, si sostituisce tutto
// il resto col nostro. La differenza è il numero — un lotto non produce
// un'immagine, ne produce riferimenti × lingue × varianti — e il numero cambia
// tre cose:
//
//   1. **il costo si moltiplica.** Cinque riferimenti per sette lingue sono
//      trentacinque generazioni: va detto prima, non scoperto sul tetto;
//   2. **la lettura si paga una volta.** Come è composta un'ad di partenza non
//      dipende dalla lingua: si legge una volta per riferimento e si riusa. È
//      la chiamata cara, ed è l'unica che vede l'immagine;
//   3. **la scrittura no.** Il copy si riscrive per ogni lingua, perché
//      tradurre un hook produce un hook che non aggancia. Costa millesimi.
//
// Nessun passo inventa dati: se una prova (numeri, recensioni, premi) non
// esiste nel brief, non entra nell'immagine.

export type Blocco = { ruolo: string; testo: string };

export type Struttura = {
  layout?: string;
  visivo?: string;
  blocchi?: { ruolo: string; testo: string; posizione?: string }[];
  perche_funziona?: string;
  prove_usate?: string[];
};

export type Copy = { blocchi?: Blocco[]; nota?: string };

const MODELLO_LETTURA = "claude-sonnet-5";

/**
 * Passo 1 — come è fatta l'ad di partenza.
 *
 * Guarda l'immagine e restituisce la sua ossatura: dove sta cosa, che ruolo ha
 * ogni testo nella vendita, e perché regge. Non giudica il prodotto: quello
 * cambia, la struttura resta.
 */
export async function leggiRiferimento(url: string, apiKey: string): Promise<{ ok: true; struttura: Struttura } | { ok: false; error: string }> {
  const r = await callTool({
    apiKey, model: MODELLO_LETTURA, maxTokens: 2000, fonte: "statiche-struttura",
    immagini: [url],
    system: [
      "Analizzi ad statiche che girano già, per capirne la struttura.",
      "Non descrivere il prodotto: descrivi COME è costruita l'immagine e che ruolo ha ogni testo nella vendita.",
      "Il ruolo è la funzione (hook, promessa, obiezione, prova, prezzo, urgenza, call to action), non la posizione.",
      "Se un testo non è leggibile, ometti quel blocco invece di indovinarlo.",
    ].join(" "),
    userMsg: "Leggi questa ad e restituisci la sua struttura.",
    tool: {
      name: "struttura",
      description: "L'ossatura dell'ad di riferimento.",
      input_schema: {
        type: "object",
        properties: {
          layout: { type: "string", description: "IN ENGLISH: come è composta — divisioni, gerarchia, dove sta il prodotto, dove sta il testo" },
          visivo: { type: "string", description: "IN ENGLISH: cosa si vede (soggetto, ambiente, luce, inquadratura), senza il testo" },
          blocchi: {
            type: "array",
            description: "I testi presenti, nell'ordine in cui si leggono",
            items: {
              type: "object",
              properties: {
                ruolo: { type: "string", description: "hook | promessa | obiezione | prova | prezzo | urgenza | cta | altro" },
                testo: { type: "string", description: "il testo originale, letterale" },
                posizione: { type: "string", description: "dove sta nell'immagine" },
              },
              required: ["ruolo", "testo"],
            },
          },
          perche_funziona: { type: "string", description: "in italiano, una riga: cosa fa scattare questa ad" },
          prove_usate: { type: "array", items: { type: "string" }, description: "numeri, recensioni, loghi o premi mostrati (letterali)" },
        },
        required: ["layout", "visivo", "blocchi"],
      },
    },
  });
  if (!r.ok) return { ok: false, error: r.error ?? "lettura fallita" };
  return { ok: true, struttura: (r.input ?? {}) as Struttura };
}

/**
 * Passo 2 — lo stesso mestiere, in una lingua, per il nostro prodotto.
 *
 * Riceve la struttura letta e restituisce SOLO i testi. Il visivo lo decide lo
 * stile, non il copywriter: mescolare le due cose è il modo più rapido per
 * ottenere venti immagini che si somigliano e non dicono niente.
 */
export async function scriviCopy(opts: {
  apiKey: string; model: string;
  struttura: Struttura; linguaId: string;
  marca: string; brief: string; angolo: string; contesto: string;
  /** la riga del tipo di attività (istruzioneTipo): un corso non ha unboxing */
  tipo?: string;
}): Promise<{ ok: true; copy: Copy } | { ok: false; error: string }> {
  const l = lingua(opts.linguaId);
  const r = await callTool({
    apiKey: opts.apiKey, model: opts.model, maxTokens: 1500, fonte: "statiche-copy", uscita: { pubblico: opts.linguaId },
    system: [
      `Scrivi il testo di un'ad statica per ${opts.marca}.`,
      opts.tipo ?? "",
      "Ricevi la struttura di un'ad che funziona già e la RIFAI per il nostro prodotto: stessi ruoli, stessa sequenza, stesso peso — testo nostro.",
      "Non tradurre l'originale: quello che funziona è la struttura, non le parole.",
      "Ogni blocco deve stare su un'immagine: hook entro ~8 parole, il resto brevissimo. Un paragrafo su una statica non si legge.",
      "NON inventare numeri, percentuali, recensioni, premi o garanzie: se la prova non è nel contesto qui sotto, riscrivi quel blocco in modo che funzioni senza dati, oppure omettilo.",
      "Nessun claim medico assoluto.",
      istruzioneLingua(opts.linguaId),
    ].filter(Boolean).join(" "),
    userMsg: JSON.stringify({
      struttura_di_partenza: opts.struttura,
      nostro_angolo: opts.angolo || null,
      nostro_brief: opts.brief || null,
      contesto_di_marca: opts.contesto.slice(0, 4000) || null,
      lingua: `${l.nome} (${l.nativo})`,
    }, null, 2),
    tool: {
      name: "copy",
      description: "I testi dell'ad, nella lingua richiesta.",
      input_schema: {
        type: "object",
        properties: {
          blocchi: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ruolo: { type: "string", description: "lo stesso ruolo del blocco di partenza" },
                testo: { type: "string", description: `il testo, in ${l.nativo}` },
              },
              required: ["ruolo", "testo"],
            },
          },
          nota: { type: "string", description: "in italiano: cosa hai dovuto cambiare o omettere, e perché" },
        },
        required: ["blocchi"],
      },
    },
  });
  if (!r.ok) return { ok: false, error: r.error ?? "copy fallito" };
  return { ok: true, copy: (r.input ?? {}) as Copy };
}

/** Il prompt finale dell'immagine: struttura del riferimento, roba nostra. */
export async function componiPrompt(opts: {
  struttura: Struttura; copy: Copy; linguaId: string;
  stileId: string | null; brand: string;
  avatar?: { name: string; description: string | null; reference_urls: string[]; vestiario?: string | null } | null;
  conProdotto: boolean; refUrl: string;
}): Promise<{ prompt: string; riferimenti: string[] }> {
  const stile = await stileEffettivo(opts.stileId, opts.brand);
  const avatarRefs = (opts.avatar?.reference_urls ?? []).slice(0, 3);
  const refProdotto = opts.conProdotto ? await fotoProdotto(1) : [];

  const scena = [
    `Build a static ad image with this layout: ${opts.struttura.layout ?? "single subject, headline on top, product bottom"}.`,
    `What is shown: ${opts.struttura.visivo ?? "the product in a real, lived-in setting"}.`,
    avatarRefs.length
      ? "The person is the character from the reference photos: same face, same age, same build."
      : "",
    opts.conProdotto
      ? "The product shown must be exactly the one in the product reference photo."
      : "No product appears in this image.",
    "Keep the composition and the reading order of the reference, not its brand, not its product, not its text.",
  ].filter(Boolean).join(" ");

  // Le etichette: senza dire quale immagine è cosa, il modello le fonde e il
  // risultato è un ibrido fra l'ad di partenza e il nostro prodotto.
  const etichette = etichettaRiferimenti([
    { url: opts.refUrl, cosa: "the reference ad: copy its layout and reading order ONLY — not its brand, product or text" },
    ...avatarRefs.map(() => ({ url: "", cosa: "a reference photo of the character" })),
    ...refProdotto.map(() => ({ url: "", cosa: "a reference photo of the REAL product: it must match exactly" })),
  ]);

  const prompt = promptStatica({
    stile: stile.immagine,
    scena,
    testi: (opts.copy.blocchi ?? []).map((b) => ({ ruolo: b.ruolo, testo: b.testo })),
    lingua: lingua(opts.linguaId).nativo,
    camera: stile.camera,
    riferimenti: etichette,
    personaggio: opts.avatar ? descriviPersonaggio(opts.avatar.name, opts.avatar.description, "foto", opts.avatar.vestiario ?? null) : null,
    fisicita: stile.fisicita,
  });

  return { prompt, riferimenti: [opts.refUrl, ...avatarRefs, ...refProdotto].slice(0, 6) };
}

/** La chiave Anthropic dell'account, o il motivo per cui non si parte. */
export async function chiaveClaude(): Promise<{ ok: true; apiKey: string; model: string } | { ok: false; error: string }> {
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" };
  return { ok: true, apiKey: secrets.api_key, model: config.model || "claude-sonnet-5" };
}

/**
 * Il contesto di marca dalla Bibbia: prodotto, pubblico, prove reali.
 *
 * La definizione di «contesto di marca» e' una sola e sta in
 * `contesto-bibbia.ts`. Qui c'era un filtro per prefisso che tagliava fuori i
 * dati canonici, ed e' il motivo per cui una statica non citava mai un numero.
 */
export async function contestoMarca(brand: string): Promise<string> {
  try {
    const { data } = await getServerSupabase()
      .from("bibbia_sections").select("path, content").eq("brand", brand).in("path", PERCORSI_BIBBIA);
    const c = montaContesto((data as { path: string; content: string | null }[]) ?? [],
      { budget: 6000, perSezione: 700 });
    return [c.testo, dichiaraBuchi(c)].filter(Boolean).join("\n\n");
  } catch {
    return "";
  }
}

export { avviaImmagine };


// ── Gli angoli: la stessa struttura, leve diverse ─────────────────────────
//
// Venti immagini con lo stesso angolo non sono un test: sono venti copie. Il
// test vero tiene ferma la struttura che funziona e cambia LA LEVA — il
// partner che non dorme, il collega che lo nota, i soldi buttati in rimedi
// che non funzionano. Quale vince non si sa prima: è esattamente il motivo
// per cui si producono in blocco.
//
// Gli angoli non si inventano dal nulla: si pescano dalla Bibbia (avatar,
// pain points, benefici, e la sezione angle se è compilata). Quando la Bibbia
// non basta per farne quanti ne sono stati chiesti, se ne restituiscono meno
// invece di riempire con varianti della stessa cosa — e chi guarda lo vede.

export type AngoloProposto = { nome: string; leva: string };

export async function proponiAngoli(opts: {
  apiKey: string; model: string; quanti: number;
  marca: string; contesto: string; linguaId: string;
  /** l'angolo scritto a mano, se c'è: fa da primo e da esempio del tono */
  base?: string;
}): Promise<{ ok: true; angoli: AngoloProposto[] } | { ok: false; error: string }> {
  const quanti = Math.min(Math.max(opts.quanti, 1), 12);
  const l = lingua(opts.linguaId);
  const r = await callTool({
    apiKey: opts.apiKey, model: opts.model, maxTokens: 1500, fonte: "statiche-angoli", uscita: { pubblico: opts.linguaId },
    system: [
      `Trovi gli ANGOLI di comunicazione per le ad di ${opts.marca}.`,
      "Un angolo non è un beneficio: è la LEVA con cui si attacca — chi guarda deve riconoscersi in una situazione, non leggere una promessa.",
      "Ogni angolo deve essere DIVERSO dagli altri per leva, non per parole: se due si potrebbero scambiare, ne hai fatto uno solo.",
      "Prendili dal contesto qui sotto: pain points, avatar, benefici, angoli già in Bibbia. Non inventare situazioni che il contesto non sostiene.",
      `Scrivi in ${l.nome} (${l.id}).`,
      "Se il contesto non regge il numero richiesto, restituiscine MENO: meglio quattro angoli veri che otto sfumature dello stesso.",
    ].join(" "),
    userMsg: JSON.stringify({
      quanti_ne_servono: quanti,
      angolo_di_partenza: opts.base?.trim() || null,
      contesto: opts.contesto.slice(0, 9000),
    }),
    tool: {
      name: "angoli",
      description: "Gli angoli distinti con cui attaccare, uno per test.",
      input_schema: {
        type: "object",
        properties: {
          angoli: {
            type: "array",
            description: `Da 1 a ${quanti} angoli, ognuno diverso dagli altri per LEVA.`,
            items: {
              type: "object",
              properties: {
                nome: { type: "string", description: "Due o tre parole per riconoscerlo: «il partner non dorme», «i soldi buttati»." },
                leva: { type: "string", description: "Una frase: la situazione o la tensione su cui fa leva questo angolo, con le parole del cliente." },
              },
              required: ["nome", "leva"],
            },
          },
        },
        required: ["angoli"],
      },
    },
  });
  if (!r.ok) return { ok: false, error: r.error ?? "proposta angoli fallita" };
  const out = (r.input as { angoli?: AngoloProposto[] }).angoli ?? [];
  const puliti = out
    .map((a) => ({ nome: String(a.nome ?? "").trim().slice(0, 60), leva: String(a.leva ?? "").trim().slice(0, 300) }))
    .filter((a) => a.nome && a.leva)
    .slice(0, quanti);
  if (puliti.length === 0) return { ok: false, error: "nessun angolo utilizzabile dal contesto" };
  return { ok: true, angoli: puliti };
}
