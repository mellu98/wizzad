import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { chiamaClaude } from "@/lib/claude";
import { normalizzaMontaggio, riportaSfondi, type Montaggio, type ScenaPerMontaggio } from "./montaggio";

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
      .select("id, idx, beat, speech, duration_s, video_url, start_image_url, audio_url")
      .eq("project_id", opts.progettoId).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { name: string; angle: string | null; vo_url: string | null } | null;
  if (!prog) return { ok: false, error: "Progetto inesistente" };
  const scene = ((sRes.data as ScenaPerMontaggio[]) ?? []);
  if (scene.length === 0) return { ok: false, error: "Nessuna scena da montare" };

  const quadro = scene.map((s) =>
    `id ${s.id} · scena ${s.idx} · ${s.duration_s}s · ${s.video_url ? "CLIP" : s.start_image_url ? "solo frame" : "SENZA MATERIALE"}${s.beat ? ` · ${s.beat}` : ""}\n  «${(s.speech ?? "").trim()}»`).join("\n");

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
    "Sei il montatore di un'ad verticale per il feed. Decidi scaletta, tagli e scritte: NON riscrivi mai le battute.",
    "Regole del mestiere: i primi 2 secondi decidono lo scroll — se l'istruzione non dice altro, apri col momento più forte.",
    "Un taglio dentro una clip parlata taglia anche le sue parole: taglia solo dove l'istruzione lo chiede o dove una clip è visibilmente più lunga della sua battuta.",
    "Le card di testo costano zero e servono per numeri, elenchi, smentite. Gli overlay sono scritte SOPRA il video: brevi, mai due insieme.",
    prog.vo_url ? "C'è una voce unica registrata sul copione INTERO: riordinare o tagliare le scene la scombina — se lo fai, dillo nella nota." : "",
    "Rispondi solo col tool.",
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
          content: `AD: «${prog.name}»${prog.angle ? ` — angolo: ${prog.angle}` : ""}\n\nLE SCENE (id, durata, materiale, battuta):\n${quadro}\n\nMONTAGGIO ATTUALE:\n${JSON.stringify(opts.corrente)}\n\nISTRUZIONE DEL CEO:\n${opts.istruzione.trim() || "Monta al meglio per il feed."}`,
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
  const { montaggio: grezzo, scartati } = normalizzaMontaggio(blocco.input, scene);
  // Gli sfondi impostati a mano tornano sulla proposta: il modello non sa che
  // esistono, e senza questo passaggio un montaggio chiesto all'AI cancellava
  // ogni copertura — riscoperta poi guardando il render.
  const montaggio = { ...grezzo, overlay: riportaSfondi(grezzo.overlay, opts.corrente.overlay ?? []) };

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);

  return { ok: true, montaggio, nota: String(blocco.input.nota ?? "").slice(0, 400), scartati, tokens };
}
