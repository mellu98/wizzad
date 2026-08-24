import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { accredita } from "@/lib/crediti";

export const dynamic = "force-dynamic";

// Le leve sui pagamenti. Riservate al superadmin: qui si accredita valore, e
// accreditare valore è la stessa cosa che stampare soldi.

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
               azione: "abbonamento_cambiato", oggetto: `pagamenti:${oggetto}`, dettaglio, ip: ipDi(req) });

  try {
    // ── Il pool: una ricarica fatta a mano sull'account del fornitore ────────
    //
    // Due numeri, e non uno: quanto hai pagato e quanto valore hai ottenuto. Il
    // prezzo unitario non si inserisce, si calcola — se lo scrivessi a mano
    // sarebbe l'unico numero che nessuno rilegge dalla ricevuta.
    if (azione === "pool_ricarica") {
      const pagato = Number(body.pagato_eur);
      const valore = Number(body.valore_eur);
      if (!(pagato > 0) || !(valore > 0)) {
        return NextResponse.json({ ok: false, error: "Servono sia quanto hai pagato sia quanto valore hai ottenuto" }, { status: 400 });
      }
      const { data, error } = await supabase.from("pool_ricariche").insert({
        fornitore: String(body.fornitore ?? "kie"),
        pagato_eur: pagato, valore_eur: valore,
        nota: (body.nota as string) || null, attore,
        fatta_il: (body.fatta_il as string) || new Date().toISOString().slice(0, 10),
      }).select("id").single();
      if (error) throw error;
      await traccia("pool", { pagato, valore, unitario: Number((pagato / valore).toFixed(4)) });
      return NextResponse.json({ ok: true, id: (data as { id: number }).id, unitario: pagato / valore });
    }

    if (azione === "pool_elimina") {
      const { error } = await supabase.from("pool_ricariche").delete().eq("id", Number(body.id));
      if (error) throw error;
      await traccia("pool", { eliminata: Number(body.id) });
      return NextResponse.json({ ok: true });
    }

    // ── Il listino ──────────────────────────────────────────────────────────
    if (azione === "pack_salva") {
      const slug = String(body.slug ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!slug) return NextResponse.json({ ok: false, error: "slug mancante" }, { status: 400 });
      const riga: Record<string, unknown> = { slug, updated_at: new Date().toISOString() };
      for (const c of ["nome", "descrizione", "whop_plan_id"]) if (body[c] !== undefined) riga[c] = body[c] || null;
      if (body.prezzo_eur !== undefined) riga.prezzo_eur = Number(body.prezzo_eur);
      if (body.valore_eur !== undefined) riga.valore_eur = Number(body.valore_eur);
      if (body.attivo !== undefined) riga.attivo = body.attivo === true;
      if (!riga.nome) riga.nome = slug;
      const { error } = await supabase.from("credit_packs").upsert(riga, { onConflict: "slug" });
      if (error) throw error;
      await traccia(`pack:${slug}`, { campi: Object.keys(riga) });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── La mappa dei prodotti Whop ──────────────────────────────────────────
    if (azione === "whop_mappa") {
      const whopId = String(body.whop_id ?? "").trim();
      const tipo = String(body.tipo ?? "");
      const target = String(body.target ?? "").trim();
      if (!whopId || !target || !["abbonamento", "crediti"].includes(tipo)) {
        return NextResponse.json({ ok: false, error: "whop_id, tipo (abbonamento|crediti) e target obbligatori" }, { status: 400 });
      }
      // Il link di checkout è facoltativo, ma se c'è dev'essere un URL https:
      // finisce in un <a> della plancia e viene copiato ai clienti.
      const checkout = String(body.checkout_url ?? "").trim();
      if (checkout && !/^https:\/\//.test(checkout)) {
        return NextResponse.json({ ok: false, error: "il link di checkout deve iniziare con https://" }, { status: 400 });
      }
      const { error } = await supabase.from("whop_prodotti")
        .upsert({ whop_id: whopId, tipo, target, checkout_url: checkout || null, nota: (body.nota as string) || null }, { onConflict: "whop_id" });
      if (error) throw error;
      await traccia(`whop:${whopId}`, { tipo, target });
      return NextResponse.json({ ok: true, verified: true });
    }

    if (azione === "whop_mappa_elimina") {
      const { error } = await supabase.from("whop_prodotti").delete().eq("whop_id", String(body.whop_id));
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    // ── Modo crediti di un account ──────────────────────────────────────────
    if (azione === "modo") {
      const modo = String(body.modo ?? "");
      if (!brand || !["kie_diretto", "jarvis"].includes(modo)) {
        return NextResponse.json({ ok: false, error: "brand e modo (kie_diretto|jarvis) obbligatori" }, { status: 400 });
      }
      const { error } = await supabase.from("accounts")
        .update({ crediti_modo: modo, updated_at: new Date().toISOString() }).eq("brand", brand);
      if (error) throw error;
      await traccia(brand, { crediti_modo: modo });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Accredito a mano ────────────────────────────────────────────────────
    //
    // Serve per il bonifico, il rimborso e la correzione. Passa dal ledger come
    // tutto il resto: non esiste una via che scriva un saldo direttamente.
    if (azione === "accredita") {
      const imp = Number(body.importo);
      const tipo = String(body.tipo ?? "correzione");
      if (!brand || !(imp > 0)) return NextResponse.json({ ok: false, error: "brand e importo positivo obbligatori" }, { status: 400 });
      if (!["acquisto", "bonus", "premio", "rimborso", "correzione"].includes(tipo)) {
        return NextResponse.json({ ok: false, error: "tipo non valido" }, { status: 400 });
      }
      const r = await accredita({
        brand, importo: imp, tipo: tipo as "acquisto" | "bonus" | "premio" | "rimborso" | "correzione",
        nota: (body.nota as string) || "accredito manuale", attore,
      });
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error }, { status: 500 });
      await traccia(brand, { accreditato: imp, tipo });
      return NextResponse.json({ ok: true, saldo: r.saldo });
    }

    // ── Evadere una richiesta del cliente ───────────────────────────────────
    //
    // Accogliere «passa a Jarvis» APPLICA il cambio: rispondere «accolta»
    // lasciando l'account com'era darebbe al cliente la conferma di una cosa
    // che non e' successa, e se ne accorgerebbe alla prima generazione.
    // Rifiutare non tocca niente, ma il motivo resta scritto.
    if (azione === "richiesta_evadi") {
      const id = Number(body.id);
      const accolta = body.esito === "accolta";
      if (!id) return NextResponse.json({ ok: false, error: "id obbligatorio" }, { status: 400 });

      const { data: r } = await supabase.from("crediti_richieste")
        .select("id, brand, tipo, stato").eq("id", id).maybeSingle();
      const rich = r as { id: number; brand: string; tipo: string; stato: string } | null;
      if (!rich) return NextResponse.json({ ok: false, error: "richiesta inesistente" }, { status: 404 });
      if (rich.stato !== "aperta") return NextResponse.json({ ok: false, error: "richiesta gia' evasa" }, { status: 409 });

      if (accolta && (rich.tipo === "passa_a_jarvis" || rich.tipo === "torna_a_chiave")) {
        const modo = rich.tipo === "passa_a_jarvis" ? "jarvis" : "kie_diretto";
        const { error: em } = await supabase.from("accounts")
          .update({ crediti_modo: modo, updated_at: new Date().toISOString() }).eq("brand", rich.brand);
        if (em) throw em;
      }

      const { error } = await supabase.from("crediti_richieste").update({
        stato: accolta ? "accolta" : "rifiutata",
        evaso_da: attore, evaso_il: new Date().toISOString(),
        esito_nota: (body.nota as string) || null,
      }).eq("id", id).eq("stato", "aperta");
      if (error) throw error;

      // `traccia` usa il brand del corpo, che qui non c'e': il brand e' quello
      // della richiesta. Si registra esplicito invece di far finire la riga
      // sotto il tenant sbagliato.
      await registra({
        brand: rich.brand, attore, ruolo: io?.ruolo ?? "superadmin",
        azione: "crediti_evasa", oggetto: rich.tipo,
        dettaglio: { esito: accolta ? "accolta" : "rifiutata", id },
        ip: ipDi(req),
      });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Abbinare un evento rimasto orfano ───────────────────────────────────
    //
    // Whop può mandare un pagamento di un'email che non conosciamo. L'evento
    // resta salvato; qui gli si dice a chi apparteneva, senza rigiocarlo: la
    // conseguenza (crediti, attivazione) la applichi con le azioni sopra, così
    // resta esplicito cosa hai deciso.
    if (azione === "evento_abbina") {
      const { error } = await supabase.from("whop_eventi")
        .update({ brand, esito: "abbinato" }).eq("webhook_id", String(body.webhook_id));
      if (error) throw error;
      await traccia(String(body.webhook_id), { abbinato_a: brand });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
