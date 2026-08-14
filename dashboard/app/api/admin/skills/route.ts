import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { stiliEffettivi } from "@/lib/studio/stili-db";
import { stileById } from "@/lib/studio/styles";
import { resolveCreds } from "@/lib/integrations";
import { callTool } from "@/lib/agents";

export const dynamic = "force-dynamic";

// Le skill di stile: leggerle, cambiarle, copiarle, e farle migliorare.
//
// Una skill di stile non è un testo qualunque: è quello che apre ogni prompt
// del progetto. Cambiarla male non produce un errore — produce venti clip
// diverse dal solito, e te ne accorgi dopo averle pagate. Da qui le due regole
// di questa rotta:
//
// 1. **ogni scrittura lascia la versione precedente.** Tornare indietro deve
//    costare un clic, non la memoria di com'era;
// 2. **il miglioramento propone, non applica.** Nasce da evidenza reale — le
//    generazioni fallite e i ritocchi fatti su quello stile — e resta in
//    attesa finché non lo leggi.

const CAMPI = [
  "nome", "icon", "tagline", "quando", "immagine", "video",
  "serve_avatar", "famiglia", "fisicita", "camera", "moto", "errori", "motori",
  "attivo", "note",
] as const;

function ripulisci(input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const c of CAMPI) if (c in input) out[c] = input[c];
  return out;
}

/** La fotografia completa di una riga, per lo storico. */
async function versiona(
  supabase: ReturnType<typeof getServerSupabase>,
  styleId: number, motivo: string, autore: string,
) {
  const { data } = await supabase.from("studio_styles").select("*").eq("id", styleId).maybeSingle();
  if (!data) return;
  const r = data as { versione: number };
  await supabase.from("studio_style_versions")
    .insert({ style_id: styleId, versione: r.versione, dati: data, motivo, autore });
}

/** La riga di questo stile per questo brand, se è già stata materializzata. */
async function rigaDi(supabase: ReturnType<typeof getServerSupabase>, slug: string, brand: string | null) {
  const q = supabase.from("studio_styles").select("id, versione").eq("slug", slug);
  const { data } = brand ? await q.eq("brand", brand).maybeSingle() : await q.is("brand", null).maybeSingle();
  return data as { id: number; versione: number } | null;
}

/**
 * Il salvataggio, in un posto solo.
 *
 * Ci passano sia la modifica a mano sia l'applicazione di una proposta: una
 * strada sola significa che la versione precedente viene conservata in
 * entrambi i casi, invece che «di solito».
 */
async function salvaStile(
  supabase: ReturnType<typeof getServerSupabase>,
  args: { slug: string; brand: string | null; patch: Record<string, unknown>; autore: string; motivo: string },
): Promise<{ ok: boolean; error?: string }> {
  const riga = await rigaDi(supabase, args.slug, args.brand);
  if (riga) {
    await versiona(supabase, riga.id, args.motivo, args.autore);
    const { error } = await supabase.from("studio_styles")
      .update({ ...args.patch, versione: riga.versione + 1, updated_at: new Date().toISOString() })
      .eq("id", riga.id);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  // Non esisteva: parto dal catalogo di codice, così i campi che non stai
  // cambiando restano quelli che già funzionano.
  const base = stileById(args.slug);
  const { error } = await supabase.from("studio_styles").insert({
    slug: args.slug, brand: args.brand,
    nome: base.nome, icon: base.icon, tagline: base.tagline, quando: base.quando,
    immagine: base.immagine, video: base.video, serve_avatar: base.serveAvatar,
    famiglia: base.famiglia ?? null, fisicita: base.fisicita ?? null, camera: base.camera ?? null,
    moto: base.moto ?? [], errori: base.errori ?? [], motori: base.motori ?? {},
    origine: "catalogo", base_slug: args.slug,
    ...args.patch,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function POST(req: Request): Promise<NextResponse> {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const io = guardia.sessione;
  const autore = io?.email ?? "superadmin";
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const slug = String(body.slug ?? "").trim();
  const brand = (body.brand as string) || null;
  const supabase = getServerSupabase();

  const traccia = (oggetto: string, dettaglio: Record<string, unknown>) =>
    registra({ brand, attore: autore, ruolo: io?.ruolo ?? "superadmin",
               azione: "mercato_scritto", oggetto: `skill:${oggetto}`, dettaglio, ip: ipDi(req) });

  try {
    // ── Salvare: la prima modifica a uno stile di catalogo lo materializza ──
    if (azione === "salva") {
      if (!slug) return NextResponse.json({ ok: false, error: "slug mancante" }, { status: 400 });
      const patch = ripulisci(body);
      if (!Object.keys(patch).length) {
        return NextResponse.json({ ok: false, error: "niente da salvare" }, { status: 400 });
      }
      const esito = await salvaStile(supabase, {
        slug, brand, patch, autore, motivo: String(body.motivo ?? "modifica manuale"),
      });
      if (!esito.ok) return NextResponse.json({ ok: false, error: esito.error }, { status: 500 });

      // Rilettura: una scrittura non verificata non è una scrittura.
      const riletta = await rigaDi(supabase, slug, brand);
      await traccia(slug, { campi: Object.keys(patch) });
      return NextResponse.json({ ok: true, verified: !!riletta, versione: riletta?.versione });
    }

    // ── Copiare: uno stile nuovo che parte da uno che funziona ─────────────
    if (azione === "duplica") {
      const nuovo = String(body.nuovo_slug ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!slug || !nuovo) return NextResponse.json({ ok: false, error: "slug di partenza e nuovo slug richiesti" }, { status: 400 });

      const tutti = await stiliEffettivi(brand);
      const base = tutti.find((s) => s.id === slug);
      if (!base) return NextResponse.json({ ok: false, error: "stile di partenza inesistente" }, { status: 404 });

      const { error } = await supabase.from("studio_styles").insert({
        slug: nuovo, brand,
        nome: String(body.nome ?? `${base.nome} (copia)`),
        icon: base.icon, tagline: base.tagline, quando: base.quando,
        immagine: base.immagine, video: base.video, serve_avatar: base.serveAvatar,
        famiglia: base.famiglia ?? null, fisicita: base.fisicita ?? null, camera: base.camera ?? null,
        moto: base.moto ?? [], errori: base.errori ?? [], motori: base.motori ?? {},
        origine: "copia", base_slug: slug,
      });
      if (error) throw error;
      const { data: riletto } = await supabase.from("studio_styles").select("*").eq("slug", nuovo).maybeSingle();
      await traccia(nuovo, { copiato_da: slug });
      return NextResponse.json({ ok: true, verified: !!riletto, stile: riletto });
    }

    // ── Tornare indietro ───────────────────────────────────────────────────
    if (azione === "ripristina") {
      const versione = Number(body.versione);
      const styleId = Number(body.style_id);
      const { data: v } = await supabase.from("studio_style_versions")
        .select("dati").eq("style_id", styleId).eq("versione", versione).maybeSingle();
      if (!v) return NextResponse.json({ ok: false, error: "versione inesistente" }, { status: 404 });

      await versiona(supabase, styleId, `prima del ritorno alla v${versione}`, autore);
      const dati = (v as { dati: Record<string, unknown> }).dati;
      const patch = ripulisci(dati);
      const { data: att } = await supabase.from("studio_styles").select("versione").eq("id", styleId).maybeSingle();
      const { error } = await supabase.from("studio_styles")
        .update({ ...patch, versione: Number((att as { versione: number }).versione) + 1, updated_at: new Date().toISOString() })
        .eq("id", styleId);
      if (error) throw error;
      await traccia(String(styleId), { ripristinata: versione });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Migliorare: propone, non applica ───────────────────────────────────
    if (azione === "migliora") {
      if (!slug) return NextResponse.json({ ok: false, error: "slug mancante" }, { status: 400 });
      const tutti = await stiliEffettivi(brand);
      const stile = tutti.find((s) => s.id === slug);
      if (!stile) return NextResponse.json({ ok: false, error: "stile inesistente" }, { status: 404 });

      // L'evidenza: cosa è successo davvero usando questo stile. Un
      // miglioramento senza evidenza è un'opinione, e non ne vogliamo.
      const [jobRes, progRes] = await Promise.all([
        supabase.from("studio_jobs")
          .select("status, error, kind, created_at, studio_projects!inner(style)")
          .eq("studio_projects.style", slug).order("created_at", { ascending: false }).limit(120),
        supabase.from("studio_projects").select("id", { count: "exact", head: true }).eq("style", slug),
      ]);
      const job = (jobRes.data as { status: string; error: string | null; kind: string }[]) ?? [];
      const falliti = job.filter((j) => j.status === "failed" || j.status === "error");
      const errori = [...new Set(falliti.map((j) => (j.error ?? "").slice(0, 200)).filter(Boolean))].slice(0, 12);
      const evidenza = {
        progetti: progRes.count ?? 0,
        generazioni: job.length,
        fallite: falliti.length,
        errori_distinti: errori,
        nota_umana: String(body.osservazione ?? "").slice(0, 800) || null,
      };

      if (!evidenza.generazioni && !evidenza.nota_umana) {
        return NextResponse.json({
          ok: false,
          error: "Nessuna evidenza: questo stile non ha ancora generazioni, e non hai scritto cosa non va. Un miglioramento senza prove è un'opinione.",
        }, { status: 400 });
      }

      const { secrets, config } = await resolveCreds("claude");
      if (!secrets.api_key) {
        return NextResponse.json({ ok: false, error: "Manca la chiave Anthropic nelle integrazioni." }, { status: 400 });
      }

      const r = await callTool({
        apiKey: secrets.api_key,
        model: config.model || "claude-sonnet-5",
        maxTokens: 3000,
        system: [
          "Sei il custode di uno stile visivo per ad generate da AI.",
          "Ricevi la definizione attuale e l'evidenza di cosa è andato storto usandola.",
          "Proponi UNA revisione mirata, non una riscrittura: cambia solo ciò che l'evidenza giustifica.",
          "Il blocco `immagine` apre ogni prompt: deve restare denso, concreto, in inglese, e descrivere materiali, luce e resa — mai il contenuto della scena.",
          "`fisicita` è la frase anti-deriva contro il default del modello.",
          "`errori` è la tabella sintomo→rimedio: aggiungi righe solo per sintomi osservati davvero.",
          "Se l'evidenza non basta per cambiare qualcosa, dillo e non proporre nulla.",
        ].join("\n"),
        userMsg: JSON.stringify({ stile_attuale: stile, evidenza }, null, 2),
        tool: {
          name: "proponi_revisione",
          description: "La revisione proposta per questo stile, con il motivo.",
          input_schema: {
            type: "object",
            properties: {
              motivo: { type: "string", description: "cosa hai osservato e perché cambi" },
              cambia_qualcosa: { type: "boolean" },
              immagine: { type: "string" },
              video: { type: "string" },
              fisicita: { type: "string" },
              camera: { type: "string" },
              errori: {
                type: "array",
                items: { type: "object", properties: { sintomo: { type: "string" }, rimedio: { type: "string" } }, required: ["sintomo", "rimedio"] },
              },
            },
            required: ["motivo", "cambia_qualcosa"],
          },
        },
      });

      if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 500 });
      const out = (r.input ?? {}) as Record<string, unknown>;
      if (!out.cambia_qualcosa) {
        return NextResponse.json({ ok: true, nessuna: true, motivo: String(out.motivo ?? "") });
      }

      const proposta: Record<string, unknown> = {};
      for (const c of ["immagine", "video", "fisicita", "camera", "errori"]) {
        if (out[c] !== undefined && out[c] !== "") proposta[c] = out[c];
      }
      const { data: salvata, error } = await supabase.from("studio_style_proposte").insert({
        style_id: stile.rowId ?? null, slug, brand,
        proposta, motivo: String(out.motivo ?? ""), evidenza,
        modello: config.model || "claude-sonnet-5",
        costo_eur: null,
      }).select("id").single();
      if (error) throw error;
      await traccia(slug, { proposta_id: (salvata as { id: number }).id, evidenza });
      return NextResponse.json({ ok: true, proposta_id: (salvata as { id: number }).id, motivo: out.motivo, campi: Object.keys(proposta) });
    }

    // ── Decidere su una proposta ───────────────────────────────────────────
    if (azione === "proposta_decidi") {
      const id = Number(body.id);
      const applica = body.applica === true;
      const { data: pr } = await supabase.from("studio_style_proposte").select("*").eq("id", id).maybeSingle();
      if (!pr) return NextResponse.json({ ok: false, error: "proposta inesistente" }, { status: 404 });
      const p = pr as { id: number; slug: string; brand: string | null; proposta: Record<string, unknown>; motivo: string };

      if (applica) {
        // Passa dalla stessa strada di una modifica a mano: versione compresa.
        const esito = await salvaStile(supabase, {
          slug: p.slug, brand: p.brand, patch: ripulisci(p.proposta), autore,
          motivo: `auto-miglioramento: ${p.motivo}`,
        });
        if (!esito.ok) return NextResponse.json({ ok: false, error: esito.error }, { status: 500 });
      }
      await supabase.from("studio_style_proposte")
        .update({ stato: applica ? "applicata" : "scartata", deciso_il: new Date().toISOString() })
        .eq("id", id);
      await traccia(p.slug, { proposta: id, applicata: applica });
      return NextResponse.json({ ok: true, verified: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
