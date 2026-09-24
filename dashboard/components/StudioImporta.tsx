"use client";

// «Incolla copione»: il copione scritto fuori (timestamp, ON SCREEN,
// separatori) diventa l'ad. Il sistema capisce le variabili del formato —
// i tempi sono le durate vere, le quadre etichettate sono indicazioni
// visive, il resto è battuta — e l'AI scrive subito le regie realizzando
// le indicazioni. Gli sforamenti (parole oltre il budget della clip) si
// dichiarano scena per scena: si sistemano in Lavagna, non si tagliano
// in silenzio.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

const ESEMPIO = `**[00:00 – 00:02]** *[ON SCREEN: mostra uno store anonimo]*
Questo è un cimitero di soldi.

---

**[00:02 – 00:07]**
La battuta della scena dopo…`;

export default function StudioImporta({ progettoId }: { progettoId: number }) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState(false);
  const [testo, setTesto] = useState("");
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<{ scene: number; durata: number; avvisi: string[]; regie: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [conferma, setConferma] = useState(false);

  async function importa(sostituisci = false) {
    if (busy || !testo.trim()) return;
    setBusy(true); setErr(null); setEsito(null);
    try {
      const r = await fetch("/api/studio/importa", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId, testo, ...(sostituisci ? { sostituisci: true } : {}) }),
      });
      const j = await leggiJson(r);
      if (!j.ok) {
        if (j.serve_conferma) { setConferma(true); setErr(j.error); return; }
        setErr(j.error ?? t("Non riuscito")); return;
      }
      setConferma(false);
      setEsito({
        scene: j.scene, durata: j.durata_totale, avvisi: j.avvisi ?? [],
        regie: j.regie?.scritte != null
          ? `${j.regie.scritte} ${t("regie scritte dall'AI")}`
          : `${t("regie non scritte")}: ${j.regie?.errore ?? ""}`,
      });
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <button className="sb-ghost" type="button" onClick={() => setAperto(true)}
        title={t("Incolla un copione scritto fuori: timestamp, ON SCREEN e battute diventano le scene")}>
        📋 {t("Incolla copione")}
      </button>
      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg" style={{ maxWidth: 640 }}>
            <div className="fp-head">
              <h3>{t("Incolla il copione")}</h3>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>
            <div className="snp snp-dlg-body">
              <p className="snp-guida">
                {t("Il sistema capisce le variabili del formato: i timestamp [00:00 – 00:02] sono le durate vere, le quadre [ON SCREEN: …] sono indicazioni visive che finiscono nella regia, il resto è battuta. Le scene nascono complete e l'AI scrive subito le regie.")}
              </p>
              <textarea className="imp-testo" value={testo} onChange={(e) => setTesto(e.target.value)}
                rows={12} placeholder={ESEMPIO} autoFocus />
              {err && <p className="tk-bad" style={{ fontSize: 12 }}>{err}</p>}
              {esito && (
                <div className="imp-esito">
                  <b>✓ {esito.scene} {t("scene")} · ~{esito.durata}s · {esito.regie}</b>
                  {esito.avvisi.length > 0 && (
                    <ul>
                      {esito.avvisi.map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  )}
                </div>
              )}
              <div className="snp-actions">
                <button className="tk-btn" onClick={() => setAperto(false)} type="button">
                  {esito ? t("Chiudi") : t("Annulla")}
                </button>
                {conferma ? (
                  <button className="sb-all" onClick={() => void importa(true)} disabled={busy} type="button">
                    {busy ? "…" : `⚠ ${t("Sostituisci il copione esistente")}`}
                  </button>
                ) : (
                  <button className="sb-all" onClick={() => void importa()} disabled={busy || !testo.trim()} type="button">
                    {busy ? t("Leggo il copione e scrivo le regie…") : `📋 ${t("Importa e scrivi le regie")}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
