import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { ipDi, registra } from "@/lib/audit";
import { voiceProvider } from "@/lib/voce/provider";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Il clone della voce: crearlo, guardarlo, cancellarlo.
//
// Il consenso non è una spunta che sparisce: si scrive con data e indirizzo,
// perché clonare la voce di una persona senza permesso è un problema legale
// prima che tecnico, e «l'aveva accettato» va dimostrato. Per lo stesso motivo
// esiste la cancellazione: una voce che non si può togliere non si dà.
//
// I file arrivano come URL dello STORAGE nostro (caricati con la firma, come
// tutto il resto): il server li riscarica e li gira al fornitore. Un URL
// qualunque preso dal browser farebbe scaricare al nostro server ciò che dice
// il client — la stessa regola degli allegati dell'assistenza.

const NOSTRO = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i;

export async function GET() {
  const BRAND = await brandAttivo();
  const { data } = await getServerSupabase().from("voice_clones")
    .select("id, nome, provider, provider_voice_id, status, errore, sample_duration_sec, consent_at, created_at")
    .eq("brand", BRAND).order("id", { ascending: false });
  return NextResponse.json({ ok: true, cloni: data ?? [] });
}

export async function POST(req: Request) {
  const BRAND = await brandAttivo();
  const io = await utenteCorrente();
  const supabase = getServerSupabase();
  let body: { azione?: string; nome?: string; file?: string[]; durata?: number; consenso?: boolean; id?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  // ── Cancellare: dal fornitore e da qui ──────────────────────────────────
  if (body.azione === "elimina") {
    const id = Number(body.id);
    if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
    const sel = await supabase.from("voice_clones").select("provider_voice_id")
      .eq("id", id).eq("brand", BRAND).maybeSingle();
    const c = sel.data as { provider_voice_id: string | null } | null;
    if (!c) return NextResponse.json({ ok: false, error: "Clone inesistente" }, { status: 404 });
    if (c.provider_voice_id) {
      const r = await voiceProvider().deleteClone(c.provider_voice_id);
      if (!r.ok) return NextResponse.json({ ok: false, error: `Il fornitore non l'ha cancellata: ${r.error}` }, { status: 502 });
    }
    await supabase.from("voice_clones").delete().eq("id", id).eq("brand", BRAND);
    await registra({ brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
      azione: "impostazione_cambiata", oggetto: "voce_clone_eliminato", dettaglio: { id }, ip: ipDi(req) });
    return NextResponse.json({ ok: true });
  }

  // ── Rileggere lo stato dal fornitore ────────────────────────────────────
  if (body.azione === "stato") {
    const id = Number(body.id);
    const sel = await supabase.from("voice_clones").select("id, provider_voice_id, status")
      .eq("id", id).eq("brand", BRAND).maybeSingle();
    const c = sel.data as { id: number; provider_voice_id: string | null; status: string } | null;
    if (!c) return NextResponse.json({ ok: false, error: "Clone inesistente" }, { status: 404 });
    if (!c.provider_voice_id) return NextResponse.json({ ok: true, status: c.status });
    const stato = await voiceProvider().statoClone(c.provider_voice_id);
    if (stato !== c.status) {
      await supabase.from("voice_clones").update({ status: stato, updated_at: new Date().toISOString() })
        .eq("id", c.id).eq("brand", BRAND);
    }
    return NextResponse.json({ ok: true, status: stato });
  }

  // ── Creare il clone ─────────────────────────────────────────────────────
  const nome = String(body.nome ?? "").trim();
  const file = (Array.isArray(body.file) ? body.file : []).filter((u) => typeof u === "string" && NOSTRO.test(u)).slice(0, 25);
  if (!nome) return NextResponse.json({ ok: false, error: "Dai un nome alla voce" }, { status: 400 });
  if (file.length === 0) return NextResponse.json({ ok: false, error: "Nessun campione audio caricato" }, { status: 400 });
  if (body.consenso !== true) {
    return NextResponse.json({ ok: false, error: "Serve il consenso esplicito alla clonazione della voce" }, { status: 400 });
  }

  // La riga esiste PRIMA della chiamata al fornitore: se il clone fallisce,
  // resta il tentativo con l'errore vero invece di niente.
  const { data: creato, error } = await supabase.from("voice_clones").insert({
    brand: BRAND, utente: io?.email ?? "anonimo", provider: voiceProvider().nome,
    nome: nome.slice(0, 60), status: "in_addestramento",
    sample_duration_sec: Math.max(0, Math.round(Number(body.durata) || 0)),
    consent_at: new Date().toISOString(), consent_ip: ipDi(req) ?? null,
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const cloneId = (creato as { id: number }).id;

  // I campioni: scaricati da noi, con l'impronta di ognuno — «rifallo con gli
  // stessi file» senza checksum è una frase senza contenuto.
  const campioni: { nome: string; tipo: string; dati: Blob }[] = [];
  const impronte: string[] = [];
  for (const [i, url] of file.entries()) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      impronte.push(createHash("sha256").update(buf).digest("hex").slice(0, 32));
      const tipo = r.headers.get("content-type") ?? "audio/mpeg";
      campioni.push({ nome: `campione-${i + 1}.${tipo.includes("wav") ? "wav" : "mp3"}`, tipo, dati: new Blob([new Uint8Array(buf)], { type: tipo }) });
    } catch { /* un campione irraggiungibile non ferma gli altri */ }
  }
  if (campioni.length === 0) {
    await supabase.from("voice_clones").update({ status: "fallito", errore: "nessun campione leggibile" })
      .eq("id", cloneId).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: "Nessun campione leggibile: riprova a caricarli" }, { status: 400 });
  }

  const r = await voiceProvider().clone({ nome, campioni, nota: `Clone di ${io?.email ?? BRAND}` });
  if (!r.ok) {
    await supabase.from("voice_clones").update({ status: "fallito", errore: r.error, sample_checksum: impronte })
      .eq("id", cloneId).eq("brand", BRAND);
    return NextResponse.json({ ok: false, error: r.error }, { status: 502 });
  }

  await supabase.from("voice_clones").update({
    provider_voice_id: r.voiceId, status: r.stato, sample_checksum: impronte,
    updated_at: new Date().toISOString(),
  }).eq("id", cloneId).eq("brand", BRAND);

  await registra({ brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
    azione: "impostazione_cambiata", oggetto: "voce_clonata",
    dettaglio: { clone: cloneId, campioni: campioni.length, durata_sec: body.durata ?? 0 }, ip: ipDi(req) });

  return NextResponse.json({ ok: true, id: cloneId, voice_id: r.voiceId, status: r.stato });
}
