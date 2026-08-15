"use client";

// La galleria dei framework: si sfoglia, si apre, si parte.
//
// Ogni card porta tre cose che un template non ha: da quale campagna reale
// viene (col risultato), QUANDO conviene usarlo, e la sequenza completa delle
// sezioni con l'obiettivo di ognuna. «Parti da questo» non copia un testo:
// crea il progetto e applica il flow — le sezioni nascono vuote ma ognuna sa
// già che compito ha, e l'AI le sviluppa dalla Lavagna.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

type Framework = {
  id: string; nome: string; fonte: string; quando: string; durata: number;
  sezioni: { label: string; obiettivo: string; durata: number }[];
};

export default function FrameworkGallery({ framework }: { framework: Framework[] }) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  async function post(url: string, body: Record<string, unknown>) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try { return await r.json(); } catch { return { ok: false, error: "Risposta non valida" }; }
  }

  // Due chiamate, un gesto: il progetto nasce SENZA lo scheletro default
  // (le scene le mette il flow), poi il flow si applica sopra.
  async function partiDa(f: Framework) {
    if (busy) return;
    setBusy(f.id); setErrore(null);
    try {
      const nomeProgetto = nome.trim() || `${f.nome} · ${new Date().toLocaleDateString("it-IT")}`;
      const p = await post("/api/studio/progetto", { nome: nomeProgetto, scheletro: false });
      if (!p.ok) { setErrore(p.error ?? "Progetto non creato"); return; }
      const a = await post("/api/studio/flow", { azione: "applica", progetto_id: p.id, flow: f.id });
      if (!a.ok) { setErrore(`Progetto creato ma flow non applicato: ${a.error}`); return; }
      router.push(`/studio/${p.id}`);
    } finally { setBusy(null); }
  }

  return (
    <div className="fw">
      {errore && <div className="mk-errore">{errore}</div>}

      <div className="fw-grid">
        {framework.map((f) => {
          const su = aperto === f.id;
          return (
            <div key={f.id} className={`fw-card ${su ? "on" : ""}`}>
              <button className="fw-head" type="button" onClick={() => { setAperto(su ? null : f.id); setNome(""); }}>
                <b>{t(f.nome)}</b>
                <em className="fw-fonte">{f.fonte}</em>
                <span className="fw-quando">{t(f.quando)}</span>
                <span className="fw-meta">{f.sezioni.length} {t("sezioni")} · ~{f.durata}s</span>
              </button>

              {su && (
                <div className="fw-corpo">
                  <ol className="fw-sezioni">
                    {f.sezioni.map((s, i) => (
                      <li key={`${s.label}-${i}`}>
                        <b>{t(s.label)}</b>
                        <span className="fw-dur">{s.durata}s</span>
                        <em>{t(s.obiettivo)}</em>
                      </li>
                    ))}
                  </ol>

                  <div className="fw-parti">
                    <input value={nome} onChange={(e) => setNome(e.target.value)}
                      placeholder={t("Il nome della tua ad (vuoto: lo mette il framework)")} />
                    <button className="sb-all" type="button" disabled={busy === f.id}
                      onClick={() => void partiDa(f)}>
                      {busy === f.id ? t("Creo…") : `✨ ${t("Parti da questo")}`}
                    </button>
                  </div>
                  <p className="fw-nota">
                    {t("Il progetto nasce con queste sezioni già in fila: dalla Lavagna le sviluppi con l'AI, ognuna sapendo il suo compito.")}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
