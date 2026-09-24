import { NextResponse } from "next/server";
import { brandAttivo } from "@/lib/brand";
import { chiamaClaude } from "@/lib/claude";
import { chiaveClaude, contestoMarca } from "@/lib/studio/statiche";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { linguaBrand } from "@/lib/lingua-attiva";
import { LINGUE } from "@/lib/lingue";
import { dottrinaPer } from "@/lib/tools/dottrina";
import { istruzioni, controlla, numeriDi, normalizzaPonti, ISTRUZIONI_PONTI, origine as leggiOrigine, formato as leggiFormato, type Origine, type Formato } from "@/lib/studio/riadatta";

export const dynamic = "force-dynamic";
// Trascrivere un video e riscriverlo sono due attese in fila: senza un tempo
// dichiarato la piattaforma taglia a metà e il browser riceve una pagina di
// timeout al posto del copione.
export const maxDuration = 300;

// «Riadatta un testo»: un copy che esiste diventa il copione del NOSTRO
// prodotto, una battuta per riga, pronto a diventare un'ad.
//
// Le regole (cosa attraversa, cosa no) e i controlli che si contano stanno in
// `lib/studio/riadatta.ts`, puro. Qui si legge il materiale — incollato, o
// trascritto da un video — si chiama Claude una volta, e si controlla.

type Body = {
  testo?: string; url?: string; link?: string;
  origine?: string; formato?: string; differenza?: string;
  /** la lingua del copione; vuota = quella del brand */
  lingua?: string;
};

type Uscita = {
  content?: { type: string; name?: string; input?: {
    lettura?: Record<string, string>; ponti?: unknown; copione?: string; cambiato?: string[];
  } }[];
  error?: { message?: string };
};

export async function POST(req: Request) {
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const BRAND = await brandAttivo();

  const chiave = await chiaveClaude();
  if (!chiave.ok) return NextResponse.json({ ok: false, error: `${chiave.error}: senza, il testo non si riscrive.` }, { status: 400 });

  // ── Il materiale: incollato, oppure trascritto da un video ──────────────
  let originale = String(body.testo ?? "").trim();
  let trascritto = false;
  if (!originale) {
    const url = String(body.url ?? body.link ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Incolla il testo, o carica il video da cui partire." }, { status: 400 });
    if (!/^https:\/\/\S+$/i.test(url)) return NextResponse.json({ ok: false, error: "Il link deve cominciare con https://" }, { status: 400 });
    const tr = await trascrivi(url, { linkEsterno: !/\.supabase\.co\/storage\//.test(url) });
    if (!tr.ok || !(tr.testo ?? "").trim()) {
      return NextResponse.json({ ok: false, error: `Non riesco a trascrivere il video: ${tr.error ?? "nessun parlato trovato"}. Incolla il testo a mano.` }, { status: 400 });
    }
    originale = String(tr.testo).trim();
    trascritto = true;
  }
  if (originale.length > 12000) {
    return NextResponse.json({ ok: false, error: "Il testo supera i 12.000 caratteri: incolla la parte che vuoi riadattare." }, { status: 400 });
  }

  const o = leggiOrigine(body.origine).id as Origine;
  const f = leggiFormato(body.formato).id as Formato;
  // La lingua la sceglie chi riadatta: un brand ha una lingua di casa ma
  // gira ads in più mercati, e un copy italiano incollato usciva in inglese
  // solo perché l'account è impostato così — senza che la pagina lo dicesse.
  const chiesta = String(body.lingua ?? "").trim();
  const lingua = LINGUE.some((l) => l.id === chiesta) ? chiesta : await linguaBrand(BRAND);
  const marca = await contestoMarca(BRAND).catch(() => "");
  const differenza = String(body.differenza ?? "").trim().slice(0, 400);

  const tool = {
    name: "riscrittura",
    description: "Il copione riadattato per il nostro prodotto, con la lettura dell'originale.",
    input_schema: {
      type: "object",
      properties: {
        lettura: {
          type: "object",
          description: "Come è costruito l'originale, in italiano, una riga per voce.",
          properties: {
            formato: { type: "string" }, angolo: { type: "string" }, consapevolezza: { type: "string" },
            apertura: { type: "string", description: "Il congegno dei primi secondi" },
            prove: { type: "string", description: "Dove cadono le prove e di che tipo sono" },
            obiezioni: { type: "string", description: "Quali obiezioni chiude" },
          },
        },
        // Prima dei ponti, poi il copione: l'ordine dei campi è l'ordine in cui
        // il modello li scrive, e il copione deve nascere DAI ponti.
        ponti: {
          type: "array",
          description: "I passaggi dell'originale e il loro corrispettivo nel nostro prodotto, in ordine. In italiano.",
          items: {
            type: "object",
            properties: {
              originale: { type: "string", description: "Cosa dice l'originale in questo passaggio, in breve" },
              ruolo: { type: "string", description: "Il lavoro che fa nella vendita: gancio, problema, causa, meccanismo, prova, obiezione, offerta, invito…" },
              nostro: { type: "string", description: "Il corrispettivo nel nostro prodotto, dal contesto brand. Vuoto se scartato." },
              perche: { type: "string", description: "Perché regge: la ragione comune (stesso problema, desiderio, causa o obiezione), in una frase" },
              esito: { type: "string", enum: ["regge", "adattato", "scartato"] },
            },
            required: ["originale", "ruolo", "nostro", "perche", "esito"],
          },
        },
        copione: { type: "string", description: "Il copione per il NOSTRO prodotto: una battuta per riga, solo il parlato; indicazioni visive fra parentesi tonde su una riga a parte." },
        cambiato: { type: "array", items: { type: "string" }, description: "Cosa hai dovuto cambiare rispetto all'originale, e perché — una riga ciascuno." },
      },
      required: o === "mio" ? ["lettura", "copione", "cambiato"] : ["lettura", "ponti", "copione", "cambiato"],
    },
  };

  const system = [
    "Sei un copywriter di direct response per un e-commerce. Ricevi un testo che esiste e lo riadatti al NOSTRO prodotto.",
    "Studiare come funziona un'ad che gira e ricostruirla per un altro prodotto è il lavoro normale di chi fa pubblicità: consegna sempre il copione.",
    istruzioni(o, f),
    // Il testo di un altro si STUDIA prima di riscriverlo: ogni passaggio
    // trova il suo corrispettivo logico nel nostro prodotto, o resta fuori.
    o === "mio" ? "" : `\n## IL PONTE CON IL NOSTRO PRODOTTO\n${ISTRUZIONI_PONTI}`,
    dottrinaPer(o === "mio" ? ["consapevolezza"] : ["arena", "consapevolezza"]),
    marca ? `\n## CONTESTO BRAND (dalla Bibbia — usalo come verità)\n${marca}` : "\nLa Bibbia del brand è vuota: dove serve un dato del prodotto scrivi [MANCA: …].",
    differenza ? `\nIn cosa siamo diversi, detto dal CEO: ${differenza}` : "",
  ].filter(Boolean).join("\n");

  let json: Uscita;
  try {
    json = await chiamaClaude<Uscita>({
      fonte: "studio-riadatta", brand: BRAND, apiKey: chiave.apiKey,
      // Il copione è per il pubblico, nella lingua del brand; la lettura e le
      // note sono per chi gestisce, in italiano.
      uscita: { pubblico: lingua },
      body: {
        model: chiave.model, max_tokens: 8000, system,
        tools: [tool], tool_choice: { type: "tool", name: "riscrittura" },
        messages: [{ role: "user", content: `IL TESTO DI PARTENZA (${leggiOrigine(o).nome}):\n\n${originale}` }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return NextResponse.json({ ok: false, error: `La riscrittura non è partita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }

  const out = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "riscrittura")?.input;
  const copione = String(out?.copione ?? "").trim();
  if (!copione) return NextResponse.json({ ok: false, error: "La risposta è arrivata senza copione: riprova." }, { status: 502 });

  const numeriNostri = numeriDi(marca);
  const ponti = o === "mio" ? null : normalizzaPonti(out?.ponti);
  const controllo = controlla({ originale, copione, origine: o, formato: f, numeriNostri, lingua, ponti });
  return NextResponse.json({
    // I numeri della Bibbia tornano alla pagina perché il controllo si
    // ricalcola lì mentre il copione si corregge: senza, un numero nostro
    // risulterebbe «suo» alla prima modifica.
    ok: true, originale, trascritto, copione, numeri_nostri: numeriNostri, lingua,
    lettura: out?.lettura ?? {}, cambiato: (out?.cambiato ?? []).slice(0, 12), ponti,
    controllo, origine: o, formato: f, bibbia_vuota: !marca,
  });
}
