import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { resolveCreds } from "@/lib/integrations";
import { brandAttivo } from "@/lib/brand";
import { paroleNellaFinestra, righeDaParole, testoDiParole, type ParolaTempo } from "@/lib/clipping/sottotitoli";
import { TEMPLATE_DEFAULT } from "@/lib/clipping/template";
import { montaggioDa } from "@/lib/clipping/stili-sottotitoli";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// AutoClip: i momenti che reggono da soli.
//
// Il modello NON guarda il video: legge il parlato cronometrato e cerca i
// pezzi che funzionano staccati dal contesto — quelli che aprono con un gancio
// e chiudono con un punto. È l'unico modo onesto di farlo a questo costo, ed è
// anche il modo giusto: in una clip verticale la ragione per restare è quasi
// sempre quello che viene detto nei primi due secondi.
//
// Due regole che il codice impone al modello, invece di sperarci:
//
//   1. **i confini si agganciano alle parole**. Il modello propone secondi;
//      il codice li sposta sull'inizio della prima parola e sulla fine
//      dell'ultima. Un taglio a metà di una sillaba si sente, e nessun
//      punteggio lo compensa;
//   2. **la durata sta nella finestra utile** (15–90s). Una clip di 8 secondi
//      non ha spazio per un gancio e una chiusura; una di tre minuti non è
//      una clip.

const MIN_S = 15;
const MAX_S = 90;

type MomentoAI = { da?: number; a?: number; titolo?: string; hook?: string; perche?: string; punteggio?: number };

/** Il confine più vicino sul bordo di una parola: mai a metà di un suono. */
function agganciaAiBordi(parole: ParolaTempo[], da: number, a: number): { da: number; a: number } {
  if (parole.length === 0) return { da, a };
  // L'inizio: la prima parola che comincia dopo (o quasi) il punto proposto.
  const inizio = parole.find((p) => p.a > da) ?? parole[0];
  // La fine: l'ultima parola che finisce entro il punto proposto.
  let fine = parole[parole.length - 1];
  for (const p of parole) if (p.da < a) fine = p;
  // Un filo d'aria ai due lati: attaccare esattamente sull'attacco della
  // prima parola taglia il respiro che la precede, e si sente.
  return { da: Math.max(0, inizio.da - 0.18), a: fine.a + 0.28 };
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  let body: {
    azione?: "analizza" | "stato" | "salva" | "elimina" | "manuale";
    progetto_id?: number; id?: number; stato?: string; template?: string;
    titolo?: string; da?: number; a?: number; quanti?: number;
    /** la configurazione dell'editor: stile sottotitoli, titolo, marchio */
    editor?: unknown;
  };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── Le azioni sul singolo momento ────────────────────────────────────────
  if (body.azione === "stato" || body.azione === "salva") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.stato !== undefined) {
      if (!["proposto", "approvato", "scartato"].includes(String(body.stato))) {
        return NextResponse.json({ ok: false, error: "stato non valido" }, { status: 400 });
      }
      patch.stato = body.stato;
    }
    if (body.titolo !== undefined) patch.titolo = String(body.titolo).trim().slice(0, 200) || null;
    if (body.template !== undefined) patch.template = String(body.template) || null;
    // Il montaggio si salva NORMALIZZATO: quello che torna dal client passa
    // dal catalogo, così un valore fuori scala non arriva mai al render.
    if (body.editor !== undefined) patch.editor = montaggioDa(body.editor);
    // Spostare i confini: i sottotitoli salvati diventano vecchi, si
    // ricalcolano alla prossima apertura invece di restare sfasati.
    if (body.da !== undefined && body.a !== undefined) {
      const da = Math.max(0, Number(body.da) || 0);
      const a = Number(body.a) || 0;
      if (a - da < 3) return NextResponse.json({ ok: false, error: "La finestra è troppo corta" }, { status: 400 });
      patch.da = da; patch.a = a; patch.sottotitoli = null;
    }
    const { error } = await supabase.from("clip_moments").update(patch).eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.azione === "elimina") {
    if (!body.id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const { error } = await supabase.from("clip_moments").delete().eq("id", body.id).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const pid = Number(body.progetto_id);
  if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });
  const pr = await supabase.from("clip_projects").select("id, name, parole, durata_s, transcript")
    .eq("id", pid).eq("brand", BRAND).maybeSingle();
  const prog = pr.data as { id: number; name: string; parole: ParolaTempo[]; durata_s: number | null; transcript: string | null } | null;
  if (!prog) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });
  const parole = (prog.parole ?? []) as ParolaTempo[];
  if (parole.length === 0) {
    return NextResponse.json({ ok: false, error: "Prima trascrivi la sorgente: senza i tempi parola non si può tagliare niente" }, { status: 400 });
  }

  // ── Il taglio a mano: la finestra la scegli tu ───────────────────────────
  if (body.azione === "manuale") {
    const da = Math.max(0, Number(body.da) || 0);
    const a = Number(body.a) || 0;
    if (a - da < 3) return NextResponse.json({ ok: false, error: "La finestra è troppo corta" }, { status: 400 });
    const bordi = agganciaAiBordi(parole, da, a);
    const dentro = paroleNellaFinestra(parole, bordi.da, bordi.a);
    const ultimo = await supabase.from("clip_moments").select("idx").eq("project_id", pid).eq("brand", BRAND)
      .order("idx", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase.from("clip_moments").insert({
      brand: BRAND, project_id: pid,
      idx: ((ultimo.data as { idx: number } | null)?.idx ?? 0) + 1,
      da: bordi.da, a: bordi.a,
      titolo: (body.titolo ?? "").trim() || testoDiParole(dentro).slice(0, 70),
      stato: "approvato", template: TEMPLATE_DEFAULT,
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, id: (data as { id: number }).id });
  }

  // ── L'analisi: il modello legge il parlato cronometrato ──────────────────
  if (body.azione !== "analizza") return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });

  const { secrets, config } = await resolveCreds("claude");
  const apiKey = secrets.api_key;
  if (!apiKey) return NextResponse.json({ ok: false, error: "Configura la Anthropic API key in Integrazioni → Claude AI" }, { status: 400 });
  const model = config.model || "claude-sonnet-5";
  const quanti = Math.min(Math.max(Number(body.quanti) || 5, 1), 12);

  // Il parlato in righe da ~12 parole, ognuna col suo istante: il modello
  // deve poter dire «da 4:12 a 5:01» leggendo, non indovinando.
  const righeTimestampate: string[] = [];
  for (let i = 0; i < parole.length; i += 12) {
    const g = parole.slice(i, i + 12);
    righeTimestampate.push(`[${g[0].da.toFixed(1)}] ${g.map((p) => p.testo).join(" ")}`);
  }
  const testo = righeTimestampate.join("\n").slice(0, 60_000);

  const tool = {
    name: "momenti",
    description: "I momenti che reggono da soli come clip verticale.",
    input_schema: {
      type: "object",
      properties: {
        momenti: {
          type: "array",
          description: `Da 1 a ${quanti} momenti, in ordine di apparizione, senza sovrapposizioni.`,
          items: {
            type: "object",
            properties: {
              da: { type: "number", description: "Secondo di inizio, preso dai timestamp del testo." },
              a: { type: "number", description: `Secondo di fine. La clip deve durare fra ${MIN_S} e ${MAX_S} secondi.` },
              titolo: { type: "string", description: "Il titolo da mettere in sovrimpressione: corto, concreto, nella lingua del parlato." },
              hook: { type: "string", description: "La frase esatta con cui la clip si apre, copiata dal parlato." },
              perche: { type: "string", description: "Perché questo pezzo regge staccato dal resto: una riga, concreta." },
              punteggio: { type: "number", description: "Quanto promette, 0–100. Onesto: se è debole, dallo basso." },
            },
            required: ["da", "a", "titolo", "perche", "punteggio"],
          },
        },
      },
      required: ["momenti"],
    },
  };

  let json: { content?: { type: string; name?: string; input?: { momenti?: MomentoAI[] } }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model, max_tokens: 4000,
        system:
          "Sei un montatore di clip verticali. Ricevi il parlato di un video lungo, riga per riga, con l'istante in secondi in testa a ogni riga. " +
          "Trovi i momenti che REGGONO DA SOLI: chi li guarda non ha visto il resto e non lo vedrà. " +
          "Un momento buono apre con un gancio nei primi due secondi (una domanda, un numero, un'affermazione netta) e chiude con un punto, non a metà di un ragionamento. " +
          `Ogni clip dura fra ${MIN_S} e ${MAX_S} secondi. I momenti non si sovrappongono. ` +
          "Il titolo e l'hook restano nella lingua del parlato. Sii onesto col punteggio: un video senza momenti forti produce pochi momenti con punteggio basso, non cinque clip mediocri spacciate per virali.",
        tools: [tool], tool_choice: { type: "tool", name: "momenti" },
        messages: [{ role: "user", content: `IL PARLATO (secondi fra parentesi quadre):\n${testo}\n\nTrova al massimo ${quanti} momenti.` }],
      }),
    });
    json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error?.message ?? `Claude HTTP ${res.status}`);
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }

  const blocco = (json.content ?? []).find((b) => b.type === "tool_use" && b.name === "momenti");
  const proposti = (blocco?.input?.momenti ?? [])
    .filter((m) => Number.isFinite(Number(m.da)) && Number.isFinite(Number(m.a)) && Number(m.a) > Number(m.da))
    .slice(0, quanti);
  if (proposti.length === 0) {
    return NextResponse.json({ ok: false, error: "Nessun momento proposto: la sorgente potrebbe non avere pezzi che reggono da soli" }, { status: 502 });
  }

  // I confini si agganciano alle parole e la durata si riporta nella finestra
  // utile: il modello propone, il codice garantisce.
  const durataMax = Number(prog.durata_s) || parole[parole.length - 1].a;
  const finali = proposti.map((m, i) => {
    const grezzoDa = Math.max(0, Number(m.da));
    const grezzoA = Math.min(durataMax, Math.max(grezzoDa + MIN_S, Math.min(Number(m.a), grezzoDa + MAX_S)));
    const bordi = agganciaAiBordi(parole, grezzoDa, grezzoA);
    return {
      brand: BRAND, project_id: pid, idx: i + 1,
      da: bordi.da, a: Math.min(bordi.a, durataMax),
      titolo: (m.titolo ?? "").trim().slice(0, 200) || null,
      hook: (m.hook ?? "").trim().slice(0, 400) || null,
      perche: (m.perche ?? "").trim().slice(0, 400) || null,
      punteggio: Math.min(100, Math.max(0, Math.round(Number(m.punteggio) || 0))),
      stato: "proposto", template: TEMPLATE_DEFAULT,
    };
  });

  // I proposti di un giro precedente se ne vanno; approvati e scartati sono
  // decisioni tue e restano.
  await supabase.from("clip_moments").delete().eq("project_id", pid).eq("brand", BRAND).eq("stato", "proposto");
  // audit-tenant: ok — le righe di `finali` portano `brand: BRAND` (vedi la map sopra).
  const ins = await supabase.from("clip_moments").insert(finali);
  if (ins.error) return NextResponse.json({ ok: false, error: ins.error.message }, { status: 500 });
  await supabase.from("clip_projects").update({ status: "analizzato", updated_at: new Date().toISOString() }).eq("id", pid);

  const tokens = (json.usage?.input_tokens ?? 0) + (json.usage?.output_tokens ?? 0);
  await supabase.from("ai_usage").insert({ provider: "claude", action: "clip-momenti", model, tokens });

  return NextResponse.json({ ok: true, n: finali.length, tokens });
}

// I sottotitoli di un momento: si calcolano dalle parole della sorgente, e si
// salvano solo quando servono all'export. Sono un derivato, non un dato.
export async function GET(req: Request) {
  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const id = Number(new URL(req.url).searchParams.get("id") ?? 0);
  if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

  const mo = await supabase.from("clip_moments").select("id, project_id, da, a").eq("id", id).eq("brand", BRAND).maybeSingle();
  const m = mo.data as { id: number; project_id: number; da: number; a: number } | null;
  if (!m) return NextResponse.json({ ok: false, error: "Momento inesistente" }, { status: 404 });

  const pr = await supabase.from("clip_projects").select("parole").eq("id", m.project_id).eq("brand", BRAND).maybeSingle();
  const parole = ((pr.data as { parole: ParolaTempo[] } | null)?.parole ?? []) as ParolaTempo[];
  const dentro = paroleNellaFinestra(parole, Number(m.da), Number(m.a));
  return NextResponse.json({
    ok: true,
    testo: testoDiParole(dentro),
    righe: righeDaParole(dentro),
  });
}
