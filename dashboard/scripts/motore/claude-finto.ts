// Claude finto per la prova a costo zero del motore (tappa 1).
//
// Risponde come /v1/messages con il tool_use che il chiamante chiede — la
// riscrittura del copione, le scene, le regie — e niente altro: una chiamata
// che qui non è prevista torna come errore, così si vede subito chi l'ha fatta.
// I testi sono generici e non parlano di nessun brand: servono a far girare la
// catena (controlli, import, regie), non vanno in onda.

type Blocco = { type?: string; text?: string };
type Corpo = {
  model?: unknown;
  tools?: { name?: unknown }[];
  tool_choice?: { name?: unknown };
  messages?: { role?: unknown; content?: unknown }[];
};

/** Il copione finto: sette battute, circa 100 parole, 35 secondi letti. */
export const COPIONE_FINTO = [
  "Ti è mai capitato di arrivare a sera e non ricordare cosa hai fatto davvero?",
  "A me succedeva ogni settimana, anche quando ero sicura di aver lavorato tanto.",
  "Il problema non era la voglia: era che tenevo tutto a mente, e la mente perde i pezzi.",
  "Poi ho iniziato a scrivere ogni mattina le cose che contano, prima di aprire il telefono.",
  "Bastano pochi minuti, e la giornata smette di decidere al posto mio.",
  "Non serve un metodo complicato: serve un posto dove guardare quando ti perdi.",
  "Se vuoi provarlo, il link è qui sotto: comincia domani mattina, prima del caffè.",
].join("\n");

/** La prova finta della ripresa unica: due battute lunghe, la base (fino a 15 s) e il suo allungamento (fino a 10). */
export const COPIONE_RIPRESA_FINTO = [
  "Ti è mai capitato di arrivare a sera e non ricordare cosa hai fatto davvero? A me succedeva ogni settimana. Il problema non era la voglia: era che tenevo tutto a mente.",
  "Poi ho iniziato a scrivere ogni mattina le cose che contano. Se vuoi provarlo, il link è qui sotto.",
].join("\n");

/** Il montaggio della ripresa unica finta: le frasi che ancorano le grafiche sono nel copione qui sopra. */
export const MONTAGGIO_FINTO = {
  marca: { monogramma: "QA", nome: "Quaderno Acceso", riga: "marchio di prova", da: "Poi ho iniziato" },
  invito: { sopra: "Guarda qui sotto", testo: "Provalo", da: "Se vuoi provarlo" },
  parole_rosse: ["problema"],
  parole_verdi: ["mattina", "contano"],
  grafiche: [
    { modello: "statement", da: "A me succedeva", fino_a: "Il problema", params: { serif: "Succede", bold: "ogni settimana", underline_at: "@settimana" } },
  ],
};

/** Dove si gira la prova finta, in inglese come nel brief vero: apre la regia di ogni battuta. */
export const AMBIENTAZIONE_FINTA =
  "In a bright city apartment: she sits at a small kitchen table by the window, soft morning daylight, a mug and a closed notebook on the table behind her.";

/** Il gesto di ogni battuta del copione finto, una per riga: solo mani e viso, niente oggetti in mano. */
export const REGIE_FINTE = [
  "Talking straight into the lens with a puzzled half-smile, she tilts her head and opens one hand as if asking a question.",
  "She shakes her head slowly and taps the table with two fingers, remembering a tiring week.",
  "She touches her temple with one finger, then spreads her fingers apart as if something slips away.",
  "She nods, counting off small points on her fingers, calm and focused.",
  "Relaxed now, she leans back slightly and smiles, palms open toward the lens.",
  "She waves one hand gently to brush the idea aside, then rests both hands on the table.",
  "Friendly and direct, she points down toward the bottom of the frame with one finger, smiling.",
];

/** Le regie finte, in inglese come quelle vere; il volto non si descrive mai. */
const REGIE_PARLATE = [
  "Selfie framing at arm's length in a bright home kitchen; the subject leans slightly toward the lens and opens one hand as if asking a question; morning light drifts across the counter.",
  "Medium close-up by a window; the subject shakes their head slowly and taps a closed laptop beside them; outside, the afternoon light fades a little.",
  "Handheld framing at a desk covered in loose sticky notes; the subject lifts one note and lets it fall; a gentle push-in follows the gesture.",
  "Morning scene at the same desk; the subject writes a short list in an open notebook, then turns the phone face down; the camera drifts to the page.",
  "Selfie framing while walking through a calm living room; the subject smiles and gestures with relaxed hands; soft daylight, slight handheld sway.",
  "Close framing on the couch; the subject holds up the open notebook toward the lens for a beat, then lowers it; a slow pull-back reveals the room.",
  "Kitchen at sunrise; the subject points down below the frame with one finger, then reaches for a coffee cup; warm light fills the background.",
];
const REGIA_INSERTO = "Close-up of an open notebook on a wooden desk, a pen moving across the page; soft daylight and a slow push-in. No people in frame.";

function testoUtente(c: Corpo): string {
  const m = (c.messages ?? []).find((x) => x?.role === "user");
  if (!m) return "";
  if (typeof m.content === "string") return m.content;
  if (Array.isArray(m.content)) {
    return (m.content as Blocco[]).filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n");
  }
  return "";
}

function nomeStrumento(c: Corpo): string {
  const scelto = typeof c.tool_choice?.name === "string" ? c.tool_choice.name : "";
  if (scelto) return scelto;
  const primo = c.tools?.[0]?.name;
  return typeof primo === "string" ? primo : "";
}

function parole(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

function riscrittura(): Record<string, unknown> {
  return {
    lettura: {
      formato: "Ad breve parlata in camera, una persona sola",
      angolo: "Il problema di tutti i giorni prima della soluzione",
      consapevolezza: "Consapevole del problema, non ancora della soluzione",
      apertura: "Una domanda che chi guarda si è già fatto",
      prove: "Esperienza personale raccontata, nessun dato",
      obiezioni: "«Non ho tempo», «serve un metodo complicato»",
    },
    ponti: [
      { originale: "Apre con una domanda sul problema di ogni giorno", ruolo: "gancio", nostro: "La stessa domanda sul nostro problema", perche: "Stesso problema del cliente: si riconosce prima di sentire il prodotto", esito: "regge" },
      { originale: "Racconta il prima con un esempio personale", ruolo: "problema", nostro: "Il prima raccontato in prima persona", perche: "Stesso desiderio: smettere di sentirsi in ritardo", esito: "regge" },
      { originale: "Dice da dove nasce il problema", ruolo: "causa", nostro: "Tenere tutto a mente", perche: "Stessa causa, detta con parole nostre e senza dati presi dall'originale", esito: "adattato" },
      { originale: "Cita quanti clienti lo usano", ruolo: "prova", nostro: "", perche: "Il dato è suo e non lo possiamo dimostrare", esito: "scartato" },
      { originale: "Chiude con l'invito al link", ruolo: "invito", nostro: "L'invito al link con un primo passo piccolo", perche: "Stessa obiezione chiusa: cominciare costa poco", esito: "regge" },
    ],
    copione: COPIONE_FINTO,
    cambiato: [
      "Tolto il numero di clienti: è suo, non nostro.",
      "L'apertura resta una domanda, ma sul nostro problema.",
    ],
  };
}

/** Le scene dal copione: una per riga, le righe fra parentesi diventano l'indicazione della battuta dopo. */
function scene(testo: string): Record<string, unknown> {
  const i = testo.indexOf("COPIONE DA INTERPRETARE:");
  const corpo = i >= 0 ? testo.slice(i + "COPIONE DA INTERPRETARE:".length) : testo;
  const righe = corpo.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const out: Record<string, unknown>[] = [];
  let indicazione = "";
  for (const r of righe) {
    // «---» separa i blocchi: non è una battuta.
    if (/^-{3,}$/.test(r)) continue;
    if (/^\(.*\)$/.test(r)) { indicazione = r.slice(1, -1).trim(); continue; }
    out.push({
      speech: r,
      durata: Math.min(15, Math.max(2, Math.round(parole(r) / 2.5))),
      ripresa: "parlato",
      mani: "libere",
      emozione: "",
      indicazione,
      luogo: "",
      aspetto: "",
    });
    indicazione = "";
  }
  return { scene: out, avvisi: [] };
}

/** Le regie per gli id del briefing («— id N · scena I · Ss»); un B-ROLL mostra la cosa, non chi parla. */
function regie(testo: string): Record<string, unknown> {
  const i = testo.indexOf("SCENE DI CUI SCRIVERE LA REGIA:");
  const briefing = i >= 0 ? testo.slice(i) : testo;
  const blocchi = briefing.split(/\n(?=— id )/).filter((b) => b.startsWith("— id "));
  const out = blocchi.map((b, k) => {
    const id = Number(/^— id (\d+)/.exec(b)?.[1] ?? NaN);
    const scena = Number(/· scena (\d+)/.exec(b)?.[1] ?? k);
    const inserto = /\n\s*B-ROLL:/.test(b);
    return { id, regia: inserto ? REGIA_INSERTO : REGIE_PARLATE[Math.abs(scena) % REGIE_PARLATE.length] };
  }).filter((r) => Number.isFinite(r.id));
  return { scene: out };
}

let progressivo = 0;

/** La risposta di /v1/messages per il corpo ricevuto: `status` e `json` da rimandare indietro. */
export function rispostaClaudeFinta(corpoGrezzo: unknown): { status: number; json: unknown } {
  const c = (corpoGrezzo && typeof corpoGrezzo === "object" ? corpoGrezzo : {}) as Corpo;
  const nome = nomeStrumento(c);
  const testo = testoUtente(c);
  let input: Record<string, unknown> | null = null;
  if (nome === "riscrittura") input = riscrittura();
  else if (nome === "scene") input = scene(testo);
  else if (nome === "regie") input = regie(testo);
  if (!input) {
    return {
      status: 400,
      json: {
        type: "error",
        error: { type: "invalid_request_error", message: `Claude finto: chiamata non prevista nella prova (strumento «${nome || "nessuno"}»).` },
      },
    };
  }
  progressivo += 1;
  const ingresso = JSON.stringify(c).length;
  const uscita = JSON.stringify(input).length;
  return {
    status: 200,
    json: {
      id: `msg_finto_${progressivo}`,
      type: "message",
      role: "assistant",
      model: typeof c.model === "string" ? c.model : "claude-finto",
      content: [{ type: "tool_use", id: `toolu_finto_${progressivo}`, name: nome, input }],
      stop_reason: "tool_use",
      stop_sequence: null,
      // Token stimati (4 caratteri l'uno): la forma è quella vera, i numeri no.
      usage: { input_tokens: Math.max(1, Math.ceil(ingresso / 4)), output_tokens: Math.max(1, Math.ceil(uscita / 4)) },
    },
  };
}
