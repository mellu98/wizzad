"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { euro } from "@/lib/wizzad/conto";
import type { Mancante } from "@/lib/wizzad/scene-avanzate";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try { return await r.json(); } catch { return { ok: false, error: `HTTP ${r.status}` }; }
}

/**
 * «Genera quello che manca» (D8), per chi si fida. Mostra cosa parte e il
 * totale in euro, poi spende solo se la persona conferma quel totale. Dal
 * server la coda lavora da sola: si può chiudere la pagina.
 */
export default function GeneraMancante({ adId, bloccato }: { adId: number; bloccato: boolean }) {
  const router = useRouter();
  const [piano, setPiano] = useState<(Mancante & { ripresa: boolean }) | null>(null);
  const [occupato, setOccupato] = useState<string | null>(null);
  const [esito, setEsito] = useState<{ ok: boolean; testo: string } | null>(null);

  async function guarda() {
    setEsito(null); setOccupato("Guardo cosa manca…");
    const r = await post("/api/wizzad/mancante", { azione: "piano", ad_id: adId });
    setOccupato(null);
    if (!r.ok) return setEsito({ ok: false, testo: r.error ?? "Non riesco a leggere l'ad." });
    setPiano(r);
  }
  async function avvia() {
    if (!piano || piano.totale == null) return;
    setOccupato("Metto tutto in coda…");
    const r = await post("/api/wizzad/mancante", { azione: "avvia", ad_id: adId, conferma_euro: piano.totale });
    setOccupato(null); setPiano(null);
    if (!r.ok) return setEsito({ ok: false, testo: r.error ?? "Non è partito." });
    setEsito({ ok: true, testo: `In coda: ${r.immagini} fotogrammi e ${r.clip} clip. Lavora il server: puoi chiudere la pagina.` });
    router.refresh();
  }

  const fotogrammi = piano?.passi.filter((p) => p.tipo === "immagine").length ?? 0;
  const clip = piano?.passi.filter((p) => p.tipo === "video").length ?? 0;
  return (
    <div className="wz-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span className="wz-kicker">Per chi si fida</span>
      <button className="wz-btn chiaro piccolo" style={{ alignSelf: "flex-start" }} disabled={bloccato || !!occupato} onClick={guarda}>Genera quello che manca</button>
      {piano && (
        <div className="wz-preventivo" style={{ flexDirection: "column", alignItems: "flex-start" }}>
          {piano.passi.length === 0
            ? <span>Non manca niente da generare.</span>
            : <span>Mancano {fotogrammi} fotogrammi e {clip} clip: costano circa <b>{euro(piano.totale)}</b>{piano.totale == null ? " (un prezzo non si sa)" : ""}. Le scene già fatte non si toccano.</span>}
          {piano.saltate.slice(0, 3).map((s) => <span key={s.scena_id} className="wz-nota">Scena {s.n}: {s.perche}</span>)}
          {piano.ripresa && piano.passi.length > 0 && <span className="wz-nota">La ripresa unica si avvia una parte alla volta: usa «Fai la ripresa» sulla scena.</span>}
          <span style={{ display: "flex", gap: 8 }}>
            <button className="wz-btn chiaro piccolo" onClick={() => setPiano(null)}>Annulla</button>
            {!piano.ripresa && piano.passi.length > 0 && <button className="wz-btn blu piccolo" disabled={piano.totale == null || !!occupato} onClick={avvia}>Fallo · {euro(piano.totale)}</button>}
          </span>
        </div>
      )}
      {occupato && <span className="wz-nota" role="status">{occupato}</span>}
      {esito && <span className={esito.ok ? "wz-nota" : "wz-errore"} role={esito.ok ? "status" : "alert"}>{esito.testo}</span>}
    </div>
  );
}
