// Il framework guidato «conversazione podcast».
//
// Un'intervista è il formato più facile da rovinare e il più facile da tenere:
// due persone, un posto solo, e ogni clip deve sembrare girata nello stesso
// minuto delle altre. Quello che la rompe non è il copy — è la CONTINUITÀ:
// il maglione che cambia colore, la libreria che diventa una finestra, il
// volto che non è più lo stesso. E si scopre in montaggio, cioè dopo aver
// pagato tutte le clip.
//
// Per questo il percorso guidato blocca il materiale PRIMA del copione:
//
//   1. i due protagonisti (avatar con le loro foto);
//   2. il LUOGO, un'immagine sola che entra in ogni generazione;
//   3. le due INQUADRATURE — quella dell'ospite e quella del conduttore —
//      generate dentro quel luogo: sono i fotogrammi da cui parte ogni clip;
//   4. il copione, che dice solo chi parla e cosa dice.
//
// Il modello non ricorda niente fra una generazione e l'altra: «lo stesso di
// prima» non significa nulla. L'unica cosa che tiene è ri-allegare LE STESSE
// immagini ogni volta — ed è esattamente ciò che questo percorso prepara.

import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { leggiDialogo, type EsitoDialogo } from "@/lib/studio/copione-dialogo";

export type Protagonista = {
  ruolo: "conduce" | "ospite";
  avatarId: number | null;
  nome: string;
  /** com'è vestito e com'è fatto: entra nel prompt delle inquadrature */
  aspetto: string;
};

/**
 * Il prompt del LUOGO: uno scatto del set vuoto, senza persone.
 *
 * Senza persone di proposito — è la stanza che deve restare uguale, e una
 * foto con dentro qualcuno diventa un riferimento ambiguo: il modello copia
 * anche la persona, e le due inquadrature nascono con lo stesso volto in
 * posizioni diverse.
 */
export function promptLuogo(descrizione: string, formato: string): string {
  const d = descrizione.trim() || "a warm modern podcast studio: two chairs, a low table, two microphones on boom arms, soft key light, shelves and plants in the background";
  return [
    `Photorealistic wide establishing shot of an EMPTY podcast set: ${d}.`,
    "No people, no hands, nobody in frame — only the room, the seats and the equipment.",
    "Consistent lighting that a two-camera interview would use: soft key from camera left, gentle fill, practical lamps visible in the background.",
    "Natural colours, shallow depth of field on the background, no text, no logos, no watermarks.",
    formato === "9:16" ? "Vertical framing, composed so that a seated person would fit on the right third." : "",
  ].filter(Boolean).join(" ");
}

/**
 * Il prompt di una INQUADRATURA: la persona seduta in QUEL luogo.
 *
 * È il fotogramma da cui parte ogni clip di quel parlante, quindi descrive
 * una posa neutra e stabile — chi parla si muove nella clip, non nel frame.
 */
export function promptInquadratura(p: Protagonista, luogo: string, formato: string): string {
  const chi = p.ruolo === "conduce"
    ? "the HOST, seated in the interviewer chair, body angled towards the guest, listening posture"
    : "the GUEST, seated in the guest chair, body angled towards the host, speaking posture";
  return [
    `Photorealistic medium close-up of ${chi} in this exact room: ${luogo.trim() || "the podcast set"}.`,
    p.aspetto.trim() ? `Wardrobe and look, to be kept identical in every shot: ${p.aspetto.trim()}.` : "",
    "Camera at eye level, subject framed from the chest up, slightly off-centre, microphone visible in the lower part of the frame.",
    "Same lighting and same background as the empty set reference: this is the second camera of the same interview, not another room.",
    "Neutral expression, mouth closed, looking towards the other person off-camera.",
    "No text, no captions, no logos, no watermarks.",
    formato === "9:16" ? "Vertical 9:16 framing." : formato === "1:1" ? "Square framing." : "Horizontal framing.",
  ].filter(Boolean).join(" ");
}

export type EsitoInterpretazione = EsitoDialogo & {
  /** «lettura» quando il copione lo dichiarava, «modello» quando l'ha dedotto Claude */
  via: "lettura" | "modello";
  error?: string;
};

/**
 * Chi parla, battuta per battuta.
 *
 * Prima si LEGGE: se il copione dichiara i parlanti, l'attribuzione è un
 * fatto e non cambia a ogni chiamata. Solo quando non c'è niente da leggere
 * si scomoda il modello — e anche allora il modello fa una cosa sola,
 * attribuire i turni: durate, spezzamenti e avvisi restano nella funzione
 * pura, perché il suo output rientra dalla stessa porta di un copione
 * scritto bene.
 */
export async function interpretaCopione(opts: {
  testo: string;
  conduce?: string | null;
  ospite?: string | null;
  progettoId?: number | null;
}): Promise<EsitoInterpretazione> {
  const letto = leggiDialogo(opts.testo, { conduce: opts.conduce, ospite: opts.ospite });
  if (letto.riconosciuto) return { ...letto, via: "lettura" };

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return {
      ...letto, via: "modello",
      error: "Il copione non dice chi parla e Claude non è collegato: scrivi «Nome:» davanti a ogni battuta e reincollalo.",
    };
  }

  const conduce = (opts.conduce ?? "HOST").trim() || "HOST";
  const ospite = (opts.ospite ?? "OSPITE").trim() || "OSPITE";
  const tool = {
    name: "turni",
    description: "Il copione diviso nei turni di parola dei due protagonisti.",
    input_schema: {
      type: "object",
      properties: {
        turni: {
          type: "array",
          items: {
            type: "object",
            properties: {
              chi: { type: "string", enum: ["conduce", "ospite"] },
              speech: { type: "string", description: "Le parole di quel turno, VERBATIM dal copione." },
            },
            required: ["chi", "speech"],
          },
        },
      },
      required: ["turni"],
    },
  };

  let json: {
    content?: { type: string; name?: string; input?: { turni?: { chi: string; speech: string }[] } }[];
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-podcast-turni", ref: opts.progettoId ?? null, brand: await brandAttivo(), apiKey,
      body: {
        model: config.model || "claude-sonnet-5",
        max_tokens: 8000,
        system: [
          "Dividi un copione di intervista nei turni di parola di DUE persone.",
          `«conduce» è ${conduce}: fa le domande, apre e chiude. «ospite» è ${ospite}: risponde e spiega.`,
          "Non riscrivere NIENTE: le parole di ogni turno sono quelle del copione, verbatim. Non aggiungere, non riassumere, non tradurre.",
          "Non inventare battute che non ci sono. Se un blocco è chiaramente una risposta lunga, resta un turno solo.",
          "Le direzioni visive fra parentesi quadre non sono parlato: lasciale attaccate al turno in cui compaiono.",
        ].join(" "),
        tools: [tool],
        tool_choice: { type: "tool", name: "turni" },
        messages: [{ role: "user", content: `COPIONE:\n${opts.testo.slice(0, 24000)}` }],
      },
    });
  } catch (e) {
    return { ...letto, via: "modello", error: e instanceof Error ? e.message : String(e) };
  }
  if (json.error) return { ...letto, via: "modello", error: json.error.message ?? "Claude ha rifiutato" };

  const turni = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "turni")?.input?.turni ?? [];
  if (turni.length === 0) {
    return { ...letto, via: "modello", error: "Il modello non ha diviso i turni: riprova o scrivi «Nome:» davanti alle battute." };
  }

  // L'output del modello rientra dalla porta principale: si ricompone un
  // copione marcato e lo si rilegge con la funzione pura. Così durate,
  // spezzamenti, budget di parole e avvisi sono gli stessi di sempre —
  // il modello non ha una corsia con regole sue.
  const marcato = turni
    .map((t) => `${t.chi === "conduce" ? conduce : ospite}: ${String(t.speech ?? "").trim()}`)
    .filter((r) => r.split(":").slice(1).join(":").trim())
    .join("\n");
  const riletto = leggiDialogo(marcato, { conduce, ospite });
  return {
    ...riletto,
    via: "modello",
    avvisi: ["Chi parla l'ha dedotto Claude dal testo: ricontrolla i turni prima di generare.", ...riletto.avvisi],
  };
}

/**
 * Le scene del progetto, dalle battute.
 *
 * Ogni scena nasce già completa di continuità: il volto giusto per il ruolo,
 * il fotogramma di partenza della SUA inquadratura, il luogo allegato. È il
 * contrario del solito ordine — prima il materiale, poi le parole — e serve
 * a non scoprire in montaggio che le due camere stavano in due stanze.
 */
export type ModoPodcast = "singolo" | "conversazione" | "conversazione_broll";

export async function creaScenePodcast(opts: {
  progettoId: number;
  modo?: ModoPodcast;
  battute: { ruolo: "conduce" | "ospite"; speech: string; durata: number; indicazione: string | null }[];
  avatarConduce: number | null;
  avatarOspite: number | null;
  /** i due fotogrammi di partenza, uno per ruolo */
  frameConduce: string | null;
  frameOspite: string | null;
  /** le voci, quando i due avatar ne hanno una: il cast non si mescola */
  voceConduce?: string | null;
  voceOspite?: string | null;
  luogoId?: number | null;
}): Promise<{ ok: boolean; scene: number; error?: string }> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  if (opts.battute.length === 0) return { ok: false, scene: 0, error: "Nessuna battuta da scrivere." };

  // I tre modi, e la differenza è cosa si VEDE mentre si sente una battuta:
  //
  // - «singolo»: in campo c'è solo l'ospite. Le domande sono voce fuori
  //   campo, quindi la loro clip mostra l'ospite che ASCOLTA — muta, senza
  //   labiale: una bocca che si muove su una voce che non è sua è il modo
  //   più rapido di buttare l'ad;
  // - «conversazione»: due camere, si stacca da uno all'altro;
  // - «conversazione_broll»: come sopra, e ogni indicazione visiva del
  //   copione diventa una clip a parte, muta — l'inserto si monta sopra il
  //   parlato invece di sostituirlo.
  const modo: ModoPodcast = opts.modo ?? "conversazione";
  const singolo = modo === "singolo";

  type Riga = {
    brand: string; project_id: number; idx: number; beat: string;
    speech: string | null; duration_s: number; shot: string; audio_mode: string;
    mood: string | null; direttive: string | null; avatar_id: number | null;
    start_image_url: string | null; ref_urls: string[] | null; voice_id: string | null;
    luogo_id: number | null; prompt: string | null; status: string;
  };
  const righe: Riga[] = [];
  const base = (i: number): Riga => ({
    brand: BRAND, project_id: opts.progettoId, idx: i, beat: "",
    speech: null, duration_s: 5, shot: "libere", audio_mode: "auto",
    mood: null, direttive: null, avatar_id: null,
    start_image_url: null, ref_urls: null, voice_id: null,
    luogo_id: opts.luogoId ?? null, prompt: null, status: "draft",
  });

  for (const b of opts.battute) {
    const conduce = b.ruolo === "conduce";
    // In modalità singola la camera è sempre quella dell'ospite: è l'unica
    // persona che esiste in campo.
    const usaOspite = singolo || !conduce;
    const frame = usaOspite ? opts.frameOspite : opts.frameConduce;
    const avatar = usaOspite ? opts.avatarOspite : opts.avatarConduce;
    const voce = conduce ? opts.voceConduce : opts.voceOspite;
    const fuoriCampo = singolo && conduce;

    righe.push({
      ...base(righe.length),
      beat: fuoriCampo ? "Domanda (fuori campo)" : conduce ? "Domanda" : "Risposta",
      speech: b.speech,
      duration_s: Math.min(15, Math.max(2, b.durata)),
      // Muta quando la voce non è di chi si vede: il parlato arriva dal
      // montaggio, la clip mostra l'ascolto.
      audio_mode: fuoriCampo ? "muta" : "auto",
      direttive: fuoriCampo
        ? [b.indicazione, "L'ospite ascolta la domanda: nessun labiale, piccoli cenni."].filter(Boolean).join(" · ")
        : b.indicazione,
      avatar_id: avatar,
      // Il fotogramma della sua camera: è ciò che tiene vestiti, luce e
      // posizione. La clip parte da qui (image-to-video), sempre.
      start_image_url: frame,
      ref_urls: frame ? [frame] : null,
      voice_id: voce ?? null,
    });

    // L'inserto come clip a parte: si monta SOPRA il parlato, quindi è muto
    // e non porta nessun volto — mettercelo significherebbe due persone che
    // parlano nello stesso momento.
    if (modo === "conversazione_broll" && b.indicazione) {
      righe.push({
        ...base(righe.length),
        beat: "B-roll",
        speech: null,
        duration_s: Math.min(6, Math.max(3, Math.round(b.durata / 2))),
        audio_mode: "muta",
        direttive: b.indicazione,
      });
    }
  }

  // Un batch, colonne uguali per tutte le righe: PostgREST costruisce un solo
  // INSERT con l'unione delle colonne, e una riga che non dichiara una chiave
  // riceve NULL invece del default della tabella.
  const { error } = await supabase.from("studio_scenes").insert(righe);
  if (error) return { ok: false, scene: 0, error: error.message };
  return { ok: true, scene: righe.length };
}
