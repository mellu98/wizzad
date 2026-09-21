import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";

// La schedatura: dare un NOME italiano a un pezzo di girato.
//
// È il passo senza il quale tutto il resto della libreria non serve, e la
// misura è stata fatta sulle righe vere del brand: una VSL italiana cercata
// contro 70 clip schedate solo dal loro prompt inglese riusa **zero** clip su
// tre; le stesse clip, con un titolo italiano in scheda, le riusa **tutte e
// tre**. Il prompt che ha generato una clip è in inglese, è lungo, ed è quasi
// identico fra venti varianti della stessa cosa: descrive come è stata fatta,
// non cosa si vede — e cercare «il bite sul comodino» dentro «Extremely slow
// macro move across the surface…» non trova niente.
//
// Costa millesimi perché è testo, e si paga UNA volta per clip: una scheda
// scritta resta. Per questo la regola è che non si riscrive mai un titolo
// messo a mano — la deduzione non ha l'autorità di correggere una persona.

export type EsitoScheda =
  | { ok: true; scritte: number; lette: number }
  | { ok: false; error: string };

type Riga = { id: number; prompt: string | null; titolo: string | null; tag: string[] | null };

const MAX_PER_GIRO = 40;

export async function schedaClip(opts: { ids?: number[]; max?: number } = {}): Promise<EsitoScheda> {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) {
    return { ok: false, error: "Claude non è collegato: i titoli si scrivono a mano nella card." };
  }
  const model = config.model || "claude-sonnet-5";

  // Solo le clip senza titolo: una scheda scritta non si tocca.
  let sel = supabase.from("studio_assets")
    .select("id, prompt, titolo, tag")
    .eq("brand", BRAND).eq("kind", "video").eq("archiviata", false)
    .is("titolo", null).not("prompt", "is", null);
  if (opts.ids?.length) sel = sel.in("id", opts.ids);
  const { data, error } = await sel.order("id", { ascending: false }).limit(Math.min(opts.max ?? MAX_PER_GIRO, MAX_PER_GIRO));
  if (error) return { ok: false, error: error.message };

  const righe = ((data as Riga[]) ?? []).filter((r) => (r.prompt ?? "").trim().length > 20);
  if (righe.length === 0) return { ok: true, scritte: 0, lette: 0 };

  // Il prompt si taglia: le prime righe dicono cosa si vede, il resto sono i
  // blocchi generici (stile, anti-deriva, movimento) uguali in tutte le clip
  // — mandarli è pagare token per la stessa frase quaranta volte.
  const elenco = righe.map((r) => `#${r.id}\n${(r.prompt ?? "").replace(/\s+/g, " ").slice(0, 320)}`).join("\n\n");

  const sistema = [
    "Sei l'archivista della libreria b-roll di un brand. Ti do il prompt tecnico con cui è stata generata una clip; tu scrivi come la chiamerebbe un montatore per ritrovarla.",
    "",
    "Per ogni clip restituisci:",
    "- `titolo`: UNA riga, massimo 9 parole, in italiano, che dice COSA SI VEDE — il soggetto, il luogo, l'inquadratura. Mai come è stata generata, mai il nome del motore, mai «clip di».",
    "- `tag`: da 3 a 5 parole singole in minuscolo, in italiano, che userebbe chi cerca: il soggetto, il luogo, il momento, il tipo di ripresa.",
    "",
    "Regole ferme:",
    "1. scrivi SOLO quello che è nel prompt. Non aggiungere emozioni, benefici o nomi di prodotto che non ci sono: un tag inventato è peggio di un tag mancante, perché la ricerca ci crede;",
    "2. se il prompt non dice cosa si vede, restituisci titolo vuoto per quella clip invece di indovinare;",
    "3. niente virgolette, niente punto finale nel titolo.",
    "",
    'Rispondi SOLO con JSON: {"schede":[{"id":123,"titolo":"…","tag":["…"]}]}',
  ].join("\n");

  const risposta = await chiamaClaude<{
    content?: { text?: string }[]; error?: { message?: string };
  }>({
    fonte: "studio-scheda-libreria",
    apiKey, brand: BRAND,
    // La risposta si legge in italiano: è il default della porta unica, e qui
    // conta davvero — un titolo inglese non risolverebbe il problema per cui
    // questa funzione esiste.
    body: {
      model, max_tokens: 4000, system: sistema,
      messages: [{ role: "user", content: `Schede per queste clip:\n\n${elenco}` }],
    },
  });
  if (risposta.error) return { ok: false, error: risposta.error.message ?? "Claude non ha risposto" };

  const testo = (risposta.content ?? []).map((c) => c?.text ?? "").join("");
  const m = testo.match(/\{[\s\S]*\}/);
  if (!m) return { ok: false, error: "Risposta non leggibile: nessun JSON." };
  let schede: { id?: number; titolo?: string; tag?: string[] }[];
  try {
    schede = (JSON.parse(m[0]) as { schede?: { id?: number; titolo?: string; tag?: string[] }[] }).schede ?? [];
  } catch (e) {
    return { ok: false, error: `JSON non valido: ${(e as Error).message}` };
  }

  const validi = new Set(righe.map((r) => r.id));
  let scritte = 0;
  for (const s of schede) {
    // Un id inventato dal modello si SCARTA, non si aggancia: un aggancio
    // sbagliato non fallisce — mette il titolo di una clip su un'altra, e da
    // lì in poi la ricerca restituisce sempre il pezzo sbagliato.
    if (!s.id || !validi.has(Number(s.id))) continue;
    const titolo = String(s.titolo ?? "").trim().replace(/^["']|["'.]$/g, "");
    if (!titolo) continue;
    const prima = righe.find((r) => r.id === Number(s.id))?.tag ?? [];
    const nuovi = [...new Set([
      ...prima,
      ...(s.tag ?? []).map((t) => String(t).trim().toLowerCase()).filter((t) => t.length > 1 && t.length < 24),
    ])];
    const up = await supabase.from("studio_assets")
      .update({ titolo: titolo.slice(0, 120), tag: nuovi })
      .eq("id", Number(s.id)).eq("brand", BRAND).is("titolo", null);
    if (!up.error) scritte++;
  }
  return { ok: true, scritte, lette: righe.length };
}
