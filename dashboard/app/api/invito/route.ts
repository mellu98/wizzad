import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { utenteCorrente } from "@/lib/auth";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

// Il link d'invito.
//
// Il codice non è il nome del brand: sarebbe indovinabile, e chi indovina il
// codice di un altro può attribuirsi i suoi inviti. Sei caratteri da sorgente
// crittografica, senza le lettere che si confondono a voce (0/O, 1/I/L).
//
// Registrare un invito NON dà nessun premio: il premio scatta quando
// l'invitato diventa cliente, e quel passaggio lo conferma il superadmin.
// Pagare la registrazione significa pagare account finti.

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function nuovoCodice(): string {
  const b = randomBytes(6);
  return Array.from(b, (n) => ALFABETO[n % ALFABETO.length]).join("");
}

export async function POST(req: Request) {
  const io = await utenteCorrente();
  const supabase = getServerSupabase();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");

  // ── Registrare un invito: pubblico, perché lo chiama chi ancora non è entrato ──
  if (azione === "registra") {
    const codice = String(body.codice ?? "").trim().toUpperCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!codice) return NextResponse.json({ ok: false, error: "codice mancante" }, { status: 400 });

    const { data: c } = await supabase.from("referral_codes")
      .select("codice, brand, attivo").eq("codice", codice).maybeSingle();
    const cod = c as { codice: string; brand: string; attivo: boolean } | null;
    // Un codice sbagliato non dice se esiste: non è un oracolo per indovinarli.
    if (!cod?.attivo) return NextResponse.json({ ok: true, riconosciuto: false });

    if (email) {
      // Il filtro sul brand e' ridondante — il codice appartiene gia' a un
      // brand solo — ed e' li' apposta: rende la query leggibile come sicura
      // senza dover risalire a chi ha assegnato `cod.brand`.
      const { data: gia } = await supabase.from("referrals")
        .select("id").eq("codice", codice).eq("referrer_brand", cod.brand)
        .eq("invitato_email", email).maybeSingle();
      if (!gia) {
        await supabase.from("referrals").insert({
          codice, referrer_brand: cod.brand, invitato_email: email, stato: "registrato",
        });
      }
    }
    return NextResponse.json({ ok: true, riconosciuto: true });
  }

  // ── Da qui in giù serve una sessione ──────────────────────────────────────
  if (!io) return NextResponse.json({ ok: false, error: "Serve una sessione" }, { status: 401 });
  const BRAND = await brandAttivo();

  if (azione === "codice") {
    const { data: gia } = await supabase.from("referral_codes")
      .select("codice").eq("brand", BRAND).eq("attivo", true).limit(1).maybeSingle();
    if (gia) return NextResponse.json({ ok: true, codice: (gia as { codice: string }).codice });

    // Collisione improbabile ma non impossibile: si riprova, non si sovrascrive.
    for (let i = 0; i < 5; i += 1) {
      const codice = nuovoCodice();
      const { error } = await supabase.from("referral_codes").insert({ codice, brand: BRAND });
      if (!error) return NextResponse.json({ ok: true, codice });
    }
    return NextResponse.json({ ok: false, error: "Non sono riuscito a generare un codice libero" }, { status: 500 });
  }

  return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
}
