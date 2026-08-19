import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo, conBrand } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { leggiConto } from "@/lib/account";
import { GUIDE } from "@/lib/sito/guide";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// L'assistenza dentro l'app, alla Gorgias: una chat che risponde DAVVERO —
// con la conoscenza del prodotto (le guide, i limiti dichiarati, il piano
// dell'account) — e che quando non sa una cosa lo dice e passa a un umano,
// invece di inventare. Le regole:
//
// - la conversazione è PERSISTITA per utente: si riprende da dove era;
// - il conto lo paga la PIATTAFORMA (la chiave Claude di onyx): l'assistenza
//   è un costo nostro, non del cliente — ed è l'unico prestito oltre ai
//   motori generativi, dichiarato qui;
// - l'escalation è un gesto reale: crea un evento che il superadmin vede,
//   con la conversazione dentro — non un «ti risponderemo presto» a vuoto;
// - la spesa è registrata come tutto il resto (fonte «assistenza»).

const CONOSCENZA_LIMITI = `
COSA JARVIS NON FA (dichiarato, non nascosto):
- il render finale del video non avviene sul server: esce un progetto di montaggio pronto (Remotion) o si chiude in CapCut;
- il P&L per singolo prodotto non esiste (il conto è per brand e per giorno);
- non c'è scraping automatico dei profili social altrui;
- il tetto AI a zero ferma ogni generazione: si alza da Motori e budget;
- i modelli video hanno un tetto di parole per durata (5s→13, 8s→22, 10s→35 parole): sforare accelera il parlato.

DOVE SI FANNO LE COSE:
- creare un'ad: Studio → bottone «Crea un'ad» (stile → nome → crea);
- avatar: Studio → Avatar → «Crea un avatar» (prima le foto, poi il nome);
- budget e motori: Studio → Motori e budget;
- chiavi (KIE, ElevenLabs, Claude): Integrazioni — collegare KIE attiva da solo il catalogo modelli;
- Bibbia del brand: si compila anche incollando l'URL della landing (Bibbia → dalla landing);
- costi: ogni generazione è prenotata prima sul tetto giornaliero; il dettaglio sta in Motori e budget → «La spesa, voce per voce».
`;

function conoscenzaGuide(): string {
  return GUIDE.map((g) =>
    `## ${g.titolo} (${g.durata}, piano ${g.piano})\n${g.sottotitolo}\nPrima: ${g.prima.join("; ")}\n` +
    g.passi.map((p, i) => `${i + 1}. ${p.titolo}: ${p.testo}`).join("\n") +
    `\nVerifica: ${g.verifica}\nIntoppi: ${g.intoppi.map((x) => `${x.sintomo} → ${x.causa}`).join("; ")}`
  ).join("\n\n");
}

export async function GET() {
  const io = await utenteCorrente();
  const BRAND = await brandAttivo();
  const utente = io?.email ?? "anonimo";
  const { data } = await getServerSupabase().from("assistenza_messaggi")
    .select("id, role, content, created_at")
    .eq("brand", BRAND).eq("utente", utente)
    .order("created_at", { ascending: false }).limit(60);
  return NextResponse.json({ ok: true, messaggi: ((data as unknown[]) ?? []).reverse() });
}

export async function POST(req: Request) {
  const io = await utenteCorrente();
  const BRAND = await brandAttivo();
  const utente = io?.email ?? "anonimo";
  const sb = getServerSupabase();

  let body: { testo?: string; azione?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── L'escalation: un evento vero, con la conversazione dentro ──────────
  if (body.azione === "umano") {
    const { data: ultimi } = await sb.from("assistenza_messaggi")
      .select("role, content").eq("brand", BRAND).eq("utente", utente)
      .order("created_at", { ascending: false }).limit(10);
    const filo = (((ultimi as { role: string; content: string }[]) ?? [])).reverse()
      .map((m) => `${m.role === "user" ? "CLIENTE" : "AI"}: ${m.content}`).join("\n").slice(0, 3500);
    const { error } = await sb.from("hermes_events").insert({
      brand: BRAND, kind: "support",
      title: `Assistenza umana richiesta da ${utente}`,
      body: filo || "(nessuna conversazione precedente)",
    });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const conferma = "Fatto: ho passato la conversazione a una persona. Ti rispondiamo all'email dell'account — di solito entro qualche ora lavorativa.";
    await sb.from("assistenza_messaggi").insert({ brand: BRAND, utente, role: "assistant", content: conferma });
    return NextResponse.json({ ok: true, risposta: conferma });
  }

  const testo = String(body.testo ?? "").trim().slice(0, 2000);
  if (!testo) return NextResponse.json({ ok: false, error: "messaggio vuoto" }, { status: 400 });

  // Il turno dell'utente si salva SUBITO: anche se l'AI fallisce, la domanda
  // non va persa — è la coda che un umano può riprendere.
  await sb.from("assistenza_messaggi").insert({ brand: BRAND, utente, role: "user", content: testo });

  // La chiave della PIATTAFORMA: l'assistenza la paghiamo noi.
  const { secrets, config } = await conBrand("onyx", () => resolveCreds("claude"));
  if (!secrets.api_key) {
    return NextResponse.json({ ok: false, error: "Assistenza AI non configurata: scrivici a ciao@jarvis-os.it" }, { status: 503 });
  }

  // Il contesto dell'account: piano e moduli, per risposte che valgono per LUI.
  let quadro = "";
  try {
    const conto = await leggiConto(BRAND);
    if (!conto.errore) quadro = `L'account si chiama «${conto.name}», piano ${conto.plan || "?"}, moduli attivi: ${(conto.moduli ?? []).join(", ") || "?"}.`;
  } catch { /* senza quadro si risponde comunque */ }

  // Le ultime battute per il filo del discorso (non tutta la storia: il
  // contesto utile è corto, il costo no).
  const { data: prima } = await sb.from("assistenza_messaggi")
    .select("role, content").eq("brand", BRAND).eq("utente", utente)
    .order("created_at", { ascending: false }).limit(12);
  const storia = (((prima as { role: string; content: string }[]) ?? [])).reverse()
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));

  const j = await chiamaClaude<{
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  }>({
    fonte: "assistenza", ref: utente, brand: BRAND, apiKey: secrets.api_key,
    body: {
      model: config.model || "claude-sonnet-5",
      max_tokens: 700,
      system:
        "Sei l'assistenza clienti di Jarvis, il sistema operativo per store DTC con lo Studio creativo (ads generate con l'IA). " +
        "Rispondi in italiano, in modo BREVE e concreto: il cliente vuole sbloccarsi, non leggere un manuale. " +
        "Rispondi SOLO con la conoscenza qui sotto e col buon senso sull'interfaccia descritta. Se non sai una cosa o riguarda soldi/rimborsi/dati di fatturazione, dillo onestamente e suggerisci il bottone «Chiedi a un umano». " +
        "Mai inventare funzioni che non esistono. Quando indichi dove cliccare, usa i nomi esatti delle pagine.\n\n" +
        `CONTESTO DELL'ACCOUNT: ${quadro}\n\n${CONOSCENZA_LIMITI}\n\nLE GUIDE PASSO-PASSO:\n${conoscenzaGuide()}`.slice(0, 24000),
      messages: storia.length ? storia : [{ role: "user", content: testo }],
    },
  });

  if (j.error) {
    return NextResponse.json({ ok: false, error: `AI non disponibile (${j.error.message}). Usa «Chiedi a un umano»: la domanda è già in coda.` }, { status: 502 });
  }
  const risposta = (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim()
    || "Non ho una risposta utile: premi «Chiedi a un umano» e la conversazione passa a una persona.";

  await sb.from("assistenza_messaggi").insert({ brand: BRAND, utente, role: "assistant", content: risposta });
  return NextResponse.json({ ok: true, risposta });
}
