import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { crescita, costanza, outlier, dossierMarkdown, dossierCsv, type Post, type Snapshot } from "@/lib/clipping/account";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Gli account seguiti: la parte del clipping che serve a capire cosa copiare.
//
// Sulla rilevazione va detta una cosa chiara: **non c'è nessuno scraping
// automatico**. Instagram e TikTok non hanno un'API pubblica per i numeri di
// un profilo altrui, e i servizi che lo fanno lo fanno violando i termini —
// prometterlo qui e riempire i grafici di numeri inventati sarebbe peggio di
// non averlo. Le fotografie si prendono a mano o si importano da CSV, e ogni
// riga dichiara da dove viene (`fonte`).
//
// Quello che il sistema fa davvero, e che il profilo non dice, è il resto:
// crescita fra due fotografie, costanza di pubblicazione, e soprattutto gli
// OUTLIER — i post che hanno fatto molte volte la mediana di quell'account.

const PIATTAFORME = new Set(["instagram", "youtube", "tiktok"]);

export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id") ?? 0) || null;
  const formato = url.searchParams.get("dossier");

  if (!id) {
    const { data, error } = await supabase.from("clip_accounts")
      .select("id, piattaforma, handle, nome, ogni_ore, attivo")
      .eq("brand", BRAND).order("id");
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, account: data ?? [] });
  }

  const [aRes, sRes, pRes] = await Promise.all([
    supabase.from("clip_accounts").select("*").eq("id", id).eq("brand", BRAND).maybeSingle(),
    supabase.from("clip_snapshots").select("rilevato_il, follower, post_totali, like_totali, commenti_totali, fonte")
      .eq("account_id", id).eq("brand", BRAND).order("rilevato_il"),
    supabase.from("clip_posts").select("post_ref, url, titolo, pubblicato_il, views, likes, commenti, fonte")
      .eq("account_id", id).eq("brand", BRAND).order("pubblicato_il", { ascending: false }).limit(300),
  ]);
  const account = aRes.data as { id: number; piattaforma: string; handle: string; nome: string | null } | null;
  if (!account) return NextResponse.json({ ok: false, error: "Account inesistente" }, { status: 404 });
  const snapshots = (sRes.data as Snapshot[]) ?? [];
  const posts = (pRes.data as Post[]) ?? [];

  // Il dossier: markdown per un modello, CSV per un foglio di calcolo.
  if (formato === "md" || formato === "csv") {
    const testo = formato === "md" ? dossierMarkdown(account, snapshots, posts) : dossierCsv(posts);
    return new NextResponse(testo, {
      headers: {
        "content-type": formato === "md" ? "text/markdown; charset=utf-8" : "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${account.handle.replace(/[^a-z0-9_.-]/gi, "")}.${formato}"`,
      },
    });
  }

  return NextResponse.json({
    ok: true, account, snapshots, posts,
    crescita: crescita(snapshots),
    costanza: costanza(posts),
    outlier: outlier(posts),
  });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: {
    azione?: "crea" | "salva" | "elimina" | "rileva" | "post" | "importa_post";
    id?: number; piattaforma?: string; handle?: string; nome?: string; ogni_ore?: number; attivo?: boolean;
    follower?: number; post_totali?: number; like_totali?: number; commenti_totali?: number;
    post?: { ref?: string; url?: string; titolo?: string; data?: string; views?: number; likes?: number; commenti?: number };
    csv?: string;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  if (body.azione === "crea") {
    const piattaforma = String(body.piattaforma ?? "").toLowerCase();
    const handle = String(body.handle ?? "").trim().replace(/^@/, "");
    if (!PIATTAFORME.has(piattaforma)) return NextResponse.json({ ok: false, error: "Piattaforma non valida" }, { status: 400 });
    if (!handle) return NextResponse.json({ ok: false, error: "Manca l'handle del profilo" }, { status: 400 });
    const { data, error } = await supabase.from("clip_accounts").upsert({
      brand: BRAND, piattaforma, handle: handle.slice(0, 80),
      nome: body.nome?.trim() || null,
      ogni_ore: [6, 12, 24].includes(Number(body.ogni_ore)) ? Number(body.ogni_ore) : 24,
      updated_at: new Date().toISOString(),
    }, { onConflict: "brand,piattaforma,handle" }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  // Il confine, PRIMA di ogni scrittura figlia. Snapshot e post si attaccano
  // a un account_id: senza questa verifica una richiesta costruita a mano
  // scriverebbe righe col nostro brand dentro l'account di un altro tenant —
  // un buco che l'audit ha trovato e che nessun `.eq("brand")` sulla riga
  // figlia avrebbe chiuso, perché il brand della riga è il nostro per
  // costruzione. È l'account il dato da verificare.
  const mio = await supabase.from("clip_accounts").select("id").eq("id", body.id).eq("brand", BRAND).maybeSingle();
  if (!mio.data) return NextResponse.json({ ok: false, error: "Account inesistente" }, { status: 404 });

  if (body.azione === "salva") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.nome !== undefined) patch.nome = body.nome?.trim() || null;
    if (body.ogni_ore !== undefined && [6, 12, 24].includes(Number(body.ogni_ore))) patch.ogni_ore = Number(body.ogni_ore);
    if (body.attivo !== undefined) patch.attivo = !!body.attivo;
    const { error } = await supabase.from("clip_accounts").update(patch).eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    const { error } = await supabase.from("clip_accounts").delete().eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Una fotografia in più ────────────────────────────────────────────────
  // Non si aggiorna una riga: se ne aggiunge una. La crescita esiste solo
  // perché le vecchie restano.
  if (body.azione === "rileva") {
    const numero = (v: unknown) => (v === undefined || v === null || String(v).trim() === "" ? null : Math.max(0, Math.round(Number(v))));
    const riga = {
      brand: BRAND, account_id: body.id,
      follower: numero(body.follower), post_totali: numero(body.post_totali),
      like_totali: numero(body.like_totali), commenti_totali: numero(body.commenti_totali),
      fonte: "manuale",
    };
    if (riga.follower === null && riga.post_totali === null) {
      return NextResponse.json({ ok: false, error: "Scrivi almeno follower o numero di post: una fotografia vuota non misura niente" }, { status: 400 });
    }
    const { error } = await supabase.from("clip_snapshots").insert(riga);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── Un post noto ─────────────────────────────────────────────────────────
  if (body.azione === "post") {
    const p = body.post ?? {};
    const ref = String(p.ref ?? p.url ?? "").trim();
    if (!ref) return NextResponse.json({ ok: false, error: "Serve l'URL (o un riferimento) del post" }, { status: 400 });
    const { error } = await supabase.from("clip_posts").upsert({
      brand: BRAND, account_id: body.id, post_ref: ref.slice(0, 300),
      url: p.url?.trim() || (/^https?:\/\//.test(ref) ? ref : null),
      titolo: p.titolo?.trim() || null,
      pubblicato_il: p.data ? new Date(p.data).toISOString() : null,
      views: p.views != null ? Math.max(0, Math.round(Number(p.views))) : null,
      likes: p.likes != null ? Math.max(0, Math.round(Number(p.likes))) : null,
      commenti: p.commenti != null ? Math.max(0, Math.round(Number(p.commenti))) : null,
      fonte: "manuale", updated_at: new Date().toISOString(),
    }, { onConflict: "account_id,post_ref" });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // ── L'import CSV: il fallback dichiarato di ogni fonte esterna ───────────
  // Colonne attese: data, views, like, commenti, titolo, url — le stesse che
  // esporta il dossier, così un giro esporta/reimporta non perde niente.
  if (body.azione === "importa_post") {
    const testo = String(body.csv ?? "").trim();
    if (!testo) return NextResponse.json({ ok: false, error: "CSV vuoto" }, { status: 400 });
    const righe = testo.split(/\r?\n/).filter((r) => r.trim());
    const intestazione = righe[0].toLowerCase();
    const haIntestazione = /data|date|views|url/.test(intestazione);
    const corpo = haIntestazione ? righe.slice(1) : righe;

    const celle = (r: string) => {
      const out: string[] = []; let cur = ""; let virgolette = false;
      for (let i = 0; i < r.length; i++) {
        const c = r[i];
        if (c === '"') { if (virgolette && r[i + 1] === '"') { cur += '"'; i++; } else virgolette = !virgolette; }
        else if (c === "," && !virgolette) { out.push(cur); cur = ""; }
        else cur += c;
      }
      out.push(cur);
      return out.map((x) => x.trim());
    };
    const n = (v: string) => { const x = Number(String(v).replace(/[^\d.-]/g, "")); return Number.isFinite(x) ? Math.max(0, Math.round(x)) : null; };

    // Le righe si costruiscono SENZA tenant: il brand lo timbra la scrittura,
    // sotto, dove si vede. Un tenant messo qui dentro sarebbe corretto e
    // invisibile — e ciò che è invisibile nell'unico punto che conta prima o
    // poi qualcuno lo toglie.
    const daInserire = corpo.map((r) => {
      const c = celle(r);
      const [data, views, likes, commenti, titolo, url] = [c[0], c[1], c[2], c[3], c[4], c[5]];
      const ref = (url || titolo || `${data}-${views}`).trim();
      const quando = data && !Number.isNaN(+new Date(data)) ? new Date(data).toISOString() : null;
      return {
        account_id: body.id!, post_ref: ref.slice(0, 300),
        url: url?.trim() || null, titolo: titolo?.trim() || null, pubblicato_il: quando,
        views: n(views), likes: n(likes), commenti: n(commenti),
        fonte: "csv", updated_at: new Date().toISOString(),
      };
    }).filter((r) => r.post_ref);

    if (daInserire.length === 0) return NextResponse.json({ ok: false, error: "Nessuna riga riconosciuta: attese le colonne data, views, like, commenti, titolo, url" }, { status: 400 });
    const { error } = await supabase.from("clip_posts")
      .upsert(daInserire.map((r) => ({ ...r, brand: BRAND })), { onConflict: "account_id,post_ref" });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, n: daInserire.length });
  }

  return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
}
