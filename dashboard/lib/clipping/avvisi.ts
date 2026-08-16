import "server-only";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import type { Avviso } from "@/lib/studio/avvisi";

// Gli avvisi del Clipping: cosa è successo alle tue sorgenti.
//
// Stessa regola dello Studio, e stesso motivo: quando i primi passi sono
// finiti la lista di spunte verdi non informa più nessuno. Da lì in poi la
// domanda è «c'è qualcosa fermo?», e la risposta viene dai dati — un
// progetto senza trascrizione, una trascrizione fallita col suo errore vero,
// momenti approvati che nessuno ha ancora montato, account seguiti che non
// vengono fotografati da troppo tempo.
//
// Niente notifiche di cortesia: se non c'è niente, il pannello lo dice.

const ORDINE: Record<Avviso["gravita"], number> = { ferma: 0, attenzione: 1, info: 2 };

export async function avvisiClipping(): Promise<Avviso[]> {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();

  const [progetti, momenti, account, fotografie] = await Promise.all([
    supabase.from("clip_projects").select("id, name, status, error, durata_s, created_at")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(40),
    supabase.from("clip_moments").select("id, project_id, stato, export_url")
      .eq("brand", BRAND).in("stato", ["proposto", "approvato"]).limit(400),
    supabase.from("clip_accounts").select("id, handle, piattaforma, ogni_ore")
      .eq("brand", BRAND).eq("attivo", true),
    supabase.from("clip_snapshots").select("account_id, rilevato_il")
      .eq("brand", BRAND).order("rilevato_il", { ascending: false }).limit(500),
  ]);

  const out: Avviso[] = [];
  const prog = ((progetti.data as { id: number; name: string; status: string; error: string | null; durata_s: number | null; created_at: string }[]) ?? []);

  // ── Le trascrizioni fallite: con l'errore vero del provider ─────────────
  for (const p of prog.filter((x) => x.error)) {
    out.push({
      id: `clip-err-${p.id}`, gravita: "attenzione",
      titolo: `«${p.name}» si è fermato`,
      testo: p.error ?? "Errore non registrato.",
      quando: p.created_at, href: `/clipping/${p.id}`,
    });
  }

  // ── Le sorgenti caricate e mai trascritte: soldi fermi in storage ───────
  const mute = prog.filter((p) => !p.error && p.status === "nuovo");
  if (mute.length > 0) {
    out.push({
      id: "clip-mute", gravita: "attenzione",
      titolo: `${mute.length} ${mute.length === 1 ? "sorgente non trascritta" : "sorgenti non trascritte"}`,
      testo: `${mute.map((p) => p.name).slice(0, 3).join(", ")}: senza trascrizione non escono né i tagli né i sottotitoli.`,
      quando: mute[0].created_at, href: `/clipping/${mute[0].id}`,
    });
  }

  // ── Trascritte ma mai analizzate: il passo che costa poco e vale molto ──
  const daAnalizzare = prog.filter((p) => !p.error && p.status === "trascritto");
  if (daAnalizzare.length > 0) {
    out.push({
      id: "clip-da-analizzare", gravita: "attenzione",
      titolo: `${daAnalizzare.length} ${daAnalizzare.length === 1 ? "sorgente da analizzare" : "sorgenti da analizzare"}`,
      testo: `${daAnalizzare.map((p) => p.name).slice(0, 3).join(", ")}: il parlato c'è, i momenti no.`,
      quando: daAnalizzare[0].created_at, href: `/clipping/${daAnalizzare[0].id}`,
    });
  }

  // ── I momenti: proposti che aspettano te, approvati mai esportati ───────
  const mom = ((momenti.data as { id: number; project_id: number; stato: string; export_url: string | null }[]) ?? []);
  const proposti = mom.filter((m) => m.stato === "proposto");
  if (proposti.length > 0) {
    out.push({
      id: "clip-proposti", gravita: "attenzione",
      titolo: `${proposti.length} ${proposti.length === 1 ? "momento da decidere" : "momenti da decidere"}`,
      testo: "Il modello li ha proposti: approvarli o scartarli è una decisione tua, e finché non la prendi non si monta niente.",
      quando: null, href: `/clipping/${proposti[0].project_id}`,
    });
  }
  const daMontare = mom.filter((m) => m.stato === "approvato" && !m.export_url);
  if (daMontare.length > 0) {
    out.push({
      id: "clip-da-montare", gravita: "info",
      titolo: `${daMontare.length} ${daMontare.length === 1 ? "clip approvata" : "clip approvate"} senza pacchetto`,
      testo: "Sono pronte: manca solo scaricare il progetto di montaggio.",
      quando: null, href: `/clipping/${daMontare[0].project_id}`,
    });
  }

  // ── Gli account seguiti: una fotografia vecchia non misura la crescita ──
  const acc = ((account.data as { id: number; handle: string; piattaforma: string; ogni_ore: number }[]) ?? []);
  if (acc.length > 0) {
    const ultima = new Map<number, string>();
    for (const s of ((fotografie.data as { account_id: number; rilevato_il: string }[]) ?? [])) {
      if (!ultima.has(s.account_id)) ultima.set(s.account_id, s.rilevato_il);
    }
    const scaduti = acc.filter((a) => {
      const u = ultima.get(a.id);
      if (!u) return true;
      return Date.now() - +new Date(u) > a.ogni_ore * 3_600_000;
    });
    if (scaduti.length > 0) {
      out.push({
        id: "clip-account", gravita: "info",
        titolo: `${scaduti.length} ${scaduti.length === 1 ? "account da fotografare" : "account da fotografare"}`,
        testo: `${scaduti.map((a) => "@" + a.handle).slice(0, 3).join(", ")}: la crescita esiste solo perché le fotografie restano.`,
        quando: null, href: "/clipping/account",
      });
    }
  }

  return out.sort((a, b) => {
    const g = ORDINE[a.gravita] - ORDINE[b.gravita];
    if (g !== 0) return g;
    return +new Date(b.quando ?? 0) - +new Date(a.quando ?? 0);
  });
}
