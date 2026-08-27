import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { seminaPercorso } from "@/lib/delivery";
import { creaIdentita } from "@/lib/identita";
import { registra, ipDi } from "@/lib/audit";
import { leggiTrascrizione } from "@/lib/delivery-lettura";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Il delivery: scritture.
//
// Tutto quello che sta qui dentro riguarda persone che lavorano — coach,
// studenti, compensi — ed è la macchina di chi CONSEGNA il servizio, non una
// funzione che un cliente compra. Resta al superadmin. Un ospite invitato
// alle procedure non arriva nemmeno a questa rotta: lo ferma il middleware,
// che sta davanti a tutto.

async function guardia() {
  const io = await utenteCorrente();
  return io?.ruolo === "superadmin" ? io : null;
}

export async function POST(req: Request) {
  const io = await guardia();
  if (!io) return NextResponse.json({ ok: false, error: "Il delivery si gestisce dalla plancia." }, { status: 403 });

  const BRAND = await brandAttivo();
  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const testo = (k: string) => { const v = body[k]; return typeof v === "string" && v.trim() ? v.trim() : null; };
  const num = (k: string) => { const v = Number(body[k]); return Number.isFinite(v) ? v : null; };

  try {
    // ── La mappa ────────────────────────────────────────────────────────
    if (azione === "semina") {
      const n = await seminaPercorso(BRAND);
      return NextResponse.json({ ok: true, tappe: n, nota: n === 0 ? "La mappa c'era già: non è stata toccata." : null });
    }

    if (azione === "tappa_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "criteri", "maturita"]) if (k in body) patch[k] = testo(k);
      for (const k of ["settimana_da", "settimana_a", "durata_min", "pagina_id"]) if (k in body) patch[k] = num(k);
      const { error } = await supabase.from("del_tappe").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── I coach ─────────────────────────────────────────────────────────
    if (azione === "coach_crea") {
      const nome = testo("nome"), email = testo("email");
      if (!nome || !email) return NextResponse.json({ ok: false, error: "Servono nome ed email" }, { status: 400 });
      const { data, error } = await supabase.from("del_coach").insert({
        brand: BRAND, nome, email: email.toLowerCase(), telefono: testo("telefono"),
        livello: testo("livello") ?? "in formazione", iniziato_il: testo("iniziato_il"),
      }).select("id").single();
      if (error) {
        if (error.code === "23505") return NextResponse.json({ ok: false, error: "Questo coach c'è già." }, { status: 409 });
        throw error;
      }
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "coach_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "telefono", "livello", "stato", "note", "iniziato_il", "uscito_il"]) {
        if (k in body) patch[k] = testo(k);
      }
      const { error } = await supabase.from("del_coach").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── L'accesso del coach ─────────────────────────────────────────────
    //
    // Due chiavi, e servono entrambe: il ruolo `coach` in `account_members`
    // è la porta, `del_coach.accesso` è l'interruttore. Tenerle separate
    // serve a spegnere qualcuno con un clic senza cancellargli il posto —
    // un coach in pausa non è un coach licenziato, e ricrearlo da zero
    // significherebbe perdere la storia delle sue call.
    if (azione === "accesso") {
      const id = num("id");
      const acceso = body.acceso === true;
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });

      const { data: cRaw } = await supabase.from("del_coach")
        .select("id, nome, email").eq("brand", BRAND).eq("id", id).maybeSingle();
      const coach = cRaw as { id: number; nome: string; email: string } | null;
      if (!coach) return NextResponse.json({ ok: false, error: "Coach inesistente" }, { status: 404 });

      const { error } = await supabase.from("del_coach")
        .update({ accesso: acceso }).eq("id", id).eq("brand", BRAND);
      if (error) throw error;

      const { data: acc } = await supabase.from("accounts").select("id").eq("brand", BRAND).maybeSingle();
      const accountId = (acc as { id: string } | null)?.id;
      let porta: { posto?: string; password?: string; nota?: string } = {};

      if (acceso && accountId) {
        const { data: gia } = await supabase.from("account_members")
          .select("id, role").eq("account_id", accountId).ilike("email", coach.email).maybeSingle();
        const membro = gia as { id: number; role: string } | null;
        if (!membro) {
          const idt = await creaIdentita(coach.email);
          const { error: e2 } = await supabase.from("account_members")
            .insert({ account_id: accountId, email: coach.email, role: "coach" });
          if (e2) porta = { nota: `Accesso acceso, posto non creato: ${e2.message}` };
          else porta = idt.password
            ? { posto: "creato", password: idt.password }
            : { posto: "creato", nota: "Aveva già una password: entra con quella." };
        } else if (membro.role !== "coach" && membro.role !== "superadmin") {
          // Chi ha già un posto più alto lo tiene: promuovere a coach un
          // owner gli toglierebbe il suo account.
          porta = { posto: "esisteva", nota: `Ha già un posto come ${membro.role}: quello vince.` };
        } else {
          porta = { posto: "esisteva" };
        }
      }

      // Spegnere toglie anche il posto, se era solo da coach: lasciarlo
      // significherebbe credenziali buone su una pagina che dice «accesso
      // non attivo», cioè un accesso che sembra chiuso e non lo è del tutto.
      if (!acceso && accountId) {
        const { data: m } = await supabase.from("account_members")
          .select("id, role").eq("account_id", accountId).ilike("email", coach.email).maybeSingle();
        const membro = m as { id: number; role: string } | null;
        if (membro?.role === "coach") await supabase.from("account_members").delete().eq("id", membro.id);
      }

      await registra({
        brand: BRAND, attore: io.email, ruolo: io.ruolo,
        azione: acceso ? "coach_acceso" : "coach_spento",
        oggetto: `${coach.nome} · ${coach.email}`, ip: ipDi(req),
      });
      return NextResponse.json({ ok: true, email: coach.email, ...porta });
    }

    // ── Il contratto ────────────────────────────────────────────────────
    //
    // Non si modifica: se ne apre uno nuovo e si chiude il precedente il
    // giorno prima. È la stessa regola di `cost_rules` — il compenso si
    // ricalcola, quindi cambiare una tariffa in luogo riscriverebbe anche
    // quello che si doveva sei mesi fa.
    if (azione === "contratto_crea") {
      const coach_id = num("coach_id"), valid_from = testo("valid_from");
      if (!coach_id || !valid_from) return NextResponse.json({ ok: false, error: "Servono coach e data di partenza" }, { status: 400 });

      const giornoPrima = new Date(valid_from + "T00:00:00Z");
      giornoPrima.setUTCDate(giornoPrima.getUTCDate() - 1);
      const { error: errChiudi } = await supabase.from("del_contratti")
        .update({ valid_to: giornoPrima.toISOString().slice(0, 10) })
        .eq("brand", BRAND).eq("coach_id", coach_id).is("valid_to", null);
      if (errChiudi) throw errChiudi;

      const { error } = await supabase.from("del_contratti").insert({
        brand: BRAND, coach_id, valid_from,
        fisso_mensile: num("fisso_mensile") ?? 0,
        per_call: num("per_call") ?? 0,
        per_studente_mese: num("per_studente_mese") ?? 0,
        bonus_gate: num("bonus_gate") ?? 0,
        bonus_completamento: num("bonus_completamento") ?? 0,
        nota: testo("nota"),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "pagamento") {
      const coach_id = num("coach_id"), importo = num("importo"), mese = testo("mese");
      if (!coach_id || importo === null || !mese) {
        return NextResponse.json({ ok: false, error: "Servono coach, mese e importo" }, { status: 400 });
      }
      const { error } = await supabase.from("del_pagamenti").insert({
        brand: BRAND, coach_id, mese, importo,
        pagato_il: testo("pagato_il") ?? new Date().toISOString().slice(0, 10),
        nota: testo("nota"),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Gli studenti ────────────────────────────────────────────────────
    if (azione === "studente_crea") {
      const nome = testo("nome");
      if (!nome) return NextResponse.json({ ok: false, error: "Serve il nome" }, { status: 400 });
      const { data, error } = await supabase.from("del_studenti").insert({
        brand: BRAND, nome, email: testo("email"), whatsapp: testo("whatsapp"),
        pacchetto: testo("pacchetto") ?? "6k_in_60",
        profilo: body.profilo === "servizio" ? "servizio" : "dtc",
        coach_id: num("coach_id"), iniziato_il: testo("iniziato_il"), scade_il: testo("scade_il"),
        // Quante ne ha comprate lo sa chi vende, non il coach: è la riga che
        // rende il conteggio delle rimanenti un fatto e non una stima.
        consulenze_acquistate: num("consulenze_acquistate"),
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "studente_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "email", "whatsapp", "pacchetto", "profilo", "stato", "note",
                       "iniziato_il", "scade_il", "stadio",
                       "sito_url", "store_url", "drive_url", "gruppo_url", "skool_url"]) {
        if (k in body) patch[k] = testo(k);
      }
      if ("coach_id" in body) patch.coach_id = num("coach_id");
      if ("consulenze_acquistate" in body) patch.consulenze_acquistate = num("consulenze_acquistate");
      const { error } = await supabase.from("del_studenti").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Le call ─────────────────────────────────────────────────────────
    if (azione === "call_crea") {
      const studente_id = num("studente_id"), quando = testo("quando");
      if (!studente_id || !quando) return NextResponse.json({ ok: false, error: "Servono studente e data" }, { status: 400 });
      const { data, error } = await supabase.from("del_call").insert({
        brand: BRAND, studente_id, quando,
        coach_id: num("coach_id"), tappa_id: num("tappa_id"),
        durata_min: num("durata_min"), stato: testo("stato") ?? "programmata",
        registrazione: testo("registrazione"), note: testo("note"),
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "call_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["quando", "stato", "gate_esito", "registrazione", "note"]) if (k in body) patch[k] = testo(k);
      for (const k of ["coach_id", "tappa_id", "durata_min"]) if (k in body) patch[k] = num(k);
      if ("recap_inviato" in body) patch.recap_inviato = body.recap_inviato === true;
      const { error } = await supabase.from("del_call").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Le trascrizioni ─────────────────────────────────────────────────
    if (azione === "trascrizione_crea") {
      const testoCall = typeof body.testo === "string" ? body.testo.trim() : "";
      if (testoCall.length < 200) {
        return NextResponse.json({ ok: false, error: "La trascrizione è troppo corta per dire qualcosa: incollala per intero." }, { status: 400 });
      }
      const { data, error } = await supabase.from("del_trascrizioni").insert({
        brand: BRAND, testo: testoCall, titolo: testo("titolo"), quando: testo("quando"),
        call_id: num("call_id"), studente_id: num("studente_id"), coach_id: num("coach_id"),
      }).select("id").single();
      if (error) throw error;
      return NextResponse.json({ ok: true, id: (data as { id: number }).id });
    }

    if (azione === "leggi") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const r = await leggiTrascrizione(id);
      return NextResponse.json(r.ok ? { ok: true, lettura: r.lettura, proposte: r.proposte } : { ok: false, error: r.error },
                               { status: r.ok ? 200 : 500 });
    }

    // ── Le proposte di integrazione ─────────────────────────────────────
    //
    // Decidere è un atto di una persona: resta scritto chi e quando.
    if (azione === "integrazione_decidi") {
      const id = num("id");
      const stato = body.stato === "applicata" ? "applicata" : body.stato === "rifiutata" ? "rifiutata" : null;
      if (!id || !stato) return NextResponse.json({ ok: false, error: "Serve l'esito" }, { status: 400 });
      const { error } = await supabase.from("del_integrazioni")
        .update({ stato, deciso_da: io.email, deciso_il: new Date().toISOString() })
        .eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
