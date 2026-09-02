import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { istruzioneLingua, nomeLingua } from "@/lib/lingue";
import { bibbiaFolderDiProgetto } from "@/lib/studio/bibbia-scope";
import { sezioneById } from "@/lib/studio/flows";
import { ANGOLI, ARCHI, PIANI } from "@/lib/studio/angoli";
import { montaContesto, dichiaraBuchi, PERCORSI as PERCORSI_BIBBIA } from "@/lib/studio/contesto-bibbia";
import {
  prontezzaDaScene, briefDaAd, controllaVarianti, VARIANTI,
  TITOLO_META_MAX, DESCRIZIONE_MAX,
  type Variante,
} from "@/lib/studio/pubblicazione";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il copy di pubblicazione: testo principale, titolo e descrizione, in due
// varianti, scritti quando l'ad è finita.
//
// Il modello non inventa l'apertura: la **estrae**. Riceve il copione intero
// nell'ordine in cui è montato, il percorso di vendita sezione per sezione,
// l'angolo del progetto e le parole del cliente dalla Bibbia. Il testo
// principale è l'ingresso di QUESTA ad, non un riassunto del prodotto.
//
// Due azioni, e la separazione è la stessa del confronto di una variante:
// `stato` non chiama nessun modello e dice soltanto se l'ad è pronta — si
// guarda a costo zero quante volte si vuole; `scrivi` paga la chiamata, e
// prima del pagamento ricontrolla il cancello sul database invece di fidarsi
// di quello che il browser dichiara.

type ScenaRiga = {
  idx: number; speech: string | null; section: string | null; prompt: string | null;
  duration_s: number | null; start_image_url: string | null; video_url: string | null;
  status: string | null;
};

type ProgettoRiga = {
  id: number; name: string; angle: string | null; brief: string | null;
  aspect_ratio: string | null; flow: string | null; lingua: string | null;
  folder_id: number | null;
};

async function carica(pid: number, brand: string) {
  const supabase = getServerSupabase();
  const [pr, sr] = await Promise.all([
    supabase.from("studio_projects")
      .select("id, name, angle, brief, aspect_ratio, flow, lingua, folder_id")
      .eq("id", pid).eq("brand", brand).maybeSingle(),
    supabase.from("studio_scenes")
      .select("idx, speech, section, prompt, duration_s, start_image_url, video_url, status")
      .eq("project_id", pid).eq("brand", brand).order("idx"),
  ]);
  return {
    progetto: (pr.data as ProgettoRiga | null) ?? null,
    scene: ((sr.data as ScenaRiga[] | null) ?? []).map((s) => ({ ...s, duration_s: Number(s.duration_s) || 0 })),
  };
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  let body: { azione?: "stato" | "scrivi"; progetto_id?: number; nota?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: "corpo non valido" }, { status: 400 }); }

  const pid = Number(body.progetto_id);
  if (!Number.isFinite(pid)) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const { progetto, scene } = await carica(pid, BRAND);
  if (!progetto) return NextResponse.json({ ok: false, error: "progetto non trovato" }, { status: 404 });

  // Il cancello si valuta sempre sui dati del database, anche quando l'azione
  // è «scrivi»: un client può dire che l'ad è pronta, una funzione pura no.
  const p = prontezzaDaScene(scene);

  if (body.azione === "stato") {
    return NextResponse.json({
      ok: true, pronta: p.pronta, perche: p.perche, stato: p.stato,
      varianti: VARIANTI, limiti: { titolo: TITOLO_META_MAX, descrizione: DESCRIZIONE_MAX },
    });
  }

  if (body.azione !== "scrivi") {
    return NextResponse.json({ ok: false, error: "azione non riconosciuta" }, { status: 400 });
  }

  if (!p.pronta) {
    return NextResponse.json({ ok: false, error: p.perche ?? "l'ad non è completa", stato: p.stato }, { status: 409 });
  }

  const brief = briefDaAd(
    {
      name: progetto.name, angle: progetto.angle, brief: progetto.brief,
      lingua: progetto.lingua, aspect_ratio: progetto.aspect_ratio, flow: progetto.flow,
    },
    scene.map((s) => ({ idx: s.idx, speech: s.speech, section: s.section, duration_s: s.duration_s ?? 0 })),
  );

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" },
      { status: 400 },
    );
  }
  const model = config.model || "claude-sonnet-5";

  const LING = await linguaProgetto(pid);
  const fid = await bibbiaFolderDiProgetto(pid);

  // Le parole del cliente, non quelle dell'azienda: sono il materiale del
  // testo principale, e non si inventano.
  //
  // I percorsi sono quelli VERI della Bibbia, verificati sul database. Un
  // percorso inventato non fallisce: torna vuoto, e il modello scrive lo
  // stesso — con le proprie parole al posto di quelle del cliente, che è
  // esattamente il difetto che questo blocco esiste per evitare.
  let voceCliente = "";
  let buchiBibbia = "";
  {
    let q = supabase.from("bibbia_sections").select("path, content")
      .eq("brand", BRAND).in("path", PERCORSI_BIBBIA);
    q = fid ? q.eq("folder_id", fid) : q.is("folder_id", null);
    const { data } = await q;
    // Un testo principale non ha bisogno del contorno: pesi 1 e 2.
    const c = montaContesto((data as { path: string; content: string | null }[] | null) ?? [],
      { budget: 4000, perSezione: 700, finoA: 2 });
    voceCliente = c.testo;
    buchiBibbia = dichiaraBuchi(c);
  }

  const { data: acc } = await supabase.from("accounts").select("name").eq("brand", BRAND).maybeSingle();
  const nomeBrand = ((acc as { name: string | null } | null)?.name ?? BRAND).trim();

  // Il percorso di vendita, tradotto: al modello serve sapere COSA fa ogni
  // battuta, non l'id della sezione.
  const percorso = brief.percorso
    .map((id) => { const s = sezioneById(id); return s ? `${s.label} — ${s.obiettivo}` : id; })
    .join("\n");

  const porte = [
    "confessione secca (chi parla ammette qualcosa che non diceva)",
    "momento di paura o di realizzazione",
    "il dolore con le parole del cliente",
    "qualcosa che le è stato detto da qualcun altro",
    "il ribaltamento di una convinzione data per scontata",
  ];

  const system = [
    `Scrivi il copy di pubblicazione per un'ad di ${nomeBrand}, già girata e montata.`,
    istruzioneLingua(LING),
    "Il testo principale è l'INGRESSO di questa ad, non un riassunto del prodotto: deve portare chi legge dentro le prime clip.",
    "Le prime 3 righe sono l'unica parte che quasi tutti leggeranno: devono reggere da sole, senza contesto.",
    "Una frase per riga, a capo dopo ogni frase. Mai due frasi sulla stessa riga.",
    "Numeri sempre in cifre. Niente trattini lunghi, si usa la virgola. Niente punti esclamativi.",
    "Niente CTA nelle prime tre righe: quello spazio serve a far continuare, non a far comprare.",
    "Non promettere risultati e non nominare condizioni mediche: si descrive il problema, non si promette l'esito.",
    "Non inventare numeri, studi, premi o testimonianze: se non stanno nel contesto, non esistono.",
    buchiBibbia,
    `Il titolo sta sotto i ${TITOLO_META_MAX} caratteri e la descrizione sotto i ${DESCRIZIONE_MAX}: oltre, sul feed mobile non si vedono.`,
    "Il titolo chiama il PROBLEMA che chi guarda ha già, non il beneficio del prodotto.",
    `Servono ${VARIANTI} varianti che entrano da porte DIVERSE. Due varianti che dicono la stessa cosa con parole girate sono uno slot sprecato: se ti accorgi che si somigliano, riscrivine una.`,
    `Le porte possibili: ${porte.join("; ")}.`,
  ].filter(Boolean).join(" ");

  const tool = {
    name: "copy",
    description: `Le ${VARIANTI} varianti del copy di pubblicazione.`,
    input_schema: {
      type: "object",
      properties: {
        varianti: {
          type: "array",
          description: `Esattamente ${VARIANTI}, da porte diverse.`,
          items: {
            type: "object",
            properties: {
              testo: { type: "string", description: `Il testo principale, in ${nomeLingua(LING)}. Una frase per riga.` },
              titolo: { type: "string", description: `Il campo titolo, sotto i ${TITOLO_META_MAX} caratteri.` },
              descrizione: { type: "string", description: `La descrizione del link, sotto i ${DESCRIZIONE_MAX} caratteri.` },
              porta: { type: "string", description: "Da che porta entra questa variante, in due o tre parole." },
              perche: { type: "string", description: "Perché questa porta, in una riga." },
            },
            required: ["testo", "titolo", "descrizione", "porta"],
          },
        },
      },
      required: ["varianti"],
    },
  };

  type Fuori = { testo?: string; titolo?: string; descrizione?: string; porta?: string; perche?: string };
  let json: {
    content?: { type: string; name?: string; input?: { varianti?: Fuori[] } }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-pubblicazione", ref: pid, apiKey, brand: BRAND, uscita: { pubblico: LING },
      body: {
        model, max_tokens: 2500, system,
        tools: [tool], tool_choice: { type: "tool", name: "copy" },
        messages: [{
          role: "user",
          content: [
            voceCliente ? `LE PAROLE DEL CLIENTE (dalla Bibbia), da usare invece delle tue:\n${voceCliente}` : "",
            brief.angolo ? `ANGOLO dell'ad: ${brief.angolo}` : "",
            `L'AD, battuta per battuta nell'ordine in cui è montata (${brief.battute} battute, ${Math.round(brief.secondi)}s):\n${brief.copione}`,
            percorso ? `IL PERCORSO DI VENDITA che l'ad percorre:\n${percorso}` : "",
            `L'APERTURA dell'ad è: «${brief.hook}» — il testo principale deve arrivare lì, non ripeterla parola per parola.`,
            (body.nota ?? "").trim() ? `INDICAZIONE DEL CEO: ${(body.nota ?? "").trim()}` : "",
          ].filter(Boolean).join("\n\n"),
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }

  const uscita = json.content?.find((c) => c.type === "tool_use" && c.name === "copy")?.input?.varianti ?? [];
  const varianti: Variante[] = uscita.slice(0, VARIANTI).map((v) => ({
    testo: (v.testo ?? "").trim(),
    titolo: (v.titolo ?? "").trim(),
    descrizione: (v.descrizione ?? "").trim(),
    porta: (v.porta ?? "").trim(),
  }));

  if (varianti.length === 0) {
    return NextResponse.json({ ok: false, error: "il modello non ha restituito nessuna variante" }, { status: 502 });
  }

  // Quello che torna dal modello passa dallo stesso controllo di qualunque
  // cosa arrivi dal browser: il modello non ha più autorità del client.
  const esito = controllaVarianti(varianti);

  return NextResponse.json({
    ok: true,
    varianti: varianti.map((v, i) => ({ ...v, perche: (uscita[i]?.perche ?? "").trim() || null })),
    rilievi: esito.rilievi,
    somiglianza: esito.somiglianza,
    consegnabile: esito.consegnabile,
    limiti: { titolo: TITOLO_META_MAX, descrizione: DESCRIZIONE_MAX },
    // Il catalogo viaggia solo come conteggio: serve a dire in pagina che
    // esiste, non a mandare 23 angoli in un payload che nessuno legge.
    catalogo: { angoli: ANGOLI.length, archi: ARCHI.length, piani: PIANI.length },
  });
}
