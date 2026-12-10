import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { EMOZIONI } from "@/lib/studio/emozioni";
import { effettoBattuta } from "@/lib/studio/stato-scena";
import { chiamaClaude } from "@/lib/claude";
import { contestoDi, costiDi, claude, riscriviRegia, MOTIVO_VECCHIA_SRV } from "@/lib/wizzad/scena-server";
import { pianoChat, riassuntoPiano, type Modifica } from "@/lib/wizzad/scene-avanzate";
import { euro } from "@/lib/wizzad/conto";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const EMO = EMOZIONI.map((e) => e.id);

// D7, «Parla a quest'ad». Due passi, e il secondo non c'è finché una persona
// non lo chiede: `proponi` legge la richiesta e risponde con il PIANO (quali
// scene cambiano, quanto costa rifarle) senza scrivere niente; `applica`
// scrive solo testo — battute, durate, emozioni, regie — a 0 €. Le clip che i
// cambi rendono vecchie si rifanno dopo, una per una, col loro preventivo:
// la chat non spende mai.
export async function POST(req: Request) {
  let b: { azione?: string; ad_id?: number; messaggio?: string; scena_id?: number; storia?: { ruolo: "tu" | "io"; testo: string }[]; modifiche?: Modifica[] };
  try { b = await req.json(); } catch { return no("JSON non valido"); }
  const id = Number(b.ad_id);
  if (!id) return no("ad_id mancante");
  const c = await contestoDi({ adId: id });
  if ("errore" in c) return no(c.errore, c.status);
  if (c.vecchia) return no(MOTIVO_VECCHIA_SRV, 409);
  const costi = await costiDi(c);

  if (b.azione === "proponi") {
    const messaggio = String(b.messaggio ?? "").trim().slice(0, 1500);
    if (!messaggio) return no("Scrivi cosa vuoi cambiare.");
    const k = await claude();
    if ("errore" in k) return no(k.errore);
    type Risp = { content?: { type: string; input?: { risposta?: string; modifiche?: Modifica[] } }[]; error?: { message?: string } };
    const elenco = c.scene.map((s, i) =>
      `${i + 1}. [id ${s.id}] ${s.duration_s}s · «${s.speech ?? "(muta)"}»${s.mood ? ` · emozione ${s.mood}` : ""}${s.video_url ? " · clip fatta" : ""}`).join("\n");
    let r: Risp;
    try {
      r = await chiamaClaude<Risp>({
        fonte: "wizzad-chat-scena", apiKey: k.apiKey, brand: c.brand, ref: id,
        body: {
          model: k.model, max_tokens: 1800,
          system:
            `Sei l'assistente di un'ad di wizzad.ai: «${c.progetto.name}». La persona ti dice cosa cambiare; tu proponi le modifiche scena per scena e NON le applichi: le vede prima in un preventivo. ` +
            "Cambia solo le scene che la richiesta nomina o implica, e solo i campi che servono. Una modifica per scena. Usa gli id esattamente come sono. " +
            "La battuta è della persona: la riscrivi solo se lo chiede, nel suo stile, dentro il numero di parole che i secondi reggono (circa 2,4 parole al secondo). " +
            `Emozioni ammesse: ${EMO.join(", ")}. L'idea di regia è una frase in italiano su cosa si deve vedere. ` +
            "Se la richiesta non riguarda nessuna scena, rispondi senza modifiche. Rispondi in italiano, corto.",
          tools: [{
            name: "proposta", description: "La risposta e le modifiche proposte.",
            input_schema: { type: "object", properties: {
              risposta: { type: "string", description: "Una o due frasi per la persona." },
              modifiche: { type: "array", items: { type: "object", properties: {
                scena_id: { type: "number" }, speech: { type: "string" }, durata: { type: "number" },
                idea_regia: { type: "string" }, emozione: { type: "string" },
              }, required: ["scena_id"] } },
            }, required: ["risposta", "modifiche"] },
          }],
          tool_choice: { type: "tool", name: "proposta" },
          messages: [
            ...((b.storia ?? []).slice(-6).map((m) => ({ role: m.ruolo === "tu" ? "user" : "assistant", content: String(m.testo).slice(0, 800) }))),
            { role: "user", content: `${b.scena_id ? `Scena che la persona sta guardando: id ${b.scena_id}.\n` : ""}SCENE DELL'AD:\n${elenco}\n\nRICHIESTA: ${messaggio}` },
          ],
        },
      });
    } catch (e) { return no(e instanceof Error ? e.message : "Claude non risponde.", 502); }
    if (r.error) return no(r.error.message ?? "Claude non ha risposto.", 502);
    const out = r.content?.find((x) => x.type === "tool_use")?.input;
    const piano = pianoChat(c.scene, out?.modifiche ?? [], costi, EMO, { ripresa: !!c.ripresa });
    const valide = (out?.modifiche ?? []).filter((m) => piano.effetti.some((e) => e.scena_id === m.scena_id));
    return NextResponse.json({ ok: true, risposta: out?.risposta ?? "", piano, riassunto: riassuntoPiano(piano, euro), modifiche: valide });
  }

  if (b.azione === "applica") {
    const piano = pianoChat(c.scene, b.modifiche ?? [], costi, EMO, { ripresa: !!c.ripresa });
    if (!piano.effetti.length) return no("Non c'è niente da applicare.");
    const sb = getServerSupabase();
    const esiti: { scena_id: number; n: number; ok: boolean; cosa: string[]; avviso?: string | null; errore?: string }[] = [];
    for (const e of piano.effetti) {
      const m = (b.modifiche ?? []).find((x) => x.scena_id === e.scena_id)!;
      const s = c.scene.find((x) => x.id === e.scena_id)!;
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      let avviso: string | null = null;
      if (e.cosa.includes("battuta")) {
        const ef = effettoBattuta({ speech: s.speech, status: s.status, video_url: s.video_url, audio_url: s.audio_url, audio_mode: s.audio_mode, parent_scene_id: null }, m.speech!.trim());
        patch.speech = m.speech!.trim(); Object.assign(patch, ef.patch); avviso = ef.avviso;
      }
      if (e.cosa.some((x) => x.startsWith("durata"))) patch.duration_s = Math.min(15, Math.max(3, Math.round(m.durata!)));
      if (e.cosa.some((x) => x.startsWith("emozione"))) patch.mood = m.emozione;
      if (e.cosa.includes("regia") && m.idea_regia) {
        const k = await claude();
        if (!("errore" in k)) {
          const i = c.scene.indexOf(s);
          const vicine = [c.scene[i - 1], c.scene[i + 1]].filter(Boolean).map((x) => (x!.prompt ?? "").slice(0, 220)).filter(Boolean);
          const rr = await riscriviRegia({ ...k, brand: c.brand, progetto: c.progetto, scena: { ...s, speech: (patch.speech as string) ?? s.speech, mood: (patch.mood as string) ?? s.mood }, istruzione: m.idea_regia, vicine });
          if (rr.ok) patch.prompt = rr.regia; else avviso = `${avviso ? avviso + " " : ""}La regia non si è riscritta: ${rr.error}`;
        } else avviso = `${avviso ? avviso + " " : ""}${k.errore}`;
      }
      const up = await sb.from("studio_scenes").update(patch).eq("id", s.id).eq("brand", c.brand).select("id");
      esiti.push(up.error || !up.data?.length
        ? { scena_id: s.id, n: e.n, ok: false, cosa: e.cosa, errore: up.error?.message ?? "Non si è salvato." }
        : { scena_id: s.id, n: e.n, ok: true, cosa: e.cosa, avviso });
    }
    return NextResponse.json({ ok: esiti.every((x) => x.ok), esiti, euroRifare: piano.euroRifare, nota: "Il testo è salvato a 0 €. Le clip rese vecchie si rifanno una per una, con il loro preventivo." });
  }

  return no("Azione sconosciuta.");
}
