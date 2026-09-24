import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { resolveCreds } from "@/lib/integrations";
import { chiamaClaude } from "@/lib/claude";
import { trascrivi, sintetizzaVoce, elevenConfig } from "@/lib/studio/elevenlabs";
import { linguaBrand } from "@/lib/lingua-attiva";
import { lingua, nomeLingua, istruzioneLingua, LINGUE } from "@/lib/lingue";
import { rilevaLingua } from "@/lib/lingua-uscita";
import { blocchi, capienza, tenuta, piano, sottotitoliDoppiati, linguaValida, type Blocco, type Voce } from "@/lib/studio/doppiaggio";
import type { Montaggio, Segmento, Overlay } from "@/lib/studio/montaggio";
import { cartellaPerNome, CARTELLA_TRADUZIONI } from "@/lib/studio/cartelle";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Tradurre una creative che esiste già: stessa recitazione, voce e
// sottotitoli nella lingua nuova, e l'editor per sistemarla.
//
// Non nasce un secondo montatore. Il video originale diventa un progetto
// dello Studio: una scena per ogni blocco di parlato (il taglio dentro al
// video è il segmento del montaggio), l'audio nativo spento, la voce nuova
// come traccia della scena, i sottotitoli nuovi come scritte con la fascia
// che copre quelli incisi. Il montaggio si apre nell'editor che c'è già, e
// il render è quello di sempre (MP4 sul server nei piani con l'autoediting,
// pacchetto Remotion negli altri).
//
// Tre passi, e il caro è l'ultimo: `analizza` trascrive e taglia a blocchi
// sul silenzio vero; `traduci` transcrea ogni blocco dentro il suo budget di
// parole e dichiara la TENUTA (ci sta / allunga / stringi / accelera /
// spezza) prima di incidere niente; `crea` incide le voci e costruisce il
// progetto. Il lip-sync non è compreso: sulle labbra in primo piano si vede,
// e si aggiunge scena per scena dallo Storyboard, a listino.

type BloccoIn = { da: number; a: number; testo: string; silenzioDopo: number; tradotto?: string };
type Body = {
  azione?: "analizza" | "traduci" | "crea";
  url?: string; lingua?: string; lingua_origine?: string; blocchi?: BloccoIn[];
  nome?: string; formato?: string; voce?: string; durata_video?: number;
  copri?: boolean; copri_y?: number; mercato?: string;
};

const fmt2 = (n: number) => Math.round(n * 100) / 100;

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: Body;
  try { body = (await req.json()) as Body; } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── 1. Cosa dice, e dove respira ────────────────────────────────────────
  if (body.azione === "analizza") {
    const url = String(body.url ?? "").trim();
    if (!url) return NextResponse.json({ ok: false, error: "Carica il video." }, { status: 400 });
    const tr = await trascrivi(url);
    if (!tr.ok) return NextResponse.json({ ok: false, error: `Trascrizione non riuscita: ${tr.error}` }, { status: 400 });
    const parole = (tr.parole ?? []).map((p) => ({ testo: p.testo, da: Number(p.da), a: Number(p.a) }));
    if (parole.length === 0) {
      return NextResponse.json({ ok: false, error: "Nel video non si sente parlare: niente da doppiare. Se è solo musica, servono i sottotitoli tradotti, non una voce." }, { status: 400 });
    }
    const b = blocchi(parole);
    const testo = parole.map((p) => p.testo).join(" ");
    const ril = rilevaLingua(testo);
    return NextResponse.json({
      ok: true, blocchi: b, parole: parole.length, testo,
      lingua_origine: ril.lingua, lingua_sicura: ril.quota,
      parlato: fmt2(b.reduce((t, x) => t + (x.a - x.da), 0)),
      fine_parlato: fmt2(parole[parole.length - 1].a),
    });
  }

  // ── 2. La transcreazione, con la tenuta dichiarata ──────────────────────
  if (body.azione === "traduci") {
    const target = String(body.lingua ?? "").trim();
    if (!linguaValida(target)) return NextResponse.json({ ok: false, error: "Scegli la lingua di arrivo." }, { status: 400 });
    const origine = String(body.lingua_origine ?? "").trim() || "en";
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim());
    if (bl.length === 0) return NextResponse.json({ ok: false, error: "Nessun blocco da tradurre." }, { status: 400 });
    const { secrets, config } = await resolveCreds("claude");
    if (!secrets.api_key) return NextResponse.json({ ok: false, error: "Claude non è collegato: Integrazioni → Claude AI" }, { status: 400 });
    const mercato = String(body.mercato ?? "").trim() || target;

    const righe = bl.map((x, i) => {
      const d = Math.max(0.2, x.a - x.da);
      return `${i + 1}. [${d.toFixed(1)}s · max ${capienza(d, target)} parole] ${x.testo.trim()}`;
    }).join("\n");
    const r = await chiamaClaude<{ content?: { type: string; text?: string }[]; error?: { message?: string } }>({
      fonte: "studio-doppia-traduci", brand: BRAND, apiKey: secrets.api_key, uscita: { pubblico: target },
      body: {
        model: config.model || "claude-sonnet-5", max_tokens: 4000,
        system: [
          `Sei il direttore del doppiaggio: porti il parlato di una creative da ${nomeLingua(origine)} a ${nomeLingua(target)}.`,
          "TRANSCREAZIONE, non traduzione letterale: l'argomento di ogni blocco resta identico, le parole diventano quelle che un madrelingua direbbe davvero. Niente calchi.",
          istruzioneLingua(target),
          `IL MERCATO RESTA ${nomeLingua(mercato).toUpperCase()}: valuta, prezzi, nomi propri non si toccano.`,
          "IL BUDGET DI PAROLE È UN VINCOLO TECNICO: ogni blocco dura quanto dura nel video e indica il suo massimo. Sforare produce una voce che non entra nella finestra.",
          "Il tono si conserva: è la performance già girata.",
          "Rispondi SOLO con un array JSON: [{\"n\": numero, \"testo\": \"blocco tradotto\"}], stessi numeri, nessun testo fuori dal JSON.",
        ].join("\n"),
        messages: [{ role: "user", content: righe }],
      },
    });
    if (r.error?.message) return NextResponse.json({ ok: false, error: `Claude: ${r.error.message}` }, { status: 502 });
    const testo = (r.content ?? []).map((c) => c.text ?? "").join("");
    let out: { n: number; testo: string }[] = [];
    try { const m = testo.match(/\[[\s\S]*\]/); out = JSON.parse(m ? m[0] : testo); } catch {
      return NextResponse.json({ ok: false, error: `La traduzione non è tornata come JSON: ${testo.slice(0, 160)}` }, { status: 502 });
    }
    const perN = new Map(out.map((x) => [Number(x.n), String(x.testo ?? "").trim()]));
    const voci: Voce[] = bl.map((x, i) => {
      const blocco: Blocco = { da: x.da, a: x.a, testo: x.testo, silenzioDopo: Number(x.silenzioDopo) || 0 };
      const tradotto = perN.get(i + 1) ?? "";
      return { blocco, tradotto, tenuta: tenuta(blocco, tradotto, target) };
    });
    const mancanti = voci.filter((v) => !v.tradotto).length;
    if (mancanti) return NextResponse.json({ ok: false, error: `La traduzione ha saltato ${mancanti} blocchi: niente doppiaggio a metà.` }, { status: 502 });
    const p = piano(voci, { linguaArrivo: target, lipSync: false });
    return NextResponse.json({ ok: true, voci, piano: p, sottotitoli: sottotitoliDoppiati(voci) });
  }

  // ── 3. Il progetto: voci incise, montaggio pronto, editor aperto ─────────
  if (body.azione === "crea") {
    const url = String(body.url ?? "").trim();
    const target = String(body.lingua ?? "").trim();
    const bl = (body.blocchi ?? []).filter((x) => x && (x.testo ?? "").trim() && (x.tradotto ?? "").trim());
    if (!url || !linguaValida(target) || bl.length === 0) return NextResponse.json({ ok: false, error: "Mancano video, lingua o blocchi tradotti." }, { status: 400 });
    if (!(await elevenConfig().catch(() => null))) return NextResponse.json({ ok: false, error: "La voce la fa ElevenLabs: collegalo in Integrazioni." }, { status: 400 });

    const durataVideo = Math.max(1, Math.ceil(Number(body.durata_video) || Math.max(...bl.map((x) => x.a)) + 1));
    const formato = ["9:16", "4:5", "1:1", "16:9"].includes(String(body.formato)) ? String(body.formato) : "9:16";
    const nome = (String(body.nome ?? "").trim() || "Creative") + ` — ${nomeLingua(target)}`;

    const folder = await cartellaPerNome(BRAND, CARTELLA_TRADUZIONI);
    const { data: prog, error: eP } = await supabase.from("studio_projects").insert({
      brand: BRAND, name: nome.slice(0, 160), aspect_ratio: formato, lingua: target, tipo: "traduzione", folder_id: folder,
      mercato: String(body.mercato ?? "").trim() || null, status: "draft", audio_modo: "clone",
      brief: `Doppiaggio da ${nomeLingua(String(body.lingua_origine ?? "") || "en")}: il video originale, voce e sottotitoli in ${nomeLingua(target)}.`,
    }).select("id").single();
    if (eP) return NextResponse.json({ ok: false, error: eP.message }, { status: 500 });
    const pid = (prog as { id: number }).id;

    // La linea del tempo intera: i buchi fra un blocco e l'altro restano
    // video (muto), o il doppiato salterebbe le pause e le scene senza voce.
    type Pezzo = { da: number; a: number; blocco: BloccoIn | null };
    const pezzi: Pezzo[] = [];
    let cursore = 0;
    const ordinati = [...bl].sort((x, y) => x.da - y.da);
    for (const x of ordinati) {
      // Se il rimedio era «allunga», la finestra si estende nel silenzio che segue.
      const t = tenuta({ da: x.da, a: x.a, testo: x.testo, silenzioDopo: Number(x.silenzioDopo) || 0 }, x.tradotto ?? "", target);
      const fine = Math.min(durataVideo, x.a + (t.rimedio === "allunga" ? Math.min(t.secondiMancanti, Number(x.silenzioDopo) || 0) : 0));
      if (x.da > cursore + 0.25) pezzi.push({ da: cursore, a: x.da, blocco: null });
      pezzi.push({ da: Math.max(cursore, x.da), a: Math.max(x.da + 0.3, fine), blocco: x });
      cursore = Math.max(cursore, fine);
    }
    if (durataVideo > cursore + 0.25) pezzi.push({ da: cursore, a: durataVideo, blocco: null });

    const righe = pezzi.map((p, i) => ({
      brand: BRAND, project_id: pid, idx: i + 1, beat: p.blocco ? "parlato" : "pausa",
      speech: p.blocco ? String(p.blocco.tradotto).trim() : null,
      duration_s: durataVideo, video_url: url, status: "done",
      audio_mode: p.blocco ? "voce" : "muta", shot: "libere", variants: [], ref_urls: [],
      section: null, prompt: null,
    }));
    const { data: sc, error: eS } = await supabase.from("studio_scenes").insert(righe).select("id, idx");
    if (eS) return NextResponse.json({ ok: false, error: eS.message }, { status: 500 });
    const idPerIdx = new Map(((sc as { id: number; idx: number }[]) ?? []).map((s) => [s.idx, s.id]));

    // Le voci: una per blocco, con la voce scelta. ElevenLabs è flat: non
    // passa dal tetto AI. Se una fallisce si dice quale, e il progetto resta.
    const voce = String(body.voce ?? "").trim() || null;
    const falliti: string[] = [];
    for (let i = 0; i < pezzi.length; i += 1) {
      const p = pezzi[i];
      if (!p.blocco) continue;
      const sid = idPerIdx.get(i + 1);
      if (!sid) continue;
      const sv = await sintetizzaVoce({ testo: String(p.blocco.tradotto), voiceId: voce, sceneId: sid, lingua: target });
      if (!sv.ok) falliti.push(`blocco ${i + 1}: ${sv.error}`);
    }

    // Il montaggio: ogni pezzo è un taglio dentro il video originale, con
    // l'audio nativo spento. Con la copertura, il testo nuovo è una scritta
    // con la fascia opaca — copre quello inciso e mostra il nostro; senza,
    // valgono i sottotitoli automatici del render.
    const copri = body.copri === true;
    const segmenti: Segmento[] = pezzi.map((p, i) => ({
      tipo: "scena", scena_id: idPerIdx.get(i + 1)!, da: fmt2(p.da), a: fmt2(p.a), muta: true,
    }));
    const overlay: Overlay[] = copri
      ? pezzi.filter((p) => p.blocco).map((p) => ({
          testo: String(p.blocco!.tradotto).trim().slice(0, 200), da: fmt2(p.da), a: fmt2(p.a), pos: "basso" as const,
          x: 50, y: Math.min(98, Math.max(2, Number(body.copri_y) || 84)), size: 1,
          sfondo: "banda" as const, sfondoColore: "#000000", sfondoOpacita: 1, padY: 8, colore: "#ffffff",
        }))
      : [];
    const montaggio: Montaggio = { versione: 1, segmenti, overlay, sottotitoli: !copri, sottotitoli_stile: null, musica: null };
    // Le voci sono già incise: se il montaggio non si scrive, l'editor si
    // aprirebbe vuoto su un progetto che la risposta dichiara pronto.
    const mont = await supabase.from("studio_projects").update({ montaggio, updated_at: new Date().toISOString() }).eq("id", pid).eq("brand", BRAND);
    if (mont.error) {
      return NextResponse.json({
        ok: false, id: pid,
        error: `Voci incise e scene create, ma il montaggio non si è salvato: ${mont.error.message}. Il progetto c'è: rifai «crea» o monta dall'editor.`,
      }, { status: 500 });
    }

    return NextResponse.json({
      ok: true, id: pid, scene: pezzi.length, voci: pezzi.filter((p) => p.blocco).length, falliti,
      editor: `/studio/${pid}/editor`,
      nota: falliti.length ? `${falliti.length} voci non incise: si rifanno dallo Storyboard.` : null,
    });
  }

  return NextResponse.json({ ok: false, error: "Azione sconosciuta" }, { status: 400 });
}

export async function GET() {
  const BRAND = await brandAttivo();
  return NextResponse.json({ ok: true, lingue: LINGUE.map((l) => ({ id: l.id, nome: l.nome, bandiera: l.bandiera })), lingua_brand: await linguaBrand(BRAND), elevenlabs: !!(await elevenConfig().catch(() => null)), nativo: lingua("it").id });
}
