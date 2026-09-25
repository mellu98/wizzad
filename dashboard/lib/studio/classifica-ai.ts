import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { trascrivi } from "@/lib/studio/elevenlabs";
import { TIPOLOGIE } from "@/lib/studio/libreria";
import { normalizzaClassifica, patchDaClassifica, senzaTracciaAudio, type SchedaAttuale } from "@/lib/studio/classifica-clip";

// Classificare una clip caricata: i fotogrammi li guarda un modello, se
// qualcuno parla lo dice la trascrizione del file. Le regole (cosa si scrive,
// cosa non si tocca) stanno in `classifica-clip.ts`, puro e provato.
//
// I fotogrammi arrivano dal browser, già estratti: il server non esegue
// ffmpeg, e scaricare il video intero per tirarne fuori tre immagini sarebbe
// pagare in tempo quello che il browser fa gratis mentre il file è già suo.

/** Un fotogramma accettato: JPEG in base64, non oltre ~450 KB. */
const FOTO = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const FOTO_MAX = 600_000;

export type EsitoClassifica =
  | { ok: true; scritti: string[]; trascritta: boolean; avviso: string | null }
  | { ok: false; error: string; status: number };

export async function classificaClip(id: number, fotogrammi: string[]): Promise<EsitoClassifica> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { data } = await supabase.from("studio_assets")
    .select("id, url, kind, titolo, tag, tipologia, soggetto, luogo, note, parlato, copione, meta")
    .eq("id", id).eq("brand", BRAND).maybeSingle();
  const riga = data as (SchedaAttuale & { id: number; url: string; kind: string }) | null;
  if (!riga) return { ok: false, error: "Clip inesistente", status: 404 };
  if (riga.kind !== "video") return { ok: false, error: "Si classificano le clip video", status: 400 };

  const immagini = (fotogrammi ?? []).slice(0, 4).flatMap((f) => {
    const m = typeof f === "string" && f.length <= FOTO_MAX ? FOTO.exec(f) : null;
    return m ? [{ type: "image" as const, source: { type: "base64" as const, media_type: `image/${m[1]}`, data: m[2] } }] : [];
  });
  if (immagini.length === 0) {
    return { ok: false, error: "Nessun fotogramma leggibile: il browser non è riuscito a estrarli dal video.", status: 400 };
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return { ok: false, error: "Claude non è collegato: la scheda si compila a mano.", status: 400 };

  // ── Se qualcuno parla: dal file, non dalle foto ────────────────────────
  // Scribe è l'abbonamento flat di ElevenLabs. Se non risponde la clip si
  // classifica lo stesso, e il parlato resta al tipo riconosciuto — con
  // l'avviso, perché è l'unico campo che decide se entra in una VSL.
  let voce: { trascritta: boolean; testo?: string | null; senzaAudio?: boolean } = { trascritta: false };
  let avviso: string | null = null;
  if (riga.parlato == null) {
    const tr = await trascrivi(riga.url).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e), testo: null }));
    if (tr.ok) voce = { trascritta: true, testo: tr.testo ?? "" };
    else if (senzaTracciaAudio(tr.error)) {
      voce = { trascritta: false, senzaAudio: true };
      avviso = "La clip non ha una traccia audio: segnata muta.";
    } else avviso = `Non trascritta (${String(tr.error ?? "Scribe non ha risposto").slice(0, 160)}): se qualcuno parla l'ho dedotto dal tipo di clip.`;
  }

  const acc = await supabase.from("accounts").select("name").eq("brand", BRAND).maybeSingle();
  const marca = (acc.data as { name: string | null } | null)?.name ?? null;

  const tool = {
    name: "scheda",
    description: "La scheda della clip, come la scriverebbe un montatore per ritrovarla.",
    input_schema: {
      type: "object",
      properties: {
        titolo: { type: "string", description: "Cosa si vede, massimo 9 parole, in italiano. Mai «clip di», mai il nome del file." },
        tag: { type: "array", items: { type: "string" }, description: "3-5 parole singole in minuscolo, in italiano: soggetto, luogo, momento, tipo di ripresa." },
        tipologia: { type: "string", enum: TIPOLOGIE.map((t) => t.id), description: TIPOLOGIE.map((t) => `${t.id} = ${t.label}`).join("; ") },
        soggetto: { type: "string", description: "Chi è in campo, in poche parole. «nessuno» se non c'è una persona." },
        luogo: { type: "string", description: "Dove è girata, in poche parole." },
        cosa: { type: "string", description: "Una riga su cosa succede nella clip." },
      },
      required: ["titolo", "tag", "tipologia"],
    },
  };

  const testo = [
    "Questi sono fotogrammi presi dall'inizio, dal centro e dalla fine della stessa clip video.",
    marca ? `È materiale del brand «${marca}»: se si vede il suo prodotto, chiamalo «il prodotto» o col nome che si legge sulla confezione.` : "",
    voce.senzaAudio ? "La clip non ha audio." : voce.trascritta ? (String(voce.testo ?? "").trim() ? `Nella clip qualcuno dice: «${String(voce.testo).slice(0, 600)}»` : "Nella clip nessuno parla (trascrizione vuota).") : "",
    "Scrivi SOLO quello che si vede: niente benefici, niente emozioni inventate, niente nomi che non si leggono. Un tag inventato è peggio di un tag mancante, perché la ricerca ci crede.",
  ].filter(Boolean).join("\n");

  let json: { error?: { message?: string }; content?: { type: string; name?: string; input?: unknown }[] };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-classifica-clip", ref: id, brand: BRAND, apiKey,
      body: {
        model: config.model || "claude-sonnet-5", max_tokens: 800,
        tools: [tool], tool_choice: { type: "tool", name: "scheda" },
        messages: [{ role: "user", content: [...immagini, { type: "text", text: testo }] }],
      },
    });
  } catch (e) {
    return { ok: false, error: `La classificazione non è partita: ${e instanceof Error ? e.message : String(e)}`, status: 502 };
  }
  if (json.error) return { ok: false, error: json.error.message ?? "Claude non ha risposto", status: 502 };
  const input = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "scheda")?.input;
  if (!input) return { ok: false, error: "La risposta è arrivata senza scheda: riprova.", status: 502 };

  const patch = patchDaClassifica(riga, normalizzaClassifica(input), voce);
  const up = await supabase.from("studio_assets").update(patch).eq("id", id).eq("brand", BRAND).select("id");
  if (up.error) return { ok: false, error: up.error.message, status: 500 };
  if (!up.data?.length) return { ok: false, error: "Clip non aggiornata: rileggila dalla libreria.", status: 409 };
  return { ok: true, scritti: Object.keys(patch).filter((k) => k !== "meta"), trascritta: voce.trascritta, avviso };
}
