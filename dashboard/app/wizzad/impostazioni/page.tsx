import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";
import { leggiBudget } from "@/lib/studio/budget";
import { costoJob, euro, type RigaJob } from "@/lib/wizzad/conto";

export const dynamic = "force-dynamic";

const STATO: Record<string, string> = { queued: "in coda", running: "in corso", done: "fatta", error: "fallita", cancelled: "annullata" };
const COSA: Record<string, string> = { image: "Fotogramma", video: "Clip", audio: "Voce", voice: "Voce", lipsync: "Labiale" };

// Impostazioni e costi: quanto si è speso, in euro, e ogni generazione con
// il suo motore e il suo costo. Le chiavi le inserisce Francesco nello Studio.
export default async function Pagina() {
  const brand = await brandAttivo();
  const sb = getServerSupabase();
  const [b, j] = await Promise.all([
    leggiBudget().catch(() => null),
    sb.from("studio_jobs").select("id, scene_id, kind, model, status, cost_estimate, cost_actual, created_at, project_id")
      .eq("brand", brand).order("id", { ascending: false }).limit(40),
  ]);
  const jobs = (j.data as (RigaJob & { project_id: number | null })[] | null) ?? [];
  return (
    <>
      <h1>Impostazioni e costi</h1>
      <p className="wz-nota" style={{ marginTop: -4 }}>Le chiavi e i collegamenti (Kie, Claude, ElevenLabs…) stanno in <Link href="/wizzad/integrazioni">Integrazioni</Link>.</p>
      <div className="wz-scelte4">
        <div className="wz-card"><span className="wz-kicker">Spesi questa settimana</span><h2 style={{ marginTop: 6 }}>{b ? euro(b.speso) : "—"}</h2></div>
        <div className="wz-card"><span className="wz-kicker">Tetto della settimana</span><h2 style={{ marginTop: 6 }}>{b ? euro(b.weekly_cap) : "—"}</h2></div>
        <div className="wz-card"><span className="wz-kicker">Prenotati, in corso</span><h2 style={{ marginTop: 6 }}>{b ? euro(b.prenotato) : "—"}</h2></div>
        <div className="wz-card"><span className="wz-kicker">Restano</span><h2 style={{ marginTop: 6 }}>{b ? euro(b.residuo) : "—"}</h2></div>
      </div>
      <section className="wz-card">
        <span className="wz-kicker">Le ultime generazioni</span>
        {jobs.length === 0 ? <p className="wz-nota">Nessuna generazione ancora.</p> : (
          <div className="wz-righe" style={{ marginTop: 8 }}>
            {jobs.map((x) => (
              <div key={x.id} className="wz-riga" style={{ gridTemplateColumns: "150px 110px minmax(0,1fr) 90px 90px" }}>
                <span>{new Date(x.created_at).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                <span>{COSA[x.kind] ?? x.kind}</span>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{x.model ?? "—"}</span>
                <span className="wz-nota">{STATO[x.status] ?? x.status}</span>
                <b style={{ textAlign: "right" }}>{euro(costoJob(x))}</b>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="wz-nota">Chiavi e collegamenti ai motori si gestiscono nello Studio, alla voce Motori: le inserisce Francesco, mai nel codice.</p>
    </>
  );
}
