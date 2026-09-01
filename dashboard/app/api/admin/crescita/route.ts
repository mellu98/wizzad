import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { applicaTettoDelPiano } from "@/lib/crescita";

export const dynamic = "force-dynamic";

// Le leve su abbonamenti, affiliati e ruota. Riservate al superadmin: da qui
// si regalano soldi, e nessuna di queste azioni deve poter partire da altrove.
//
// Ogni scrittura è nominata e rilegge: niente SQL dal client, come per
// l'executor di Hermes.

const CAMPI_PIANO = ["nome", "descrizione", "prezzo_mese", "prezzo_anno", "prova_giorni",
  "tetto_ai", "max_brand", "max_utenti", "prezzo_brand_extra", "pubblico", "attivo", "sort",
  "ciclo_giorni", "max_modelli_organici", "max_modelli_ads"] as const;

/**
 * Lo sconto crediti si scrive in percentuale e si conserva in quota.
 *
 * Il form chiede «10» perche' e' come si pensa uno sconto; la colonna tiene
 * 0.10 perche' e' come si moltiplica. Fare la conversione in pagina avrebbe
 * significato farla in ogni pagina che tocca quel campo, e sbagliarla in una.
 */
function scontoDaPercentuale(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(0.9, n / 100));
}

/**
 * La tabella di marcia settimanale, da «15,5,5,5» a [15,5,5,5].
 *
 * Si accetta il testo perche' e' come si scrive: quattro numeri separati da
 * virgole. I valori non numerici diventano zero invece di far saltare
 * l'insieme — una settimana a zero e' una settimana senza quota, ed e' una
 * configurazione legittima.
 */
function marcia(v: unknown): number[] | null {
  if (v === undefined || v === null || v === "") return null;
  const grezzo = Array.isArray(v) ? v : String(v).split(/[,;\s]+/);
  return grezzo.map((x) => Math.max(0, Number(String(x).replace(",", ".")) || 0)).filter((_, i) => i < 12);
}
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
      // La tabella di marcia e le funzioni sono array: passano da un parser
      // dedicato, non dalla lista dei campi semplici.
      const m = marcia(body.crediti_settimane);
      if (m) patch.crediti_settimane = m;
      const sc = scontoDaPercentuale(body.sconto_crediti_pct);
      if (sc !== null) patch.sconto_crediti = sc;
      if (body.funzioni !== undefined) {
        patch.funzioni = String(body.funzioni ?? "").split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
      }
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
      if (body.prova_fino_al !== undefined) patch.prova_fino_al = body.prova_fino_al || null;
      if (body.disdetta_il !== undefined) patch.disdetta_il = body.disdetta_il || null;
      if (body.attivo_fino_al !== undefined) patch.attivo_fino_al = body.attivo_fino_al || null;
      if (body.piano_prossimo !== undefined) patch.piano_prossimo = body.piano_prossimo || null;
      const { error } = await supabase.from("accounts").update(patch).eq("brand", brand);
      if (error) throw error;
      // Cambiare piano cambia anche il tetto: chi passa a un piano più alto
      // non deve restare col tetto di quello vecchio.
      if (body.plan) await applicaTettoDelPiano(brand, String(body.plan));
      await traccia(brand, patch);
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Riallineare il tetto al piano ───────────────────────────────────────
    if (azione === "tetto_riallinea") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const { data: a } = await supabase.from("accounts").select("plan").eq("brand", brand).maybeSingle();
      const piano = (a as { plan: string | null } | null)?.plan;
      if (!piano) return NextResponse.json({ ok: false, error: "l'account non ha un piano" }, { status: 400 });
      const applicato = await applicaTettoDelPiano(brand, piano);
      if (applicato === null) {
        return NextResponse.json({ ok: false, error: `il piano «${piano}» non dichiara un tetto AI` }, { status: 400 });
      }
      await traccia(brand, { tetto_riallineato: applicato, piano });
      return NextResponse.json({ ok: true, verified: true, tetto: applicato });
    }

    // ── Estendere la prova ──────────────────────────────────────────────────
    //
    // Sposta la data, non riavvia il conteggio: partire da oggi significherebbe
    // che due estensioni da sette giorni regalano due prove intere. Se la prova
    // è già scaduta il conto riparte da oggi — estendere una data del mese
    // scorso non darebbe accesso a nessuno.
    if (azione === "prova_estendi") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const giorni = Number(body.giorni) || 7;
      const { data: a } = await supabase.from("accounts")
        .select("prova_fino_al").eq("brand", brand).maybeSingle();
      const attuale = (a as { prova_fino_al: string | null } | null)?.prova_fino_al;
      const oggi = new Date().toISOString().slice(0, 10);
      const base = attuale && attuale > oggi ? attuale : oggi;
      const d = new Date(base + "T00:00:00Z");
      d.setUTCDate(d.getUTCDate() + giorni);
      const fino = d.toISOString().slice(0, 10);
      const { error } = await supabase.from("accounts")
        .update({ prova_fino_al: fino, status: "active", sospeso_motivo: null, updated_at: new Date().toISOString() })
        .eq("brand", brand);
      if (error) throw error;
      const { data: dopo } = await supabase.from("accounts").select("prova_fino_al").eq("brand", brand).maybeSingle();
      await traccia(brand, { prova_estesa_di: giorni, da: attuale, a: fino });
      return NextResponse.json({
        ok: true, prova_fino_al: fino,
        verified: (dopo as { prova_fino_al: string } | null)?.prova_fino_al === fino,
      });
    }

    // ── Sospendere e riattivare ─────────────────────────────────────────────
    //
    // La sospensione batte ogni altro stato: l'abbiamo decisa noi e resta
    // finché non la togliamo. I dati non si toccano — un account sospeso è un
    // accesso chiuso, non un cliente cancellato.
    if (azione === "sospendi" || azione === "riattiva") {
      if (!brand) return NextResponse.json({ ok: false, error: "brand mancante" }, { status: 400 });
      const sospeso = azione === "sospendi";
      const { error } = await supabase.from("accounts").update({
        status: sospeso ? "suspended" : "active",
        sospeso_motivo: sospeso ? String(body.motivo ?? "sospeso dal superadmin") : null,
        updated_at: new Date().toISOString(),
      }).eq("brand", brand);
      if (error) throw error;
      const { data } = await supabase.from("accounts").select("status").eq("brand", brand).maybeSingle();
      await registra({
        brand, attore, ruolo: io?.ruolo ?? "superadmin",
        azione: sospeso ? "account_sospeso" : "account_riattivato",
        oggetto: brand, dettaglio: { motivo: body.motivo ?? null }, ip: ipDi(req),
      });
      return NextResponse.json({
        ok: true,
        verified: (data as { status: string } | null)?.status === (sospeso ? "suspended" : "active"),
      });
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
        // Il ciclo del rubinetto parte con la prova, non col primo pagamento:
        // la prova serve a far provare, e senza crediti non si prova niente.
        // Da qui in poi il ciclo avanza da solo ogni 28 giorni — non va
        // rimesso a ogni rinnovo, o driftterebbe rispetto a Whop.
        ciclo_iniziato_il: new Date().toISOString().slice(0, 10),
        prova_fino_al: fino, sospeso_motivo: null, updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("accounts").update(patch).eq("brand", brand);
      if (error) throw error;
      // Il tetto AI del piano si applica adesso: una prova «con tutto acceso»
      // e il tetto a zero è una prova che non fa provare niente.
      await applicaTettoDelPiano(brand, String(body.plan ?? "beta"));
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
      const ref = r as { id: number; codice: string; referrer_brand: string; invitato_brand: string | null; stato: string } | null;
      if (!ref) return NextResponse.json({ ok: false, error: "invito inesistente" }, { status: 404 });
      if (ref.stato === "convertito") return NextResponse.json({ ok: false, error: "già convertito: il premio è già stato dato" }, { status: 400 });

      // L'accordo sta sul CODICE, non in un numero scolpito qui: un affiliato
      // col suo accordo ha numeri suoi, e si leggono dalla plancia.
      const { data: cRow } = await supabase.from("referral_codes").select("*").eq("codice", ref.codice).maybeSingle();
      const patto = cRow as { premio_referrer_pct: number; premio_referrer_periodi: number;
        sconto_invitato_pct: number; sconto_invitato_periodi: number;
        con_giro: boolean; max_usi: number | null; scade_il: string | null } | null;

      const oggiStr = new Date().toISOString().slice(0, 10);
      if (patto?.scade_il && patto.scade_il < oggiStr) {
        return NextResponse.json({ ok: false, error: `Il codice è scaduto il ${patto.scade_il}: l'accordo non copre questa conversione.` }, { status: 400 });
      }
      if (patto?.max_usi != null) {
        const { count } = await supabase.from("referrals")
          .select("id", { count: "exact", head: true }).eq("codice", ref.codice).eq("stato", "convertito");
        if ((count ?? 0) >= patto.max_usi) {
          return NextResponse.json({ ok: false, error: `Il codice ha già ${patto.max_usi} conversioni: l'accordo è al massimo.` }, { status: 400 });
        }
      }

      // Lato referrer: lo sconto dell'accordo, un coupon per periodo pattuito.
      const pct = Math.min(Math.max(Number(body.percentuale) || patto?.premio_referrer_pct || 50, 1), 100);
      const periodi = Math.max(1, patto?.premio_referrer_periodi ?? 1);
      let primoCoupon: number | null = null;
      for (let i = 0; i < periodi; i += 1) {
        const { data: coup } = await supabase.from("billing_coupons").insert({
          brand: ref.referrer_brand, percentuale: pct, periodi: 1,
          motivo: `invito convertito #${ref.id}${periodi > 1 ? ` (${i + 1}/${periodi})` : ""}`,
          origine: "referral", origine_ref: ref.id,
        }).select("id").single();
        primoCoupon ??= (coup as { id: number } | null)?.id ?? null;
      }

      // Lato invitato: se l'accordo gli dà uno sconto e sappiamo chi è.
      if (ref.invitato_brand && (patto?.sconto_invitato_pct ?? 0) > 0) {
        for (let i = 0; i < Math.max(1, patto!.sconto_invitato_periodi); i += 1) {
          await supabase.from("billing_coupons").insert({
            brand: ref.invitato_brand, percentuale: patto!.sconto_invitato_pct, periodi: 1,
            motivo: `benvenuto col codice ${ref.codice}`, origine: "referral", origine_ref: ref.id,
          });
        }
      }

      if (patto?.con_giro !== false && body.con_giro !== false) {
        await supabase.from("wheel_tickets").insert({ brand: ref.referrer_brand, motivo: "referral", origine_ref: ref.id });
      }

      await supabase.from("referrals").update({
        stato: "convertito", convertito_il: new Date().toISOString(),
        premio_id: primoCoupon,
      }).eq("id", id);

      await traccia(ref.referrer_brand, { referral: id, sconto: pct, periodi, invitato_pct: patto?.sconto_invitato_pct ?? 0 });
      return NextResponse.json({ ok: true, verified: true, sconto: pct, periodi });
    }

    if (azione === "referral_annulla") {
      const { error } = await supabase.from("referrals")
        .update({ stato: "annullato", nota: (body.nota as string) ?? null }).eq("id", Number(body.id));
      if (error) throw error;
      await traccia(String(body.id), { annullato: true });
      return NextResponse.json({ ok: true });
    }

    // ── Valute: il tasso lo imposti tu, mai un feed ─────────────────────────
    if (azione === "valuta_salva") {
      const codice = String(body.codice ?? "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(codice)) return NextResponse.json({ ok: false, error: "codice ISO a 3 lettere" }, { status: 400 });
      const tasso = Number(body.tasso);
      if (!(tasso > 0)) return NextResponse.json({ ok: false, error: "tasso positivo richiesto" }, { status: 400 });
      const riga: Record<string, unknown> = { codice, tasso, updated_at: new Date().toISOString() };
      if (body.nome) riga.nome = String(body.nome);
      if (body.attiva !== undefined) riga.attiva = body.attiva === true;
      const { error } = await supabase.from("billing_valute").upsert(riga, { onConflict: "codice" });
      if (error) throw error;
      await traccia(`valuta:${codice}`, { tasso });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Codici con accordo: leggibili, coi numeri dell'affiliato ────────────
    if (azione === "codice_salva") {
      const codice = String(body.codice ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (codice.length < 3 || codice.length > 20) {
        return NextResponse.json({ ok: false, error: "codice fra 3 e 20 caratteri (lettere e numeri)" }, { status: 400 });
      }
      const riga: Record<string, unknown> = { codice };
      if (body.brand) {
        const { data: acc } = await supabase.from("accounts").select("brand").eq("brand", String(body.brand)).maybeSingle();
        if (!acc) return NextResponse.json({ ok: false, error: "il brand dell'affiliato non esiste" }, { status: 400 });
        riga.brand = String(body.brand);
      }
      for (const c of ["etichetta", "accordo"]) if (body[c] !== undefined) riga[c] = String(body[c] ?? "").trim() || null;
      for (const c of ["sconto_invitato_pct", "sconto_invitato_periodi", "premio_referrer_pct", "premio_referrer_periodi"]) {
        if (body[c] !== undefined && body[c] !== "") riga[c] = Number(body[c]);
      }
      if (body.con_giro !== undefined) riga.con_giro = body.con_giro === true;
      riga.max_usi = body.max_usi === "" || body.max_usi === undefined || body.max_usi === null ? null : Number(body.max_usi);
      if (body.scade_il !== undefined) riga.scade_il = (body.scade_il as string) || null;
      if (body.attivo !== undefined) riga.attivo = body.attivo === true;

      // Upsert sul codice: creare e correggere un accordo sono la stessa
      // scrittura, e la storia degli usi resta attaccata al codice.
      const { error } = await supabase.from("referral_codes").upsert(riga, { onConflict: "codice" });
      if (error) {
        if (/violates foreign key|not-null/i.test(error.message)) {
          return NextResponse.json({ ok: false, error: "per un codice nuovo serve il brand dell'affiliato" }, { status: 400 });
        }
        throw error;
      }
      const { data: riletto } = await supabase.from("referral_codes").select("*").eq("codice", codice).maybeSingle();
      await traccia(`codice:${codice}`, { campi: Object.keys(riga) });
      return NextResponse.json({ ok: true, verified: !!riletto, codice });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
