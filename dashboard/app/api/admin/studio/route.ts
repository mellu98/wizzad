import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase";
import { soloSuperadmin } from "@/lib/auth";
import { registra, ipDi } from "@/lib/audit";
import { copiaAvatar, duplicaProgetto, spostaAvatar, spostaProgetto, trasferisciBibbia } from "@/lib/studio/trasferisci";

export const dynamic = "force-dynamic";
// Un'ad da ventotto scene porta con sé avatar, luoghi e la libreria: sono molte
// scritture in fila, e senza margine il trasferimento morirebbe a metà.
export const maxDuration = 120;

// Portare ads e avatar da un account all'altro. Solo superadmin: qui si
// attraversa il confine fra tenant, che è l'unica cosa che il resto del sistema
// non permette a nessuno.
//
// Ogni trasferimento lascia una riga nel registro su ENTRAMBI i brand: chi
// gestisce account altrui deve poter rispondere a «come è arrivata qui questa
// ad», e la risposta deve stare sia dove è partita sia dove è arrivata.

export async function POST(req: Request) {
  const guardia = await soloSuperadmin();
  if (!guardia.ok) return NextResponse.json({ ok: false, error: guardia.motivo }, { status: 403 });

  const io = guardia.sessione;
  const attore = io?.email ?? "superadmin";
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const azione = String(body.azione ?? "");
  const a = String(body.a ?? "").trim();
  const supabase = getServerSupabase();

  try {
    if (!a) return NextResponse.json({ ok: false, error: "Manca l'account di destinazione" }, { status: 400 });

    // ── Un'ad intera ────────────────────────────────────────────────────────
    if (azione === "progetto") {
      const pid = Number(body.progetto_id);
      if (!pid) return NextResponse.json({ ok: false, error: "progetto_id mancante" }, { status: 400 });

      const src = await supabase.from("studio_projects").select("brand, name").eq("id", pid).maybeSingle();
      const s = src.data as { brand: string; name: string } | null;
      if (!s) return NextResponse.json({ ok: false, error: "Progetto inesistente" }, { status: 404 });

      // Copia o spostamento: la differenza è di proprietà, non tecnica. Dopo
      // uno spostamento nell'account di origine quell'ad non c'è più.
      const sposta = String(body.modo ?? "copia") === "sposta";
      const r = sposta
        ? await spostaProgetto({ progettoId: pid, a })
        : await duplicaProgetto({
            progettoId: pid, a,
            nome: (body.nome as string) || null,
            conMateriale: body.con_materiale !== false,
          });
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error, note: r.note }, { status: 500 });

      const dettaglio = { progetto: pid, nome: s.name, da: s.brand, a, modo: sposta ? "sposta" : "copia", con_materiale: !sposta && body.con_materiale !== false, nuovo: r.id };
      // Due righe, una per parte: il registro di un account deve raccontare
      // anche ciò che è uscito, non solo ciò che è entrato.
      await Promise.all([
        registra({ brand: s.brand, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `${sposta ? "ad_spostata_verso" : "ad_copiata_verso"}:${a}`, dettaglio, ip: ipDi(req) }),
        registra({ brand: a, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `ad_ricevuta_da:${s.brand}`, dettaglio, ip: ipDi(req) }),
      ]);
      return NextResponse.json({ ok: true, id: r.id, note: r.note });
    }

    // ── Un avatar da solo, coi suoi materiali ───────────────────────────────
    if (azione === "avatar") {
      const aid = Number(body.avatar_id);
      if (!aid) return NextResponse.json({ ok: false, error: "avatar_id mancante" }, { status: 400 });
      const src = await supabase.from("studio_avatars").select("brand, name").eq("id", aid).maybeSingle();
      const s = src.data as { brand: string; name: string } | null;
      if (!s) return NextResponse.json({ ok: false, error: "Avatar inesistente" }, { status: 404 });
      if (s.brand === a) return NextResponse.json({ ok: false, error: "Origine e destinazione sono lo stesso account" }, { status: 400 });

      const spostaAv = String(body.modo ?? "copia") === "sposta";
      const note: string[] = [];
      let id: number | null = null;
      if (spostaAv) {
        const r = await spostaAvatar({ avatarId: aid, a });
        if (!r.ok) return NextResponse.json({ ok: false, error: r.error, note: r.note }, { status: 400 });
        id = r.id ?? aid; note.push(...r.note);
      } else {
        id = await copiaAvatar(aid, a, note);
      }
      if (!id) return NextResponse.json({ ok: false, error: note.join(" ") || "Copia non riuscita", note }, { status: 500 });

      const dettaglio = { avatar: aid, nome: s.name, da: s.brand, a, modo: spostaAv ? "sposta" : "copia", nuovo: id };
      await Promise.all([
        registra({ brand: s.brand, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `${spostaAv ? "avatar_spostato_verso" : "avatar_copiato_verso"}:${a}`, dettaglio, ip: ipDi(req) }),
        registra({ brand: a, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `avatar_ricevuto_da:${s.brand}`, dettaglio, ip: ipDi(req) }),
      ]);
      return NextResponse.json({ ok: true, id, note });
    }

    // ── La Bibbia, sezione per sezione ──────────────────────────────────────
    if (azione === "bibbia") {
      const da = String(body.da ?? "").trim();
      if (!da) return NextResponse.json({ ok: false, error: "Manca l'account di origine" }, { status: 400 });
      const r = await trasferisciBibbia({
        da, a,
        modo: String(body.modo ?? "copia") === "sposta" ? "sposta" : "copia",
        paths: Array.isArray(body.paths) ? (body.paths as string[]) : undefined,
        attore,
      });
      if (!r.ok) return NextResponse.json({ ok: false, error: r.error, note: r.note }, { status: 400 });
      const dettaglio = { da, a, modo: body.modo ?? "copia", scritte: r.scritte, sovrascritte: r.sovrascritte };
      await Promise.all([
        registra({ brand: da, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `bibbia_verso:${a}`, dettaglio, ip: ipDi(req) }),
        registra({ brand: a, attore, ruolo: io?.ruolo ?? "superadmin", azione: "impostazione_cambiata", oggetto: `bibbia_da:${da}`, dettaglio, ip: ipDi(req) }),
      ]);
      return NextResponse.json({ ok: true, note: r.note, scritte: r.scritte, sovrascritte: r.sovrascritte });
    }

    return NextResponse.json({ ok: false, error: `azione sconosciuta: ${azione}` }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
