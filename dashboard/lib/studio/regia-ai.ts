import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { brandAttivo } from "@/lib/brand";
import { stileEffettivo } from "@/lib/studio/stili-db";
import { flowById, sezioneDiScena } from "@/lib/studio/flows";
import { linguaProgetto } from "@/lib/lingua-attiva";
import { nomeLingua } from "@/lib/lingue";
import { regolaInserto } from "@/lib/studio/broll-regole";

// La regia di scene che hanno già la loro battuta.
//
// Serve a un caso preciso: le scene di una variante. La battuta l'hai scritta
// tu e non si tocca — il testo del CEO è il testo dell'ad, non un suggerimento
// da riscrivere. Quello che manca è la traduzione visiva di quella frase, e
// quella si può chiedere.
//
// Due scelte che fanno la differenza fra una regia utilizzabile e una generica:
//
// 1. **Il contesto è l'ad intera**, comprese le regie delle scene RIUSATE. Una
//    variante monta insieme clip vecchie e clip nuove: se la regia nuova non
//    nasce nello stesso mondo visivo, lo stacco si vede. Le regie esistenti
//    sono la descrizione più precisa di quel mondo che abbiamo.
//
// 2. **Per una battuta cambiata si passa la regia di prima.** Non per
//    ricopiarla — la frase è diversa, quindi il visivo deve essere diverso —
//    ma perché ambiente, luce e palette restano quelli, e ripartire da zero
//    significa ottenere un'altra ad in mezzo alla stessa ad.
//
// Costa millesimi: è testo. Le immagini e le clip NON si generano qui, e non è
// una mancanza — si revisiona la regia prima di pagare i frame.

export type EsitoRegia = {
  ok: boolean;
  scritte: number;
  tokens: number;
  error?: string;
};

export type Richiesta = {
  id: number;
  /**
   * La regia che stava sulla battuta di PRIMA, per una scena sostituita.
   *
   * Arriva da fuori e non dalla riga della scena, perché nella variante quella
   * riga nasce senza regia di proposito: una regia vecchia salvata su una
   * battuta nuova sembrerebbe già fatta, e nessuno la riguarderebbe. Qui serve
   * solo come contesto — ambiente, luce e palette restano quelli.
   */
  regiaPrima?: string | null;
  /**
   * L'indicazione visiva scritta NEL copione incollato ([ON SCREEN: …]).
   * Non è una regia: è la volontà di chi ha scritto l'ad, e la regia deve
   * realizzarla — non ignorarla e non ricopiarla com'è.
   */
  indicazione?: string | null;
};

export async function scriviRegie(progettoId: number, richieste: Richiesta[]): Promise<EsitoRegia> {
  if (richieste.length === 0) return { ok: true, scritte: 0, tokens: 0 };
  const sceneIds = richieste.map((r) => r.id);
  const primaDi = new Map(richieste.map((r) => [r.id, (r.regiaPrima ?? "").trim()]));
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return { ok: false, scritte: 0, tokens: 0, error: "Claude non è collegato: la regia va scritta a mano nello Storyboard." };
  }
  const model = config.model || "claude-sonnet-5";

  const [pRes, sRes] = await Promise.all([
    supabase.from("studio_projects").select("id, name, angle, brief, style, flow")
      .eq("id", progettoId).eq("brand", BRAND).maybeSingle(),
    supabase.from("studio_scenes").select("id, idx, beat, section, speech, prompt, duration_s, shot, mood, audio_mode")
      .eq("project_id", progettoId).eq("brand", BRAND).order("idx"),
  ]);
  const prog = pRes.data as { id: number; name: string; angle: string | null; brief: string | null; style: string | null; flow: string | null } | null;
  if (!prog) return { ok: false, scritte: 0, tokens: 0, error: "Progetto inesistente" };

  type S = { id: number; idx: number; beat: string | null; section: string | null; speech: string | null; prompt: string | null; duration_s: number; shot: string | null; mood: string | null; audio_mode: string | null };
  const scene = ((sRes.data as S[]) ?? []);
  const daScrivere = scene.filter((s) => sceneIds.includes(s.id));
  if (daScrivere.length === 0) return { ok: true, scritte: 0, tokens: 0 };

  const LING = await linguaProgetto(progettoId);
  const stile = await stileEffettivo(prog.style, BRAND);
  const accT = await supabase.from("accounts").select("tipo_attivita").eq("brand", BRAND).maybeSingle();
  const tipoAttivita = String((accT.data as { tipo_attivita: string | null } | null)?.tipo_attivita ?? "").toLowerCase();
  const flow = flowById(prog.flow);

  // L'ad intera con le regie che ci sono già: è il mondo visivo in cui la
  // regia nuova deve stare, e la fonte più precisa che abbiamo.
  const contesto = scene.map((s) => {
    const sez = sezioneDiScena(s.section, s.beat);
    const riga = `${s.idx}. [${sez?.label ?? s.beat ?? "scena"}] «${(s.speech ?? "").trim()}»`;
    const nuova = sceneIds.includes(s.id);
    const prima = primaDi.get(s.id) ?? "";
    return nuova
      ? `${riga}\n   → REGIA DA SCRIVERE (id ${s.id}, ${s.duration_s}s)${prima ? `\n   regia che stava sulla battuta di prima (l'ambiente resta, il visivo cambia con la frase): ${prima}` : ""}`
      : `${riga}${(s.prompt ?? "").trim() ? `\n   regia (già girata, non si tocca): ${s.prompt!.trim()}` : ""}`;
  }).join("\n");

  const indicazioneDi = new Map(richieste.map((r) => [r.id, (r.indicazione ?? "").trim()]));
  const briefing = daScrivere.map((s) => {
    const sez = sezioneDiScena(s.section, s.beat);
    const ind = indicazioneDi.get(s.id) ?? "";
    return [
      `— id ${s.id} · scena ${s.idx} · ${s.duration_s}s`,
      // Un b-roll è un inserto: la regia mostra la cosa, non il personaggio
      // che parla — la battuta arriva in voce fuori campo dal montaggio.
      s.audio_mode === "muta" ? "  B-ROLL: la regia descrive l'INSERTO (prodotto, schermata, dettaglio, metafora) — MAI il personaggio che parla in camera; nessuna bocca in movimento." : "",
      sez ? `  cosa deve ottenere: ${sez.obiettivo}` : "",
      sez ? `  cosa deve far capire: ${sez.concetto}` : "",
      sez ? `  clip consigliata: ${sez.clip}` : "",
      // Un inserto ha la sua regola di posizione: cosa mostrare lo dice la
      // sezione, non l'estro (broll-regole.ts).
      s.audio_mode === "muta" && regolaInserto(s.section, s.beat).cosa ? `  cosa mostrare nell'inserto, per la posizione nella vendita: ${regolaInserto(s.section, s.beat).cosa}` : "",
      ind ? `  indicazione visiva dal copione (la regia la realizza, non la ignora): ${ind}` : "",
      s.shot ? `  mani: ${s.shot === "prodotto" ? "tiene il prodotto e lo mostra" : "libere, nessun oggetto in mano"}` : "",
      s.mood ? `  umore: ${s.mood}` : "",
      `  battuta (non modificabile): «${(s.speech ?? "").trim()}»`,
    ].filter(Boolean).join("\n");
  }).join("\n\n");

  const tool = {
    name: "regie",
    description: "La regia delle scene richieste.",
    input_schema: {
      type: "object",
      properties: {
        scene: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "number", description: "L'id della scena, come nel briefing" },
              regia: {
                type: "string",
                description: "IN ENGLISH, for the video model: what is seen, camera, subject action, what the environment does. Never describe the face.",
              },
            },
            required: ["id", "regia"],
          },
        },
      },
      required: ["scene"],
    },
  };

  const system = [
    "Scrivi la REGIA di singole scene di un'ad che esiste già: le altre scene sono state girate e non si rifanno.",
    "La regia è per un modello video e va in INGLESE: cosa si vede, dove sta la camera, cosa fa il soggetto, come reagisce l'ambiente.",
    "La battuta NON si tocca: è già scritta e approvata. La regia è la traduzione VISIVA di quella frase — leggila e chiediti: se lo potessi vedere, cosa vedrei?",
    "Mai descrivere il volto: ci pensano le foto dell'avatar o il blocco di stile.",
    "Mai chiedere testo, sottotitoli o scritte dentro l'immagine: sono un livello del montaggio.",
    "Movimento: almeno due delle tre leve insieme — la camera si muove, il soggetto agisce (fa l'azione della battuta), l'ambiente reagisce. Un soggetto fermo in un'inquadratura ferma è tempo morto.",
    "La regia segue la battuta parola per parola: se la frase nomina un oggetto, un gesto, un momento, quello si vede. Non illustrare il tema: illustrare la frase.",
    tipoAttivita === "infobusiness" ? "È un infobusiness: non esiste un prodotto fisico da mostrare in mano. La prova è lo schermo, il numero, il risultato, la persona." : "",
    "Le scene nuove devono montare con quelle già girate: stesso ambiente, stessa luce, stessa palette. Un'inquadratura che nasce in un altro mondo visivo si vede nello stacco.",
    `Formato dell'ad: ${stile.nome} — ${stile.quando}`,
    stile.camera ? `Camera di questo stile: ${stile.camera}` : "",
    flow ? `Flow di vendita: ${flow.nome}.` : "",
    prog.angle ? `Angolo dell'ad: ${prog.angle}` : "",
    `La battuta è in ${nomeLingua(LING)}: non tradurla e non citarla nella regia.`,
  ].filter(Boolean).join(" ");

  let json: {
    content?: { type: string; name?: string; input?: { scene?: { id: number; regia: string }[] } }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  };
  try {
    json = await chiamaClaude<typeof json>({
      fonte: "studio-variante-regia", ref: progettoId, brand: BRAND, apiKey, uscita: "motore",
      body: {
        model, max_tokens: 3000, system,
        tools: [tool], tool_choice: { type: "tool", name: "regie" },
        messages: [{
          role: "user",
          content: `L'AD INTERA, per far montare le scene nuove con quelle già girate:\n${contesto}\n\nSCENE DI CUI SCRIVERE LA REGIA:\n${briefing}`,
        }],
      },
    });
    if (json.error) throw new Error(json.error.message ?? "Errore API Claude");
  } catch (e) {
    return { ok: false, scritte: 0, tokens: 0, error: e instanceof Error ? e.message : String(e) };
  }

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "regie");
  const out = blocco?.input?.scene ?? [];
  let scritte = 0;
  for (const r of out) {
    const s = daScrivere.find((x) => x.id === Number(r.id));
    const regia = (r.regia ?? "").trim();
    if (!s || !regia) continue;
    const { error } = await supabase.from("studio_scenes")
      .update({ prompt: regia, updated_at: new Date().toISOString() })
      .eq("id", s.id).eq("brand", BRAND);
    if (!error) scritte++;
  }

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);

  // Rilettura: si conta quante scene hanno DAVVERO una regia adesso.
  const back = await supabase.from("studio_scenes").select("id, prompt")
    .eq("project_id", progettoId).eq("brand", BRAND).in("id", sceneIds);
  const conRegia = ((back.data as { prompt: string | null }[]) ?? []).filter((s) => (s.prompt ?? "").trim()).length;

  return { ok: true, scritte: conRegia, tokens };
}
