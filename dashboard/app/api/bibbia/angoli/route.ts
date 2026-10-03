import { NextResponse } from "next/server";
import { chiamaClaude } from "@/lib/claude";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { istruzioneTipo } from "@/lib/tipo-attivita";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua } from "@/lib/lingue";
import { scriviSezione } from "@/lib/bibbia/scrivi";
import { FAMIGLIE, copertura, controllaRapporti } from "@/lib/bibbia/angoli-conti";
import { evidenzeConcorrenti } from "@/lib/studio/brandtracker-video";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// «Trova nuovi angoli»: la caccia agli angoli sulla Bibbia intera.
//
// La compilazione dalle fonti scrive gli angoli che la landing USA già; qui si
// cercano quelli che nessuno usa ancora — a partire dalle famiglie che il
// banco non copre (lib/bibbia/angoli-conti.ts, puro). Il modello legge tutta
// la Bibbia (prezzi veri, alternative coi loro costi, trigger, obiezioni,
// concorrenti) più il web, e restituisce angoli taggati per famiglia.
//
// Due controlli non stanno nel modello:
//   - la COPERTURA si conta dai tag, prima e dopo;
//   - i RAPPORTI («dieci volte meno») si ricalcolano dagli importi scritti
//     sulla stessa riga: un conto che non torna si scrive in Bibbia come
//     «da verificare», non come angolo pronto.
//
// Si scrive in APPEND nella sezione angoli, col backup: gli angoli di prima
// restano, e ogni giro è datato.

const PATH = "04-strategia/angle";
const PER_SEZIONE = 1800;
const BUDGET = 24_000;

/** L'ordine in cui la Bibbia entra nel contesto: prima i fatti che fanno gli angoli. */
const PRIORITA = [
  "06-base-dati/dati-canonici", "00-brand-core/brand-core", "01-product/fonte-prodotto", "01-product/benefici",
  "02-avatar/trigger", "02-avatar/gia-provato", "02-avatar/credenze", "02-avatar/obiezioni", "02-avatar/pain-points",
  "02-avatar/linguaggio", "03-competitor/analisi-competitor", "03-competitor/mercato-trend", "02-avatar/avatar",
  "05-art-direction/compliance", "05-art-direction/cosa-non-fare", "04-strategia/ads",
];

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  let body: { nota?: string };
  try { body = await req.json(); } catch { body = {}; }
  const nota = String(body.nota ?? "").trim().slice(0, 500);

  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";

  const supabase = getServerSupabase();
  const [bibRes, accRes, refRes, studio] = await Promise.all([
    supabase.from("bibbia_sections").select("path, content").eq("brand", BRAND).is("folder_id", null),
    supabase.from("accounts").select("name, tipo_attivita").eq("brand", BRAND).maybeSingle(),
    supabase.from("ref_brands").select("nome, relazione, categoria").eq("brand", BRAND).limit(40),
    // Cosa DICONO le ads dei concorrenti lette nel Brandtracker: angoli con
    // la loro arena, ganci veri, obiezioni ricorrenti, quanto è maturo ogni
    // mercato. Prima la caccia riceveva solo i nomi dei concorrenti.
    evidenzeConcorrenti(BRAND),
  ]);
  const righe = ((bibRes.data as { path: string; content: string | null }[] | null) ?? [])
    .filter((r) => (r.content ?? "").trim().length > 0);
  const attuale = righe.find((r) => r.path === PATH)?.content?.trim() ?? "";
  if (righe.length < 3) {
    return NextResponse.json({ ok: false, error: "La Bibbia è quasi vuota: compilala dalle tue fonti prima di cercare angoli. Un angolo senza fatti è un'opinione." }, { status: 400 });
  }

  // Il contesto: le sezioni in ordine di priorità, ognuna tagliata, dentro un budget.
  const ordinate = [
    ...PRIORITA.map((p) => righe.find((r) => r.path === p)).filter((r): r is { path: string; content: string | null } => !!r),
    ...righe.filter((r) => !PRIORITA.includes(r.path) && r.path !== PATH),
  ];
  let contesto = "";
  for (const r of ordinate) {
    const pezzo = `### ${r.path}\n${(r.content ?? "").trim().slice(0, PER_SEZIONE)}\n\n`;
    if (contesto.length + pezzo.length > BUDGET) break;
    contesto += pezzo;
  }
  const acc = accRes.data as { name: string | null; tipo_attivita: string | null } | null;
  const concorrenti = ((refRes.data as { nome: string; relazione: string | null; categoria: string | null }[] | null) ?? [])
    .map((r) => `- ${r.nome} (${r.relazione ?? "?"}${r.categoria ? `, ${r.categoria}` : ""})`).join("\n");

  const prima = copertura(attuale);
  const LING = lingua(await linguaBrand(BRAND));
  const catalogo = FAMIGLIE.map((f) =>
    `- ${f.id} — ${f.nome}${prima.mancanti.includes(f.id) ? " [MANCA NEL BANCO]" : ""}\n  domanda: ${f.domanda}\n  forma: ${f.forma}\n  per andare in onda serve: ${f.prova}`).join("\n");

  const tool = {
    name: "angoli",
    description: "Consegna i nuovi angoli trovati.",
    input_schema: {
      type: "object",
      properties: {
        angoli: {
          type: "string",
          description: "Gli angoli NUOVI, uno per blocco, ordinati per forza. Ogni blocco inizia con «- [famiglia: <id>] NOME» e poi, su righe sue: «La frase:», «Perché regge:», «La prova:» (con la fonte), «Consapevolezza:», «Formato:». Ogni rapporto («N volte meno») con ENTRAMBI gli importi sulla stessa riga.",
        },
        scartati: { type: "string", description: "Angoli considerati e scartati, ognuno col motivo (compliance, falso, non sostenibile)." },
      },
      required: ["angoli"],
    },
  };

  let angoli = "", scartati = "", usatoWeb = false;
  try {
    const j = await chiamaClaude<{ content?: { type: string; name?: string; input?: Record<string, string> }[]; error?: { message?: string } }>({
      fonte: "bibbia-angoli", ref: BRAND, apiKey: secrets.api_key, uscita: { pubblico: LING.id },
      body: {
        model, max_tokens: 8000,
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 8 }, tool],
        system:
          `Sei il direttore strategico delle ads di «${acc?.name ?? BRAND}». Trovi ANGOLI nuovi e più forti di quelli che il brand usa.\n` +
          (istruzioneTipo(acc?.tipo_attivita ?? null) ? `${istruzioneTipo(acc?.tipo_attivita ?? null)}\n` : "") +
          `Un angolo è una leva con cui una persona decide di comprare: una frase che si può mettere in un'ad domani, più la ragione per cui regge e la prova che la sostiene.\n` +
          `Metodo: 1) parti dalle famiglie MANCANTI nel banco; 2) per ogni famiglia chiediti la sua domanda sulla Bibbia di questo brand; 3) usa web_search per i numeri che mancano (prezzi dell'alternativa professionale, costi dei danni, stagionalità, cosa dicono le recensioni) e per vedere come vende la categoria anche all'estero; 4) scrivi solo angoli che reggono.\n` +
          `Regole assolute: A) i numeri vengono dalla Bibbia (dati canonici prima di tutto) o dal web con la fonte — niente inventato; B) ogni rapporto «N volte meno/più» porta i due importi sulla stessa riga, e il conto deve tornare; C) un confronto col professionista regge sul PRIMO ACQUISTO e sul TEMPO: se il prodotto è un consumabile, mai «risparmi X all'anno»; D) rispetta la compliance della Bibbia (niente attributi personali tipo «tu soffri di», niente prima/dopo, niente promesse di cura o risultato); E) NON ripetere angoli già nel banco: se ne migliori uno, dillo nel nome («— versione più forte di …»); F) scrivi in ${LING.nome} (${LING.id}), frasi da ad, non da relazione.\n` +
          `Quando hai finito chiama lo strumento "angoli".`,
        messages: [{
          role: "user", content:
            `LA BIBBIA DEL BRAND:\n${contesto}\n` +
            `IL BANCO ANGOLI ATTUALE (non ripetere):\n${attuale.slice(0, 9000) || "(vuoto)"}\n\n` +
            (concorrenti ? `CONCORRENTI SEGUITI NEL BRANDTRACKER:\n${concorrenti}\n\n` : "") +
            (studio ? `COSA DICONO LE LORO ADS (lette e contate nel Brandtracker — gli argomenti valgono, le loro prove NO):\n${studio}\n\nUsa questo studio così: un VARCO solido è il primo candidato a diventare un nostro angolo; un argomento «solo all'estero» è un'ipotesi forte per l'Italia; lo scontro frontale coi diretti lo vince chi ha l'offerta migliore, quindi serve un'angolazione nostra; le obiezioni ricorrenti devono avere una risposta. Ogni angolo nato da qui lo dichiari nella riga «Perché regge:» («preso da: …»), con le prove NOSTRE dalla Bibbia.\n\n` : "") +
            `LE FAMIGLIE (quelle [MANCA NEL BANCO] vengono prima):\n${catalogo}\n\n` +
            (nota ? `INDICAZIONE DEL CEO: ${nota}\n\n` : "") +
            `Trova da 6 a 12 angoli nuovi, prima nelle famiglie mancanti. Ordinali per forza.`,
        }],
      },
    });
    if (j.error) throw new Error(j.error.message ?? "Errore API Claude");
    usatoWeb = (j.content ?? []).some((b) => ["web_search_tool_result", "server_tool_use"].includes(b.type));
    const uso = (j.content ?? []).find((c) => c.type === "tool_use" && c.name === "angoli");
    angoli = String(uso?.input?.angoli ?? "").trim();
    scartati = String(uso?.input?.scartati ?? "").trim();
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Ricerca fallita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
  if (!angoli) return NextResponse.json({ ok: false, error: "La ricerca non ha restituito angoli che reggono. Riprova con un'indicazione più precisa." }, { status: 422 });

  // I conti: un rapporto che non torna non va in onda.
  const rilievi = controllaRapporti(angoli);
  const trovate = copertura(angoli);
  const blocco =
    `NUOVI ANGOLI — caccia del ${new Date().toLocaleDateString("it-IT")}${nota ? ` (indicazione: ${nota})` : ""}\n\n${angoli}` +
    (rilievi.length ? `\n\n⚠ DA VERIFICARE PRIMA DI USARLI (il conto non torna):\n${rilievi.map((r) => `- «${r.riga.slice(0, 160)}» → ${r.motivo}`).join("\n")}` : "") +
    (scartati ? `\n\nSCARTATI E PERCHÉ:\n${scartati}` : "");

  const esito = await scriviSezione({
    brand: BRAND, path: PATH, titolo: "Angle", contenuto: blocco,
    timbro: `— caccia agli angoli di wizzadd.ai${usatoWeb ? " · con ricerca web" : ""}${studio ? " · con lo studio delle ads dei concorrenti" : ""}`,
    fonte: "la caccia agli angoli", agente: "bibbia-angoli",
  });
  if (esito.esito === "errore") return NextResponse.json({ ok: false, error: `Angoli trovati ma non scritti: ${esito.nota}`, angoli }, { status: 500 });

  const dopo = copertura(`${attuale}\n${angoli}`);
  return NextResponse.json({
    ok: true, esito: esito.esito, angoli, scartati, usato_web: usatoWeb, usato_studio: !!studio,
    famiglie_nuove: trovate.presenti,
    coperte: dopo.presenti.length, totali: FAMIGLIE.length,
    ancora_mancanti: dopo.mancanti.map((id) => FAMIGLIE.find((f) => f.id === id)?.nome ?? id),
    da_verificare: rilievi.map((r) => r.motivo),
  });
}
