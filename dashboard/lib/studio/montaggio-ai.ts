import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { chiamaClaude } from "@/lib/claude";
import { normalizzaMontaggio, riportaSfondi, riportaSegmenti, durataSegmento, type Montaggio, type ScenaPerMontaggio } from "./montaggio";

// Il montatore AI: propone, non applica.
//
// Riceve il copione con le durate e il materiale che c'è, più l'istruzione del
// CEO («asciuga la parte centrale», «apri con la scena più forte», «metti una
// card coi tre numeri») e restituisce un montaggio INTERO: scaletta, tagli,
// card, scritte. Il risultato torna al browser come BOZZA — si guarda
// nell'anteprima, si ritocca, e si salva solo quando convince. Un montaggio
// applicato senza revisione è un'ad consegnata al buio.
//
// Il testo delle battute non si tocca: il montatore taglia e dispone, non
// riscrive. È lo stesso confine della variante — il copy è del CEO.

export type EsitoMontaggioAI =
  | { ok: true; montaggio: Montaggio; nota: string; scartati: string[]; tokens: number }
  | { ok: false; error: string };

export async function montaggioAI(opts: {
  progettoId: number;
  istruzione: string;
  corrente: Montaggio;
}): Promise<EsitoMontaggioAI> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return { ok: false, error: "Claude non è collegato: il montaggio si fa a mano qui accanto — i tagli funzionano lo stesso." };
  const model = config.model || "claude-sonnet-5";

  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("name, angle, vo_url").eq("id", opts.progettoId).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes")
      .select("id, idx, beat, speech, duration_s, video_url, start_image_url, audio_url, parent_scene_id, audio_mode")
      .eq("project_id", opts.progettoId).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { name: string; angle: string | null; vo_url: string | null } | null;
  if (!prog) return { ok: false, error: "Progetto inesistente" };
  const scene = ((sRes.data as (ScenaPerMontaggio & { audio_mode: string | null })[]) ?? []);
  if (scene.length === 0) return { ok: false, error: "Nessuna scena da montare" };

  // Il quadro dice al montatore quello che serve a decidere: chi parla e
  // quanto, cosa è un INSERTO di quale battuta, dove una clip dura più della
  // sua battuta (la coda muta si taglia), dove non c'è materiale.
  const parole = (t: string | null) => (t ?? "").trim().split(/\s+/).filter(Boolean).length;
  const quadro = scene.map((s) => {
    const n = parole(s.speech);
    const parlato = n ? `${n} parole ≈ ${(n / 2.6).toFixed(1)}s di voce` : "nessuna battuta";
    const tipo = s.parent_scene_id ? `INSERTO della scena id ${s.parent_scene_id}` : `scena ${s.idx}`;
    const muta = s.audio_mode === "muta" ? " · clip muta" : "";
    return `id ${s.id} · ${tipo} · ${s.duration_s}s · ${s.video_url ? "CLIP" : s.start_image_url ? "solo frame" : "SENZA MATERIALE"}${muta}${s.beat ? ` · sezione: ${s.beat}` : ""} · ${parlato}${n ? `\n  «${(s.speech ?? "").trim()}»` : ""}`;
  }).join("\n");
  const durataAttuale = opts.corrente.segmenti.reduce((t, sg) =>
    t + durataSegmento(sg, sg.tipo === "scena" ? scene.find((x) => x.id === sg.scena_id) ?? null : null), 0);

  const tool = {
    name: "montaggio",
    description: "La scaletta di montaggio proposta.",
    input_schema: {
      type: "object",
      properties: {
        segmenti: {
          type: "array",
          items: {
            type: "object",
            properties: {
              tipo: { type: "string", enum: ["scena", "testo"] },
              scena_id: { type: "number", description: "per tipo=scena: l'id della scena, dal quadro" },
              da: { type: "number", description: "taglio: da quale secondo della clip partire (0 = inizio)" },
              a: { type: "number", description: "taglio: a quale secondo fermarsi (assente = fino in fondo)" },
              muta: { type: "boolean", description: "true = la clip va senza il suo audio" },
              copertura_scena_id: { type: "number", description: "per tipo=scena: un INSERTO (o un'altra clip) che si vede SOPRA questo pezzo mentre sotto continua la sua voce" },
              copertura_dura: { type: "number", description: "secondi di copertura dall'inizio del pezzo (assente = tutto il pezzo)" },
              stacco: { type: "string", enum: ["netto", "morbido"], description: "morbido = dissolvenza da nero: solo per cambi di capitolo, mai nel gancio" },
              testo: { type: "string", description: "per tipo=testo: il testo della card" },
              durata: { type: "number", description: "per tipo=testo: secondi a schermo (1-8)" },
            },
            required: ["tipo"],
          },
        },
        overlay: {
          type: "array",
          items: {
            type: "object",
            properties: {
              testo: { type: "string" },
              da: { type: "number", description: "secondi dall'inizio del MONTAGGIO" },
              a: { type: "number" },
              pos: { type: "string", enum: ["alto", "centro", "basso"] },
            },
            required: ["testo", "da", "a"],
          },
        },
        sottotitoli: { type: "boolean" },
        nota: { type: "string", description: "una riga: cosa hai cambiato e perché" },
      },
      required: ["segmenti", "nota"],
    },
  };

  const system = [
    "Sei il montatore di un'ad verticale per il feed. Decidi scaletta, tagli, coperture e scritte: NON riscrivi mai le battute.",
    "LA STRUTTURA: il gancio (primi 2 secondi) decide lo scroll — apri col momento più forte, una faccia che parla o un'immagine che non si capisce subito, mai un logo, mai una clip muta senza scritta. Poi l'argomento resta nell'ordine del copione (problema → causa → soluzione → prova → offerta → invito): riordinare l'argomento rompe la vendita, spostare il gancio no. L'ultimo pezzo è l'invito all'azione.",
    "IL RITMO: nessun pezzo oltre ~5 secondi senza un cambio visivo (una copertura, un taglio, una scritta). Una clip più lunga della sua voce ha una coda muta: tagliala (a = secondi di voce + 0,4). Le clip SENZA MATERIALE diventano card di testo o si tolgono.",
    "GLI INSERTI: un INSERTO non va in fila come una scena — si mette come copertura (copertura_scena_id) sulla battuta a cui appartiene, così si vede la prova e si sente la voce. Mai coperture sul gancio: i primi 2 secondi sono la faccia.",
    "I PEZZI GIÀ STRETTI: nel montaggio attuale i segmenti con «parlato» sono frammenti già tagliati sui silenzi veri. Tienili con gli stessi da/a: puoi spostarli o toglierli, non ricomporli a occhio.",
    "Le card di testo costano zero e servono per numeri, elenchi, smentite. Gli overlay sono scritte SOPRA il video: brevi (max 6 parole), mai due insieme, mai sopra i sottotitoli (pos alto o centro). I sottotitoli restano accesi: il feed gira senza audio.",
    prog.vo_url ? "C'è una voce unica registrata sul copione INTERO: riordinare o tagliare le scene la scombina — se lo fai, dillo nella nota." : "",
    "Rispondi solo col tool. Nella nota, una riga: cosa hai cambiato e perché.",
  ].filter(Boolean).join(" ");

  let json: {
    content?: { type: string; name?: string; input?: Record<string, unknown> }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-montaggio", ref: opts.progettoId, brand: BRAND, apiKey,
      body: {
        model, max_tokens: 4000, system,
        tools: [tool], tool_choice: { type: "tool", name: "montaggio" },
        messages: [{
          role: "user",
          content: `AD: «${prog.name}»${prog.angle ? ` — angolo: ${prog.angle}` : ""}\n\nLE SCENE (id, tipo, durata, materiale, sezione, voce):\n${quadro}\n\nMONTAGGIO ATTUALE (${durataAttuale.toFixed(1)}s):\n${JSON.stringify(opts.corrente)}\n\nISTRUZIONE DEL CEO:\n${opts.istruzione.trim() || "Monta al meglio per il feed."}`,
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "montaggio");
  if (!blocco?.input) return { ok: false, error: "Il modello non ha restituito un montaggio." };

  // La proposta si NORMALIZZA con le stesse regole del salvataggio: id
  // inesistenti scartati, tagli riportati dentro la clip. Il modello non ha
  // più autorità del browser.
  // I campi piatti della copertura diventano l'oggetto che il documento
  // vuole: il modello scrive meglio due numeri che un oggetto annidato.
  const input = blocco.input as { segmenti?: Record<string, unknown>[] };
  const segmentiIn = (Array.isArray(input.segmenti) ? input.segmenti : []).map((sg) => {
    const cid = Number(sg.copertura_scena_id);
    const { copertura_scena_id: _c, copertura_dura: _d, ...resto } = sg;
    void _c; void _d;
    return Number.isInteger(cid) && cid > 0
      ? { ...resto, copertura: { scena_id: cid, ...(Number(sg.copertura_dura) > 0 ? { dura: Number(sg.copertura_dura) } : {}) } }
      : resto;
  });
  const norm = normalizzaMontaggio({ ...blocco.input, segmenti: segmentiIn }, scene);
  const scartati = norm.scartati;
  // Il modello restituisce solo i campi del suo schema: parlato dei pezzi
  // stretti, coperture e stacchi che non ha toccato tornano da quelli di prima.
  const grezzo = { ...norm.montaggio, segmenti: riportaSegmenti(norm.montaggio.segmenti, opts.corrente.segmenti) };
  // Gli sfondi impostati a mano tornano sulla proposta: il modello non sa che
  // esistono, e senza questo passaggio un montaggio chiesto all'AI cancellava
  // ogni copertura — riscoperta poi guardando il render.
  // La musica e lo stile dei sottotitoli il modello non li vede nemmeno: una
  // proposta che li azzerava toglieva la traccia caricata a mano.
  const montaggio: Montaggio = {
    ...grezzo,
    overlay: riportaSfondi(grezzo.overlay, opts.corrente.overlay ?? []),
    musica: opts.corrente.musica ?? null,
    sottotitoli_stile: opts.corrente.sottotitoli_stile ?? null,
  };

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);

  return { ok: true, montaggio, nota: String(blocco.input.nota ?? "").slice(0, 400), scartati, tokens };
}
