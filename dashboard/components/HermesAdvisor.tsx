"use client";

import { useEffect, useState } from "react";

type Sugg = { titolo: string; dettaglio: string; priorita?: string };

export default function HermesAdvisor() {
  const [loading, setLoading] = useState(true);
  const [cosa, setCosa] = useState("");
  const [sugg, setSugg] = useState<Sugg[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true); setErr(null);
    try {
      const r = await fetch("/api/hermes/advisor");
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "Errore");
      setCosa(j.cosa ?? ""); setSugg((j.suggerimenti as Sugg[]) ?? []);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="adv">
      <div className="adv-head">
        <div className="adv-title"><span className="adv-eye">◉</span> Osservatore</div>
        <button className="adv-refresh" onClick={load} disabled={loading}>{loading ? "…" : "↻"}</button>
      </div>
      {err ? (
        <div className="adv-err">{err}</div>
      ) : loading && !cosa ? (
        <div className="adv-muted">Osservo cosa sta facendo Hermes…</div>
      ) : (
        <>
          <div className="adv-cosa">{cosa || "Nessuna attività recente da osservare."}</div>
          {sugg.length > 0 && (
            <div className="adv-sugg">
              <div className="adv-sugg-label">Miglioramenti proposti</div>
              {sugg.map((s, i) => (
                <div key={i} className="adv-item">
                  <div className="adv-item-top">
                    <span className={`adv-prio ${s.priorita ?? "media"}`} />
                    <strong>{s.titolo}</strong>
                  </div>
                  <p>{s.dettaglio}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
