import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo, conBrand } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { leggiConto } from "@/lib/account";
import { GUIDE } from "@/lib/sito/guide";
import { elencoPerPrompt, destinazione } from "@/lib/assistenza/destinazioni";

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

  let body: { testo?: string; azione?: string; immagini?: string[] };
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
  await sb.from("assistenza_messaggi").insert({ brand: BRAND, utente, role: "user", content: testo, meta: (body.immagini ?? []).length ? { immagini: body.immagini } : null });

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

  // Le immagini allegate: uno screenshot vale dieci righe di descrizione, e
  // «non parte la generazione» con la schermata sotto gli occhi è una
  // diagnosi invece di un indovinello. Solo URL del NOSTRO storage: un
  // indirizzo qualunque preso dal browser farebbe scaricare al server ciò
  // che dice il client.
  const immagini = (body.immagini ?? [])
    .filter((u) => typeof u === "string" && /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(u))
    .slice(0, 4);

  // Lo strumento: la risposta è testo PIÙ le azioni che si possono premere.
  // I bottoni non sono decorazione — sono la differenza fra «vai su Studio →
  // Avatar» e arrivarci. Le destinazioni sono un elenco chiuso: il modello
  // sceglie una chiave, l'indirizzo lo mette il codice.
  const tool = {
    name: "rispondi",
    description: "La risposta all'utente, più i bottoni che gli fanno fare la cosa.",
    input_schema: {
      type: "object",
      properties: {
        risposta: { type: "string", description: "La risposta, breve e concreta. Markdown semplice: **grassetto**, elenchi con - o 1., `nomi esatti`. Niente titoli lunghi, niente muri di testo." },
        azioni: {
          type: "array",
          description: "Da 0 a 4 bottoni. Metti SEMPRE il bottone «vai» quando indichi dove cliccare, e i bottoni «chiedi» quando proponi una scelta fra più strade (invece di chiedere «quale dei due?» a parole).",
          items: {
            type: "object",
            properties: {
              tipo: { type: "string", enum: ["vai", "chiedi"], description: "«vai» apre una pagina di wizzadd.ai; «chiedi» manda in chat la domanda al posto dell'utente." },
              chiave: { type: "string", description: "Solo per «vai»: la chiave della destinazione dall'elenco. Se non c'è la chiave giusta, non mettere il bottone." },
              label: { type: "string", description: "Il testo del bottone, corto e all'imperativo: «Crea l'avatar», «Apri i motori»." },
              testo: { type: "string", description: "Solo per «chiedi»: la domanda da mandare in chat come se l'avesse scritta l'utente." },
            },
            required: ["tipo", "label"],
          },
        },
        chiedi_foto: { type: "string", description: "Se per aiutare davvero serve vedere una schermata, scrivi QUI cosa deve fotografare (es. «la schermata dell'errore in Motori e budget»). Altrimenti ometti il campo." },
      },
      required: ["risposta"],
    },
  };

  const messaggi = storia.length ? [...storia] : [{ role: "user", content: testo }];
  if (immagini.length) {
    // L'ultimo turno dell'utente porta gli allegati.
    const ultimo = messaggi[messaggi.length - 1];
    const testoUltimo = typeof ultimo?.content === "string" ? ultimo.content : testo;
    messaggi[messaggi.length - 1] = {
      role: "user",
      content: [
        ...immagini.map((url) => ({ type: "image", source: { type: "url", url } })),
        { type: "text", text: testoUltimo || "Guarda questa schermata." },
      ],
    } as unknown as { role: string; content: string };
  }

  const j = await chiamaClaude<{
    content?: { type: string; name?: string; text?: string; input?: Record<string, unknown> }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  }>({
    fonte: "assistenza", ref: utente, brand: BRAND, apiKey: secrets.api_key,
    body: {
      model: config.model || "claude-sonnet-5",
      max_tokens: 1200,
      tools: [tool], tool_choice: { type: "tool", name: "rispondi" },
      system:
        "Sei l'assistenza clienti di wizzadd.ai, il sistema operativo per store DTC con lo Studio creativo (ads generate con l'IA). " +
        "Rispondi in italiano, in modo BREVE e concreto: il cliente vuole sbloccarsi, non leggere un manuale. Massimo 8 righe di testo. " +
        "Rispondi SOLO con la conoscenza qui sotto e col buon senso sull'interfaccia descritta. Se non sai una cosa o riguarda soldi/rimborsi/dati di fatturazione, dillo onestamente e suggerisci il bottone «Chiedi a un umano». " +
        "Mai inventare funzioni che non esistono. Quando indichi dove cliccare, usa i nomi esatti delle pagine E metti il bottone «vai» corrispondente. " +
        "Non chiedere mai «quale dei due preferisci?» a parole: metti due bottoni «chiedi», uno per strada. " +
        "Se una schermata ti servirebbe per capire, compila `chiedi_foto` invece di descrivere a vuoto cosa dovrebbe controllare.\n\n" +
        `DESTINAZIONI (usa la chiave a sinistra):\n${elencoPerPrompt()}\n\n` +
        `CONTESTO DELL'ACCOUNT: ${quadro}\n\n${CONOSCENZA_LIMITI}\n\nLE GUIDE PASSO-PASSO:\n${conoscenzaGuide()}`.slice(0, 24000),
      messages: messaggi,
    },
  });

  if (j.error) {
    return NextResponse.json({ ok: false, error: `AI non disponibile (${j.error.message}). Usa «Chiedi a un umano»: la domanda è già in coda.` }, { status: 502 });
  }
  const uso = (j.content ?? []).find((b) => b.type === "tool_use" && b.name === "rispondi");
  const dati = (uso?.input ?? {}) as { risposta?: string; azioni?: unknown[]; chiedi_foto?: string };
  const risposta = String(dati.risposta ?? "").trim()
    || (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n").trim()
    || "Non ho una risposta utile: premi «Chiedi a un umano» e la conversazione passa a una persona.";

  // Le azioni si validano qui: una chiave sconosciuta non diventa un bottone
  // rotto, e un modulo che il piano non comprende non diventa un invito a
  // una pagina che il cliente non può aprire.
  const moduli = (await leggiConto(BRAND).catch(() => null))?.moduli ?? [];
  const azioni = (Array.isArray(dati.azioni) ? dati.azioni : [])
    .map((a) => a as { tipo?: string; chiave?: string; label?: string; testo?: string })
    .map((a) => {
      const label = String(a.label ?? "").trim().slice(0, 40);
      if (!label) return null;
      if (a.tipo === "chiedi") {
        const testoAz = String(a.testo ?? "").trim().slice(0, 200);
        return testoAz ? { tipo: "chiedi" as const, label, testo: testoAz } : null;
      }
      const d = destinazione(a.chiave);
      if (!d) return null;
      if (d.modulo && moduli.length > 0 && !moduli.includes(d.modulo)) return null;
      return { tipo: "vai" as const, label, href: d.href };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null)
    .slice(0, 4);

  const chiediFoto = String(dati.chiedi_foto ?? "").trim().slice(0, 160) || null;

  await sb.from("assistenza_messaggi").insert({
    brand: BRAND, utente, role: "assistant", content: risposta,
    meta: { azioni, chiedi_foto: chiediFoto },
  });
  return NextResponse.json({ ok: true, risposta, azioni, chiedi_foto: chiediFoto });
}
