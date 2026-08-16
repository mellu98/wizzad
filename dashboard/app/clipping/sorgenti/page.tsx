import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase";
import { brandAttivo } from "@/lib/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sorgenti — Clipping" };

const STATO: Record<string, string> = { nuovo: "da trascrivere", trascritto: "da analizzare", analizzato: "momenti pronti" };
const mmss = (s: number | null) => {
  if (!s) return "—";
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
const quando = (v: string) => new Date(v).toLocaleDateString("it-IT", { day: "2-digit", month: "short" });

// L'elenco dei video lunghi portati dentro. Sta a parte dalla home perché
// cresce: dopo un mese di lavoro sono trenta righe, e trenta righe non
// stanno sulla pagina da cui si entra.
export default async function SorgentiPage() {
  const supabase = getServerSupabase();
  const BRAND = await brandAttivo();
  const [prRes, moRes] = await Promise.all([
    supabase.from("clip_projects").select("id, name, durata_s, status, created_at, parole")
      .eq("brand", BRAND).order("id", { ascending: false }).limit(100),
    supabase.from("clip_moments").select("project_id, stato").eq("brand", BRAND),
  ]);
  const momenti = (moRes.data ?? []) as { project_id: number; stato: string }[];
  const progetti = (prRes.data ?? []) as { id: number; name: string; durata_s: number | null; status: string; created_at: string; parole: unknown[] }[];

  return (
    <div className="page">
      <div className="hm-hero">
        <div className="hm-greet">i video lunghi portati dentro</div>
        <h1 className="hm-titolo">Sorgenti</h1>
        <p className="hm-sub">
          Ogni sorgente si trascrive una volta sola: da quella trascrizione escono sia i tagli
          sia i sottotitoli, che sono le stesse parole cronometrate.
        </p>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>{progetti.length} sorgenti</h3>
          <Link className="day-link" href="/clipping">＋ portane dentro una</Link>
        </div>
        {progetti.length === 0 ? (
          <p className="tk-muted">Ancora niente. Il primo video si carica dalla home.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sorgente</th><th>Durata</th><th>Parole</th>
                  <th style={{ textAlign: "right" }}>Momenti</th>
                  <th style={{ textAlign: "right" }}>Approvati</th>
                  <th>Stato</th><th>Quando</th><th></th>
                </tr>
              </thead>
              <tbody>
                {progetti.map((p) => {
                  const miei = momenti.filter((m) => m.project_id === p.id);
                  return (
                    <tr key={p.id}>
                      <td><Link className="day-link" href={`/clipping/${p.id}`}><b>{p.name}</b></Link></td>
                      <td className="tk-muted">{mmss(p.durata_s)}</td>
                      <td className="tk-muted">{(p.parole ?? []).length || "—"}</td>
                      <td style={{ textAlign: "right" }}>{miei.length || "—"}</td>
                      <td style={{ textAlign: "right" }} className={miei.some((m) => m.stato === "approvato") ? "tk-good" : ""}>
                        {miei.filter((m) => m.stato === "approvato").length || "—"}
                      </td>
                      <td className={p.status === "analizzato" ? "tk-good" : "tk-muted"}>{STATO[p.status] ?? p.status}</td>
                      <td className="tk-muted">{quando(p.created_at)}</td>
                      <td><Link className="day-link" href={`/clipping/${p.id}`}>apri →</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
