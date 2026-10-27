import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { trascrivi, sintetizzaVoce, vocePiena, elevenConfig } from "@/lib/studio/elevenlabs";
import { pianoLibreria, codiceClip, type Media, type Orientamento } from "@/lib/studio/libreria";
import { eNostroArchivio } from "@/lib/archivio";
import {
  normalizzaLetture, paroleDeiBlocchi, blocchiSullaPresa, ancore, durataItaliana, didascalie,
  costruisciRifacimento, type InquadraturaRifatta, type Sorgente,
} from "@/lib/studio/rifacimento";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua, nomeLingua, istruzioneLingua, LINGUE } from "@/lib/lingue";
import { rilevaLingua } from "@/lib/lingua-uscita";
import {
  blocchi, capienza, tenuta, piano, sottotitoliDoppiati, linguaValida, righeDoppiate, bandaPerFascia,
  normalizzaTestoInciso, normalizzaScomposizione, comeCoprire, SEZIONI_MAX, type Blocco, type Voce,
} from "@/lib/studio/doppiaggio";
import type { Montaggio, Segmento, Overlay } from "@/lib/studio/montaggio";
import { cartellaPerNome, CARTELLA_TRADUZIONI } from "@/lib/studio/cartelle";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Tradurre una creative che esiste già: stessa recitazione, voce e
// sottotitoli nella lingua nuova, e l'editor per sistemarla.
//
// Non nasce un secondo montatore. Il video originale diventa un progetto
// dello Studio: una scena per ogni blocco di parlato (il taglio dentro al
// video è il segmento del montaggio), l'audio nativo spento, la voce nuova
// come traccia della scena, i sottotitoli nuovi come scritte con la fascia
// che copre quelli incisi. Il montaggio si apre nell'editor che c'è già, e
// il render è quello di sempre (MP4 sul server nei piani con l'autoediting,
// pacchetto Remotion negli altri).
//
// Tre passi, e il caro è l'ultimo: `analizza` trascrive e taglia a blocchi
// sul silenzio vero; `traduci` transcrea ogni blocco dentro il suo budget di
// parole e dichiara la TENUTA (ci sta / allunga / stringi / accelera /
// spezza) prima di incidere niente; `crea` incide le voci e costruisce il
// progetto. Il lip-sync non è compreso: sulle labbra in primo piano si vede,
// e si aggiunge scena per scena dallo Storyboard, a listino.

type BloccoIn = { da: number; a: number; testo: string; silenzioDopo: number; tradotto?: string };
/** Come si mettono i sottotitoli nuovi: `fascia` copre quelli incisi con una
 *  banda opaca, `sostituisci` ridisegna la pillola su cui stavano, `niente`
 *  li mette dove il fotogramma è libero (i sottotitoli del render). */
type ModoCopertura = "fascia" | "sostituisci" | "niente";
type Body = {
  azione?: "analizza" | "scomponi" | "dove_testo" | "traduci" | "crea" | "leggi_inquadrature" | "piano_rifai" | "rifai";
  url?: string; lingua?: string; lingua_origine?: string; blocchi?: BloccoIn[];
  nome?: string; formato?: string; voce?: string; durata_video?: number;
  /** `true` = fascia, per chi chiamava prima che ci fossero i tre modi */
  copri?: boolean | ModoCopertura; copri_y?: number; copri_pad?: number;
  colore_fondo?: string; colore_testo?: string; mercato?: string;
  fotogrammi?: string[];
  /** le scritte a schermo da tradurre insieme al parlato (titolo, parole a tempo) */
  schermo?: string[];
  /** il rifacimento: le inquadrature dell'originale, con cosa c'è scritto e da dove si prende il girato */
  inquadrature?: { da: number; a: number; descrizione?: string; lettura?: unknown; media_id?: number | null }[];
  traduzioni?: Record<string, string>;
  fascia?: { y?: number; padY?: number } | null;
  musica?: string | null;
};

/** Le colonne della libreria che servono al piano: le stesse del riuso degli inserti. */
const COLONNE_LIB = "id, url, kind, titolo, prompt, tag, note, durata_s, larghezza, altezza, parlato, style, diritti, archiviata, source, project_id, tipologia, luogo, soggetto, angolo, copione";

/** Un fotogramma accettato: JPEG in base64 estratto nel browser. */
const FOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const FOTO_MAX = 600_000;
const HEX = /^#[0-9a-f]{6}$/i;

const fmt2 = (n: number) => Math.round(n * 100) / 100;

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── 1. Cosa dice, e dove respira ────────────────────────────────────────
  if (body.azione === "analizza") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Carica il video." }, { status: 400 });
    const tr = await trascrivi(url);
    if (!tr.ok) return NextResponse.json({ ok: false, error: `Trascrizione non riuscita: ${tr.error}` }, { status: 400 });
    const parole = (tr.parole ?? []).map((p) => ({ testo: p.testo, da: Number(p.da), a: Number(p.a) }));
    if (parole.length === 0) {
      return NextResponse.json({ ok: false, error: "Nel video non si sente parlare: niente da doppiare. Se è solo musica, servono i sottotitoli tradotti, non una voce." }, { status: 400 });
    }
    const b = blocchi(parole);
    const testo = parole.map((p) => p.testo).join(" ");
    const ril = rilevaLingua(testo);
    return NextResponse.json({
      ok: true, blocchi: b, parole: parole.length, testo,
      lingua_origine: ril.lingua, lingua_sicura: ril.quota,
      parlato: fmt2(b.reduce((t, x) => t + (x.a - x.da), 0)),
      fine_parlato: fmt2(parole[parole.length - 1].a),
    });
  }

  // ── 1b. Perché funziona: le sezioni, l'angolo, l'ordine ─────────────────
  // Il passo 6 della SOP dello swipe: prima di riscrivere si capisce perché
  // quella sequenza vende. Il modello dice dove stanno le sezioni per NUMERO
  // di blocco; i secondi li mette `normalizzaScomposizione` dai tempi veri.
  if (body.azione === "scomponi") {
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim());
    if (bl.length === 0) return NextResponse.json({ ok: false, error: "Prima si legge il parlato." }, { status: 400 });
    const { secrets, config } = await resolveCreds("claude");
    if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
    const righe = bl.map((x, i) => `${i + 1}. [${x.da.toFixed(1)}–${x.a.toFixed(1)}s] ${x.testo.trim()}`).join("\n");
    const tool = {
      name: "scomposizione",
      description: "Lo schema dell'ad: in che sezioni si divide, che angolo usa, perché dice le cose in quell'ordine.",
      input_schema: {
        type: "object",
        properties: {
          angolo: { type: "string", description: "L'angolo in una frase: la convinzione che installa e il beneficio che porta." },
          perche_ordine: { type: "string", description: "Perché dice le cose in QUESTO ordine: cosa prepara ogni passaggio per il successivo. 2-4 frasi." },
          sezioni: {
            type: "array", maxItems: SEZIONI_MAX,
            items: {
              type: "object",
              properties: {
                nome: { type: "string", description: "Hook, problema, soluzioni fallite, meccanismo, prova, offerta, CTA… o il nome che il pezzo merita." },
                da_blocco: { type: "integer", description: "Numero del primo blocco della sezione." },
                a_blocco: { type: "integer", description: "Numero dell'ultimo blocco della sezione (incluso)." },
                lavoro: { type: "string", description: "Che lavoro fa nella vendita, in una frase." },
                ritmo: { type: "string", description: "Cambio di ritmo, se c'è: accelera, pausa, tagli veloci, rallenta per la prova." },
              },
              required: ["nome", "da_blocco", "a_blocco", "lavoro"],
            },
          },
        },
        required: ["angolo", "perche_ordine", "sezioni"],
      },
    };
    let j: { error?: { message?: string }; content?: { type: string; name?: string; input?: unknown }[] };
    try {
      j = await chiamaClaude<typeof j>({
        fonte: "studio-doppia-scomponi", brand: BRAND, apiKey: secrets.api_key, uscita: "italiano",
        body: {
          model: config.model || "claude-sonnet-5", max_tokens: 2000,
          tools: [tool], tool_choice: { type: "tool", name: "scomposizione" },
          system: [
            "Sei un media buyer che studia un'ad di un concorrente che sta già vendendo.",
            "NON riscriverla e non proporre script: ANALIZZALA. Il valore sta nel capire perché quella sequenza funziona.",
            "Le sezioni coprono i blocchi in ordine, senza sovrapporsi, dal primo all'ultimo. Usa i numeri dei blocchi, mai i secondi.",
          ].join("\n"),
          messages: [{ role: "user", content: `La trascrizione, un blocco per riga:\n${righe}` }],
        },
      });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `La scomposizione non è partita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
    }
    if (j.error) return NextResponse.json({ ok: false, error: `Claude: ${j.error.message ?? "nessuna risposta"}` }, { status: 502 });
    const input = (j.content ?? []).find((b) => b.type === "tool_use" && b.name === "scomposizione")?.input;
    if (!input) return NextResponse.json({ ok: false, error: "La risposta è arrivata senza schema: riprova." }, { status: 502 });
    const bloc: Blocco[] = bl.map((x) => ({ da: x.da, a: x.a, testo: x.testo, silenzioDopo: Number(x.silenzioDopo) || 0 }));
    return NextResponse.json({ ok: true, scomposizione: normalizzaScomposizione(input, bloc) });
  }

  // ── 1c. Dove stanno i sottotitoli incisi ────────────────────────────────
  // I fotogrammi li estrae il browser (il server non esegue ffmpeg); il
  // modello dice se c'è testo inciso, in che fascia, se è su una pillola o
  // si muove. Cosa farne lo decide `comeCoprire`, non il modello.
  if (body.azione === "dove_testo") {
    const immagini = (body.fotogrammi ?? []).slice(0, 4).flatMap((f) => {
      const m = typeof f === "string" && f.length <= FOTO_MAX ? FOTO.exec(f) : null;
      return m ? [{ type: "image" as const, source: { type: "base64" as const, media_type: `image/${m[1]}`, data: m[2] } }] : [];
    });
    if (immagini.length === 0) return NextResponse.json({ ok: false, error: "Nessun fotogramma leggibile: il browser non è riuscito a estrarli dal video." }, { status: 400 });
    const { secrets, config } = await resolveCreds("claude");
    if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
    const tool = {
      name: "testo_inciso",
      description: "Dove stanno i sottotitoli o le scritte incise nel video, misurati sul fotogramma.",
      input_schema: {
        type: "object",
        properties: {
          c_e_testo: { type: "boolean", description: "true se in almeno un fotogramma ci sono sottotitoli o scritte incise che dicono il parlato." },
          da: { type: "number", description: "Bordo SUPERIORE della fascia che contiene il testo in TUTTI i fotogrammi, in frazione dell'altezza (0 = alto, 1 = basso)." },
          a: { type: "number", description: "Bordo INFERIORE della stessa fascia, in frazione dell'altezza." },
          su_fondo: { type: "boolean", description: "true se il testo sta su un fondo pieno (pillola, barra, riquadro colorato)." },
          animato: { type: "boolean", description: "true se il testo cambia posizione fra i fotogrammi o compare a pezzi." },
          colore_fondo: { type: "string", description: "Se su_fondo: colore del fondo, #rrggbb." },
          colore_testo: { type: "string", description: "Colore del testo, #rrggbb." },
        },
        required: ["c_e_testo"],
      },
    };
    let j: { error?: { message?: string }; content?: { type: string; name?: string; input?: unknown }[] };
    try {
      j = await chiamaClaude<typeof j>({
        fonte: "studio-doppia-testo", brand: BRAND, apiKey: secrets.api_key,
        body: {
          model: config.model || "claude-sonnet-5", max_tokens: 500,
          tools: [tool], tool_choice: { type: "tool", name: "testo_inciso" },
          messages: [{ role: "user", content: [...immagini, {
            type: "text",
            text: "Fotogrammi dello stesso video, presi in momenti diversi. Misura dove stanno i sottotitoli incisi: la fascia deve contenere il testo di TUTTI i fotogrammi, contorno e ombra compresi. Ignora loghi fissi e interfacce dei social.",
          }] }],
        },
      });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `La lettura non è partita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
    }
    if (j.error) return NextResponse.json({ ok: false, error: `Claude: ${j.error.message ?? "nessuna risposta"}` }, { status: 502 });
    const input = (j.content ?? []).find((b) => b.type === "tool_use" && b.name === "testo_inciso")?.input;
    const lettura = normalizzaTestoInciso(input);
    const copertura = comeCoprire(lettura);
    const formato = ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";
    const banda = copertura.modo === "fascia" ? bandaPerFascia(copertura.fascia, formato)
      : lettura ? { y: Math.round(((lettura.regione.da + lettura.regione.a) / 2) * 100), padY: 2 } : null;
    return NextResponse.json({ ok: true, lettura, copertura, banda });
  }

  // ── 2. La transcreazione, con la tenuta dichiarata ──────────────────────
  if (body.azione === "traduci") {
    const target = String(body.lingua ?? "").trim();
    if (!linguaValida(target)) return NextResponse.json({ ok: false, error: "Scegli la lingua di arrivo." }, { status: 400 });
    const origine = String(body.lingua_origine ?? "").trim() || "en";
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim());
    if (bl.length === 0) return NextResponse.json({ ok: false, error: "Nessun blocco da tradurre." }, { status: 400 });
    const { secrets, config } = await resolveCreds("claude");
    if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
    const mercato = String(body.mercato ?? "").trim() || target;
    // Il nostro nome: il marchio del concorrente non attraversa, né nella voce
    // né a schermo («togli tutto quello che è dell'altro brand», SOP dello
    // swipe). Prima il prompt diceva «i nomi propri non si toccano», e il suo
    // marchio restava nella voce italiana.
    const acc = await supabase.from("accounts").select("name").eq("brand", BRAND).maybeSingle();
    const nostro = String((acc.data as { name: string | null } | null)?.name ?? "").trim();
    const schermo = [...new Set((body.schermo ?? []).map((t) => String(t ?? "").trim()).filter(Boolean))].slice(0, 40);

    const righe = bl.map((x, i) => {
      const d = Math.max(0.2, x.a - x.da);
      return `${i + 1}. [${d.toFixed(1)}s · max ${capienza(d, target)} parole] ${x.testo.trim()}`;
    }).join("\n");
    const righeSchermo = schermo.map((t, i) => `${i + 1}. ${t}`).join("\n");
    const r = await chiamaClaude<{ content?: { type: string; text?: string }[]; error?: { message?: string } }>({
      fonte: "studio-doppia-traduci", brand: BRAND, apiKey: secrets.api_key, uscita: { pubblico: target },
      body: {
        model: config.model || "claude-sonnet-5", max_tokens: 4000,
        system: [
          `Sei il direttore del doppiaggio: porti il parlato di una creative da ${nomeLingua(origine)} a ${nomeLingua(target)}.`,
          "TRANSCREAZIONE, non traduzione letterale: l'argomento di ogni blocco resta identico, le parole diventano quelle che un madrelingua direbbe davvero. Niente calchi.",
          istruzioneLingua(target),
          `IL MERCATO RESTA ${nomeLingua(mercato).toUpperCase()}: valuta e prezzi non si toccano.`,
          nostro
            ? `IL MARCHIO È IL NOSTRO: il nome del marchio o del prodotto del concorrente diventa sempre «${nostro}», nella voce e nelle scritte. Gli altri nomi propri restano.`
            : "Il nome del marchio o del prodotto del concorrente non si scrive: diventa «il prodotto» o un giro di frase equivalente.",
          "IL BUDGET DI PAROLE È UN VINCOLO TECNICO: ogni blocco dura quanto dura nel video e indica il suo massimo. Sforare produce una voce che non entra nella finestra.",
          "Il tono si conserva: è la performance già girata.",
          schermo.length
            ? "Le SCRITTE A SCHERMO (titolo, parole a tempo) si traducono a parte: corte quanto l'originale, stesse maiuscole, nessun punto aggiunto."
            : "",
          "Rispondi SOLO con un oggetto JSON: {\"blocchi\": [{\"n\": numero, \"testo\": \"blocco tradotto\"}], \"schermo\": [{\"n\": numero, \"testo\": \"scritta tradotta\"}]}, stessi numeri, nessun testo fuori dal JSON.",
        ].filter(Boolean).join("\n"),
        messages: [{ role: "user", content: schermo.length ? `BLOCCHI DEL PARLATO:\n${righe}\n\nSCRITTE A SCHERMO:\n${righeSchermo}` : righe }],
      },
    });
    if (r.error?.message) return NextResponse.json({ ok: false, error: `Claude: ${r.error.message}` }, { status: 502 });
    const testo = (r.content ?? []).map((c) => c.text ?? "").join("");
    let out: { n: number; testo: string }[] = [];
    let outSchermo: { n: number; testo: string }[] = [];
    try {
      const m = testo.match(/\{[\s\S]*\}/);
      const j = JSON.parse(m ? m[0] : testo) as { blocchi?: typeof out; schermo?: typeof out } | typeof out;
      if (Array.isArray(j)) out = j;
      else { out = Array.isArray(j.blocchi) ? j.blocchi : []; outSchermo = Array.isArray(j.schermo) ? j.schermo : []; }
    } catch {
      return NextResponse.json({ ok: false, error: `La traduzione non è tornata come JSON: ${testo.slice(0, 160)}` }, { status: 502 });
    }
    const traduzioni: Record<string, string> = {};
    for (const x of outSchermo) {
      const orig = schermo[Number(x.n) - 1];
      const t = String(x.testo ?? "").trim();
      if (orig && t) traduzioni[orig] = t.slice(0, 160);
    }
    const perN = new Map(out.map((x) => [Number(x.n), String(x.testo ?? "").trim()]));
    const voci: Voce[] = bl.map((x, i) => {
      const blocco: Blocco = { da: x.da, a: x.a, testo: x.testo, silenzioDopo: Number(x.silenzioDopo) || 0 };
      const tradotto = perN.get(i + 1) ?? "";
      return { blocco, tradotto, tenuta: tenuta(blocco, tradotto, target) };
    });
    const mancanti = voci.filter((v) => !v.tradotto).length;
    if (mancanti) return NextResponse.json({ ok: false, error: `La traduzione ha saltato ${mancanti} blocchi: niente doppiaggio a metà.` }, { status: 502 });
    const p = piano(voci, { linguaArrivo: target, lipSync: false });
    return NextResponse.json({ ok: true, voci, piano: p, sottotitoli: sottotitoliDoppiati(voci), traduzioni, marchio: nostro || null });
  }

  // ── 3. Il progetto: voci incise, montaggio pronto, editor aperto ─────────
  if (body.azione === "crea") {
    const url = String(body.url ?? "").trim();
    const target = String(body.lingua ?? "").trim();
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim() && (x.tradotto ?? "").trim());
    if (!url || !linguaValida(target) || bl.length === 0) return NextResponse.json({ ok: false, error: "Mancano video, lingua o blocchi tradotti." }, { status: 400 });
    if (!(await elevenConfig().catch(() => null))) return NextResponse.json({ ok: false, error: "La voce la fa ElevenLabs: collegalo in Integrazioni." }, { status: 400 });

    const durataVideo = Math.max(1, Math.ceil(Number(body.durata_video) || Math.max(...bl.map((x) => x.a)) + 1));
    const formato = ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";
    const nome = (String(body.nome ?? "").trim() || "Creative") + ` — ${nomeLingua(target)}`;

    const folder = await cartellaPerNome(BRAND, CARTELLA_TRADUZIONI);
    const { data: prog, error: eP } = await supabase.from("studio_projects").insert({
      brand: BRAND, name: nome.slice(0, 160), aspect_ratio: formato, lingua: target, tipo: "traduzione", folder_id: folder,
      mercato: String(body.mercato ?? "").trim() || null, status: "draft", audio_modo: "clone",
      brief: `Doppiaggio da ${nomeLingua(String(body.lingua_origine ?? "") || "en")}: il video originale, voce e sottotitoli in ${nomeLingua(target)}.`,
    }).select("id").single();
    if (eP) return NextResponse.json({ ok: false, error: eP.message }, { status: 500 });
    const pid = (prog as { id: number }).id;

    // La linea del tempo intera: i buchi fra un blocco e l'altro restano
    // video (muto), o il doppiato salterebbe le pause e le scene senza voce.
    type Pezzo = { da: number; a: number; blocco: BloccoIn | null };
    const pezzi: Pezzo[] = [];
    let cursore = 0;
    const ordinati = [...bl].sort((x, y) => x.da - y.da);
    for (const x of ordinati) {
      // Se il rimedio era «allunga», la finestra si estende nel silenzio che segue.
      const t = tenuta({ da: x.da, a: x.a, testo: x.testo, silenzioDopo: Number(x.silenzioDopo) || 0 }, x.tradotto ?? "", target);
      const fine = Math.min(durataVideo, x.a + (t.rimedio === "allunga" ? Math.min(t.secondiMancanti, Number(x.silenzioDopo) || 0) : 0));
      if (x.da > cursore + 0.25) pezzi.push({ da: cursore, a: x.da, blocco: null });
      pezzi.push({ da: Math.max(cursore, x.da), a: Math.max(x.da + 0.3, fine), blocco: x });
      cursore = Math.max(cursore, fine);
    }
    if (durataVideo > cursore + 0.25) pezzi.push({ da: cursore, a: durataVideo, blocco: null });

    const righe = pezzi.map((p, i) => ({
      brand: BRAND, project_id: pid, idx: i + 1, beat: p.blocco ? "parlato" : "pausa",
      speech: p.blocco ? String(p.blocco.tradotto).trim() : null,
      duration_s: durataVideo, video_url: url, status: "done",
      audio_mode: p.blocco ? "voce" : "muta", shot: "libere", variants: [], ref_urls: [],
      section: null, prompt: null,
    }));
    const { data: sc, error: eS } = await supabase.from("studio_scenes").insert(righe).select("id, idx");
    if (eS) return NextResponse.json({ ok: false, error: eS.message }, { status: 500 });
    const idPerIdx = new Map(((sc as { id: number; idx: number }[]) ?? []).map((s) => [s.idx, s.id]));

    // Le voci: una per blocco, con la voce scelta. ElevenLabs è flat: non
    // passa dal tetto AI. Se una fallisce si dice quale, e il progetto resta.
    // Con i tempi parola per parola: sono quelli su cui si cronometrano i
    // sottotitoli nuovi, e restano sulla riga della libreria per editor e render.
    const voce = String(body.voce ?? "").trim() || null;
    const falliti: string[] = [];
    const avvisi: string[] = [];
    const paroleDi = new Map<number, { testo: string; da: number; a: number }[]>();
    for (let i = 0; i < pezzi.length; i += 1) {
      const p = pezzi[i];
      if (!p.blocco) continue;
      const sid = idPerIdx.get(i + 1);
      if (!sid) continue;
      const sv = await sintetizzaVoce({ testo: String(p.blocco.tradotto), voiceId: voce, sceneId: sid, lingua: target, tempi: true });
      if (!sv.ok) falliti.push(`blocco ${i + 1}: ${sv.error}`);
      else if (sv.parole?.length) paroleDi.set(i, sv.parole);
    }

    // Il montaggio: ogni pezzo è un taglio dentro il video originale, con
    // l'audio nativo spento e la voce nuova che parte dall'inizio del SUO
    // file (`voce_da: 0`) — non dal punto di taglio, o sarebbe muta.
    //
    // I sottotitoli nuovi seguono la voce nuova, tre parole per riga. Con la
    // `fascia` ogni riga porta la banda opaca che copre quelle incise, e le
    // righe sono contigue per tutto il pezzo: la banda non si spegne mai
    // mentre sotto c'è il testo di prima. Con `sostituisci` si ridisegna la
    // pillola dell'originale. Con `niente` valgono i sottotitoli del render,
    // che leggono le stesse parole dalla libreria.
    const modo: ModoCopertura = body.copri === true ? "fascia"
      : body.copri === "fascia" || body.copri === "sostituisci" ? body.copri : "niente";
    const y = Math.min(98, Math.max(2, Number(body.copri_y) || 84));
    const padY = Math.min(40, Math.max(0, Number.isFinite(Number(body.copri_pad)) ? Number(body.copri_pad) : 8));
    const fondo = HEX.test(String(body.colore_fondo ?? "")) ? String(body.colore_fondo) : "#000000";
    const testoCol = HEX.test(String(body.colore_testo ?? "")) ? String(body.colore_testo) : "#ffffff";
    const segmenti: Segmento[] = pezzi.map((p, i) => ({
      tipo: "scena", scena_id: idPerIdx.get(i + 1)!, da: fmt2(p.da), a: fmt2(p.a), muta: true,
      ...(p.blocco ? { voce_da: 0, parlato: String(p.blocco.tradotto).trim().slice(0, 400) } : {}),
    }));
    const overlay: Overlay[] = [];
    let stimati = 0;
    pezzi.forEach((p, i) => {
      if (!p.blocco) return;
      const rd = righeDoppiate(paroleDi.get(i), String(p.blocco.tradotto), { da: p.da, a: p.a });
      if (rd.stimate) stimati += 1;
      if (rd.sforo > 0.15) {
        avvisi.push(`Blocco ${i + 1} (${fmt2(p.da)}s): la voce nuova dura ${rd.sforo.toFixed(1)}s più del pezzo${rd.tagliate ? ` e ${rd.tagliate} parole non si sentiranno` : ""}. Stringi la traduzione o allunga il pezzo nell'editor.`);
      }
      if (modo === "niente") return;
      for (const r of rd.righe) {
        overlay.push({
          testo: r.testo.slice(0, 200), da: r.da, a: r.a, pos: "basso", x: 50, y, size: 1,
          ...(modo === "fascia"
            ? { sfondo: "banda" as const, sfondoColore: "#000000", sfondoOpacita: 1, padY, colore: "#ffffff" }
            : { sfondo: "riquadro" as const, sfondoColore: fondo, sfondoOpacita: 1, padY: 2, colore: testoCol }),
        });
      }
    });
    if (stimati) avvisi.push(`${stimati} ${stimati === 1 ? "blocco ha" : "blocchi hanno"} i sottotitoli stimati sulla lunghezza del testo: la sintesi non ha restituito i tempi.`);
    const montaggio: Montaggio = { versione: 1, segmenti, overlay, sottotitoli: modo === "niente", sottotitoli_stile: null, musica: null };
    // Le voci sono già incise: se il montaggio non si scrive, l'editor si
    // aprirebbe vuoto su un progetto che la risposta dichiara pronto.
    const mont = await supabase.from("studio_projects").update({ montaggio, updated_at: new Date().toISOString() }).eq("id", pid).eq("brand", BRAND);
    if (mont.error) {
      return NextResponse.json({
        ok: false, id: pid,
        error: `Voci incise e scene create, ma il montaggio non si è salvato: ${mont.error.message}. Il progetto c'è: rifai «crea» o monta dall'editor.`,
      }, { status: 500 });
    }

    return NextResponse.json({
      ok: true, id: pid, scene: pezzi.length, voci: pezzi.filter((p) => p.blocco).length, falliti, avvisi,
      sottotitoli: overlay.length, copertura: modo,
      editor: `/studio/${pid}/editor`,
      nota: falliti.length ? `${falliti.length} voci non incise: si rifanno dallo Storyboard.` : null,
    });
  }

  // ── R1. Cosa si vede e cosa c'è scritto, inquadratura per inquadratura ──
  // Il rifacimento usa l'originale come scheda di montaggio: per ogni
  // inquadratura una descrizione (con cui si cerca il girato in libreria) e
  // le scritte (titolo, parole a tempo, sottotitoli, grafiche) con posizione
  // e colori, così quelle italiane escono nello stesso stile.
  if (body.azione === "leggi_inquadrature") {
    const foto = (body.fotogrammi ?? []).slice(0, 30);
    if (foto.length === 0) return NextResponse.json({ ok: false, error: "Nessun fotogramma: il browser non è riuscito a estrarli." }, { status: 400 });
    const contenuto: unknown[] = [];
    foto.forEach((f, i) => {
      const m = typeof f === "string" && f.length <= FOTO_MAX ? FOTO.exec(f) : null;
      if (!m) return;
      contenuto.push({ type: "text", text: `Inquadratura ${i + 1}:` });
      contenuto.push({ type: "image", source: { type: "base64", media_type: `image/${m[1]}`, data: m[2] } });
    });
    if (contenuto.length === 0) return NextResponse.json({ ok: false, error: "Nessun fotogramma leggibile." }, { status: 400 });
    const { secrets, config } = await resolveCreds("claude");
    if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
    const tool = {
      name: "inquadrature",
      description: "Per ogni inquadratura: cosa si vede e le scritte aggiunte in montaggio.",
      input_schema: {
        type: "object",
        properties: {
          inquadrature: {
            type: "array",
            items: {
              type: "object",
              properties: {
                n: { type: "integer", description: "Il numero dell'inquadratura." },
                descrizione: { type: "string", description: "Cosa si vede, in italiano, massimo 14 parole: chi, cosa fa, dove, il prodotto se c'è. Come il titolo di una clip in un archivio. Mai le scritte." },
                marchio: { type: "boolean", description: "true se si legge un marchio o si vede la confezione di un prodotto." },
                testi: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      tipo: { type: "string", enum: ["titolo", "parola", "sottotitolo", "grafica"], description: "titolo = il gancio in alto, spesso in una pillola colorata; parola = parole a tempo grandi al centro («IN JUST 1 SECOND»); sottotitolo = quello che dice la voce; grafica = un indicatore o un grafico con le sue etichette." },
                      testo: { type: "string", description: "Il testo esatto, com'è scritto." },
                      y: { type: "number", description: "Centro verticale del testo, in frazione dell'altezza (0 = alto, 1 = basso)." },
                      colore_fondo: { type: "string", description: "Se il testo sta su un fondo pieno: il suo colore, #rrggbb." },
                      colore_testo: { type: "string", description: "Il colore del testo, #rrggbb." },
                    },
                    required: ["tipo", "testo", "y"],
                  },
                },
              },
              required: ["n", "descrizione", "testi"],
            },
          },
        },
        required: ["inquadrature"],
      },
    };
    let j: { error?: { message?: string }; content?: { type: string; name?: string; input?: unknown }[] };
    try {
      j = await chiamaClaude<typeof j>({
        fonte: "studio-doppia-inquadrature", brand: BRAND, apiKey: secrets.api_key, uscita: "italiano",
        body: {
          model: config.model || "claude-sonnet-5", max_tokens: 4000,
          tools: [tool], tool_choice: { type: "tool", name: "inquadrature" },
          messages: [{ role: "user", content: [...contenuto, {
            type: "text",
            text: "Sono le inquadrature di un'ad, una per immagine, nell'ordine. Per ognuna: cosa si vede (senza le scritte) e ogni scritta AGGIUNTA in montaggio, col suo tipo, la posizione e i colori. Le scritte stampate su una confezione non sono scritte di montaggio.",
          }] }],
        },
      });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `La lettura non è partita: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
    }
    if (j.error) return NextResponse.json({ ok: false, error: `Claude: ${j.error.message ?? "nessuna risposta"}` }, { status: 502 });
    const input = (j.content ?? []).find((b) => b.type === "tool_use" && b.name === "inquadrature")?.input;
    if (!input) return NextResponse.json({ ok: false, error: "La risposta è arrivata senza le inquadrature: riprova." }, { status: 502 });
    return NextResponse.json({ ok: true, letture: normalizzaLetture(input, foto.length) });
  }

  // ── R2. Da dove si prende il girato: la libreria, inquadratura per inquadratura ──
  // Stessa funzione pura del riuso (`pianoLibreria`), stesse regole: muta per
  // costruzione (sotto c'è la voce), mai la stessa clip due volte, e sotto la
  // soglia di riuso non si propone niente. La finestra si allarga del 25%:
  // l'italiano di solito dura un po' di più, e una clip che finisce prima
  // della sua finestra non si può usare.
  if (body.azione === "piano_rifai") {
    const inq = (body.inquadrature ?? []).filter((q) => Number.isFinite(Number(q?.da)) && Number.isFinite(Number(q?.a)));
    if (inq.length === 0) return NextResponse.json({ ok: false, error: "Nessuna inquadratura da cercare." }, { status: 400 });
    const formato = (["9:16", "1:1", "16:9"].includes(String(body.formato)) ? body.formato : null) as Orientamento | null;
    const { data: lib } = await supabase.from("studio_assets").select(COLONNE_LIB)
      .eq("brand", BRAND).eq("kind", "video").eq("archiviata", false).limit(500);
    const usiRes = await supabase.from("v_media_usi").select("asset_id, ads").eq("brand", BRAND);
    const usi = new Map<number, number>((((usiRes.data as { asset_id: number; ads: number }[]) ?? [])).map((u) => [u.asset_id, Number(u.ads)]));
    const libreria = (((lib as unknown as Media[]) ?? [])).map((m) => ({ ...m, usi: usi.get(m.id) ?? 0 }));
    const piano = pianoLibreria(
      inq.map((q, i) => ({ idx: i, testo: String(q.descrizione ?? "").trim(), secondi: Math.max(0.5, (Number(q.a) - Number(q.da)) * 1.25) })),
      libreria,
      { formato, voceFuoriCampo: true, pubblica: true },
    );
    const scheda = (m: Media) => ({ id: m.id, url: m.url, titolo: m.titolo ?? null, durata: m.durata_s ?? null, codice: codiceClip(m.id) });
    // Sotto una voce una clip che forse parla non entra: «non sappiamo» vale
    // come no. Il girato appena caricato è quasi tutto così, e senza dirlo il
    // piano sembrerebbe dire «non hai niente» quando la risposta è «schedalo».
    const daSchedare = libreria.filter((m) => m.parlato == null).length;
    return NextResponse.json({
      ok: true, clip_in_libreria: libreria.length, da_schedare: daSchedare,
      voci: piano.voci.map((v) => v.esito === "riuso"
        ? { i: v.idx, esito: "riuso", media: scheda(v.media), alternative: v.alternative.map(scheda), punteggio: Math.round(v.punteggio * 100) }
        : { i: v.idx, esito: "manca", motivo: v.motivo, alternative: v.vicine.map((c) => scheda(c.media)) }),
    });
  }

  // ── R3. Il rifacimento: voce in una presa, girato pulito, scritte rifatte ──
  if (body.azione === "rifai") {
    const url = String(body.url ?? "").trim();
    const target = String(body.lingua ?? "").trim();
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim() && (x.tradotto ?? "").trim());
    const inqIn = (body.inquadrature ?? []).filter((q) => Number.isFinite(Number(q?.da)) && Number.isFinite(Number(q?.a)) && Number(q.a) > Number(q.da));
    if (!url || !linguaValida(target) || bl.length === 0 || inqIn.length === 0) {
      return NextResponse.json({ ok: false, error: "Mancano video, lingua, blocchi tradotti o inquadrature." }, { status: 400 });
    }
    if (!(await elevenConfig().catch(() => null))) return NextResponse.json({ ok: false, error: "La voce la fa ElevenLabs: collegalo in Integrazioni." }, { status: 400 });
    const durataVideo = Math.max(1, Number(body.durata_video) || Math.max(...inqIn.map((q) => Number(q.a))));
    const formato = ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";
    const nome = (String(body.nome ?? "").trim() || "Creative") + ` — ${nomeLingua(target)} rifatta`;

    // Le clip scelte si rileggono dal database del brand: un id che arriva dal
    // browser non porta con sé né l'indirizzo né la durata di cui fidarsi.
    const ids = [...new Set(inqIn.map((q) => Number(q.media_id)).filter((n) => Number.isInteger(n) && n > 0))];
    const perId = new Map<number, Media>();
    if (ids.length) {
      const { data: rows } = await supabase.from("studio_assets").select(COLONNE_LIB)
        .eq("brand", BRAND).eq("kind", "video").eq("archiviata", false).in("id", ids);
      for (const m of ((rows as unknown as Media[]) ?? [])) perId.set(m.id, m);
    }

    const folder = await cartellaPerNome(BRAND, CARTELLA_TRADUZIONI);
    const { data: prog, error: eP } = await supabase.from("studio_projects").insert({
      brand: BRAND, name: nome.slice(0, 160), aspect_ratio: formato, lingua: target, tipo: "traduzione", folder_id: folder,
      mercato: String(body.mercato ?? "").trim() || null, status: "draft", audio_modo: "muto",
      brief: `Rifacimento da ${nomeLingua(String(body.lingua_origine ?? "") || "en")}: stesso montaggio, girato del brand, voce e scritte in ${nomeLingua(target)}.`,
    }).select("id").single();
    if (eP) return NextResponse.json({ ok: false, error: eP.message }, { status: 500 });
    const pid = (prog as { id: number }).id;

    // La voce in una presa sola: è quella del «dopo», e il timbro non cambia
    // fra un blocco e l'altro come succede generando a pezzi.
    const ordinati = [...bl].sort((x, y) => x.da - y.da);
    const testiIt = ordinati.map((x) => String(x.tradotto).trim());
    const voce = await vocePiena({ copione: testiIt.join(" "), voiceId: String(body.voce ?? "").trim() || null, progettoId: pid, lingua: target });
    if (!voce.ok) return NextResponse.json({ ok: false, id: pid, error: `La voce non è partita: ${voce.error}. Il progetto c'è, vuoto.` }, { status: 400 });
    let parole = (voce.parole ?? []).map((p) => ({ testo: p.testo, da: Number(p.da), a: Number(p.a) }));
    if (parole.length === 0) {
      const tr = await trascrivi(voce.url);
      parole = (tr.parole ?? []).map((p) => ({ testo: p.testo, da: Number(p.da), a: Number(p.a) }));
    }
    if (parole.length === 0) {
      await supabase.from("studio_projects").update({ vo_url: voce.url, voice_id: voce.voiceId }).eq("id", pid).eq("brand", BRAND);
      return NextResponse.json({ ok: false, id: pid, error: "Voce generata, ma senza i tempi parola per parola: senza, le inquadrature non si possono rimettere a tempo." }, { status: 502 });
    }

    // Il tempo italiano: i blocchi sulla presa, le ancore, le inquadrature.
    const enWin = ordinati.map((x) => ({ da: Number(x.da), a: Number(x.a) }));
    const itWin = blocchiSullaPresa(testiIt, parole);
    const durIt = Math.max(durataItaliana(enWin, itWin, durataVideo), parole[parole.length - 1].a + 0.3);
    const anc = ancore(enWin, itWin, durataVideo, durIt);
    const righe = paroleDeiBlocchi(testiIt, parole).flatMap((pb) => didascalie(pb));

    const letture = normalizzaLetture({ inquadrature: inqIn.map((q, i) => ({ ...(q.lettura as object ?? {}), n: i + 1 })) }, inqIn.length);
    const inquadrature: InquadraturaRifatta[] = inqIn.map((q, i) => {
      const m = perId.get(Number(q.media_id));
      const sorgente: Sorgente = m ? { tipo: "libreria", mediaId: m.id, url: m.url, durata: Number(m.durata_s) || 0 } : { tipo: "originale" };
      return { en: { da: Number(q.da), a: Number(q.a) }, lettura: letture[i], sorgente };
    });
    const fasciaIn = body.fascia && Number.isFinite(Number(body.fascia.y)) ? { y: Number(body.fascia.y), padY: Number(body.fascia.padY) || 8 } : null;
    const traduzioni: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.traduzioni ?? {})) if (typeof v === "string" && v.trim()) traduzioni[k] = v.trim().slice(0, 160);
    const rif = costruisciRifacimento({ inquadrature, ancore: anc, durata: durIt, durataOriginale: durataVideo, didascalie: righe, traduzioni, fascia: fasciaIn });

    // Una scena per pezzo: il file da cui si taglia e la sua durata (è il
    // tetto dentro cui la normalizzazione del montaggio tiene il taglio).
    const righeScene = rif.pezzi.map((p, k) => ({
      brand: BRAND, project_id: pid, idx: k + 1,
      beat: `inquadratura ${p.i + 1}${inquadrature[p.i].lettura.descrizione ? ` · ${inquadrature[p.i].lettura.descrizione}` : ""}`.slice(0, 200),
      speech: null, video_url: p.sorgente.tipo === "libreria" ? p.sorgente.url : url,
      duration_s: Math.ceil(p.sorgente.tipo === "libreria" ? Math.max(1, p.sorgente.durata) : durataVideo),
      status: "done", audio_mode: "muta", shot: "libere", variants: [], ref_urls: [], section: null, prompt: null,
    }));
    const { data: sc, error: eS } = await supabase.from("studio_scenes").insert(righeScene).select("id, idx");
    if (eS) return NextResponse.json({ ok: false, id: pid, error: eS.message }, { status: 500 });
    const idPerIdx = new Map(((sc as { id: number; idx: number }[]) ?? []).map((x) => [x.idx, x.id]));

    // Il girato ripreso dalla libreria: il clone con `riuso_da`, come ovunque.
    for (let k = 0; k < rif.pezzi.length; k += 1) {
      const p = rif.pezzi[k];
      if (p.sorgente.tipo !== "libreria") continue;
      const m = perId.get(p.sorgente.mediaId)!;
      await supabase.from("studio_assets").insert({
        brand: BRAND, project_id: pid, scene_id: idPerIdx.get(k + 1) ?? null, kind: "video", url: m.url,
        source: m.source ?? "generated", prompt: m.prompt ?? null, style: m.style ?? null,
        titolo: m.titolo ?? null, durata_s: m.durata_s ?? null, larghezza: m.larghezza ?? null, altezza: m.altezza ?? null,
        parlato: m.parlato ?? null, tag: m.tag ?? [], meta: { riuso_da: m.id, origine: "rifacimento di un'ad" },
      });
    }

    const segmenti: Segmento[] = rif.pezzi.map((p, k) => ({
      tipo: "scena", scena_id: idPerIdx.get(k + 1)!, da: fmt2(p.taglioDa), a: fmt2(p.taglioA), muta: true,
    }));
    const overlay: Overlay[] = rif.scritte.map((w) => ({
      testo: w.testo.slice(0, 200), da: fmt2(w.da), a: fmt2(w.a), pos: "basso" as const,
      x: 50, y: Math.min(98, Math.max(2, Math.round(w.y * 100))), size: w.size,
      ...(w.sfondo !== "nessuno" ? { sfondo: w.sfondo, sfondoColore: w.sfondoColore, sfondoOpacita: w.sfondoOpacita, padY: w.padY } : {}),
      colore: w.colore,
    }));
    const musicaUrl = String(body.musica ?? "").trim();
    const musica = musicaUrl && eNostroArchivio(musicaUrl) ? { url: musicaUrl, volume: 0.35, sotto_parlato: 0.15 } : null;
    const montaggio: Montaggio = { versione: 1, segmenti, overlay, sottotitoli: false, sottotitoli_stile: null, musica };
    const up = await supabase.from("studio_projects").update({
      vo_url: voce.url, vo_words: parole, vo_duration: parole[parole.length - 1].a, voice_id: voce.voiceId,
      montaggio, updated_at: new Date().toISOString(),
    }).eq("id", pid).eq("brand", BRAND);
    const back = await supabase.from("studio_projects").select("vo_url, montaggio").eq("id", pid).eq("brand", BRAND).maybeSingle();
    const riletto = back.data as { vo_url: string | null; montaggio: unknown } | null;
    if (up.error || riletto?.vo_url !== voce.url || !riletto?.montaggio) {
      return NextResponse.json({ ok: false, id: pid, error: `Voce e scene ci sono, ma il montaggio non si è salvato${up.error ? `: ${up.error.message}` : ""}. Il progetto c'è: montalo dall'editor.` }, { status: 500 });
    }

    const avvisi = [...rif.avvisi];
    if (musicaUrl && !musica) avvisi.push("La musica non è un file del nostro archivio: lasciata fuori.");
    if (!musicaUrl) avvisi.push("Senza musica: la voce è sola. La traccia si aggiunge dall'editor.");
    return NextResponse.json({
      ok: true, id: pid, editor: `/studio/${pid}/editor`, durata: fmt2(durIt), durata_originale: fmt2(durataVideo),
      pezzi: rif.pezzi.length,
      dalla_libreria: rif.pezzi.filter((p) => p.sorgente.tipo === "libreria").length,
      scritte: rif.scritte.length, avvisi,
    });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}

export async function GET() {
  const BRAND = await brandAttivo();
  return NextResponse.json({ ok: true, lingue: LINGUE.map((l) => ({ id: l.id, nome: l.nome, bandiera: l.bandiera })), lingua_brand: await linguaBrand(BRAND), elevenlabs: !!(await elevenConfig().catch(() => null)), nativo: lingua("it").id });
}
