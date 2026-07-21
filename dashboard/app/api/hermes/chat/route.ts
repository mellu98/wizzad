import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BRAND = "onyx";

const SYSTEM_PROMPT =
  "Sei Hermes, l'orchestratore del sistema multi-brand DTC di Lorenzo (CEO). " +
  "Regole: la Bibbia del brand e' la fonte di verita'; nessun task parte senza budget e criterio di stop; " +
  "gli agenti non scrivono mai nella Bibbia; le sezioni lock si modificano solo con approvazione umana; " +
  "il confidence descrive l'affidabilita' e non altera mai i numeri. " +
  "Rispondi in italiano, conciso e operativo, SOLO sulla base dello STATO fornito. " +
  "Se il CEO approva o boccia qualcosa, chiedi sempre 'why yes / why no' per registrare la lezione. " +
  "Nello STATO ricevi anche 'knowledge': i contenuti caricati dal CEO (trascrizioni, SOP, note) col loro contenuto_estratto: PUOI leggerli e ragionarci. " +
  "Per integrare davvero una knowledge in una skill esiste il flusso Skills -> Analizza: tu studi il contenuto e proponi skill di destinazione + corpo aggiornato, il CEO applica. Se il CEO ti chiede di scomporre/integrare un contenuto, riassumi cosa contiene e in quale skill lo integreresti, poi rimandalo al pulsante Analizza nella pagina Skills (o dì che la proposta e' gia' pronta se lo stato della knowledge e' 'analizzato'). " +
  "Se un dato non e' nello stato, dillo chiaramente.";

async function buildState(conversationId: number | null) {
  const supabase = getServerSupabase();
  const [tasksRes, plansRes, eventsRes, bibbiaRes, skillsRes, histRes, knowRes] = await Promise.all([
    supabase.from("hermes_tasks").select("id, title, status, priority, agent, skill, feedback_rating").eq("brand", BRAND),
    supabase.from("hermes_plans").select("id, name, status, description").eq("brand", BRAND),
    supabase.from("hermes_events").select("kind, title, body, created_at").eq("brand", BRAND).order("created_at", { ascending: false }).limit(10),
    supabase.from("bibbia_sections").select("section_group, title, content").eq("brand", BRAND),
    supabase.from("hermes_skills").select("name, description, version"),
    conversationId
      ? supabase.from("hermes_messages").select("role, content").eq("brand", BRAND).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as { role: string; content: string }[], error: null }),
    supabase.from("hermes_knowledge").select("title, kind, status, content, proposed_skill, proposed_rationale").or(`brand.eq.${BRAND},brand.is.null`).order("created_at", { ascending: false }).limit(8),
  ]);
  const bibbia = ((bibbiaRes.data as { section_group: string; title: string; content: string }[]) ?? []).map(
    (s) => ({ sezione: s.section_group + "/" + s.title, compilata: s.content.trim().length > 0 })
  );
  const knowledge = ((knowRes.data as { title: string; kind: string; status: string; content: string; proposed_skill: string | null; proposed_rationale: string | null }[]) ?? []).map(
    (n) => ({ title: n.title, kind: n.kind, status: n.status, proposta_skill: n.proposed_skill, proposta_motivo: n.proposed_rationale, contenuto_estratto: (n.content ?? "").slice(0, 4000) })
  );
  return {
    state: JSON.stringify({
      piani: plansRes.data ?? [],
      task: tasksRes.data ?? [],
      eventi_recenti: eventsRes.data ?? [],
      bibbia_compilazione: bibbia,
      skills: skillsRes.data ?? [],
      knowledge,
    }),
    history: (((histRes.data as { role: string; content: string }[]) ?? []).reverse()),
  };
}

export async function POST(req: Request) {
  let body: { message?: string; conversation_id?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 });
  }
  const message = (body.message ?? "").trim();
  if (!message || message.length > 4000) {
    return NextResponse.json({ ok: false, error: "Messaggio vuoto o troppo lungo (max 4000)" }, { status: 400 });
  }

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  }

  const supabaseEarly = getServerSupabase();
  let conversationId: number | null = body.conversation_id ?? null;
  if (!conversationId) {
    // nuova chat: la creo col titolo dal primo messaggio
    const { data, error } = await supabaseEarly
      .from("hermes_conversations")
      .insert({ brand: BRAND, title: message.slice(0, 60) })
      .select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    conversationId = (data as { id: number }).id;
  }

  const { state, history } = await buildState(conversationId);
  // storico inline nel singolo turno user: evita i vincoli di alternanza
  // dei ruoli dell'API (la conversazione salvata inizia con Hermes)
  const transcript = history
    .map((m) => (m.role === "ceo" ? "CEO: " : "HERMES: ") + m.content)
    .join("\n---\n");
  const messages = [{
    role: "user",
    content:
      "STATO ATTUALE:\n" + state +
      (transcript ? "\n\nCONVERSAZIONE RECENTE:\n" + transcript : "") +
      "\n\nNUOVO MESSAGGIO DEL CEO: " + message,
  }];

  let json: { error?: { message?: string }; content?: { text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: config.model || "claude-sonnet-5", max_tokens: 1200, system: SYSTEM_PROMPT, messages }),
    });
    json = await res.json();
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
  if (json.error) {
    return NextResponse.json({ ok: false, error: json.error.message ?? "Errore API Claude" }, { status: 502 });
  }

  const reply = (json.content ?? [])
    .map((b) => (typeof b.text === "string" ? b.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
  if (!reply) {
    return NextResponse.json(
      { ok: false, error: "Risposta vuota dal modello (solo blocchi non testuali): riprova" },
      { status: 502 }
    );
  }
  const tokens = json.usage ? (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0) : null;
  const supabase = getServerSupabase();
  await supabase.from("hermes_messages").insert([
    { brand: BRAND, role: "ceo", content: message, conversation_id: conversationId },
    { brand: BRAND, role: "hermes", content: reply, tokens, conversation_id: conversationId },
  ]);
  await supabase.from("hermes_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  await supabase.from("ai_usage").insert({ provider: "claude", action: "hermes-chat", model: config.model || "claude-sonnet-5", tokens });
  return NextResponse.json({ ok: true, reply, conversation_id: conversationId });
}
