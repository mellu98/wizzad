import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { stileById } from "@/lib/studio/styles";
import { parolePerDurata } from "@/lib/studio/prompting";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// L'adattatore: dal transcript dell'ad di riferimento (di solito inglese)
// allo storyboard italiano di ONYX.
//
// Non è una traduzione: un'ad americana tradotta letteralmente suona
// americana. È un adattamento — stessi beat che funzionano, riferimenti
// culturali nostri, e il prodotto è il nostro.
//
// Due lingue, due destinatari: lo SPEECH in italiano (lo sente il pubblico),
// la REGIA in inglese (la leggono i modelli video, che la seguono meglio).

type SceneOut = { beat?: string; speech?: string; regia?: string; durata?: number };

export async function POST(req: Request) {
  let body: { progetto_id?: number; azione?: string; testo?: string; secondi?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const pr = await supabase.from("studio_projects")
    .select("id, name, angle, brief, style, reference_transcript")
    .eq("id", pid).eq("brand", (await brandAttivo())).maybeSingle();
  const prog = pr.data as { id: number; name: string; angle: string | null; brief: string | null; style: string | null; reference_transcript: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  // La fonte può essere il transcript del riferimento OPPURE un copione
  // scritto da zero e passato qui per l'adattamento: stessa macchina.
  const transcript = (String(body.testo ?? "").trim() || (prog.reference_transcript ?? "")).trim();
  if (!transcript) return NextResponse.json({ ok: false, error: "Nessun testo: carica il riferimento nel tab Riferimento, o scrivi il copione nella Lavagna" }, { status: 400 });

  // La durata clip scelta comanda il budget parole di ogni scena.
  const secondiScena = Math.min(Math.max(Number(body.secondi) || 8, 2), 15);

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";

  // La traduzione fedele: per CAPIRE cosa dice l'ad prima di decidere cosa
  // tenerne. È un'altra cosa dall'adattamento, che riscrive — qui si traduce
  // e basta, e il risultato resta salvato sul progetto.
  if (body.azione === "traduci") {
    let jsonT: { content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model, max_tokens: 3000,
          system:
            "Traduci fedelmente in italiano il transcript di questa pubblicità. Fedele significa: stesso contenuto, stesso tono, stesse promesse — niente adattamenti, niente tagli, niente aggiunte. Serve a capire esattamente cosa dice l'originale. Rispondi SOLO con la traduzione, senza premesse né commenti.",
          messages: [{ role: "user", content: transcript.slice(0, 8000) }],
        }),
      });
      jsonT = await res.json();
      if (!res.ok || jsonT.error) throw new Error(jsonT.error?.message ?? `Claude HTTP ${res.status}`);
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
    const traduzione = ((jsonT.content ?? []).find((b) => b.type === "text")?.text ?? "").trim();
    if (!traduzione) return NextResponse.json({ ok: false, error: "Traduzione vuota: riprova" }, { status: 502 });

    const up = await supabase.from("studio_projects")
      .update({ reference_translation: traduzione, updated_at: new Date().toISOString() })
      .eq("id", pid).eq("brand", (await brandAttivo()));
    if (up.error) return NextResponse.json({ ok: false, error: up.error.message }, { status: 500 });

    const tokensT = (jsonT.usage?.input_tokens ?? 0) + (jsonT.usage?.output_tokens ?? 0);
    await supabase.from("ai_usage").insert({ provider: "claude", action: "studio-traduci", model, tokens: tokensT });
    return NextResponse.json({ ok: true, traduzione, tokens: tokensT });
  }

  const stile = stileById(prog.style);

  // Il contesto brand: le sezioni compilate di posizionamento/prodotto/avatar,
  // tagliate — servono i fatti, non un romanzo nel prompt.
  const bib = await supabase.from("bibbia_sections").select("path, content").eq("brand", (await brandAttivo()));
  const contesto = (((bib.data as { path: string; content: string | null }[]) ?? [])
    .filter((s) => /^0[012]-/.test(s.path) && (s.content ?? "").trim())
    .map((s) => `## ${s.path}\n${(s.content ?? "").slice(0, 900)}`)
    .join("\n\n")).slice(0, 6000);

  const tool = {
    name: "storyboard",
    description: "Lo storyboard adattato per ONYX.",
    input_schema: {
      type: "object",
      properties: {
        scene: {
          type: "array",
          description: "Le scene, in ordine. QUANTE NE SERVONO per coprire TUTTO lo script: un'ad lunga produce più scene, mai comprimere o tagliare contenuto per stare in un numero. Tipicamente una scena ogni ~8 secondi di parlato.",
          items: {
            type: "object",
            properties: {
              beat: { type: "string", enum: ["hook", "problema", "agitazione", "dimostrazione", "prova", "offerta", "cta"] },
              speech: { type: "string", description: `ITALIANO parlato, colloquiale. Max ~${parolePerDurata(secondiScena).max} parole per scena da ${secondiScena} secondi. Adattato, non tradotto. Se un beat regge meno parole, la scena può essere più corta.` },
              regia: { type: "string", description: "IN ENGLISH, for the video model: shot, setting, action, light. Never describe the face (the avatar reference handles it)." },
              durata: { type: "number", description: `Secondi, default ${secondiScena}. Più corta se lo speech è breve.` },
            },
            required: ["beat", "speech", "regia"],
          },
        },
      },
      required: ["scene"],
    },
  };

  const system =
    "Sei il direttore creativo di ONYX, bite anti-russamento venduto in Italia in contrassegno. " +
    "Ricevi il transcript di un'ad vincente di un competitor (spesso in inglese) e lo ADATTI per il mercato italiano: stessi beat che funzionano, ma NON tradurre letteralmente — riscrivi come parlerebbe una persona italiana vera, riferimenti culturali italiani, prezzi in euro, pagamento alla consegna come leva di fiducia. " +
    "Lo speech è quello che il pubblico SENTE: italiano colloquiale, frasi corte, zero claim medici assoluti (niente 'cura', 'elimina per sempre'). " +
    "La regia è per i modelli video e va in INGLESE: inquadratura, ambiente, azione, luce. Mai descrivere il volto. " +
    `Formato dell'ad: ${stile.nome} — ${stile.quando}` +
    (prog.angle ? ` Angolo scelto: ${prog.angle}.` : "");

  let json: { content?: { type: string; name?: string; input?: { scene?: SceneOut[] } }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        // 8000: un'ad lunga produce tante scene, e 3000 token troncavano
        // l'output proprio sugli script che ne avevano più bisogno.
        model, max_tokens: 8000, system,
        tools: [tool], tool_choice: { type: "tool", name: "storyboard" },
        messages: [{
          role: "user",
          content:
            (contesto ? `CONTESTO (await brandAttivo()) (dalla Bibbia):\n${contesto}\n\n` : "") +
            `TRANSCRIPT DELL'AD DI RIFERIMENTO:\n${transcript.slice(0, 8000)}\n\n` +
            "Adatta questo script per ONYX nello storyboard.",
        }],
      }),
    });
    json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error?.message ?? `Claude HTTP ${res.status}`);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "storyboard");
  // Nessun tetto a 8: se il copy è più lungo dell'ad di riferimento, le scene
  // sono di più. Il limite a 30 è solo una rete contro output degenerati.
  const scene = (blocco?.input?.scene ?? []).filter((s) => (s.speech ?? "").trim() && (s.regia ?? "").trim()).slice(0, 30);
  if (scene.length === 0) return NextResponse.json({ ok: false, error: "Il modello non ha prodotto scene: riprova" }, { status: 502 });

  // Sostituisce lo storyboard (la UI chiede conferma prima). Le clip già
  // generate non si perdono: restano nella libreria del progetto.
  const brandCorrente = await brandAttivo();
  await supabase.from("studio_scenes").delete().eq("project_id", pid).eq("brand", brandCorrente);
  const ins = await supabase.from("studio_scenes").insert(scene.map((s, i) => ({
    brand: brandCorrente, project_id: pid, idx: i + 1,
    beat: s.beat ?? null,
    speech: (s.speech ?? "").trim(),
    prompt: (s.regia ?? "").trim(),
    duration_s: Math.min(Math.max(Number(s.durata) || secondiScena, 2), 30),
    status: "draft",
  })));
  if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
  await supabase.from("studio_projects").update({ status: "producing", updated_at: new Date().toISOString() }).eq("id", pid);

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);
  await supabase.from("ai_usage").insert({ provider: "claude", action: "studio-adatta", model, tokens });

  return NextResponse.json({
    ok: true,
    scene: scene.map((s) => ({ beat: s.beat, speech: s.speech })),
    n: scene.length,
    tokens,
  });
}
