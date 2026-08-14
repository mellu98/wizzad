import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { utenteCorrente } from "@/lib/auth";
import { brandAttivo } from "@/lib/brand";
import { proprietarioDi, leggiConto } from "@/lib/account";
import { registra, ipDi } from "@/lib/audit";
import { COOKIE_SESSIONE, DURATA_GIORNI, firma, segretoSessione } from "@/lib/sessione";

export const dynamic = "force-dynamic";

// Le azioni che un cliente può fare sul PROPRIO account.
//
// È una rotta diversa da `/api/admin/account` di proposito, e non per ordine:
// lì si agisce su chiunque e serve il superadmin, qui si agisce solo su di sé
// e il confine è il brand della sessione. Mescolarle avrebbe voluto dire un
// solo `if` fra il cliente e l'account di un altro.
//
// Chi comanda è il **proprietario del gruppo**: una posizione non ha un
// abbonamento suo, e chi ci lavora dentro non deve poter aggiungerne altre.

const slugBrand = (s: string) =>
  s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export async function POST(req: Request) {
  const io = await utenteCorrente();
  if (!io) return NextResponse.json({ ok: false, error: "Serve una sessione" }, { status: 401 });

  const attivo = await brandAttivo();
  const owner = await proprietarioDi(attivo);
  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");

  // Solo il proprietario tocca l'abbonamento e le posizioni. Un membro può
  // lavorare, non può far crescere la fattura di qualcun altro.
  const puo = io.ruolo === "owner" || io.ruolo === "superadmin";

  const traccia = (a: "account_modificato" | "limite_cambiato" | "membro_aggiunto" | "membro_rimosso", oggetto: string, dettaglio: Record<string, unknown>) =>
    registra({ brand: owner, attore: io.email, ruolo: io.ruolo, azione: a, oggetto, dettaglio, ip: ipDi(req) });

  try {
    // ── Rinominare ────────────────────────────────────────────────────────────
    if (azione === "rinomina") {
      const nome = String(body.nome ?? "").trim().slice(0, 120);
      const quale = String(body.brand ?? attivo);
      if (!nome) return NextResponse.json({ ok: false, error: "Il nome non può essere vuoto" }, { status: 400 });
      // Il brand dev'essere del gruppo: senza questo controllo si rinomina
      // l'account di chiunque conoscendone lo slug.
      if ((await proprietarioDi(quale)) !== owner) {
        return NextResponse.json({ ok: false, error: "Quel brand non è tuo" }, { status: 403 });
      }
      const { error } = await supabase.from("accounts")
        .update({ name: nome, updated_at: new Date().toISOString() }).eq("brand", quale);
      if (error) throw error;
      await traccia("account_modificato", quale, { nome });
      return NextResponse.json({ ok: true, verified: true });
    }

    // ── Aggiungere una posizione ─────────────────────────────────────────────
    //
    // Costa, quindi il prezzo si dichiara nella risposta e finisce nel
    // registro: «non sapevo che si pagasse» non deve essere una discussione
    // possibile.
    if (azione === "posizione_aggiungi") {
      if (!puo) return NextResponse.json({ ok: false, error: "Solo il proprietario dell'account può aggiungere un brand" }, { status: 403 });
      const nome = String(body.nome ?? "").trim();
      if (!nome) return NextResponse.json({ ok: false, error: "Dai un nome al brand" }, { status: 400 });
      const slug = slugBrand(String(body.slug ?? nome));
      if (!slug) return NextResponse.json({ ok: false, error: "Nome non utilizzabile come identificativo" }, { status: 400 });

      const { data: gia } = await supabase.from("accounts").select("brand").eq("brand", slug).maybeSingle();
      if (gia) return NextResponse.json({ ok: false, error: `L'identificativo «${slug}» è già usato: scegline un altro` }, { status: 409 });

      const conto = await leggiConto(owner);
      const p = conto.piano;
      const incluse = Math.max(p?.max_brand ?? 1, 1);
      const costo = conto.posizioni.length + 1 > incluse ? (p?.prezzo_brand_extra ?? 0) : 0;

      const { error } = await supabase.from("accounts").insert({
        brand: slug, name: nome.slice(0, 120), owner_brand: owner,
        // La posizione eredita piano e stato del proprietario: non ha un
        // abbonamento suo, e dargliene uno significherebbe fatturare due volte.
        plan: conto.plan, status: "active", monthly_price: 0,
        lingua: conto.lingua, lingua_ui: conto.lingua_ui, crediti_modo: conto.crediti_modo,
      });
      if (error) throw error;

      // Chi la crea ci deve poter entrare. Senza questa riga la posizione
      // esiste, si paga, e non la vede nessuno.
      await supabase.from("account_members").insert({ brand: slug, email: io.email, role: "owner" });

      // Il biglietto di sessione porta i brand FIRMATI: senza rifirmarlo, il
      // brand nuovo non compare nel selettore finché non si rientra.
      const { data: posti } = await supabase.from("account_members").select("brand").eq("email", io.email);
      const brands = [...new Set(((posti as { brand: string }[]) ?? []).map((x) => x.brand))];
      const exp = Math.floor(Date.now() / 1000) + DURATA_GIORNI * 86400;
      const biglietto = await firma({ email: io.email, ruolo: io.ruolo, brand: attivo, brands, exp }, segretoSessione());

      await traccia("limite_cambiato", slug, { posizione_aggiunta: slug, costo_mensile: costo });

      const risposta = NextResponse.json({
        ok: true, brand: slug, costo,
        nota: costo > 0
          ? `Aggiunta: ${costo.toFixed(2).replace(".", ",")} € al mese in più dal prossimo rinnovo.`
          : "Aggiunta: è compresa nel tuo piano, non cambia il canone.",
      });
      risposta.cookies.set(COOKIE_SESSIONE, biglietto, {
        path: "/", httpOnly: true, sameSite: "lax",
        maxAge: DURATA_GIORNI * 86400, secure: process.env.NODE_ENV === "production",
      });
      return risposta;
    }

    // ── Togliere una posizione ───────────────────────────────────────────────
    if (azione === "posizione_rimuovi") {
      if (!puo) return NextResponse.json({ ok: false, error: "Solo il proprietario può togliere un brand" }, { status: 403 });
      const quale = String(body.brand ?? "");
      if (quale === owner) {
        return NextResponse.json({ ok: false, error: "Questo è il brand principale: non si toglie, si chiude l'account." }, { status: 400 });
      }
      const { data: r } = await supabase.from("accounts").select("owner_brand").eq("brand", quale).maybeSingle();
      if ((r as { owner_brand: string | null } | null)?.owner_brand !== owner) {
        return NextResponse.json({ ok: false, error: "Quel brand non è tuo" }, { status: 403 });
      }
      // Sospesa, non cancellata. I dati di un brand sono ordini, creativi e
      // spesa reale: toglierli con un clic è irreversibile, e il motivo per
      // cui si toglie una posizione di solito è il costo, non i dati.
      const { error } = await supabase.from("accounts").update({
        status: "suspended", sospeso_motivo: "posizione chiusa dal proprietario",
        updated_at: new Date().toISOString(),
      }).eq("brand", quale);
      if (error) throw error;
      await traccia("limite_cambiato", quale, { posizione_sospesa: quale });
      return NextResponse.json({
        ok: true,
        nota: "Sospesa, non cancellata: i dati restano. Scrivici se vuoi eliminarli davvero.",
      });
    }

    // ── Persone ───────────────────────────────────────────────────────────────
    if (azione === "membro_aggiungi") {
      if (!puo) return NextResponse.json({ ok: false, error: "Solo il proprietario può invitare" }, { status: 403 });
      const email = String(body.email ?? "").trim().toLowerCase();
      const quale = String(body.brand ?? owner);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return NextResponse.json({ ok: false, error: "Email non valida" }, { status: 400 });
      }
      if ((await proprietarioDi(quale)) !== owner) {
        return NextResponse.json({ ok: false, error: "Quel brand non è tuo" }, { status: 403 });
      }

      const conto = await leggiConto(owner);
      const max = conto.piano?.max_utenti ?? 3;
      if (conto.membri.length >= max) {
        return NextResponse.json({
          ok: false,
          error: `Il piano ${conto.piano?.nome ?? conto.plan} arriva a ${max} persone e ci sei già. Passa a un piano superiore per aggiungerne altre.`,
        }, { status: 400 });
      }

      const { error } = await supabase.from("account_members").insert({ brand: quale, email, role: "member" });
      if (error) {
        if (/duplicate|unique/i.test(error.message)) {
          return NextResponse.json({ ok: false, error: "Quella persona è già nell'account" }, { status: 409 });
        }
        throw error;
      }
      await traccia("membro_aggiunto", email, { brand: quale });
      return NextResponse.json({
        ok: true,
        // Non si promette un'email che non parte: l'accesso lo crea il
        // superadmin finché non c'è la registrazione autonoma.
        nota: "Aggiunta. Potrà entrare appena le viene creata la password: scrivici e la attiviamo.",
      });
    }

    if (azione === "membro_rimuovi") {
      if (!puo) return NextResponse.json({ ok: false, error: "Solo il proprietario può rimuovere" }, { status: 403 });
      const id = Number(body.id);
      const { data: m } = await supabase.from("account_members").select("email, brand").eq("id", id).maybeSingle();
      const riga = m as { email: string; brand: string } | null;
      if (!riga || (await proprietarioDi(riga.brand)) !== owner) {
        return NextResponse.json({ ok: false, error: "Persona non trovata in questo account" }, { status: 404 });
      }
      if (riga.email.toLowerCase() === io.email.toLowerCase()) {
        return NextResponse.json({ ok: false, error: "Non puoi togliere te stesso: resteresti fuori dal tuo account." }, { status: 400 });
      }
      const { error } = await supabase.from("account_members").delete().eq("id", id);
      if (error) throw error;
      await traccia("membro_rimosso", riga.email, { brand: riga.brand });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
