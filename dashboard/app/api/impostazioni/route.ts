import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { LINGUE } from "@/lib/lingue";
import { COOKIE_LINGUA } from "@/lib/i18n/attiva";
import { registra, ipDi } from "@/lib/audit";
import { TIPI_ATTIVITA } from "@/lib/tipo-attivita";
import { assicuraStrutturaBibbia } from "@/lib/bibbia/assicura";

export const dynamic = "force-dynamic";

// Le impostazioni dell'account. Per ora una sola, ma è quella che decide come
// esce tutto: la lingua dei contenuti.
//
// Non è la lingua dell'interfaccia. L'interfaccia la usa chi gestisce; questa
// è la lingua di ciò che il pubblico legge e sente — speech, copy, sottotitoli,
// testo sulle statiche, voce. Cambiarla non ritraduce il passato: vale da
// adesso, e i progetti aperti tengono la loro.

export async function POST(req: Request) {
  const io = await utenteCorrente();
  const BRAND = await brandAttivo();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const azione = String(body.azione ?? "");

  // ── La valuta dell'abbonamento ──────────────────────────────────────────
  //
  // Cambia come il cliente LEGGE i prezzi, col tasso manuale del catalogo.
  // L'addebito vero lo fa Whop nella valuta del prodotto collegato: qui non
  // si promette un cambio, si dichiara una conversione.
  if (azione === "valuta") {
    const codice = String(body.valuta ?? "").trim().toUpperCase();
    const supa = getServerSupabase();
    const { data: v } = await supa.from("billing_valute")
      .select("codice, attiva").eq("codice", codice).maybeSingle();
    if (!(v as { attiva: boolean } | null)?.attiva) {
      return NextResponse.json({ ok: false, error: `valuta non disponibile: ${codice}` }, { status: 400 });
    }
    const { error } = await supa.from("accounts").update({ valuta: codice }).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    await registra({ brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
      azione: "impostazione_cambiata", oggetto: "valuta", dettaglio: { valuta: codice }, ip: ipDi(req) });
    return NextResponse.json({ ok: true, verified: true, valuta: codice });
  }

  // ── Chi è questo account: la risposta dell'onboarding ───────────────────
  if (azione === "tipo_attivita") {
    const tipo = String(body.tipo ?? "");
    if (!TIPI_ATTIVITA.some((t) => t.id === tipo)) {
      return NextResponse.json({ ok: false, error: "tipo non valido" }, { status: 400 });
    }
    const supa = getServerSupabase();
    const { error } = await supa.from("accounts")
      .update({ tipo_attivita: tipo, onboarding_il: new Date().toISOString() }).eq("brand", BRAND);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    // La struttura della Bibbia segue la risposta, subito: scegliere
    // «Infobusiness» deve far comparire il metodo e i moduli adesso, non al
    // prossimo caricamento fortunato.
    const nate = await assicuraStrutturaBibbia(BRAND, tipo);
    await registra({ brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
      azione: "impostazione_cambiata", oggetto: "tipo_attivita", dettaglio: { tipo, sezioni_create: nate.create.length }, ip: ipDi(req) });
    return NextResponse.json({ ok: true, verified: true, tipo, sezioni_create: nate.create });
  }

  if (azione !== "lingua" && azione !== "lingua_ui") {
    return NextResponse.json({ ok: false, error: "azione non valida" }, { status: 400 });
  }

  const id = String(body.lingua ?? "");
  if (!LINGUE.some((l) => l.id === id)) {
    return NextResponse.json({ ok: false, error: `lingua non in catalogo: ${id}` }, { status: 400 });
  }

  const supabase = getServerSupabase();

  // ── La lingua dell'INTERFACCIA ────────────────────────────────────────────
  //
  // Il cookie viene prima dell'account di proposito: la lingua del pannello è
  // di chi lo guarda. L'account tiene il predefinito, per chi entra la prima
  // volta o da un dispositivo nuovo.
  if (azione === "lingua_ui") {
    await supabase.from("accounts").update({ lingua_ui: id }).eq("brand", BRAND);
    const risposta = NextResponse.json({ ok: true, verified: true, lingua: id });
    risposta.cookies.set(COOKIE_LINGUA, id, {
      path: "/", httpOnly: false, sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === "production",
    });
    await registra({
      brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
      azione: "impostazione_cambiata", oggetto: "lingua_interfaccia",
      dettaglio: { lingua: id }, ip: ipDi(req),
    });
    return risposta;
  }

  // Prima di cambiare: i progetti già aperti si prendono la lingua vecchia.
  //
  // Senza questo passaggio un progetto a metà — copy scritto, clip generate —
  // continuerebbe nella lingua nuova, e uscirebbe un'ad mezza italiana e mezza
  // tedesca. Cambiare impostazione deve valere da adesso, non all'indietro.
  const { data: prima } = await supabase.from("accounts").select("lingua").eq("brand", BRAND).maybeSingle();
  const vecchia = (prima as { lingua: string | null } | null)?.lingua ?? "it";
  if (vecchia !== id) {
    await supabase.from("studio_projects").update({ lingua: vecchia }).eq("brand", BRAND).is("lingua", null);
  }

  const { error } = await supabase.from("accounts").update({ lingua: id }).eq("brand", BRAND);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  // Rilettura: una scrittura non verificata non è una scrittura.
  const { data } = await supabase.from("accounts").select("lingua").eq("brand", BRAND).maybeSingle();
  const salvata = (data as { lingua: string } | null)?.lingua;

  await registra({
    brand: BRAND, attore: io?.email ?? null, ruolo: io?.ruolo ?? null,
    azione: "impostazione_cambiata", oggetto: "lingua",
    dettaglio: { lingua: id }, ip: ipDi(req),
  });

  return NextResponse.json({ ok: true, verified: salvata === id, lingua: salvata });
}
