import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { chiamaClaude } from "@/lib/claude";
import { resolveCreds } from "@/lib/integrations";

// Leggere una trascrizione di call.
//
// Il manuale del coach non è nato a tavolino: è stato ricostruito da call
// vere, una alla volta. Questo è quel lavoro, fatto ogni volta che arriva
// una registrazione nuova — e con due confini che non si spostano:
//
// 1. **la lettura propone, non applica.** Ogni novità diventa una riga in
//    `del_integrazioni` con stato `proposta`. Un manuale che si riscrive da
//    solo è un manuale di cui nessuno risponde, e le procedure le seguono
//    delle persone su clienti che pagano;
// 2. **quello che contraddice il manuale è un CONFLITTO, non una correzione.**
//    Le trascrizioni dicono cosa è stato fatto, non cosa è giusto: quando le
//    due cose divergono decide chi ha l'autorità, non il modello.
//
// La lettura resta in `del_trascrizioni.lettura` come jsonb, perché è una
// LETTURA e non un fatto: rileggendola la vecchia non diventa falsa, diventa
// vecchia.

export type Argomento = { tema: string; su_misura: boolean };

export type Lettura = {
  tappa: string | null;
  sicurezza: "alta" | "media" | "bassa";
  perche: string;
  riassunto: string;
  argomenti: Argomento[];
  novita: { tipo: "AGGIUNTA" | "PRECISAZIONE" | "VARIANTE" | "CONFLITTO"; cosa: string; proposta: string; tappe: string[] }[];
  osservazioni: string[];
  letto_il: string;
  modello: string;
};

const TOOL = {
  name: "lettura",
  description: "La lettura di una trascrizione di call di delivery.",
  input_schema: {
    type: "object" as const,
    properties: {
      tappa: { type: "string", description: "Il codice della tappa del percorso a cui questa call corrisponde ('0'..'10', 'gate_a', 'gate_b'). Stringa vuota se non è riconoscibile." },
      sicurezza: { type: "string", enum: ["alta", "media", "bassa"] },
      perche: { type: "string", description: "Una riga: da cosa si capisce che è quella tappa." },
      riassunto: { type: "string", description: "Cinque righe al massimo: cosa è successo in questa call." },
      argomenti: {
        type: "array",
        description: "Gli argomenti spiegati dal coach. Per ognuno dire se per spiegarlo bisognava guardare il materiale di QUESTO cliente.",
        items: {
          type: "object",
          properties: {
            tema: { type: "string", description: "L'argomento in tre-cinque parole, minuscolo." },
            su_misura: { type: "boolean", description: "true se richiedeva di guardare il materiale di questo cliente specifico; false se sarebbe uguale per chiunque." },
          },
          required: ["tema", "su_misura"],
        },
      },
      novita: {
        type: "array",
        description: "Cosa questa call aggiunge o contraddice rispetto alla procedura scritta. Vuoto se non aggiunge niente: è una risposta legittima.",
        items: {
          type: "object",
          properties: {
            tipo: { type: "string", enum: ["AGGIUNTA", "PRECISAZIONE", "VARIANTE", "CONFLITTO"] },
            cosa: { type: "string", description: "Una riga: cosa cambia e perché conta." },
            proposta: { type: "string", description: "Il testo pronto da incollare nella procedura, nello stile della procedura stessa." },
            tappe: { type: "array", items: { type: "string" }, description: "I codici delle tappe toccate." },
          },
          required: ["tipo", "cosa", "proposta", "tappe"],
        },
      },
      osservazioni: {
        type: "array",
        description: "Rilievi sulla conduzione, solo se si vedono nella trascrizione: la prossima call non è stata fissata, non è stato dato un verdetto, il coach ha rispiegato una lezione, il coach ha parlato troppo. Vuoto se la call è condotta bene.",
        items: { type: "string" },
      },
    },
    required: ["tappa", "sicurezza", "perche", "riassunto", "argomenti", "novita", "osservazioni"],
  },
};

const SISTEMA = `Sei l'analista del delivery di una società di consulenza e-commerce.

Leggi la trascrizione di una call fra un coach e un cliente e la confronti con la procedura scritta per quella tappa del percorso.

Regole ferme:
- La trascrizione dice cosa è STATO FATTO, non cosa è giusto. Dove contraddice la procedura scritta, il tipo è CONFLITTO — non correggi la procedura da solo.
- Un argomento è "su misura" quando per dirlo bisognava guardare il materiale di quel cliente specifico. Se sarebbe identico per chiunque, non lo è. È la distinzione che decide se una cosa va registrata come lezione o resta lavoro da call.
- Le proposte si scrivono nello stile della procedura: operative, in seconda persona, senza aggettivi. Niente frasi di riempimento.
- Se la call non aggiunge niente al manuale, "novita" è un array vuoto. Inventare una novità per avere qualcosa da dire è il modo più rapido di rendere inutile questo strumento.
- Non riportare mai dati personali del cliente oltre al nome.`;

/** Legge una trascrizione e deposita le proposte. Non applica niente. */
export async function leggiTrascrizione(id: number): Promise<
  { ok: true; lettura: Lettura; proposte: number } | { ok: false; error: string }
> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { data: tRaw } = await supabase.from("del_trascrizioni")
    .select("id, titolo, quando, testo, call_id, studente_id").eq("brand", BRAND).eq("id", id).maybeSingle();
  const t = tRaw as { id: number; titolo: string | null; quando: string | null; testo: string; call_id: number | null; studente_id: number | null } | null;
  if (!t) return { ok: false, error: "Trascrizione inesistente" };
  if (!t.testo.trim()) return { ok: false, error: "La trascrizione è vuota" };

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return { ok: false, error: "Claude non è collegato: la lettura si fa a mano." };
  const model = config.model || "claude-sonnet-5";

  // La mappa e le procedure scritte: senza, il modello riconosce la tappa a
  // occhio e propone cose che stanno già scritte due paragrafi sopra.
  // La mappa è quella del percorso di questo studente. Prendendole tutte, su
  // un brand con più percorsi il modello sceglierebbe la tappa fra due mappe
  // diverse — e aggancerebbe la call alla procedura di un altro percorso.
  const { data: stu } = t.studente_id
    ? await supabase.from("del_studenti").select("pacchetto").eq("brand", BRAND).eq("id", t.studente_id).maybeSingle()
    : { data: null };
  const { data: pkg } = await supabase.from("del_pacchetti")
    .select("linea").eq("brand", BRAND)
    .eq("codice", (stu as { pacchetto: string } | null)?.pacchetto ?? "").maybeSingle();
  const linea = (pkg as { linea: string | null } | null)?.linea ?? "mentorship";

  const { data: tappe } = await supabase.from("del_tappe")
    .select("codice, nome, fase, settimana_da, settimana_a, tipo, criteri, pagina_id")
    .eq("brand", BRAND).eq("percorso", linea).order("ordine");
  const mappa = ((tappe as { codice: string; nome: string; fase: string; settimana_da: number | null; settimana_a: number | null; tipo: string; criteri: string | null; pagina_id: number | null }[]) ?? []);
  if (!mappa.length) return { ok: false, error: "La mappa del percorso è vuota: semina le tappe prima di leggere una call." };

  const pagineId = mappa.map((m) => m.pagina_id).filter((x): x is number => !!x);
  const { data: pagine } = pagineId.length
    ? await supabase.from("kb_pagine").select("id, titolo, corpo").eq("brand", BRAND).in("id", pagineId)
    : { data: [] as { id: number; titolo: string; corpo: string }[] };
  const perPagina = new Map(((pagine as { id: number; titolo: string; corpo: string }[]) ?? []).map((p) => [p.id, p]));

  const contesto = mappa.map((m) => {
    const p = m.pagina_id ? perPagina.get(m.pagina_id) : null;
    const testa = `[${m.codice}] ${m.nome} — fase ${m.fase}, settimane ${m.settimana_da ?? "?"}–${m.settimana_a ?? "?"}, ${m.tipo}`
      + (m.criteri ? ` · criteri: ${m.criteri}` : "");
    // Le procedure sono lunghe: entra l'inizio, che è dove stanno obiettivo,
    // attivazione e step. Il resto (troubleshooting, prompt) serve a
    // condurre, non a riconoscere.
    return p ? `${testa}\nPROCEDURA SCRITTA:\n${p.corpo.slice(0, 4000)}` : `${testa}\n(procedura non ancora scritta)`;
  }).join("\n\n───\n\n");

  // Una trascrizione di un'ora sta larga in un contesto moderno; il taglio
  // è una rete contro il file sbagliato, non una politica di costo.
  const testo = t.testo.slice(0, 300_000);

  let json: {
    content?: { type: string; name?: string; input?: Partial<Lettura> }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "delivery-lettura", ref: id, brand: BRAND, apiKey,
      body: {
        model, max_tokens: 6000, system: SISTEMA,
        tools: [TOOL], tool_choice: { type: "tool", name: "lettura" },
        messages: [{
          role: "user",
          content: `IL PERCORSO E LE PROCEDURE SCRITTE:\n\n${contesto}\n\n───\n\nLA TRASCRIZIONE DA LEGGERE`
            + (t.titolo ? ` («${t.titolo}»` + (t.quando ? `, ${t.quando})` : ")") : "")
            + `:\n\n${testo}`,
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  const grezza = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "lettura")?.input;
  if (!grezza) return { ok: false, error: "La lettura non ha prodotto niente di utilizzabile." };

  // Validazione: un codice tappa inventato non fallisce, aggancia la call a
  // una procedura che non esiste — ed è peggio, perché sembra funzionare.
  const codici = new Set(mappa.map((m) => m.codice));
  const tappa = grezza.tappa && codici.has(grezza.tappa) ? grezza.tappa : null;

  const lettura: Lettura = {
    tappa,
    sicurezza: (["alta", "media", "bassa"] as const).includes(grezza.sicurezza as "alta")
      ? (grezza.sicurezza as Lettura["sicurezza"]) : "bassa",
    perche: String(grezza.perche ?? "").trim(),
    riassunto: String(grezza.riassunto ?? "").trim(),
    argomenti: (grezza.argomenti ?? []).filter((a) => a?.tema?.trim())
      .map((a) => ({ tema: String(a.tema).trim().toLowerCase(), su_misura: a.su_misura === true })),
    novita: (grezza.novita ?? []).filter((n) => n?.cosa?.trim())
      .map((n) => ({
        tipo: (["AGGIUNTA", "PRECISAZIONE", "VARIANTE", "CONFLITTO"] as const).includes(n.tipo) ? n.tipo : "AGGIUNTA",
        cosa: String(n.cosa).trim(),
        proposta: String(n.proposta ?? "").trim(),
        tappe: (n.tappe ?? []).map(String).filter((c) => codici.has(c)),
      })),
    osservazioni: (grezza.osservazioni ?? []).map(String).filter((s) => s.trim()),
    letto_il: new Date().toISOString(),
    modello: model,
  };

  const { error: errU } = await supabase.from("del_trascrizioni")
    .update({ lettura, stato: "letta", letto_il: lettura.letto_il })
    .eq("id", id).eq("brand", BRAND);
  if (errU) return { ok: false, error: errU.message };

  // Le proposte: una riga per novità, tutte in stato `proposta`.
  let proposte = 0;
  if (lettura.novita.length) {
    const fonte = t.titolo?.trim() || `Trascrizione #${id}`;
    const { error, data } = await supabase.from("del_integrazioni").insert(
      lettura.novita.map((n) => ({
        brand: BRAND, trascrizione_id: id, fonte,
        tappe: n.tappe.length ? n.tappe : (tappa ? [tappa] : []),
        tipo: n.tipo, cosa: n.cosa, proposta: n.proposta || null, stato: "proposta",
      })),
    ).select("id");
    if (error) return { ok: false, error: `Lettura salvata, proposte non depositate: ${error.message}` };
    proposte = ((data as { id: number }[]) ?? []).length;
  }

  // Se la call era già collegata a una riga di `del_call` senza tappa, la
  // tappa riconosciuta la riempie: è l'unica scrittura che questa lettura fa
  // fuori da sé, ed è reversibile.
  if (t.call_id && tappa) {
    const t2 = mappa.find((m) => m.codice === tappa);
    const { data: c } = await supabase.from("del_call")
      .select("id, tappa_id").eq("brand", BRAND).eq("id", t.call_id).maybeSingle();
    if (t2 && c && !(c as { tappa_id: number | null }).tappa_id) {
      const { data: riga } = await supabase.from("del_tappe")
        .select("id").eq("brand", BRAND).eq("percorso", linea).eq("codice", tappa).maybeSingle();
      const tappaId = (riga as { id: number } | null)?.id;
      if (tappaId) {
        await supabase.from("del_call").update({ tappa_id: tappaId }).eq("id", t.call_id).eq("brand", BRAND);
      }
    }
  }

  return { ok: true, lettura, proposte };
}

/**
 * Gli argomenti letti finora, nella forma che serve a `daRegistrare`.
 *
 * Si legge da tutte le trascrizioni già lette: la domanda «cosa stiamo
 * rispiegando a voce ogni volta» non si risponde su una call sola.
 */
export async function argomentiLetti(): Promise<{ tema: string; trascrizione_id: number; tappa: string | null; su_misura: boolean }[]> {
  const brand = await brandAttivo();
  const { data } = await getServerSupabase().from("del_trascrizioni")
    .select("id, lettura").eq("brand", brand).not("lettura", "is", null);
  const out: { tema: string; trascrizione_id: number; tappa: string | null; su_misura: boolean }[] = [];
  for (const r of ((data as { id: number; lettura: Lettura | null }[]) ?? [])) {
    for (const a of (r.lettura?.argomenti ?? [])) {
      out.push({ tema: a.tema, trascrizione_id: r.id, tappa: r.lettura?.tappa ?? null, su_misura: a.su_misura });
    }
  }
  return out;
}
