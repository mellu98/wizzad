import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { extractUrls, fetchReadable } from "@/lib/fetch-content";

export const dynamic = "force-dynamic";
export const maxDuration = 90;
const BRAND = "onyx";

// POST { id } — Hermes STUDIA in autonomia il contenuto della knowledge e
// decide: (a) in quale skill integrarlo (o se serve una skill nuova),
// (b) COME integrarlo, producendo il corpo aggiornato della skill.
// Non applica nulla: prepara una proposta che il CEO approva con un click.
const SYSTEM = `Sei l'agente di integrazione della conoscenza del sistema Hermes (ecommerce DTC italiano, ONYX).
Ricevi un CONTENUTO grezzo (trascrizione video formativo, SOP, nota, o link con contesto) e l'elenco delle SKILL esistenti (procedure operative condivise tra i brand).

Il tuo compito:
1. Studia il contenuto ed estrai SOLO le parti operative e riutilizzabili (procedure, criteri, esempi, regole). Scarta chiacchiere, intro, sponsor.
2. Decidi la skill di destinazione più pertinente TRA QUELLE ESISTENTI. Scegli una skill nuova solo se nessuna esistente è davvero adatta.
3. Integra il materiale nel corpo della skill scelta: mantieni il formato esistente (procedura numerata, "Formato output", "Regole"), NON cancellare ciò che c'è già — aggiungi o migliora sezioni specifiche. Marca le aggiunte con un commento <!-- da knowledge: TITOLO --> dove sensato. Sostituisci una parte esistente solo se il nuovo materiale la migliora chiaramente, e spiegalo.
4. Se decidi per una skill nuova, scrivi un corpo completo nel formato SOP standard (procedura numerata, formato output, regole) e una description con trigger chiaro.

Rispondi SOLO con un oggetto JSON valido, senza testo attorno, con questi campi:
{
  "target_skill": "<nome-skill-esistente-o-nuova>",
  "is_new_skill": <true|false>,
  "new_description": "<solo se is_new_skill: description con trigger>",
  "rationale": "<2-4 frasi: perché quella skill e cosa hai integrato/cambiato>",
  "integrated_body": "<il corpo COMPLETO e aggiornato della skill, in italiano, formato SOP>"
}`;

export async function POST(req: Request) {
  let body: { id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  const supabase = getServerSupabase();
  const [kRes, sRes] = await Promise.all([
    supabase.from("hermes_knowledge").select("id, title, kind, content, target_skill").eq("id", body.id).single(),
    supabase.from("hermes_skills").select("name, description, body"),
  ]);
  if (kRes.error) return NextResponse.json({ ok: false, error: kRes.error.message }, { status: 404 });
  const k = kRes.data as { title: string; kind: string; content: string; target_skill: string | null };
  const skills = (sRes.data as { name: string; description: string; body: string }[]) ?? [];

  // Se la knowledge è "magra" ma contiene un link, Hermes lo apre e ne
  // studia il contenuto (transcript YouTube o testo pagina), poi lo persiste.
  let content = k.content;
  const stripped = content.replace(/https?:\/\/\S+/g, "").trim();
  let fetchedNote = "";
  if (stripped.length < 500) {
    const urls = extractUrls(content);
    if (urls.length) {
      const got = await fetchReadable(urls[0]);
      if (got && got.text) {
        content = `${content}\n\n[Contenuto scaricato da ${got.url} (${got.source})]\n${got.text}`;
        fetchedNote = ` (contenuto scaricato da ${got.source})`;
        await supabase.from("hermes_knowledge").update({ content: content.slice(0, 200_000) }).eq("id", body.id);
      }
    }
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  }

  const skillsCtx = skills
    .map((s) => `### SKILL: ${s.name}\ndescription: ${s.description}\n--- corpo ---\n${s.body}`)
    .join("\n\n");
  const capped = content.slice(0, 40_000);
  const userMsg =
    `SKILL ESISTENTI:\n${skillsCtx}\n\n` +
    `CONTENUTO DA STUDIARE (tipo: ${k.kind}${k.target_skill ? `, hint CEO: ${k.target_skill}` : ""}):\n` +
    `Titolo: ${k.title}\n\n${capped}`;

  let json: { error?: { message?: string }; content?: { text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: config.model || "claude-sonnet-5",
        max_tokens: 4000,
        system: SYSTEM,
        messages: [{ role: "user", content: userMsg }],
      }),
    });
    json = await res.json();
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
  if (json.error) return NextResponse.json({ ok: false, error: json.error.message ?? "Errore API Claude" }, { status: 502 });

  const raw = (json.content ?? []).map((b) => (typeof b.text === "string" ? b.text : "")).join("").trim();
  // estrai il JSON anche se avvolto in ```json ... ```
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return NextResponse.json({ ok: false, error: "Analisi non interpretabile (nessun JSON)" }, { status: 502 });
  let parsed: { target_skill?: string; is_new_skill?: boolean; new_description?: string; rationale?: string; integrated_body?: string };
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return NextResponse.json({ ok: false, error: "Analisi non interpretabile (JSON invalido)" }, { status: 502 });
  }
  if (!parsed.target_skill || !parsed.integrated_body) {
    return NextResponse.json({ ok: false, error: "Analisi incompleta (skill o corpo mancanti)" }, { status: 502 });
  }
  const exists = skills.some((s) => s.name === parsed.target_skill);
  const isNew = parsed.is_new_skill === true || !exists;

  const { error: upErr } = await supabase
    .from("hermes_knowledge")
    .update({
      status: "analizzato",
      proposed_skill: parsed.target_skill,
      proposed_is_new: isNew,
      proposed_description: isNew ? parsed.new_description ?? null : null,
      proposed_body: parsed.integrated_body,
      proposed_rationale: parsed.rationale ?? null,
      analyzed_at: new Date().toISOString(),
    })
    .eq("id", body.id);
  if (upErr) return NextResponse.json({ ok: false, error: upErr.message }, { status: 500 });

  const tokens = json.usage ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0) : null;
  await supabase.from("ai_usage").insert({ provider: "claude", action: "hermes-knowledge-analyze", model: config.model || "claude-sonnet-5", tokens });
  await supabase.from("hermes_events").insert({
    brand: BRAND, kind: "improvement",
    title: `Knowledge analizzata: ${k.title}`,
    body: `Proposta: integrare in ${isNew ? "NUOVA skill " : "skill "}${parsed.target_skill}.${fetchedNote} ${parsed.rationale ?? ""}`,
    ref: { knowledge_id: body.id },
  });

  return NextResponse.json({ ok: true, target_skill: parsed.target_skill, is_new: isNew });
}
