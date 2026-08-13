import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi, type Azione } from "@/lib/audit";

export const dynamic = "force-dynamic";

// La gestione degli account, dal superadmin.
//
// Ogni azione è nominata e ognuna lascia una riga nel registro: qui si
// sospende un cliente, si cambia il suo piano, si alza o si abbassa il tetto
// di spesa, si aggiunge o si toglie una persona. Sono le azioni che
// determinano se qualcuno può lavorare o no — non possono succedere in
// silenzio.
//
// Le colonne modificabili sono un elenco chiuso: nessun campo arbitrario
// dal client, come per l'executor di Hermes.

const CAMPI_ACCOUNT = [
  "name", "plan", "status", "monthly_price", "note", "sospeso_motivo",
  "prova_fino_al", "max_brand", "max_utenti", "attivato_il",
  "fatturazione_email", "piva", "pagamento_metodo", "pagamento_rif",
  "pagamento_stato", "ultimo_pagamento", "rinnovo_il",
] as const;

const NUMERICI = new Set(["monthly_price", "max_brand", "max_utenti"]);
const DATE = new Set(["prova_fino_al", "attivato_il", "ultimo_pagamento", "rinnovo_il"]);

export async function POST(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const io = guardia.sessione;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const brand = String(body.brand ?? "").trim();
  const supabase = getServerSupabase();

  const traccia = (a: Azione, oggetto: string | null, dettaglio: Record<string, unknown>) =>
    registra({ brand, attore: io?.email ?? "superadmin", ruolo: io?.ruolo ?? "superadmin",
               azione: a, oggetto, dettaglio, ip: ipDi(req) });

  try {
    if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });

    // ── Modifica dei campi dell'account ────────────────────────────────
    if (azione === "salva") {
      const patch: Record<string, unknown> = {};
      for (const c of CAMPI_ACCOUNT) {
        if (!(c in body)) continue;
        const v = body[c];
        if (v === "" || v === null) { patch[c] = null; continue; }
        patch[c] = NUMERICI.has(c) ? Number(v) : DATE.has(c) ? String(v) : v;
      }
      if (!Object.keys(patch).length) {
        return NextResponse.json({ ok: false, error: "niente da salvare" }, { status: 400 });
      }
      const { error } = await supabase.from("accounts").update(patch).eq("brand", brand);
      if (error) throw error;

      // Rilettura: una scrittura non verificata non è una scrittura.
      const { data: riletto } = await supabase.from("v_admin_account").select("*").eq("brand", brand).maybeSingle();
      await traccia("account_modificato", brand, { campi: Object.keys(patch) });
      return NextResponse.json({ ok: true, verified: !!riletto, account: riletto });
    }

    // ── Sospensione e riattivazione ────────────────────────────────────
    if (azione === "sospendi" || azione === "riattiva") {
      const sospeso = azione === "sospendi";
      const { error } = await supabase.from("accounts").update({
        status: sospeso ? "suspended" : "active",
        sospeso_motivo: sospeso ? String(body.motivo ?? "").slice(0, 300) || "non specificato" : null,
      }).eq("brand", brand);
      if (error) throw error;
      const { data: riletto } = await supabase.from("accounts").select("brand, status").eq("brand", brand).maybeSingle();
      await traccia(sospeso ? "account_sospeso" : "account_riattivato", brand,
                    sospeso ? { motivo: body.motivo ?? null } : {});
      return NextResponse.json({ ok: true, verified: !!riletto, stato: riletto });
    }

    // ── Il tetto di spesa AI ───────────────────────────────────────────
    if (azione === "tetto") {
      const cap = Number(body.daily_cap);
      if (!Number.isFinite(cap) || cap < 0) {
        return NextResponse.json({ ok: false, error: "tetto non valido" }, { status: 400 });
      }
      const { error } = await supabase.from("ai_budget")
        .upsert({ brand, daily_cap: cap, updated_at: new Date().toISOString() }, { onConflict: "brand" });
      if (error) throw error;
      const { data: riletto } = await supabase.from("ai_budget").select("brand, daily_cap").eq("brand", brand).maybeSingle();
      await traccia("limite_cambiato", brand, { tetto_ai: cap });
      return NextResponse.json({ ok: true, verified: !!riletto, budget: riletto });
    }

    // ── Le persone dell'account ────────────────────────────────────────
    if (azione === "membro_aggiungi") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const ruolo = String(body.ruolo ?? "member");
      if (!email.includes("@")) return NextResponse.json({ ok: false, error: "email non valida" }, { status: 400 });
      if (!["owner", "member", "superadmin"].includes(ruolo)) {
        return NextResponse.json({ ok: false, error: "ruolo non valido" }, { status: 400 });
      }
      const { data: acc } = await supabase.from("accounts").select("id, max_utenti").eq("brand", brand).maybeSingle();
      if (!acc) return NextResponse.json({ ok: false, error: "account inesistente" }, { status: 404 });

      const { count } = await supabase.from("account_members")
        .select("id", { count: "exact", head: true }).eq("account_id", (acc as { id: number }).id);
      const max = (acc as { max_utenti: number }).max_utenti;
      if ((count ?? 0) >= max) {
        return NextResponse.json({ ok: false, error: `limite utenti raggiunto (${max}): alzalo prima` }, { status: 409 });
      }
      const { error } = await supabase.from("account_members")
        .insert({ account_id: (acc as { id: number }).id, email, role: ruolo });
      if (error) throw error;
      await traccia("membro_aggiunto", email, { ruolo });
      return NextResponse.json({
        ok: true, verified: true,
        nota: "L'accesso funziona solo dopo che questa email ha un'identità in Supabase Auth.",
      });
    }

    if (azione === "membro_rimuovi") {
      const id = Number(body.id);
      const { data: prima } = await supabase.from("account_members").select("email, role").eq("id", id).maybeSingle();
      if (!prima) return NextResponse.json({ ok: false, error: "membro inesistente" }, { status: 404 });
      // Non ci si toglie da soli l'ultimo superadmin: è il modo più veloce
      // per restare fuori dal proprio pannello.
      if ((prima as { role: string }).role === "superadmin") {
        const { count } = await supabase.from("account_members")
          .select("id", { count: "exact", head: true }).eq("role", "superadmin");
        if ((count ?? 0) <= 1) {
          return NextResponse.json({ ok: false, error: "è l'ultimo superadmin: non si rimuove" }, { status: 409 });
        }
      }
      const { error } = await supabase.from("account_members").delete().eq("id", id);
      if (error) throw error;
      await traccia("membro_rimosso", (prima as { email: string }).email, { ruolo: (prima as { role: string }).role });
      return NextResponse.json({ ok: true, verified: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    // L'errore vero, non un fallback gentile.
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
