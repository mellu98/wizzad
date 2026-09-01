import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { verificaFirma, EVENTI, primo, importo, type EventoWhop } from "@/lib/whop";
import { accredita, intentiAperti } from "@/lib/crediti";
import { abbinaIntento } from "@/lib/crediti-conti";

export const dynamic = "force-dynamic";

// Il webhook di Whop: da qui entrano i soldi.
//
// Quattro regole, e nessuna è opzionale su una rotta che accredita valore:
//
//   1. **si legge il corpo GREZZO.** La firma copre i byte esatti: farne il
//      parse e poi ri-serializzare cambia spazi e ordine, e la verifica salta;
//   2. **nessuna firma, nessuna azione.** Senza segreto configurato la rotta
//      rifiuta invece di fidarsi: una rotta di pagamento aperta è un rubinetto;
//   3. **si deduplica su `webhook-id`.** Whop consegna almeno una volta, quindi
//      lo stesso pagamento arriva due volte prima o poi. Senza dedup, il
//      cliente riceve il doppio dei crediti;
//   4. **un evento che non sappiamo gestire viene comunque registrato.** È così
//      che si scopre che Whop ha cambiato nome a un evento — invece di
//      accorgersene dai rinnovi che smettono di arrivare.
//
// La rotta risponde 200 anche quando ignora un evento: un 500 fa ritentare
// Whop all'infinito per un evento che non ci riguarda.

/** Il segreto sta solo lato server, e la rotta non parte senza. */
function segreto(): string {
  return process.env.WHOP_WEBHOOK_SECRET ?? "";
}

export async function POST(req: Request) {
  const corpo = await req.text();
  const h = req.headers;
  const id = h.get("webhook-id");

  const firma = verificaFirma({
    segreto: segreto(), corpo, id,
    timestamp: h.get("webhook-timestamp"),
    firma: h.get("webhook-signature"),
  });
  if (!firma.ok) {
    // Il motivo resta nei log del server, non nella risposta: dire a chi bussa
    // *perché* la firma non va bene è un aiuto a chi sta provando.
    console.error("[whop] firma rifiutata:", firma.motivo);
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let evento: EventoWhop;
  try { evento = JSON.parse(corpo) as EventoWhop; }
  catch { return NextResponse.json({ ok: false, error: "JSON non valido" }, { status: 400 }); }

  const supabase = getServerSupabase();
  const tipo = String(evento.type ?? "sconosciuto");
  const chiave = id ?? `${tipo}:${evento.id ?? Date.now()}`;

  // La deduplica è l'insert stesso: se la chiave c'è già, l'evento è vecchio.
  const { error: dup } = await supabase.from("whop_eventi")
    .insert({ webhook_id: chiave, tipo, payload: evento as unknown as Record<string, unknown> });
  if (dup) {
    if (/duplicate key|unique/i.test(dup.message)) {
      return NextResponse.json({ ok: true, gia_visto: true });
    }
    return NextResponse.json({ ok: false, error: dup.message }, { status: 500 });
  }

  const chiudi = (esito: string, errore?: string | null, brand?: string | null) =>
    supabase.from("whop_eventi").update({ esito, errore: errore ?? null, brand: brand ?? null }).eq("webhook_id", chiave);

  try {
    const d = evento.data ?? {};
    // Whop cambia forma fra versioni dell'API: si prova più di un percorso
    // invece di dare per scontato quello di oggi.
    const membership = primo(d, "id", "membership.id", "membership_id");
    const email = (primo(d, "user.email", "email", "user_email") ?? "").toLowerCase();
    const prodotto = primo(d, "plan_id", "plan.id", "product_id", "product.id", "access_pass_id");

    // Chi è: prima l'abbinamento già fatto, poi l'email di un membro.
    const perMembership = membership
      ? (await supabase.from("accounts").select("brand").eq("whop_membership_id", membership).maybeSingle()).data
      : null;
    let brand = (perMembership as { brand: string } | null)?.brand ?? null;
    if (!brand && email) {
      const { data: m } = await supabase.from("account_members")
        .select("brand").eq("email", email).limit(1).maybeSingle();
      brand = (m as { brand: string } | null)?.brand ?? null;
    }

    if (!brand) {
      // Non si inventa un account. L'evento resta in tabella, marcato: il
      // superadmin lo abbina a mano e nulla è andato perso.
      await chiudi("da_abbinare", `nessun account per ${email || membership || "evento senza riferimenti"}`);
      return NextResponse.json({ ok: true, da_abbinare: true });
    }

    // Cosa vende questo prodotto su Whop: sta in tabella, così aggiungerne uno
    // non è un deploy.
    const { data: mappa } = prodotto
      ? await supabase.from("whop_prodotti").select("*").eq("whop_id", prodotto).maybeSingle()
      : { data: null };
    const map = mappa as { tipo: string; target: string } | null;

    if (tipo === EVENTI.PAGAMENTO) {
      const pagato = importo(d, "final_amount", "amount", "subtotal") ?? 0;
      const ref = primo(d, "id", "payment_id", "receipt_id");

      if (map?.tipo === "crediti") {
        // Ricarica crediti: il valore accreditato viene dal LISTINO, non
        // dall'importo pagato. Il ricarico sta nella differenza fra i due, ed è
        // il motivo per cui il pacchetto esiste.
        const { data: pack } = await supabase.from("credit_packs")
          .select("slug, valore_eur, prezzo_eur").eq("slug", map.target).maybeSingle();
        const p = pack as { slug: string; valore_eur: number; prezzo_eur: number } | null;
        if (!p) { await chiudi("errore", `pacchetto ${map.target} inesistente`, brand); return NextResponse.json({ ok: true }); }

        // L'INTENTO che ha aperto questo checkout. Il cliente ha premuto
        // «Ricarica» sul nostro sito e quella riga esiste gia': va CHIUSA, non
        // affiancata da una seconda. Se il riferimento e' tornato indietro
        // l'aggancio e' una prova; altrimenti resta l'ipotesi piu' recente
        // dello stesso brand per lo stesso pacchetto, dichiarata come tale.
        const rifNostro = primo(d, "metadata.rif", "metadata.riferimento", "rif") ?? null;
        const agganciato = abbinaIntento(
          { brand, pack_slug: p.slug, riferimento: rifNostro, quando: new Date().toISOString() },
          await intentiAperti(brand),
        );
        if (agganciato) {
          await supabase.from("credit_orders").update({
            stato: "pagato", chiuso_come: agganciato.come, chiuso_il: new Date().toISOString(),
            provider_ref: ref, prezzo_eur: pagato || p.prezzo_eur,
          }).eq("id", agganciato.id).eq("stato", "iniziato");
          await accredita({
            brand, importo: p.valore_eur, tipo: "acquisto",
            orderId: agganciato.id, nota: `Whop · ${p.slug}`,
          });
          await chiudi("crediti_accreditati", null, brand);
          return NextResponse.json({ ok: true, accreditato: p.valore_eur, intento: agganciato.come });
        }

        // Nessun intento: il pagamento e' partito da fuori (un link diretto, un
        // rinnovo). Nasce la sua riga, e il fatto che non ci sia un intento
        // resta scritto invece di essere indistinguibile da uno chiuso.
        const { data: ordine, error: eo } = await supabase.from("credit_orders").insert({
          brand, pack_slug: p.slug, prezzo_eur: pagato || p.prezzo_eur,
          valore_eur: p.valore_eur, provider: "whop", provider_ref: ref, stato: "pagato",
          chiuso_il: new Date().toISOString(),
          nota: "pagamento senza intento: non e' partito dalla pagina Crediti",
        }).select("id").single();
        // Ordine già registrato: l'evento è una ripetizione arrivata con un
        // `webhook-id` nuovo. Non si accredita due volte.
        if (eo) {
          if (/duplicate key|unique/i.test(eo.message)) { await chiudi("gia_registrato", null, brand); return NextResponse.json({ ok: true }); }
          throw eo;
        }
        await accredita({
          brand, importo: p.valore_eur, tipo: "acquisto",
          orderId: (ordine as { id: number }).id, nota: `Whop · ${p.slug}`,
        });
        await chiudi("crediti_accreditati", null, brand);
        return NextResponse.json({ ok: true, accreditato: p.valore_eur });
      }

      // Pagamento di abbonamento: il rinnovo è avvenuto, la prova è finita.
      await supabase.from("accounts").update({
        pagamento_stato: "attivo", pagamento_metodo: "whop",
        pagamento_rif: ref, ultimo_pagamento: new Date().toISOString().slice(0, 10),
        whop_membership_id: membership ?? undefined,
        updated_at: new Date().toISOString(),
      }).eq("brand", brand);
      await chiudi("pagamento_registrato", null, brand);
      return NextResponse.json({ ok: true });
    }

    if (tipo === EVENTI.ATTIVATO) {
      const patch: Record<string, unknown> = {
        status: "active", sospeso_motivo: null,
        pagamento_metodo: "whop", pagamento_stato: "attivo",
        whop_membership_id: membership ?? undefined,
        updated_at: new Date().toISOString(),
      };
      if (map?.tipo === "abbonamento") patch.plan = map.target;
      // Il tetto AI segue il piano che si è appena attivato: senza questo, un
      // cliente pagante partiva col tetto a zero e la prima generazione
      // rifiutava. L'origine 'piano' lascia parlare la spia se poi diverge.
      if (map?.tipo === "abbonamento") {
        const { data: pn } = await supabase.from("billing_plans")
          .select("tetto_ai").eq("slug", map.target).maybeSingle();
        const tetto = (pn as { tetto_ai: number | null } | null)?.tetto_ai;
        if (tetto != null) {
          await supabase.from("ai_budget").upsert(
            { brand, weekly_cap: tetto, origine: "piano", updated_at: new Date().toISOString() },
            { onConflict: "brand" },
          );
        }
      }
      // Il ciclo del rubinetto parte quando l'abbonamento parte, e SOLO se non
      // e' gia' partito: rimetterlo a ogni riattivazione regalerebbe una
      // settimana grossa in piu' ogni volta che Whop rimanda l'evento.
      const { data: gia } = await supabase.from("accounts")
        .select("ciclo_iniziato_il").eq("brand", brand).maybeSingle();
      if (!(gia as { ciclo_iniziato_il: string | null } | null)?.ciclo_iniziato_il) {
        patch.ciclo_iniziato_il = new Date().toISOString().slice(0, 10);
      }
      await supabase.from("accounts").update(patch).eq("brand", brand);
      await chiudi("attivato", null, brand);
      return NextResponse.json({ ok: true });
    }

    if (tipo === EVENTI.DISATTIVATO) {
      // Sospeso, non cancellato: i dati restano, l'accesso no. Cancellare
      // all'arrivo di un webhook è irreversibile su un evento che può anche
      // essere un errore di fatturazione.
      await supabase.from("accounts").update({
        status: "suspended", sospeso_motivo: "abbonamento Whop non più valido",
        pagamento_stato: "scaduto", updated_at: new Date().toISOString(),
      }).eq("brand", brand);
      await chiudi("sospeso", null, brand);
      return NextResponse.json({ ok: true });
    }

    // Disdetta fatta dal portale di Whop.
    //
    // Un cliente che disdice lo fa dove trova il bottone, e spesso e' li'.
    // Senza questo ramo l'evento arrivava, veniva registrato come «ignorato»,
    // e da noi l'abbonamento continuava a sembrare attivo fino al giorno in
    // cui non arrivava il rinnovo — cioe' quando ormai era tardi per parlarci.
    if (tipo === EVENTI.DISDETTA_CAMBIATA) {
      const disdetto = d.cancel_at_period_end === true || d.cancel_at_period_end === "true";
      const fine = primo(d, "renewal_period_end", "expires_at", "valid_until");
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (disdetto) {
        patch.disdetta_il = new Date().toISOString().slice(0, 10);
        patch.disdetta_motivo = "disdetto dal portale Whop";
        // Se Whop non manda la fine periodo la lasciamo com'era: inventarne
        // una significherebbe chiudere l'accesso il giorno sbagliato.
        if (fine) patch.attivo_fino_al = String(fine).slice(0, 10);
      } else {
        patch.disdetta_il = null;
        patch.disdetta_motivo = null;
        patch.attivo_fino_al = null;
      }
      await supabase.from("accounts").update(patch).eq("brand", brand);
      await chiudi(disdetto ? "disdetta_registrata" : "disdetta_annullata", null, brand);
      return NextResponse.json({ ok: true, disdetto });
    }

    // Tutto il resto: registrato e basta. Serve a vedere cosa arriva davvero.
    await chiudi("ignorato", null, brand);
    return NextResponse.json({ ok: true, ignorato: tipo });
  } catch (e) {
    await chiudi("errore", (e as Error).message);
    // 200 comunque: far ritentare Whop su un errore nostro non lo risolve, e
    // l'evento è già salvato per essere rigiocato a mano.
    return NextResponse.json({ ok: false, error: (e as Error).message });
  }
}
