import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { chiamaClaude } from "@/lib/claude";
import { resolveCreds } from "@/lib/integrations";
import { ordineCall, PERCORSO, type CallFatta, type Tappa } from "@/lib/delivery-conti";

// La call è stata fatta come dice la procedura?
//
// È la domanda che finora si poteva rispondere solo riguardando l'ora di
// registrazione. Qui si legge la trascrizione contro la procedura scritta e
// si dice cosa è stato coperto, cosa è stato saltato e cosa manca della
// Definition of Done.
//
// Due confini, e sono il motivo per cui questo strumento è utilizzabile:
//
// 1. **non è una pagella.** Un coach bravo salta un pezzo di proposito e ne
//    aggiunge un altro; il valore è dire COSA è successo, non dare un voto.
//    Un punteggio trasformerebbe una verifica in una minaccia, e la prima
//    cosa che si smette di fare con una minaccia è caricare le trascrizioni;
// 2. **l'ordine del percorso lo decide il codice, non il modello.** È un
//    confronto fra indici: una risposta che cambia a ogni chiamata su «hai
//    saltato la (2)?» non serve a nessuno. Il modello legge il contenuto,
//    la funzione pura legge la sequenza.

export type Verifica = {
  tappa: string | null;
  /** il recap pronto da incollare nel gruppo, compilato con quello che è successo */
  recap: string | null;
  /** i task assegnati al CLIENTE: vanno nel recap, non nel calendario del coach */
  task_cliente: { cosa: string; entro: string | null }[];
  /** gli impegni presi dal COACH: diventano righe nel suo calendario */
  impegni: { cosa: string; entro: string | null }[];
  /** gli step della procedura coperti, con una riga di prova dalla trascrizione */
  coperti: { step: string; prova: string }[];
  /** quelli che non si trovano nella trascrizione */
  saltati: { step: string; quanto: "grave" | "minore"; perche: string }[];
  /** la Definition of Done, voce per voce */
  chiusura: { voce: string; fatto: boolean }[];
  /** cosa il coach ha fatto in più: spesso è la parte migliore della call */
  inPiu: string[];
  durata_stimata_min: number | null;
  /** quanto ha parlato il coach: il manuale dice 20-25 minuti su 60 */
  parlato_coach_pct: number | null;
  nota: string;
  /** l'ordine nel percorso: lo decide il codice */
  ordine: { esito: string; cosa: string; saltate: string[] };
  verificata_il: string;
  modello: string;
};

const TOOL = {
  name: "verifica",
  description: "Il confronto fra una call reale e la procedura scritta per quella tappa.",
  input_schema: {
    type: "object" as const,
    properties: {
      coperti: {
        type: "array",
        description: "Gli step della procedura che si trovano nella trascrizione.",
        items: {
          type: "object",
          properties: {
            step: { type: "string", description: "Lo step come si chiama nella procedura." },
            prova: { type: "string", description: "Una frase breve presa dalla trascrizione che lo dimostra." },
          },
          required: ["step", "prova"],
        },
      },
      saltati: {
        type: "array",
        description: "Gli step della procedura che NON si trovano. Vuoto se non ne manca nessuno.",
        items: {
          type: "object",
          properties: {
            step: { type: "string" },
            quanto: { type: "string", enum: ["grave", "minore"], description: "grave se senza quello step la call non ha fatto il suo lavoro." },
            perche: { type: "string", description: "Una riga: cosa costa averlo saltato." },
          },
          required: ["step", "quanto", "perche"],
        },
      },
      chiusura: {
        type: "array",
        description: "La Definition of Done della procedura, voce per voce, con vero o falso.",
        items: {
          type: "object",
          properties: { voce: { type: "string" }, fatto: { type: "boolean" } },
          required: ["voce", "fatto"],
        },
      },
      inPiu: {
        type: "array",
        description: "Cosa il coach ha fatto che la procedura non chiedeva e che ha funzionato. Spesso è la parte da portare nel manuale.",
        items: { type: "string" },
      },
      durata_stimata_min: { type: "number", description: "Quanto è durata, se i tempi si deducono. Zero se non si può dire." },
      parlato_coach_pct: { type: "number", description: "Percentuale di parlato del coach sul totale. Zero se non si può dire." },
      nota: { type: "string", description: "Tre righe al massimo per chi legge di fretta: com'è andata." },
      recap: {
        type: "string",
        description: "Il messaggio di recap da mandare al cliente nel gruppo, COMPILATO con quello che è successo davvero in questa call. Se la procedura contiene un modello di recap, si usa quella struttura riempiendo i buchi. Niente segnaposti lasciati vuoti: se un dato non c'è, si toglie la riga.",
      },
      task_cliente: {
        type: "array",
        description: "I task assegnati AL CLIENTE in questa call. Vuoto se non ne sono stati assegnati — ed è un problema, non una svista.",
        items: {
          type: "object",
          properties: {
            cosa: { type: "string", description: "Il task come è stato detto, in una riga." },
            entro: { type: "string", description: "La scadenza se è stata detta (AAAA-MM-GG), altrimenti stringa vuota." },
          },
          required: ["cosa", "entro"],
        },
      },
      impegni: {
        type: "array",
        description: "Quello che ha promesso IL COACH di fare dopo la call: mandare un contatto, guardare uno store, preparare un materiale. Solo impegni espliciti, non intenzioni generiche.",
        items: {
          type: "object",
          properties: {
            cosa: { type: "string" },
            entro: { type: "string", description: "AAAA-MM-GG se detta, altrimenti stringa vuota." },
          },
          required: ["cosa", "entro"],
        },
      },
    },
    required: ["coperti", "saltati", "chiusura", "inPiu", "nota", "recap", "task_cliente", "impegni"],
  },
};

const SISTEMA = `Sei il supervisore del delivery di una società di consulenza e-commerce.

Leggi la trascrizione di una call e la confronti con la procedura scritta per quella tappa.

Regole ferme:
- NON è una pagella e non dai voti. Dici cosa è successo: cosa è stato coperto, cosa no, cosa è stato fatto in più.
- Uno step è "coperto" solo se lo trovi nella trascrizione. Una frase generica non basta: cita la riga che lo dimostra.
- "grave" vale per gli step senza cui la call non ha fatto il suo lavoro (il verdetto sul materiale, l'assegnazione dei task, la call successiva fissata). Tutto il resto è "minore".
- Un coach esperto salta di proposito e aggiunge di suo: quello che ha fatto in più va riportato, perché è il materiale da cui il manuale migliora.
- Se un dato non si deduce dalla trascrizione (la durata, il tempo di parola), metti zero invece di stimarlo. Un numero inventato è peggio di un numero assente.
- Non riportare dati personali del cliente oltre al nome.`;

export async function verificaCall(callId: number): Promise<
  { ok: true; verifica: Verifica } | { ok: false; error: string }
> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { data: cRaw } = await supabase.from("del_call")
    .select("id, studente_id, tappa_id, quando, durata_min")
    .eq("brand", BRAND).eq("id", callId).maybeSingle();
  const call = cRaw as { id: number; studente_id: number; tappa_id: number | null; quando: string; durata_min: number | null } | null;
  if (!call) return { ok: false, error: "Call inesistente" };

  const { data: tRaw } = await supabase.from("del_trascrizioni")
    .select("id, testo").eq("brand", BRAND).eq("call_id", callId)
    .order("creato_il", { ascending: false }).limit(1).maybeSingle();
  const tr = tRaw as { id: number; testo: string } | null;
  if (!tr?.testo?.trim()) {
    return { ok: false, error: "Questa call non ha ancora una trascrizione: senza, non c'è niente da verificare." };
  }

  const { data: tappaRaw } = call.tappa_id
    ? await supabase.from("del_tappe").select("codice, nome, pagina_id, criteri").eq("brand", BRAND).eq("id", call.tappa_id).maybeSingle()
    : { data: null };
  const tappa = tappaRaw as { codice: string; nome: string; pagina_id: number | null; criteri: string | null } | null;
  if (!tappa) return { ok: false, error: "Questa call non è agganciata a nessuna tappa: agganciala prima di verificarla." };

  const { data: pagRaw } = tappa.pagina_id
    ? await supabase.from("kb_pagine").select("titolo, corpo").eq("brand", BRAND).eq("id", tappa.pagina_id).maybeSingle()
    : { data: null };
  const procedura = pagRaw as { titolo: string; corpo: string } | null;
  if (!procedura?.corpo?.trim()) {
    return { ok: false, error: `La tappa (${tappa.codice}) non ha ancora una procedura scritta: senza, non c'è un metro con cui confrontare la call.` };
  }

  // L'ordine lo decide il codice, non il modello: è un confronto fra indici,
  // e una risposta che cambia a ogni chiamata non serve a nessuno.
  const { data: altre } = await supabase.from("del_call")
    .select("id, quando, stato, tappa_id").eq("brand", BRAND).eq("studente_id", call.studente_id)
    .lt("quando", call.quando).order("quando");
  // La mappa è quella del percorso di QUESTO cliente. Prendendole tutte, su
  // un brand con più percorsi l'ordine sarebbe calcolato su una mappa
  // inventata — la somma di due percorsi diversi — e «hai saltato la (2)»
  // diventerebbe una frase detta a caso.
  const { data: stu } = await supabase.from("del_studenti")
    .select("pacchetto").eq("brand", BRAND).eq("id", call.studente_id).maybeSingle();
  const { data: pkg } = await supabase.from("del_pacchetti")
    .select("linea").eq("brand", BRAND)
    .eq("codice", (stu as { pacchetto: string } | null)?.pacchetto ?? "").maybeSingle();
  const linea = (pkg as { linea: string | null } | null)?.linea ?? "mentorship";

  const { data: mappa } = await supabase.from("del_tappe")
    .select("id, codice, nome, fase, settimana_da, settimana_a, tipo, maturita, durata_min, criteri")
    .eq("brand", BRAND).eq("percorso", linea).order("ordine");
  const percorso = ((mappa as Tappa[] & { id: number }[]) ?? []) as unknown as (Tappa & { id: number })[];
  const perId = new Map(percorso.map((t) => [t.id, t.codice]));
  const prima: CallFatta[] = ((altre as { id: number; quando: string; stato: string; tappa_id: number | null }[]) ?? [])
    .map((x) => ({ id: x.id, quando: x.quando, stato: x.stato, tappa: x.tappa_id ? perId.get(x.tappa_id) ?? null : null }));
  const ordine = ordineCall(percorso.length ? percorso : PERCORSO, prima, tappa.codice);

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return { ok: false, error: "Claude non è collegato: la verifica si fa a mano." };
  const model = config.model;

  let json: {
    content?: { type: string; name?: string; input?: Partial<Verifica> }[];
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "delivery-verifica", ref: callId, brand: BRAND, apiKey,
      body: {
        model, max_tokens: 5000, system: SISTEMA,
        tools: [TOOL], tool_choice: { type: "tool", name: "verifica" },
        messages: [{
          role: "user",
          content: `LA PROCEDURA — tappa (${tappa.codice}) ${tappa.nome}:\n\n${procedura.corpo.slice(0, 30_000)}\n\n───\n\nLA TRASCRIZIONE DELLA CALL:\n\n${tr.testo.slice(0, 250_000)}`,
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  const g = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "verifica")?.input;
  if (!g) return { ok: false, error: "La verifica non ha prodotto niente di utilizzabile." };

  // Zero significa «non si può dire»: torna null, non zero, o in interfaccia
  // diventa «ha parlato per lo 0% del tempo».
  const forse = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

  const verifica: Verifica = {
    tappa: tappa.codice,
    // Il recap è il gesto che chiude la call: la procedura dice di mandarlo
    // entro trenta minuti, e scriverlo da zero è il motivo per cui a volte
    // non parte. Qui esce già compilato con quello che è successo.
    recap: String(g.recap ?? "").trim() || null,
    task_cliente: (g.task_cliente ?? []).filter((t) => t?.cosa?.trim())
      .map((t) => ({ cosa: String(t.cosa).trim(), entro: String(t.entro ?? "").trim() || null })),
    impegni: (g.impegni ?? []).filter((t) => t?.cosa?.trim())
      .map((t) => ({ cosa: String(t.cosa).trim(), entro: String(t.entro ?? "").trim() || null })),
    coperti: (g.coperti ?? []).filter((x) => x?.step?.trim()).map((x) => ({ step: String(x.step).trim(), prova: String(x.prova ?? "").trim() })),
    saltati: (g.saltati ?? []).filter((x) => x?.step?.trim()).map((x) => ({
      step: String(x.step).trim(),
      quanto: x.quanto === "grave" ? "grave" : "minore",
      perche: String(x.perche ?? "").trim(),
    })),
    chiusura: (g.chiusura ?? []).filter((x) => x?.voce?.trim()).map((x) => ({ voce: String(x.voce).trim(), fatto: x.fatto === true })),
    inPiu: (g.inPiu ?? []).map(String).filter((x) => x.trim()),
    durata_stimata_min: forse(g.durata_stimata_min),
    parlato_coach_pct: forse(g.parlato_coach_pct),
    nota: String(g.nota ?? "").trim(),
    ordine: { esito: ordine.esito, cosa: ordine.cosa, saltate: ordine.saltate },
    verificata_il: new Date().toISOString(),
    modello: model,
  };

  const { error } = await supabase.from("del_call")
    .update({ verifica, verificata_il: verifica.verificata_il })
    .eq("id", callId).eq("brand", BRAND);
  if (error) return { ok: false, error: error.message };

  await apriImpegni(callId, call.studente_id, BRAND, verifica);
  return { ok: true, verifica };
}


/**
 * Gli impegni presi in call diventano righe nel calendario del coach.
 *
 * È la specie di cosa che si dimentica — e che il cliente ricorda. Nascono
 * con `fonte = 'promessa'` per distinguerle da quelle che mette il capo: chi
 * guarda il calendario deve sapere se una riga se l'è data da solo o gliel'ha
 * data qualcuno.
 *
 * Riverificare la stessa call non le duplica: l'indice unico sulle promesse è
 * su `(call_id, titolo)`, e la verifica si può rilanciare quante volte si
 * vuole.
 *
 * La verifica apre anche le cose che MANCANO dalla chiusura — recap non
 * mandato, prossima call non fissata — con `fonte = 'sistema'`: è il pezzo
 * che trasforma un rilievo in una cosa da fare.
 */
async function apriImpegni(callId: number, studenteId: number | null, brand: string, v: Verifica) {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("del_call")
    .select("coach_id, quando").eq("brand", brand).eq("id", callId).maybeSingle();
  const c = data as { coach_id: number | null; quando: string } | null;
  if (!c?.coach_id) return;

  // Una scadenza non detta non si inventa: resta vuota, e chi guarda decide.
  const righe = [
    ...v.impegni.map((i) => ({
      brand, coach_id: c.coach_id!, studente_id: studenteId, call_id: callId,
      titolo: i.cosa, scadenza: i.entro, fonte: "promessa" as const, creata_da: "verifica",
      dettaglio: null as string | null,
    })),
    // Quello che la chiusura dice mancante diventa una cosa da fare, non un
    // rilievo da leggere: un rilievo si legge e si dimentica.
    ...v.chiusura.filter((x) => !x.fatto).map((x) => ({
      brand, coach_id: c.coach_id!, studente_id: studenteId, call_id: callId,
      titolo: x.voce, scadenza: null, fonte: "promessa" as const, creata_da: "verifica",
      dettaglio: "Manca dalla chiusura di questa call.",
    })),
  ];
  if (!righe.length) return;

  // Si leggono quelle che ci sono già e si inserisce solo il resto.
  //
  // NON con `upsert(onConflict)`: l'indice unico delle promesse è su
  // `(call_id, lower(titolo))`, e `onConflict` non sa agganciare
  // un'espressione — stessa trappola di `bibbia_sections`. Un upsert lì
  // fallisce, e scritto in modo da non far rumore fallisce in silenzio.
  const { data: gia } = await supabase.from("team_task")
    .select("titolo").eq("brand", brand).eq("call_id", callId).eq("fonte", "promessa");
  const prese = new Set(((gia as { titolo: string }[]) ?? []).map((x) => x.titolo.trim().toLowerCase()));

  const nuove = righe.filter((r) => !prese.has(r.titolo.trim().toLowerCase()));
  if (!nuove.length) return;

  // audit-tenant: ok — ogni riga di `righe` porta `brand` (vedi sopra); `nuove` e' un suo filtro.
  const { error } = await supabase.from("team_task").insert(nuove);
  // Il calendario non deve far fallire la verifica: se non si scrive,
  // l'errore va nei log e la lettura resta valida.
  if (error) console.error("[verifica] impegni non aperti:", error.message);
}
