import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { coachCorrente, mappa } from "@/lib/coach";
import { verificaCall } from "@/lib/delivery-verifica";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

// Le scritture del coach.
//
// Il confine è in cima e vale per tutte: **si può toccare solo uno studente
// proprio**. Non si controlla dopo aver letto il corpo della richiesta — si
// controlla prima, e l'id dello studente viene sempre verificato contro il
// `coach_id`, perché un id arriva dal browser e il browser lo scrive chi
// vuole.
//
// Quello che un coach NON può fare è altrettanto importante: non cambia
// quante consulenze ha comprato una persona (è il contratto, lo mette chi
// vende), non si assegna studenti, non tocca i compensi. Se potesse, la
// verifica del suo lavoro sarebbe scritta da lui.

async function mio(studenteId: number): Promise<{ brand: string; coachId: number; email: string } | null> {
  const io = await coachCorrente();
  if (!io) return null;
  const brand = await brandAttivo();
  const { data } = await getServerSupabase().from("del_studenti")
    .select("id").eq("brand", brand).eq("id", studenteId).eq("coach_id", io.coachId).maybeSingle();
  return data ? { brand, coachId: io.coachId, email: io.email } : null;
}

export async function POST(req: Request) {
  const io = await coachCorrente();
  if (!io) {
    return NextResponse.json({ ok: false, error: "Questa area è dei coach abilitati." }, { status: 403 });
  }

  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const testo = (k: string) => { const v = body[k]; return typeof v === "string" && v.trim() ? v.trim() : null; };
  const num = (k: string) => { const v = Number(body[k]); return Number.isFinite(v) ? v : null; };

  try {
    const studenteId = num("studente_id");

    // ── Carico una call che ho fatto ────────────────────────────────────
    //
    // Il gesto centrale di questa pagina, e uno solo: link Fathom, tappa,
    // trascrizione. La verifica parte da sola — caricare senza verificare
    // lascia una trascrizione in un cassetto, che è il posto in cui il
    // controllo smette di esistere.
    if (azione === "call_carica") {
      if (!studenteId || !(await mio(studenteId))) {
        return NextResponse.json({ ok: false, error: "Questo studente non è tuo." }, { status: 403 });
      }
      const BRAND = await brandAttivo();
      const quando = testo("quando");
      if (!quando) return NextResponse.json({ ok: false, error: "Serve la data della call" }, { status: 400 });

      const { data: c, error } = await supabase.from("del_call").insert({
        brand: BRAND, studente_id: studenteId, coach_id: io.coachId,
        tappa_id: num("tappa_id"), quando, durata_min: num("durata_min"),
        stato: "fatta", fathom_url: testo("fathom_url"),
        registrazione: testo("fathom_url"), note: testo("note"),
        recap_inviato: body.recap_inviato === true,
        caricata_da: io.email,
      }).select("id").single();
      if (error) throw error;
      const callId = (c as { id: number }).id;

      const trascrizione = typeof body.trascrizione === "string" ? body.trascrizione.trim() : "";
      if (trascrizione.length < 200) {
        return NextResponse.json({
          ok: true, call: callId, verificata: false,
          nota: "Call registrata. Senza trascrizione non c'è niente da verificare: incollala quando ce l'hai.",
        });
      }

      const { error: errT } = await supabase.from("del_trascrizioni").insert({
        brand: BRAND, call_id: callId, studente_id: studenteId, coach_id: io.coachId,
        titolo: testo("titolo"), quando: quando.slice(0, 10), testo: trascrizione,
      });
      if (errT) throw errT;

      const v = await verificaCall(callId);
      return NextResponse.json(v.ok
        ? { ok: true, call: callId, verificata: true, verifica: v.verifica }
        : { ok: true, call: callId, verificata: false, nota: `Call registrata, verifica non riuscita: ${v.error}` });
    }

    if (azione === "verifica") {
      const callId = num("call_id");
      if (!callId) return NextResponse.json({ ok: false, error: "call_id mancante" }, { status: 400 });
      const BRAND = await brandAttivo();
      // Anche qui: la call deve essere mia, non solo esistere.
      const { data } = await supabase.from("del_call")
        .select("id").eq("brand", BRAND).eq("id", callId).eq("coach_id", io.coachId).maybeSingle();
      if (!data) return NextResponse.json({ ok: false, error: "Questa call non è tua." }, { status: 403 });
      const v = await verificaCall(callId);
      return NextResponse.json(v.ok ? { ok: true, verifica: v.verifica } : { ok: false, error: v.error },
                               { status: v.ok ? 200 : 500 });
    }

    // ── Fisso la prossima ───────────────────────────────────────────────
    /**
     * La tappa deve essere del percorso di QUESTO studente.
     *
     * Il menu delle tappe mostra già solo le sue, ma un id arriva dal
     * browser: senza questo controllo si poteva mettere una call di
     * «(2) Revisione prodotti» su un cliente Brand Ready, dove quella tappa
     * non esiste — e da lì in poi il conto delle call, la prossima tappa e
     * la verifica della trascrizione guardavano tutti la mappa sbagliata.
     */
    const tappaSuaOppureNo = async (studente: number, tappaId: number | null): Promise<string | null> => {
      if (!tappaId) return null;
      const b = await brandAttivo();
      const [{ data: st }, { data: tp }] = await Promise.all([
        supabase.from("del_studenti").select("pacchetto").eq("brand", b).eq("id", studente).maybeSingle(),
        supabase.from("del_tappe").select("percorso, codice, nome").eq("brand", b).eq("id", tappaId).maybeSingle(),
      ]);
      const t = tp as { percorso: string | null; codice: string; nome: string } | null;
      if (!t) return "Questa tappa non esiste.";
      const { data: pk } = await supabase.from("del_pacchetti")
        .select("linea").eq("brand", b).eq("codice", (st as { pacchetto: string } | null)?.pacchetto ?? "").maybeSingle();
      const linea = (pk as { linea: string | null } | null)?.linea ?? "mentorship";
      if ((t.percorso ?? "mentorship") !== linea) {
        return `La tappa (${t.codice}) è del percorso «${t.percorso ?? "mentorship"}», questo cliente sta su «${linea}».`;
      }
      return null;
    };

    if (azione === "call_programma") {
      if (!studenteId || !(await mio(studenteId))) {
        return NextResponse.json({ ok: false, error: "Questo studente non è tuo." }, { status: 403 });
      }
      const quando = testo("quando");
      if (!quando) return NextResponse.json({ ok: false, error: "Serve la data" }, { status: 400 });
      const fuori = await tappaSuaOppureNo(studenteId, num("tappa_id"));
      if (fuori) return NextResponse.json({ ok: false, error: fuori }, { status: 400 });
      const { error } = await supabase.from("del_call").insert({
        brand: await brandAttivo(), studente_id: studenteId, coach_id: io.coachId,
        tappa_id: num("tappa_id"), quando, stato: "programmata", caricata_da: io.email,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── La roba del cliente ─────────────────────────────────────────────
    //
    // Sito, store, cartella, gruppo: un coach nuovo che eredita uno studente
    // deve trovarla, non chiederla. Per questo la scrive chi la incontra.
    if (azione === "materiali") {
      if (!studenteId || !(await mio(studenteId))) {
        return NextResponse.json({ ok: false, error: "Questo studente non è tuo." }, { status: 403 });
      }
      const patch: Record<string, unknown> = {};
      for (const k of ["sito_url", "store_url", "drive_url", "gruppo_url", "skool_url", "note", "stadio"]) {
        if (k in body) patch[k] = testo(k);
      }
      if (!Object.keys(patch).length) return NextResponse.json({ ok: true });
      const { error } = await supabase.from("del_studenti").update(patch)
        .eq("brand", await brandAttivo()).eq("id", studenteId).eq("coach_id", io.coachId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "call_salva") {
      const callId = num("call_id");
      if (!callId) return NextResponse.json({ ok: false, error: "call_id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["quando", "stato", "gate_esito", "fathom_url", "note"]) if (k in body) patch[k] = testo(k);
      if ("tappa_id" in body) {
        const { data: c } = await supabase.from("del_call")
          .select("studente_id").eq("brand", await brandAttivo()).eq("id", callId).maybeSingle();
        const sid = (c as { studente_id: number | null } | null)?.studente_id ?? null;
        if (sid) {
          const fuori = await tappaSuaOppureNo(sid, num("tappa_id"));
          if (fuori) return NextResponse.json({ ok: false, error: fuori }, { status: 400 });
        }
        patch.tappa_id = num("tappa_id");
      }
      if ("durata_min" in body) patch.durata_min = num("durata_min");
      if ("recap_inviato" in body) patch.recap_inviato = body.recap_inviato === true;
      if (patch.fathom_url) patch.registrazione = patch.fathom_url;
      const { error } = await supabase.from("del_call").update(patch)
        .eq("brand", await brandAttivo()).eq("id", callId).eq("coach_id", io.coachId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Le cose da fare ─────────────────────────────────────────────────
    //
    // Un coach chiude le proprie e ne apre di sue. Non tocca quelle di
    // nessun altro: il filtro sul `coach_id` sta nella WHERE, non nella
    // lettura — un id arriva dal browser.
    if (azione === "task_chiudi" || azione === "task_riapri") {
      const id = num("task_id");
      if (!id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });
      const chiusa = azione === "task_chiudi";
      const { error } = await supabase.from("team_task").update({
        stato: chiusa ? "fatta" : "aperta",
        fatta_il: chiusa ? new Date().toISOString() : null,
        fatta_da: chiusa ? io.email : null,
      }).eq("id", id).eq("brand", await brandAttivo()).eq("coach_id", io.coachId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // Modificare una task: titolo, data, dettaglio. Sulla riga, senza aprire
    // niente — spostare una scadenza è il gesto più frequente di tutti, e se
    // costa una pagina non si fa e la data resta sbagliata.
    if (azione === "task_salva") {
      const id = num("task_id");
      if (!id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });
      const patch: Record<string, unknown> = {};
      for (const k of ["titolo", "dettaglio", "scadenza"]) if (k in body) patch[k] = testo(k);
      if ("studente_id" in body) {
        // Come alla creazione: uno studente altrui non entra in una task
        // propria. Il controllo va rifatto qui, o si aggira modificando.
        if (studenteId && !(await mio(studenteId))) {
          return NextResponse.json({ ok: false, error: "Questo studente non è tuo." }, { status: 403 });
        }
        patch.studente_id = studenteId;
      }
      if (!Object.keys(patch).length) return NextResponse.json({ ok: true });
      const { error } = await supabase.from("team_task").update(patch)
        .eq("id", id).eq("brand", await brandAttivo()).eq("coach_id", io.coachId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // Si annulla, non si cancella: una task chiusa e una mai esistita non
    // sono la stessa cosa, e quella del capo deve restare visibile.
    if (azione === "task_annulla") {
      const id = num("task_id");
      if (!id) return NextResponse.json({ ok: false, error: "task_id mancante" }, { status: 400 });
      const { error } = await supabase.from("team_task")
        .update({ stato: "annullata", fatta_il: new Date().toISOString(), fatta_da: io.email })
        .eq("id", id).eq("brand", await brandAttivo()).eq("coach_id", io.coachId);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (azione === "task_crea") {
      const titolo = testo("titolo");
      if (!titolo) return NextResponse.json({ ok: false, error: "Serve il titolo" }, { status: 400 });
      // Uno studente altrui non entra in una task propria.
      if (studenteId && !(await mio(studenteId))) {
        return NextResponse.json({ ok: false, error: "Questo studente non è tuo." }, { status: 403 });
      }
      const { error } = await supabase.from("team_task").insert({
        brand: await brandAttivo(), coach_id: io.coachId, studente_id: studenteId,
        titolo, dettaglio: testo("dettaglio"), scadenza: testo("scadenza"),
        // Se la apre lui, è una promessa che si è dato da solo.
        fonte: "promessa", creata_da: io.email,
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // La mappa, per riempire il menu delle tappe senza una seconda rotta.
    if (azione === "tappe") {
      const m = await mappa();
      return NextResponse.json({ ok: true, tappe: m.righe });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
