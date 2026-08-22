import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { getServerSupabase } from "@/lib/supabase";
import { elevenConfig, listaVoci } from "@/lib/studio/elevenlabs";
import { brandAttivo } from "@/lib/brand";
import ChiaveConnettore from "@/components/ChiaveConnettore";

export const dynamic = "force-dynamic";

type Audio = { id: number; scene_id: number | null; prompt: string | null; meta: { voice_id?: string } | null; created_at: string };

export default async function ElevenLabsPage() {
  const supabase = getServerSupabase();
  const [cfg, voci, audioRes, voRes] = await Promise.all([
    elevenConfig(),
    listaVoci(),
    supabase.from("studio_assets").select("id, scene_id, prompt, meta, created_at")
      .eq("brand", (await brandAttivo())).eq("kind", "audio").order("id", { ascending: false }).limit(100),
    supabase.from("studio_projects").select("id, name, vo_url, vo_duration").eq("brand", (await brandAttivo())).not("vo_url", "is", null),
  ]);

  const audio = (audioRes.data as Audio[]) ?? [];
  const prese = (voRes.data as { id: number; name: string; vo_url: string; vo_duration: number | null }[]) ?? [];
  const caratteri = audio.reduce((t, a) => t + (a.prompt?.length ?? 0), 0);

  return (
    <div className="shell">
      <Sidebar active="Integrazioni" />
      <main className="main">
        <div className="topbar">
          <div className="breadcrumb">
            <span>⌂</span><Link className="day-link" href="/integrazioni">Integrazioni</Link>
            <span>/</span><span className="cur">ElevenLabs</span>
          </div>
        </div>

        <div className="hero" style={{ marginBottom: 18 }}>
          <div className="greet">🎙 Le voci dello Studio · abbonamento flat</div>
          <h1 style={{ fontSize: 24 }}>ElevenLabs</h1>
          <p className="sim-note" style={{ maxWidth: 720, marginTop: 8 }}>
            Voci di scena, cloni e la <b>presa unica</b> che fissa le durate vere delle scene coi
            sottotitoli al fotogramma. È un abbonamento flat: <b>non tocca il budget AI a consumo</b> —
            il limite vero sono i caratteri del piano.{" "}
            {cfg ? "Chiave configurata." : <>Chiave non inserita: si incolla nella card di <Link className="day-link" href="/integrazioni">Integrazioni</Link>.</>}
          </p>
        </div>

        <section>
          <div className="kpis">
            <div className="kpi" style={{ ["--kpi-accent" as string]: cfg ? "var(--series-2)" : "var(--series-3)" }}>
              <div className="head"><span className="label">Stato</span></div>
              <div className="value">{cfg ? "Attivo" : "Da collegare"}</div>
              <div className="detail">{cfg?.voiceDefault ? `voce predefinita impostata` : "nessuna voce predefinita"}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-1)" }}>
              <div className="head"><span className="label">Voci disponibili</span></div>
              <div className="value">{voci.ok ? voci.voci.length : "—"}</div>
              <div className="detail">{voci.ok ? `${voci.voci.filter((v) => v.category === "cloned").length} cloni tuoi` : voci.error}</div>
            </div>
            <div className="kpi" style={{ ["--kpi-accent" as string]: "var(--series-4)" }}>
              <div className="head"><span className="label">Prese uniche</span></div>
              <div className="value">{prese.length}</div>
              <div className="detail">{audio.length} voci di scena · ~{caratteri.toLocaleString("it-IT", { useGrouping: true })} caratteri</div>
            </div>
          </div>
        </section>

        <section style={{ marginTop: 18 }}>
          <div className="panel">
            <div className="panel-head"><h3>Le prese uniche</h3></div>
            {prese.length === 0 ? (
              <p className="tk-muted">
                Nessuna ancora. Si fa dal tab <b>Finale</b> di un&apos;ad, PRIMA di generare le clip:
                fissa le durate vere delle scene.
              </p>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr><th>Ad</th><th>Durata</th><th>Ascolta</th></tr></thead>
                <tbody>
                  {prese.map((p) => (
                    <tr key={p.id}>
                      <td><Link className="day-link" href={`/studio/${p.id}`}>{p.name}</Link></td>
                      <td>{Number(p.vo_duration ?? 0).toFixed(1)}s</td>
                      <td><audio src={p.vo_url} controls preload="none" style={{ height: 30 }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            <p className="sim-note">
              La voce del progetto si sceglie dentro l&apos;ad (barra in alto); le impostazioni fini
              (stabilità, velocità, formato) stanno nella configurazione del connettore — i default
              sono già tarati per il parlato pubblicitario.
            </p>
          </div>
        </section>
        <section style={{ marginTop: 22, maxWidth: 600 }}>
          {/* La chiave si cambia QUI, non solo dalla pagina generale:
              la configurazione sta dove sta il monitoraggio. */}
          <ChiaveConnettore id="elevenlabs" />
        </section>
      </main>
    </div>
  );
}
