// L'interprete del copy: legge un copione come lo leggerebbe un direttore
// creativo, non come lo leggerebbe un parser.
//
// Il parser deterministico (importa-copione.ts) riconosce quello che ha una
// forma: i timestamp, le quadre con l'etichetta, i separatori. Ma un copione
// vero è pieno di indicazioni che una forma non ce l'hanno:
//
//   «(mostra il bite in mano, primo piano)»
//   «— tono stanco, seduto in cucina —»
//   «B-ROLL: la confezione che si apre»
//   «Marco, camicia bianca, in ufficio: “Il punto non è il naso”»
//
// Buttarle via significa pagare una clip in cui il prodotto non c'è, la
// persona è in un'altra stanza e sorride mentre dice che non dorme da mesi.
// Tenerle dentro la battuta è peggio: il modello le RECITA.
//
// Qui l'AI fa una cosa sola e la fa su tutto il testo: separare ciò che si
// SENTE (la battuta, verbatim: non si riscrive mai) da ciò che si VEDE, e
// tradurre il visto nelle impostazioni che la scena ha già — mani, emozione,
// parlato o b-roll, luogo, aspetto. Le stesse che avresti messo a mano,
// scegliendole dai menu.
//
// Cosa NON fa: inventare battute, tradurre, accorciare, riscrivere. Il copy
// è del CEO — l'AI ne è il lettore, non l'autore.

import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { EMOZIONI } from "@/lib/studio/emozioni";
import { nomeLingua } from "@/lib/lingue";

export type ScenaInterpretata = {
  idx: number;
  /** solo ciò che si sente, verbatim dal copione */
  speech: string;
  durata: number;
  /** parlato in camera, oppure inserto muto */
  ripresa: "parlato" | "broll";
  /** cosa fanno le mani: dichiararlo è l'unico modo di non trovarci un oggetto a caso */
  mani: "prodotto" | "libere";
  /** l'id di un'emozione del catalogo, quando il copione la dichiara */
  emozione: string | null;
  /** la regia dichiarata dal copione: cosa si vede in questa scena */
  indicazione: string | null;
  /** dove siamo, se il copione lo dice (vale per questa scena in poi) */
  luogo: string | null;
  /** com'è la persona in questa scena: vestiti, oggetti addosso, aspetto */
  aspetto: string | null;
  /** chi parla, nei copioni a due voci */
  chi: "conduce" | "ospite" | null;
};

export type EsitoInterprete = {
  ok: boolean;
  scene: ScenaInterpretata[];
  avvisi: string[];
  error?: string;
};

/**
 * Legge il copione e ne ricava le scene già configurate.
 *
 * `contesto` è quello che il sistema sa già e che il copione può dare per
 * scontato: il prodotto, il personaggio, lo stile dell'ad. Serve a capire
 * che «lo tiene in mano» vuol dire il bite, e non un oggetto qualunque.
 */
export async function interpretaCopy(opts: {
  testo: string;
  lingua?: string;
  progettoId?: number | null;
  contesto?: { prodotto?: string | null; personaggio?: string | null; stile?: string | null; dueVoci?: boolean };
}): Promise<EsitoInterprete> {
  const testo = opts.testo.trim();
  if (!testo) return { ok: false, scene: [], avvisi: [], error: "Il copione è vuoto." };

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return {
      ok: false, scene: [], avvisi: [],
      error: "Claude non è collegato: il copione viene letto con le sole regole di forma (timestamp e [ON SCREEN]).",
    };
  }

  const due = opts.contesto?.dueVoci === true;
  const tool = {
    name: "scene",
    description: "Le scene ricavate dal copione: cosa si sente, e tutto ciò che il copione dice di far vedere.",
    input_schema: {
      type: "object",
      properties: {
        scene: {
          type: "array",
          items: {
            type: "object",
            properties: {
              speech: {
                type: "string",
                description: "SOLO le parole che si sentono, VERBATIM dal copione. Nessuna indicazione di regia, nessuna parentesi, nessun nome del parlante. Vuoto se la scena è un inserto muto.",
              },
              durata: { type: "number", description: "Secondi della clip: quelli del copione se dichiarati, altrimenti stimati sul parlato (2-15)." },
              ripresa: { type: "string", enum: ["parlato", "broll"], description: "«parlato» se qualcuno parla in camera; «broll» se è un inserto che si vede mentre la voce continua." },
              mani: { type: "string", enum: ["prodotto", "libere"], description: "«prodotto» solo se il copione dice che tiene/mostra qualcosa; altrimenti «libere»." },
              emozione: { type: "string", description: `L'id dell'emozione, se il copione la dichiara. Uno fra: ${EMOZIONI.map((e) => e.id).join(", ")}. Vuoto se non è dichiarata.` },
              indicazione: { type: "string", description: "Cosa si vede in questa scena, come lo dice il copione (b-roll, inquadratura, azione, oggetti). Vuoto se non c'è." },
              luogo: { type: "string", description: "Dove si svolge, se il copione lo dice (es. «cucina di casa», «ufficio»). Vuoto se non lo dice." },
              aspetto: { type: "string", description: "Com'è la persona: vestiti, capelli, oggetti addosso — solo se il copione lo dichiara." },
              ...(due ? { chi: { type: "string", enum: ["conduce", "ospite"], description: "Chi parla in questa scena." } } : {}),
            },
            required: ["speech", "durata", "ripresa", "mani"],
          },
        },
        avvisi: {
          type: "array",
          items: { type: "string" },
          description: "Quello che nel copione non torna e che l'umano deve sapere: passaggi ambigui, indicazioni contraddittorie, battute troppo lunghe per la loro durata.",
        },
      },
      required: ["scene"],
    },
  };

  const ctx = opts.contesto ?? {};
  const system = [
    "Leggi un copione di un'ad e ricavane le SCENE, una per clip.",
    "Il tuo compito è separare ciò che si SENTE da ciò che si VEDE, e tradurre ciò che si vede nelle impostazioni della scena.",
    "REGOLA FERMA: il parlato è del copywriter e non si tocca. Copialo VERBATIM, parola per parola. Non riscrivere, non accorciare, non tradurre, non correggere, non aggiungere frasi che non ci sono.",
    "Dalla battuta togli SOLO ciò che non si recita: nomi del parlante, timestamp, indicazioni di regia fra parentesi o quadre, note di tono, didascalie in maiuscolo.",
    "Quelle indicazioni non si buttano: diventano `indicazione`, `mani`, `emozione`, `luogo`, `aspetto`. È l'informazione che evita di pagare una clip in cui il prodotto non c'è o la persona sta in un'altra stanza.",
    "`mani: prodotto` SOLO se il copione dice che tiene, mostra o indica qualcosa. Se non lo dice, `libere`: un oggetto messo lì dal modello è quasi sempre un prodotto che non è il nostro.",
    "`ripresa: broll` quando l'inquadratura mostra una cosa e non una persona che parla — in quel caso la clip nasce muta e il parlato va in voce fuori campo.",
    "Una scena per battuta o per inserto. Se una battuta è troppo lunga per una clip (oltre 15 secondi di parlato) spezzala su un confine di frase, mai a metà.",
    "Quando il copione dichiara una durata (timestamp), quella vince sulla stima.",
    ctx.prodotto ? `Il prodotto dell'ad è: ${ctx.prodotto}. Quando il copione dice «lo mostra» o «in mano», è questo.` : "",
    ctx.personaggio ? `Il personaggio è: ${ctx.personaggio}.` : "",
    ctx.stile ? `Formato dell'ad: ${ctx.stile}.` : "",
    due ? "Il copione è un dialogo a due: per ogni scena dichiara chi parla — «conduce» fa le domande, «ospite» risponde." : "",
    `La lingua del parlato è ${nomeLingua(opts.lingua ?? "it")}: lasciala com'è.`,
  ].filter(Boolean).join(" ");

  let json: {
    content?: { type: string; name?: string; input?: { scene?: Record<string, unknown>[]; avvisi?: string[] } }[];
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-copy-interprete", ref: opts.progettoId ?? null, brand: await brandAttivo(), apiKey,
      uscita: { pubblico: opts.lingua ?? "it" },
      body: {
        model: config.model || "claude-sonnet-5",
        max_tokens: 16000,
        system,
        tools: [tool],
        tool_choice: { type: "tool", name: "scene" },
        messages: [{ role: "user", content: `COPIONE DA INTERPRETARE:\n\n${testo.slice(0, 40000)}` }],
      },
    });
  } catch (e) {
    return { ok: false, scene: [], avvisi: [], error: e instanceof Error ? e.message : String(e) };
  }
  if (json.error) return { ok: false, scene: [], avvisi: [], error: json.error.message ?? "Claude ha rifiutato la lettura." };

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "scene")?.input;
  const grezze = blocco?.scene ?? [];
  if (grezze.length === 0) {
    return { ok: false, scene: [], avvisi: [], error: "Il modello non ha ricavato nessuna scena dal copione." };
  }

  // Quello che torna dal modello si valida qui: un'emozione fuori catalogo o
  // una durata impossibile non entrano in tabella. Il modello propone, i
  // vincoli del sistema restano quelli di sempre.
  const scene: ScenaInterpretata[] = grezze.map((g, i) => {
    const speech = String(g.speech ?? "").trim();
    const ripresa = g.ripresa === "broll" || !speech ? "broll" as const : "parlato" as const;
    const emo = String(g.emozione ?? "").trim();
    return {
      idx: i,
      speech,
      durata: Math.min(15, Math.max(2, Math.round(Number(g.durata) || 5))),
      ripresa,
      mani: g.mani === "prodotto" ? "prodotto" as const : "libere" as const,
      emozione: EMOZIONI.some((e) => e.id === emo) ? emo : null,
      indicazione: String(g.indicazione ?? "").trim() || null,
      luogo: String(g.luogo ?? "").trim() || null,
      aspetto: String(g.aspetto ?? "").trim() || null,
      chi: g.chi === "conduce" ? "conduce" as const : g.chi === "ospite" ? "ospite" as const : null,
    };
  }).filter((s) => s.speech || s.indicazione);

  return { ok: scene.length > 0, scene, avvisi: (blocco?.avvisi ?? []).map(String) };
}
