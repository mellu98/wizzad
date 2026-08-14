"use client";

// La lingua dei contenuti dell'account.
//
// È l'impostazione con l'effetto più largo del pannello: comanda lo speech
// delle clip, il copy delle sezioni, i sottotitoli, il testo delle statiche e
// il codice mandato al sintetizzatore. Per questo la pagina dice cosa NON fa —
// non traduce il passato, e non cambia la lingua dell'interfaccia.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LINGUE } from "@/lib/lingue";

export default function LinguaBrand({ attuale, nomeBrand }: { attuale: string; nomeBrand: string }) {
  const router = useRouter();
  const [scelta, setScelta] = useState(attuale);
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<{ ok: boolean; testo: string } | null>(null);

  const cambiata = scelta !== attuale;

  async function salva() {
    setBusy(true); setEsito(null);
    try {
      const r = await fetch("/api/impostazioni", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "lingua", lingua: scelta }),
      });
      const j = await r.json();
      if (!j.ok) { setEsito({ ok: false, testo: j.error ?? "Non salvata" }); return; }
      setEsito({ ok: true, testo: `Da adesso i contenuti di ${nomeBrand} escono in ${LINGUE.find((l) => l.id === scelta)?.nome}.` });
      router.refresh();
    } catch (e) {
      setEsito({ ok: false, testo: (e as Error).message });
    } finally { setBusy(false); }
  }

  return (
    <div className="lng">
      <div className="lng-griglia">
        {LINGUE.map((l) => (
          <button key={l.id} type="button"
            className={`lng-scelta${scelta === l.id ? " on" : ""}`}
            onClick={() => setScelta(l.id)}>
            <span className="lng-bandiera">{l.bandiera}</span>
            <span className="lng-nomi">
              <b>{l.nome}</b>
              <em>{l.nativo}</em>
            </span>
            {attuale === l.id && <span className="lng-corrente">in uso</span>}
          </button>
        ))}
      </div>

      <div className="lng-piede">
        <p className="tk-muted">
          Vale da adesso. I progetti già aperti si tengono la lingua con cui sono nati:
          un&apos;ad a metà non deve uscire mezza italiana e mezza tedesca. Niente viene
          ritradotto all&apos;indietro, e l&apos;interfaccia resta in italiano — la usa chi
          gestisce, non chi compra.
        </p>
        <button className="lp2-cta" disabled={!cambiata || busy} onClick={salva}>
          {busy ? "…" : cambiata ? "Salva la lingua" : "Già impostata"}
        </button>
      </div>

      {esito && <div className={esito.ok ? "adm-ok" : "mk-errore"}>{esito.testo}</div>}
    </div>
  );
}
