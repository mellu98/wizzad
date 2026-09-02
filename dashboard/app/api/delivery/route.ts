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

    // Collegare le tappe alle procedure leggendo il codice dal titolo.
    //
    // «(0) Onboarding call» è la tappa 0: è un confronto deterministico, non
    // un'inferenza, e per quello si può fare in blocco. Quello che NON
    // comincia con «(numero)» resta da collegare a mano, e la risposta dice
    // quante ne ha agganciate invece di far credere di aver finito.
    if (azione === "collega_procedure") {
      const [tp, pg] = await Promise.all([
        supabase.from("del_tappe").select("id, codice, pagina_id").eq("brand", BRAND),
        supabase.from("kb_pagine").select("id, titolo").eq("brand", BRAND).eq("pubblicata", true),
      ]);
      const tappe = ((tp.data as { id: number; codice: string; pagina_id: number | null }[]) ?? []);
      const pagine = ((pg.data as { id: number; titolo: string }[]) ?? []);

      const perCodice = new Map<string, number>();
      for (const p of pagine) {
        const m = /^\s*\((\d+)\)/.exec(p.titolo);
        // Il primo che vince: due pagine per la stessa tappa sono un caso da
        // guardare a mano, non da risolvere a caso.
        if (m && !perCodice.has(m[1])) perCodice.set(m[1], p.id);
      }

      let collegate = 0;
      for (const t of tappe) {
        if (t.pagina_id) continue;
        const pagina = perCodice.get(t.codice);
        if (!pagina) continue;
        const { error } = await supabase.from("del_tappe")
          .update({ pagina_id: pagina }).eq("id", t.id).eq("brand", BRAND);
        if (!error) collegate += 1;
      }
      return NextResponse.json({ ok: true, collegate });
    }

    // ── I percorsi ──────────────────────────────────────────────────────
    //
    // Un percorso è una mappa di call. Ne esiste uno per linea di prodotto,
    // e le tappe si scrivono a mano: nessuno può indovinare come si consegna
    // un Brand Ready leggendo il percorso del mentorship.
    if (azione === "percorso_crea") {
      const codice = (testo("codice") ?? "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
      const nome = testo("nome");
      if (!codice || !nome) return NextResponse.json({ ok: false, error: "Servono codice e nome" }, { status: 400 });
      const { error } = await supabase.from("del_percorsi")
        .insert({ brand: BRAND, codice, nome, nota: testo("nota"), ordine: num("ordine") ?? 0 });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "percorso_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "nota"]) if (k in body) patch[k] = testo(k);
      const { error } = await supabase.from("del_percorsi").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "tappa_crea") {
      const codice = testo("codice");
      const nome = testo("nome");
      if (!codice || !nome) return NextResponse.json({ ok: false, error: "Servono codice e nome" }, { status: 400 });
      const percorso = testo("percorso") ?? "mentorship";
      // L'ordine non lo scrive nessuno a mano: è dove finisce quello che c'è.
      const { data: ultime } = await supabase.from("del_tappe")
        .select("ordine").eq("brand", BRAND).eq("percorso", percorso)
        .order("ordine", { ascending: false }).limit(1);
      const ordine = (((ultime as { ordine: number }[]) ?? [])[0]?.ordine ?? -1) + 1;
      const { error } = await supabase.from("del_tappe").insert({
        brand: BRAND, percorso, codice, nome,
        fase: testo("fase") ?? "A",
        tipo: testo("tipo") ?? "call",
        maturita: "in evoluzione",
        durata_min: num("durata_min") ?? 60,
        ordine,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // Una tappa si elimina solo se nessuna call ci si appoggia: cancellarla
    // sotto una call fatta renderebbe quella call senza tappa, cioè una call
    // che non si sa più a cosa serviva.
    if (azione === "tappa_elimina") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const { count } = await supabase.from("del_call")
        .select("id", { count: "exact", head: true }).eq("brand", BRAND).eq("tappa_id", id);
      if ((count ?? 0) > 0) {
        return NextResponse.json({
          ok: false,
          error: `Non si elimina: ${count} ${count === 1 ? "call è" : "call sono"} già registrate su questa tappa.`,
        }, { status: 409 });
      }
      const { error } = await supabase.from("del_tappe").delete().eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "tappa_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "criteri", "maturita", "percorso"]) if (k in body) patch[k] = testo(k);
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
        mansione: ["coach", "head_coach", "editor", "dfy", "ops"].includes(String(body.mansione))
          ? String(body.mansione) : "coach",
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
      for (const k of ["nome", "telefono", "livello", "stato", "note", "iniziato_il", "uscito_il", "mansione"]) {
        if (k in body) patch[k] = testo(k);
      }
      const { error } = await supabase.from("del_coach").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Le cose da fare del team ────────────────────────────────────────
    //
    // Una task assegnata dal capo nasce con `fonte = 'capo'`: chi la vede nel
    // proprio calendario deve sapere se se l'è data da solo o gliel'ha data
    // qualcuno. Sono due cose diverse, e trattarle uguale è come si perde la
    // differenza fra un impegno e un ordine.
    if (azione === "task_assegna") {
      const coach_id = num("coach_id");
      const titolo = testo("titolo");
      if (!coach_id || !titolo) {
        return NextResponse.json({ ok: false, error: "Servono la persona e il titolo" }, { status: 400 });
      }
      const { error } = await supabase.from("team_task").insert({
        brand: BRAND, coach_id, studente_id: num("studente_id"),
        titolo, dettaglio: testo("dettaglio"), scadenza: testo("scadenza"),
        fonte: "capo", creata_da: io.email,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "task_chiudi") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const { error } = await supabase.from("team_task").update({
        stato: body.stato === "annullata" ? "annullata" : "fatta",
        fatta_il: new Date().toISOString(), fatta_da: io.email,
      }).eq("id", id).eq("brand", BRAND);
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
          .select("id, role").eq("brand", BRAND).eq("account_id", accountId).ilike("email", coach.email).maybeSingle();
        const membro = gia as { id: number; role: string } | null;
        if (!membro) {
          const idt = await creaIdentita(coach.email);
          const { error: e2 } = await supabase.from("account_members")
            .insert({ brand: BRAND, account_id: accountId, email: coach.email, role: "coach" });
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
          .select("id, role").eq("brand", BRAND).eq("account_id", accountId).ilike("email", coach.email).maybeSingle();
        const membro = m as { id: number; role: string } | null;
        if (membro?.role === "coach") await supabase.from("account_members").delete().eq("brand", BRAND).eq("id", membro.id);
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
        livello: num("livello") ?? 1,
        tariffa_oraria: num("tariffa_oraria") ?? 20,
        upsell_pct: num("upsell_pct") ?? 2.5,
        dfy_pct: num("dfy_pct") ?? 10,
        garanzia_pct: num("garanzia_pct") ?? 50,
        bonus_recensione: num("bonus_recensione") ?? 25,
        bonus_recensione_video: num("bonus_recensione_video") ?? 75,
        soglia_call: num("soglia_call") ?? 10,
        soglia_punteggio: num("soglia_punteggio") ?? 8,
        nota: testo("nota"),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── I bonus, il DFY, le correzioni ──────────────────────────────────
    //
    // Un bonus matura quando ENTRANO i soldi, non quando si decide: l'upsell
    // al pagamento del Pack nuovo, il DFY all'incasso. Per questo la data si
    // scrive a mano e non è «oggi» di default nel calcolo.
    //
    // Per upsell e DFY si scrive la BASE e la percentuale la mette il
    // contratto in vigore: così il conto si rifà a distanza di mesi, e
    // ritoccare una percentuale domani non riscrive quello che è già maturato.
    if (azione === "bonus") {
      const coach_id = num("coach_id");
      const tipo = String(body.tipo ?? "");
      const maturato_il = testo("maturato_il");
      if (!coach_id || !maturato_il) {
        return NextResponse.json({ ok: false, error: "Servono coach e data di maturazione" }, { status: 400 });
      }
      if (!["upsell", "dfy", "recensione", "recensione_video", "garanzia_estesa", "correzione"].includes(tipo)) {
        return NextResponse.json({ ok: false, error: "Tipo di bonus non riconosciuto" }, { status: 400 });
      }

      const { data: ctr } = await supabase.from("del_contratti")
        .select("upsell_pct, dfy_pct, bonus_recensione, bonus_recensione_video")
        .eq("brand", BRAND).eq("coach_id", coach_id).lte("valid_from", maturato_il)
        .order("valid_from", { ascending: false }).limit(1).maybeSingle();
      const c = ctr as { upsell_pct: number; dfy_pct: number;
                         bonus_recensione: number; bonus_recensione_video: number } | null;

      const base = num("base");
      const forzato = num("importo");
      const importo = forzato ?? (
        tipo === "upsell" ? Math.round((base ?? 0) * ((c?.upsell_pct ?? 2.5) / 100) * 100) / 100
        : tipo === "dfy" ? Math.round((base ?? 0) * ((c?.dfy_pct ?? 10) / 100) * 100) / 100
        // Scritta e video non si sommano: il secondo importo SOSTITUISCE il
        // primo, ed è la lettura sbagliata che viene naturale.
        : tipo === "recensione" ? (c?.bonus_recensione ?? 25)
        : tipo === "recensione_video" ? (c?.bonus_recensione_video ?? 75)
        : 0
      );
      if (!importo && tipo !== "correzione") {
        return NextResponse.json({ ok: false, error: "L'importo esce zero: serve la base, o scrivilo a mano." }, { status: 400 });
      }

      const { error } = await supabase.from("del_bonus").insert({
        brand: BRAND, coach_id, studente_id: num("studente_id"),
        tipo, base, importo, maturato_il, nota: testo("nota"),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true, importo });
    }

    // ── L'assegnazione di un cliente a un coach ─────────────────────────
    //
    // È la riga che fa maturare la tranche 1. Non è una colonna su
    // `del_studenti` perché un cliente può passare di mano: la tranche 1
    // l'ha presa il primo coach, la 2 la prende chi porta a casa il percorso.
    if (azione === "assegna") {
      const studente_id = num("studente_id"), coach_id = num("coach_id");
      const assegnato_il = testo("assegnato_il") ?? new Date().toISOString().slice(0, 10);
      if (!studente_id || !coach_id) {
        return NextResponse.json({ ok: false, error: "Servono studente e coach" }, { status: 400 });
      }
      const { error } = await supabase.from("del_assegnazioni").insert({
        brand: BRAND, studente_id, coach_id, assegnato_il, nota: testo("nota"),
      });
      if (error) throw error;
      // Lo studente segue l'assegnazione: sono due fatti dello stesso gesto.
      await supabase.from("del_studenti").update({ coach_id })
        .eq("brand", BRAND).eq("id", studente_id);
      return NextResponse.json({ ok: true });
    }

    if (azione === "assegnazione_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["ultima_sessione_il", "final_review_il", "stato", "nota"]) if (k in body) patch[k] = testo(k);
      if ("sessioni_erogate" in body) patch.sessioni_erogate = num("sessioni_erogate") ?? 0;
      if ("handover_ok" in body) patch.handover_ok = body.handover_ok === true;
      if ("garanzia_estesa" in body) patch.garanzia_estesa = body.garanzia_estesa === true;
      const { error } = await supabase.from("del_assegnazioni").update(patch)
        .eq("id", id).eq("brand", BRAND);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── La valutazione di una call ──────────────────────────────────────
    //
    // Tre criteri, dieci punti, ed è il conteggio che fa scattare il Livello
    // 2. La valuta chi supervisiona, non chi ha condotto: per questo sta qui
    // e non in `/api/coach`.
    if (azione === "valuta") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const dentro = (v: number | null, max: number) =>
        v === null ? null : Math.max(0, Math.min(max, Math.round(v)));
      const { error } = await supabase.from("del_call").update({
        punti_atteggiamento: dentro(num("punti_atteggiamento"), 3),
        punti_competenza: dentro(num("punti_competenza"), 3),
        punti_procedura: dentro(num("punti_procedura"), 4),
        criticita: body.criticita === true,
        autonomia: body.autonomia === "affiancata" ? "affiancata" : "autonoma",
        valutata_da: io.email, valutata_il: new Date().toISOString(),
      }).eq("id", id).eq("brand", BRAND);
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
      // Il pacchetto DEVE esistere in tabella. Il default scritto nel codice
      // era `6k_in_60`, un codice che in `del_pacchetti` non c'è più — e un
      // pacchetto che non esiste non fallisce: fa sparire le call incluse,
      // la fee del coach e la linea, cioè il percorso. Se non arriva niente
      // si prende il primo attivo, e se non ce n'è nessuno lo si dice.
      const { data: pks } = await supabase.from("del_pacchetti")
        .select("codice, linea").eq("brand", BRAND).eq("attivo", true).order("ordine");
      const disponibili = ((pks as { codice: string; linea: string | null }[]) ?? []);
      const chiesto = testo("pacchetto");
      const pacchetto = disponibili.find((p) => p.codice === chiesto)?.codice
        ?? disponibili[0]?.codice ?? null;
      if (!pacchetto) {
        return NextResponse.json(
          { ok: false, error: "Non c'è nessun pacchetto attivo: prima si aggiunge un pacchetto." },
          { status: 400 },
        );
      }

      const { data, error } = await supabase.from("del_studenti").insert({
        brand: BRAND, nome, email: testo("email"), whatsapp: testo("whatsapp"),
        pacchetto,
        profilo: body.profilo === "servizio" ? "servizio" : "dtc",
        coach_id: num("coach_id"), iniziato_il: testo("iniziato_il"), scade_il: testo("scade_il"),
        // Da dove comincia: vuoto è il caso normale, «dall'inizio».
        tappa_iniziale: testo("tappa_iniziale"),
        // Quante ne ha comprate lo sa chi vende, non il coach: è la riga che
        // rende il conteggio delle rimanenti un fatto e non una stima.
        consulenze_acquistate: num("consulenze_acquistate"),
      }).select("id").single();
      if (error) throw error;
      const nuovoId = (data as { id: number }).id;
      const coach = num("coach_id");
      if (coach) await apriAssegnazione(nuovoId, coach, BRAND);
      return NextResponse.json({ ok: true, id: nuovoId });
    }

    if (azione === "studente_salva") {
      const id = num("id");
      if (!id) return NextResponse.json({ ok: false, error: "id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["nome", "email", "whatsapp", "pacchetto", "profilo", "stato", "note",
                       "iniziato_il", "scade_il", "stadio", "tappa_iniziale",
                       "sito_url", "store_url", "drive_url", "gruppo_url", "skool_url"]) {
        if (k in body) patch[k] = testo(k);
      }
      if ("coach_id" in body) patch.coach_id = num("coach_id");
      if ("consulenze_acquistate" in body) patch.consulenze_acquistate = num("consulenze_acquistate");
      const { error } = await supabase.from("del_studenti").update(patch).eq("id", id).eq("brand", BRAND);
      if (error) throw error;

      // Assegnare un coach e far maturare la tranche 1 sono lo STESSO fatto:
      // erano due gesti, e il secondo si dimenticava. La riga nasce qui, una
      // volta per coppia — riassegnare allo stesso non ne crea una seconda.
      if ("coach_id" in body && patch.coach_id) await apriAssegnazione(id, Number(patch.coach_id), BRAND);
      return NextResponse.json({ ok: true });
    }

    // ── Le call ─────────────────────────────────────────────────────────
    if (azione === "call_crea") {
      const studente_id = num("studente_id"), quando = testo("quando");
      if (!studente_id || !quando) return NextResponse.json({ ok: false, error: "Servono studente e data" }, { status: 400 });
      // La tappa deve essere del percorso di questo cliente: una call di
      // «(2) Revisione prodotti» su un Brand Ready manda fuori strada il
      // conto delle call, la prossima tappa e la verifica.
      const fuori = await tappaDelPercorso(studente_id, num("tappa_id"), BRAND);
      if (fuori) return NextResponse.json({ ok: false, error: fuori }, { status: 400 });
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


/**
 * L'assegnazione di un cliente a un coach.
 *
 * È la riga che fa maturare la tranche 1, e nasce dal gesto che la causa —
 * mettere un coach su uno studente — invece di essere un secondo gesto che
 * si dimentica. Una per coppia: riassegnare allo stesso coach non produce
 * una seconda tranche.
 */
/**
 * La tappa appartiene al percorso di questo cliente?
 *
 * Restituisce il motivo del rifiuto, o `null` se va bene. Il menu mostra già
 * solo le tappe giuste, ma un id arriva dal browser: senza il controllo si
 * poteva registrare una call di «(2) Revisione prodotti» su un cliente Brand
 * Ready, dove quella tappa non esiste — e da lì il conto delle call, la
 * prossima tappa e la verifica guardavano tutti la mappa sbagliata.
 */
async function tappaDelPercorso(studente_id: number, tappa_id: number | null, brand: string): Promise<string | null> {
  if (!tappa_id) return null;
  const supabase = getServerSupabase();
  const [{ data: st }, { data: tp }] = await Promise.all([
    supabase.from("del_studenti").select("pacchetto").eq("brand", brand).eq("id", studente_id).maybeSingle(),
    supabase.from("del_tappe").select("percorso, codice").eq("brand", brand).eq("id", tappa_id).maybeSingle(),
  ]);
  const t = tp as { percorso: string | null; codice: string } | null;
  if (!t) return "Questa tappa non esiste.";
  const { data: pk } = await supabase.from("del_pacchetti")
    .select("linea").eq("brand", brand)
    .eq("codice", (st as { pacchetto: string } | null)?.pacchetto ?? "").maybeSingle();
  const linea = (pk as { linea: string | null } | null)?.linea ?? "mentorship";
  if ((t.percorso ?? "mentorship") !== linea) {
    return `La tappa (${t.codice}) è del percorso «${t.percorso ?? "mentorship"}», questo cliente sta su «${linea}».`;
  }
  return null;
}

async function apriAssegnazione(studente_id: number, coach_id: number, brand: string) {
  const supabase = getServerSupabase();
  const { data } = await supabase.from("del_assegnazioni")
    .select("id").eq("brand", brand).eq("studente_id", studente_id).eq("coach_id", coach_id)
    .maybeSingle();
  if (data) return;
  await supabase.from("del_assegnazioni").insert({
    brand, studente_id, coach_id,
    assegnato_il: new Date().toISOString().slice(0, 10),
  });
}
