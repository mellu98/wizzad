import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Le leve su abbonamenti, affiliati e ruota. Riservate al superadmin: da qui
// si regalano soldi, e nessuna di queste azioni deve poter partire da altrove.
//
// Ogni scrittura è nominata e rilegge: niente SQL dal client, come per
// l'executor di Hermes.

const CAMPI_PIANO = ["nome", "descrizione", "prezzo_mese", "prezzo_anno", "prova_giorni",
  "tetto_ai", "max_brand", "max_utenti", "prezzo_brand_extra", "pubblico", "attivo", "sort"] as const;
const CAMPI_PREMIO = ["nome", "descrizione", "tipo", "valore_eur", "sconto_pct",
  "sconto_periodi", "peso", "stock", "colore", "attivo", "sort"] as const;

function soloCampi(b: Record<string, unknown>, campi: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const c of campi) if (b[c] !== undefined && b[c] !== "") out[c] = b[c];
  return out;
}

const fraGiorni = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export async function POST(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const io = guardia.sessione;
  const attore = io?.email ?? "superadmin";
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const brand = (body.brand as string) || null;
  const supabase = getServerSupabase();

  const traccia = (oggetto: string, dettaglio: Record<string, unknown>) =>
    registra({ brand, attore, ruolo: io?.ruolo ?? "superadmin",
               azione: "abbonamento_cambiato", oggetto, dettaglio, ip: ipDi(req) });

  try {
    // ── Piani ───────────────────────────────────────────────────────────────
    if (azione === "piano_salva") {
      const slug = String(body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!slug) return NextResponse.json({ ok: false, error: "slug mancante" }, { status: 400 });
      const patch = soloCampi(body, CAMPI_PIANO);
      const { error } = await supabase.from("billing_plans")
        .upsert({ slug, nome: String(body.nome ?? slug), ...patch, updated_at: new Date().toISOString() }, { onConflict: "slug" });
      if (error) throw error;
      const { data } = await supabase.from("billing_plans").select("*").eq("slug", slug).maybeSingle();
      await traccia(`piano:${slug}`, { campi: Object.keys(patch) });
      return NextResponse.json({ ok: true, verified: !!data, piano: data });
    }

    // ── Abbonamento di un account ───────────────────────────────────────────
    if (azione === "abbonamento") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.plan) patch.plan = String(body.plan);
      if (body.rinnovo_il !== undefined) patch.rinnovo_il = body.rinnovo_il || null;
      if (body.pagamento_stato) patch.pagamento_stato = String(body.pagamento_stato);
      const { error } = await supabase.from("accounts").update(patch).eq("brand", brand);
      if (error) throw error;
      await traccia(brand, patch);
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── La prova: parte adesso e dura quanto dice il piano ───────────────────
    if (azione === "prova_avvia") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const { data: p } = await supabase.from("billing_plans")
        .select("prova_giorni, tetto_ai").eq("slug", String(body.plan ?? "beta")).maybeSingle();
      const giorni = Number(body.giorni) || Number((p as { prova_giorni: number } | null)?.prova_giorni ?? 14);
      const fino = fraGiorni(giorni);
      const patch: Record<string, unknown> = {
        plan: String(body.plan ?? "beta"), status: "active",
        prova_iniziata_il: new Date().toISOString().slice(0, 10),
        prova_fino_al: fino, sospeso_motivo: null, updated_at: new Date().toISOString(),
      };
      const tetto = (p as { tetto_ai: number | null } | null)?.tetto_ai;
      const { error } = await supabase.from("accounts").update(patch).eq("brand", brand);
      if (error) throw error;
      // Il tetto AI del piano si applica adesso: una prova «con tutto acceso»
      // e il tetto a zero è una prova che non fa provare niente.
      if (tetto != null) {
        await supabase.from("ai_budget").upsert({ brand, daily_cap: tetto }, { onConflict: "brand" });
      }
      await traccia(brand, { prova_fino_al: fino, giorni });
      return NextResponse.json({ ok: true, verified: true, prova_fino_al: fino });
    }

    // ── Sconti ──────────────────────────────────────────────────────────────
    if (azione === "coupon_crea") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const pct = Number(body.percentuale);
      if (!(pct > 0 && pct <= 100)) return NextResponse.json({ ok: false, error: "percentuale fra 1 e 100" }, { status: 400 });
      const { data, error } = await supabase.from("billing_coupons").insert({
        brand, percentuale: Math.round(pct), periodi: Math.max(1, Number(body.periodi) || 1),
        motivo: String(body.motivo ?? "assegnato a mano"), origine: "manuale",
        scade_il: (body.scade_il as string) || null,
      }).select("id").single();
      if (error) throw error;
      await traccia(brand, { coupon: (data as { id: number }).id, percentuale: pct });
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "coupon_annulla") {
      const { error } = await supabase.from("billing_coupons").delete().eq("id", Number(body.id));
      if (error) throw error;
      await traccia(String(body.id), { annullato: true });
      return NextResponse.json({ ok: true });
    }

    // ── Ruota: i premi e le loro probabilità ────────────────────────────────
    if (azione === "premio_salva") {
      const patch = soloCampi(body, CAMPI_PREMIO);
      // `stock` e `attivo` devono poter tornare a null/false: `soloCampi`
      // scarta le stringhe vuote, non i valori espliciti.
      if (body.stock === null || body.stock === "") patch.stock = null;
      if (body.attivo !== undefined) patch.attivo = body.attivo === true;
      if (body.id) {
        const { error } = await supabase.from("wheel_prizes")
          .update({ ...patch, updated_at: new Date().toISOString() }).eq("id", Number(body.id));
        if (error) throw error;
      } else {
        if (!patch.nome || !patch.tipo) return NextResponse.json({ ok: false, error: "nome e tipo obbligatori" }, { status: 400 });
        const { error } = await supabase.from("wheel_prizes").insert({ brand, ...patch });
        if (error) throw error;
      }
      await traccia(`premio:${body.nome ?? body.id}`, { campi: Object.keys(patch) });
      return NextResponse.json({ ok: true, verified: true });
    }

    if (azione === "premio_elimina") {
      // I giri già fatti restano: `prize_id` diventa null ma nome e tipo sono
      // copiati nella riga dello spin. Togliere un premio non cancella la
      // storia di chi l'ha vinto.
      const { error } = await supabase.from("wheel_prizes").delete().eq("id", Number(body.id));
      if (error) throw error;
      await traccia(String(body.id), { eliminato: true });
      return NextResponse.json({ ok: true });
    }

    // ── Giri e premi ────────────────────────────────────────────────────────
    if (azione === "ticket_assegna") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const quanti = Math.min(Math.max(Number(body.quanti) || 1, 1), 20);
      const { error } = await supabase.from("wheel_tickets").insert(
        Array.from({ length: quanti }, () => ({ brand, motivo: "manuale" }))
      );
      if (error) throw error;
      await traccia(brand, { ticket: quanti });
      return NextResponse.json({ ok: true, quanti });
    }

    if (azione === "premio_stato") {
      const stato = String(body.stato ?? "");
      if (!["aperto", "riscattato", "scaduto", "annullato"].includes(stato)) {
        return NextResponse.json({ ok: false, error: "stato non valido" }, { status: 400 });
      }
      const { error } = await supabase.from("premi_assegnati").update({
        stato, nota: (body.nota as string) ?? null,
        chiuso_il: stato === "aperto" ? null : new Date().toISOString(),
      }).eq("id", Number(body.id));
      if (error) throw error;
      await traccia(String(body.id), { stato });
      return NextResponse.json({ ok: true });
    }

    // ── Affiliati ───────────────────────────────────────────────────────────
    //
    // La conversione è l'unico momento in cui si paga: qui nascono il coupon al
    // 50% e il giro di ruota. Premiare la registrazione paga account finti.
    if (azione === "referral_converti") {
      const id = Number(body.id);
      const { data: r } = await supabase.from("referrals").select("*").eq("id", id).maybeSingle();
      const ref = r as { id: number; referrer_brand: string; stato: string } | null;
      if (!ref) return NextResponse.json({ ok: false, error: "invito inesistente" }, { status: 404 });
      if (ref.stato === "convertito") return NextResponse.json({ ok: false, error: "già convertito: il premio è già stato dato" }, { status: 400 });

      const pct = Math.min(Math.max(Number(body.percentuale) || 50, 1), 100);
      const { data: coup } = await supabase.from("billing_coupons").insert({
        brand: ref.referrer_brand, percentuale: pct, periodi: 1,
        motivo: `invito convertito #${ref.id}`, origine: "referral", origine_ref: ref.id,
      }).select("id").single();

      // Un invito convertito vale anche un giro: è la molla che tiene vivo il
      // programma quando lo sconto da solo non basta più.
      if (body.con_giro !== false) {
        await supabase.from("wheel_tickets").insert({ brand: ref.referrer_brand, motivo: "referral", origine_ref: ref.id });
      }

      await supabase.from("referrals").update({
        stato: "convertito", convertito_il: new Date().toISOString(),
        premio_id: (coup as { id: number } | null)?.id ?? null,
      }).eq("id", id);

      await traccia(ref.referrer_brand, { referral: id, sconto: pct });
      return NextResponse.json({ ok: true, verified: true, sconto: pct });
    }

    if (azione === "referral_annulla") {
      const { error } = await supabase.from("referrals")
        .update({ stato: "annullato", nota: (body.nota as string) ?? null }).eq("id", Number(body.id));
      if (error) throw error;
      await traccia(String(body.id), { annullato: true });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
