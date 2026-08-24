import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi, type Azione } from "@/lib/audit";
import { fondiEdEliminaAccount } from "@/lib/admin/fondi-account";
import { TUTTI_I_MODULI } from "@/lib/moduli";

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

// ── L'identità: Supabase Auth, gestita da qui ────────────────────────────
//
// Il posto (account_members) e l'identità (Auth) sono due cose diverse, e
// finora la seconda andava creata a mano nella console. Queste funzioni la
// gestiscono server-side con la service role. La password generata si vede
// UNA volta nella risposta e non viene salvata da nessuna parte: chi la
// perde ne genera un'altra.

const ALFABETO_PW = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!%+*";
function generaPassword(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => ALFABETO_PW[x % ALFABETO_PW.length]).join("");
}

async function trovaUtenteAuth(email: string) {
  const supabase = getServerSupabase();
  // L'admin API non filtra per email: si scorre. A questa scala (decine di
  // utenti) sono una-due pagine.
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Auth: ${error.message}`);
    const u = data.users.find((x) => (x.email ?? "").toLowerCase() === email);
    if (u) return u;
    if (data.users.length < 200) break;
  }
  return null;
}

/** Crea l'identità se manca. La password torna solo se è stata creata ORA. */
async function creaIdentita(email: string): Promise<{ password?: string; esisteva: boolean }> {
  const esistente = await trovaUtenteAuth(email);
  if (esistente) return { esisteva: true };
  const password = generaPassword();
  const { error } = await getServerSupabase().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`Auth: ${error.message}`);
  return { password, esisteva: false };
}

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

    // ── Creazione di un account nuovo ──────────────────────────────────
    // Un tenant nasce COMPLETO: riga in accounts, tetto AI dichiarato,
    // catalogo modelli seminato (senza, il brand nasce muto), e — se c'è
    // l'email del titolare — posto e identità con password generata.
    if (azione === "crea") {
      const slug = brand.toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{1,23}$/.test(slug)) {
        return NextResponse.json({ ok: false, error: "slug non valido: minuscole, numeri, - e _ (2–24 caratteri)" }, { status: 400 });
      }
      const nome = String(body.name ?? "").trim();
      if (!nome) return NextResponse.json({ ok: false, error: "nome mancante" }, { status: 400 });
      const { data: gia } = await supabase.from("accounts").select("id").eq("brand", slug).maybeSingle();
      if (gia) return NextResponse.json({ ok: false, error: `l'account «${slug}» esiste già` }, { status: 409 });

      const piano = String(body.plan ?? "pro");
      const canone = Number(body.monthly_price ?? 0) || 0;
      const tetto = Math.max(0, Number(body.tetto ?? 0) || 0);
      const lingua = String(body.lingua ?? "it");
      const oggi = new Date().toISOString().slice(0, 10);

      const ins = await supabase.from("accounts").insert({
        brand: slug, name: nome, plan: piano, status: "active",
        monthly_price: canone, lingua, attivato_il: oggi,
      }).select("id").single();
      if (ins.error) throw ins.error;
      const accountId = (ins.data as { id: number }).id;

      // Il tetto si dichiara alla nascita: zero è una scelta visibile
      // («questo tenant è fermo»), non un buco di configurazione.
      const bud = await supabase.from("ai_budget")
        .upsert({ brand: slug, daily_cap: tetto, updated_at: new Date().toISOString() }, { onConflict: "brand" });
      if (bud.error) throw bud.error;

      // Il catalogo modelli del brand: la lezione di «nessun modello
      // image abilitato» — un brand senza catalogo non genera niente.
      const seed = await supabase.rpc("seed_catalogo_modelli", { p_brand: slug });
      const note: string[] = [];
      if (seed.error) note.push(`catalogo modelli NON seminato: ${seed.error.message}`);

      // Il titolare: posto + identità, in un gesto solo.
      let password: string | undefined;
      const emailOwner = String(body.email ?? "").trim().toLowerCase();
      if (emailOwner) {
        if (!emailOwner.includes("@")) return NextResponse.json({ ok: false, error: "email del titolare non valida" }, { status: 400 });
        const seat = await supabase.from("account_members").insert({ account_id: accountId, email: emailOwner, role: "owner" });
        if (seat.error) throw seat.error;
        if (body.accesso !== false) {
          const idt = await creaIdentita(emailOwner);
          password = idt.password;
          note.push(idt.esisteva
            ? "questa email aveva già un'identità: entra con la password che usa già"
            : "password generata: consegnala adesso, non viene salvata da nessuna parte");
        }
      }

      const { data: riletto } = await supabase.from("accounts").select("brand, name, plan").eq("brand", slug).maybeSingle();
      await traccia("account_creato", slug, { piano, canone, tetto, lingua, email: emailOwner || null });
      return NextResponse.json({
        ok: true, verified: !!riletto, brand: slug,
        email: emailOwner || undefined, password,
        nota: note.length ? note.join(" · ") : undefined,
      });
    }

    // ── I rami sbloccati per questo account ────────────────────────────
    // Il piano dice cosa comprende il listino; questo dice cosa può fare
    // QUESTO cliente. Elenco vuoto = torna a seguire il piano, e il default
    // è quello: un override esiste solo se qualcuno l'ha voluto.
    if (azione === "moduli") {
      const chiesti = Array.isArray(body.moduli) ? (body.moduli as unknown[]).map(String) : [];
      const validi = chiesti.filter((m) => (TUTTI_I_MODULI as readonly string[]).includes(m));
      if (chiesti.length !== validi.length) {
        return NextResponse.json({ ok: false, error: "modulo sconosciuto nell'elenco" }, { status: 400 });
      }
      const { error } = await supabase.from("accounts")
        .update({ moduli: validi, updated_at: new Date().toISOString() }).eq("brand", brand);
      if (error) throw error;
      const { data: riletto } = await supabase.from("accounts").select("moduli").eq("brand", brand).maybeSingle();
      await traccia("account_modificato", brand, { moduli: validi });
      return NextResponse.json({
        ok: true, verified: !!riletto, moduli: (riletto as { moduli: string[] } | null)?.moduli ?? [],
        nota: validi.length
          ? "Vale dal prossimo accesso del cliente (o dal suo prossimo cambio brand): i moduli viaggiano firmati nella sessione."
          : "Torna a seguire il piano, dal prossimo accesso del cliente.",
      });
    }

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
      // Origine 'manuale': è una scelta del superadmin, e la spia
      // «tetto fuori piano» deve tacere su una divergenza voluta.
      const { error } = await supabase.from("ai_budget")
        .upsert({ brand, daily_cap: cap, origine: "manuale", updated_at: new Date().toISOString() }, { onConflict: "brand" });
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

      // L'identità, nello stesso gesto: senza, il posto esiste ma la persona
      // non entra. La password generata si vede una volta sola.
      let password: string | undefined;
      let nota = "Posto creato. Senza identità (accesso) questa email non può entrare.";
      if (body.accesso !== false) {
        const idt = await creaIdentita(email);
        password = idt.password;
        nota = idt.esisteva
          ? "Posto creato. L'email aveva già un'identità: entra con la password che usa già."
          : "Posto e accesso creati. Consegna la password adesso: non viene salvata.";
      }
      await traccia("membro_aggiunto", email, { ruolo, accesso: body.accesso !== false });
      return NextResponse.json({ ok: true, verified: true, email, password, nota });
    }

    // ── Nuova password per un membro ───────────────────────────────────
    // Se l'identità manca, la crea: il gesto è «questa persona deve poter
    // entrare», non un dettaglio tecnico.
    if (azione === "membro_password") {
      const id = Number(body.id);
      const { data: m } = await supabase.from("account_members").select("email").eq("id", id).maybeSingle();
      if (!m) return NextResponse.json({ ok: false, error: "membro inesistente" }, { status: 404 });
      const email = (m as { email: string }).email.toLowerCase();

      const utente = await trovaUtenteAuth(email);
      const password = generaPassword();
      if (utente) {
        const { error } = await supabase.auth.admin.updateUserById(utente.id, { password });
        if (error) throw new Error(`Auth: ${error.message}`);
      } else {
        const { error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
        if (error) throw new Error(`Auth: ${error.message}`);
      }
      await traccia("membro_password", email, { creata_identita: !utente });
      return NextResponse.json({
        ok: true, verified: true, email, password,
        nota: "Consegna la password adesso: non viene salvata da nessuna parte.",
      });
    }

    // ── Cambio email di un membro ──────────────────────────────────────
    // L'identità è unica per email: cambiarla qui cambia l'accesso OVUNQUE
    // quella persona abbia un posto — va detto, non nascosto.
    if (azione === "membro_email") {
      const id = Number(body.id);
      const nuova = String(body.email_nuova ?? "").trim().toLowerCase();
      if (!nuova.includes("@")) return NextResponse.json({ ok: false, error: "email non valida" }, { status: 400 });
      const { data: m } = await supabase.from("account_members").select("email").eq("id", id).maybeSingle();
      if (!m) return NextResponse.json({ ok: false, error: "membro inesistente" }, { status: 404 });
      const vecchia = (m as { email: string }).email.toLowerCase();
      if (vecchia === nuova) return NextResponse.json({ ok: false, error: "è già questa email" }, { status: 400 });

      const { error } = await supabase.from("account_members").update({ email: nuova }).eq("id", id);
      if (error) throw error;

      let nota = "Email del posto aggiornata.";
      const utente = await trovaUtenteAuth(vecchia);
      if (utente) {
        const upd = await supabase.auth.admin.updateUserById(utente.id, { email: nuova, email_confirm: true });
        if (upd.error) {
          nota += ` L'identità NON è stata aggiornata (${upd.error.message}): l'accesso resta con ${vecchia}.`;
        } else {
          nota += " Anche l'accesso ora usa la nuova email — ovunque questa persona abbia un posto.";
        }
      } else {
        nota += " Nessuna identità esistente: creala con «nuova password» quando serve.";
      }
      await traccia("membro_email", nuova, { prima: vecchia });
      return NextResponse.json({ ok: true, verified: true, nota });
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

    // ── Fusione ed eliminazione: il contenuto passa a un altro account,
    //    l'account muore. L'operazione più irreversibile della plancia:
    //    il client chiede la conferma scritta, qui si esegue e si registra.
    if (azione === "fondi_ed_elimina") {
      const destinazione = String(body.destinazione ?? "").trim().toLowerCase();
      const esito = await fondiEdEliminaAccount(brand, destinazione);
      await traccia("account_fuso", destinazione, { ok: esito.ok, report: esito.report, error: esito.error ?? null });
      if (!esito.ok) return NextResponse.json({ ok: false, error: esito.error, report: esito.report }, { status: 500 });
      return NextResponse.json({ ok: true, verified: true, report: esito.report });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    // L'errore vero, non un fallback gentile.
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
