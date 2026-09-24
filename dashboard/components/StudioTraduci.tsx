"use client";

// «Traduci l'ad»: porta l'ad in un'altra lingua TENENDO le clip.
//
// La qualità massima non è rigenerare: è tenere la recitazione già pagata e
// rifare solo voce e labbra (ridoppio, ~0,10 € a clip). La traduzione è
// transcreazione: l'argomento resta, il registro diventa quello della lingua
// target, e valuta/prezzi restano del MERCATO — che non cambia con la lingua.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { LINGUE } from "@/lib/lingue";
import { leggiJson } from "@/lib/leggi-json";

export default function StudioTraduci({ progettoId, linguaAttuale }: {
  progettoId: number;
  linguaAttuale: string;
}) {
  const router = useRouter();
  const t = useT();
  const [aperto, setAperto] = useState(false);
  const [lingua, setLingua] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function traduci() {
    if (!lingua || busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/studio/traduci", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progetto_id: progettoId, lingua }),
      });
      const j = await leggiJson(r);
      if (!j.ok) { setErr(j.error ?? t("Non riuscito")); return; }
      router.push(`/studio/${j.id}`);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  const scelte = LINGUE.filter((l) => l.id !== linguaAttuale);

  return (
    <>
      <button className="sb-ghost" type="button" onClick={() => setAperto(true)}
        title={t("Porta l'ad in un'altra lingua tenendo le clip: si ridoppia, non si rigira")}>
        🌍 {t("Traduci")}
      </button>
      {aperto && (
        <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) setAperto(false); }}>
          <div className="snp-dlg" style={{ maxWidth: 440 }}>
            <div className="fp-head">
              <h3>{t("Traduci l'ad")}</h3>
              <button className="fp-x" onClick={() => setAperto(false)} type="button" aria-label="Chiudi">✕</button>
            </div>
            <div className="snp snp-dlg-body">
              <p className="snp-guida">
                {t("Le clip restano — recitazione, gesti e ritmo sono già pagati. Si rifanno solo la voce e le labbra (~0,10 € a clip). Valuta, prezzi e riferimenti non si toccano: il mercato non cambia con la lingua.")}
              </p>
              <div className="snp-fields">
                <select value={lingua} onChange={(e) => setLingua(e.target.value)} autoFocus>
                  <option value="">{t("In che lingua la porto?")}</option>
                  {scelte.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
                </select>
              </div>
              <div className="snp-actions">
                {err && <span className="tk-bad" style={{ fontSize: 12 }}>{err}</span>}
                <button className="tk-btn" onClick={() => setAperto(false)} type="button">{t("Annulla")}</button>
                <button className="sb-all" onClick={() => void traduci()} disabled={busy || !lingua} type="button">
                  {busy ? t("Traduco il copione…") : `🌍 ${t("Traduci e ridoppia")}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
