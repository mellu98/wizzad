import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { montaContesto, PERCORSI } from "@/lib/studio/contesto-bibbia";
import { formato as formatoDi } from "@/lib/wizzad/formati";
import { leggiAngoli, leggiCopy, leggiRiscrittura, MODI, promptAngoli, promptRiscrivi, promptScrivi, type Contesto, type Modo } from "@/lib/wizzad/copy";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Le tre cose di testo della guida, passo 3: tre angoli, «riscrivilo tu» su una
// battuta, il copy intero dalla Bibbia. Sono centesimi (testo), ma ogni uscita
// passa dai controlli puri di lib/wizzad/copy.ts: una riscrittura che non regge
// si rifiuta con il motivo, non si consegna.
type Corpo = {
  azione?: string; i?: number; modo?: string; formato?: string; angolo?: string; fedelta?: string;
  battute?: { blocco?: string; testo?: string; secondi?: number }[];
};
type Risposta = { content?: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number }; error?: { message?: string } };

export async function POST(req: Request) {
  let b: Corpo;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }
  const BRAND = await brandAttivo();
  const { secrets, config } = await resolveCreds("claude");
  if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });

  // Cosa vendiamo: la Bibbia del brand, compatta. Vuota, lo si dichiara.
  const sb = getServerSupabase();
  const bib = await sb.from("bibbia_sections").select("path, content").eq("brand", BRAND).is("folder_id", null).in("path", PERCORSI);
  const prodotto = montaContesto((bib.data as { path: string; content: string | null }[]) ?? [], { budget: 3500, perSezione: 500, finoA: 2 }).testo.trim();

  const copy = (b.battute ?? []).slice(0, 30).map((x) => ({ blocco: String(x.blocco ?? ""), testo: String(x.testo ?? "").slice(0, 600), secondi: Number(x.secondi) || 2 }));
  const c: Contesto = { prodotto: prodotto || undefined, angolo: String(b.angolo ?? "").slice(0, 200) || undefined, fedelta: b.fedelta === "fedele" ? "fedele" : "adattata", copy };

  const chiedi = async (fonte: string, p: { system: string; user: string }, max: number) => {
    const j = await chiamaClaude<Risposta>({
      fonte, apiKey: secrets.api_key, brand: BRAND, uscita: { pubblico: "it" },
      body: { model: config.model || "claude-sonnet-5", max_tokens: max, system: p.system, messages: [{ role: "user", content: p.user }] },
    });
    if (j.error) return { errore: j.error.message ?? "Il modello non ha risposto." };
    return { testo: (j.content ?? []).filter((x) => x.type === "text").map((x) => x.text ?? "").join("\n") };
  };

  if (b.azione === "angoli") {
    const r = await chiedi("wizzad-angoli", promptAngoli(c), 400);
    if ("errore" in r) return NextResponse.json({ ok: false, error: r.errore }, { status: 502 });
    const l = leggiAngoli(r.testo ?? "");
    return l.ok ? NextResponse.json({ ok: true, angoli: l.angoli, dalla_bibbia: !!prodotto }) : NextResponse.json({ ok: false, error: l.errore }, { status: 422 });
  }

  if (b.azione === "riscrivi") {
    const i = Number(b.i);
    const modo = b.modo as Modo;
    if (!copy[i] || ![...MODI.map((m) => m.id), "senza-promessa"].includes(modo)) return NextResponse.json({ ok: false, error: "Battuta o modo non validi." }, { status: 400 });
    const r = await chiedi("wizzad-riscrivi", promptRiscrivi({ i, testo: copy[i].testo }, modo, c), 300);
    if ("errore" in r) return NextResponse.json({ ok: false, error: r.errore }, { status: 502 });
    const l = leggiRiscrittura(r.testo ?? "", copy[i].testo, modo);
    return l.ok ? NextResponse.json({ ok: true, testo: l.testo }) : NextResponse.json({ ok: false, error: l.errore }, { status: 422 });
  }

  if (b.azione === "scrivi") {
    const f = formatoDi(b.formato);
    const r = await chiedi("wizzad-scrivi", promptScrivi({ ...c, formato: f.nome, secondi: f.secondi }), 700);
    if ("errore" in r) return NextResponse.json({ ok: false, error: r.errore }, { status: 502 });
    const l = leggiCopy(r.testo ?? "", f.secondi);
    return l.ok ? NextResponse.json({ ok: true, battute: l.battute, dalla_bibbia: !!prodotto }) : NextResponse.json({ ok: false, error: l.errore }, { status: 422 });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta." }, { status: 400 });
}
