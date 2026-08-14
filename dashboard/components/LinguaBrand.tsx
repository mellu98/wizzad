"use client";

// Il selettore di lingua.
//
// Ne governa due, e tenerle separate è il punto: un'agenzia italiana che vende
// in Germania lavora in italiano e produce in tedesco. Metterle su un
// interruttore solo obbligherebbe a scegliere quale delle due sbagliare.
//
//   INTERFACCIA → il pannello che usi tu. La scelta è personale (sta in un
//                 cookie): due soci dello stesso account possono lavorare in
//                 due lingue senza imporsela a vicenda. L'account tiene il
//                 valore predefinito, per chi entra la prima volta.
//   CONTENUTI   → quello che il pubblico legge e sente: speech, copy delle
//                 scene, sottotitoli, testo delle statiche, voce.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LINGUE } from "@/lib/lingue";
import { copertura } from "@/lib/i18n/voci";
import { useT } from "@/components/LinguaProvider";

type Quale = "interfaccia" | "contenuti";

function Griglia({
  attuale, scelta, onScegli, etichettaInUso,
}: { attuale: string; scelta: string; onScegli: (id: string) => void; etichettaInUso: string }) {
  return (
    <div className="lng-griglia">
      {LINGUE.map((l) => (
        <button key={l.id} type="button"
          className={`lng-scelta${scelta === l.id ? " on" : ""}`}
          onClick={() => onScegli(l.id)}>
          <span className="lng-bandiera">{l.bandiera}</span>
          <span className="lng-nomi">
            <b>{l.nome}</b>
            <em>{l.nativo}</em>
          </span>
          {attuale === l.id && <span className="lng-corrente">{etichettaInUso}</span>}
        </button>
      ))}
    </div>
  );
}

export default function LinguaBrand({
  interfaccia, contenuti, nomeBrand,
}: { interfaccia: string; contenuti: string; nomeBrand: string }) {
  const router = useRouter();
  const t = useT();
  const [tab, setTab] = useState<Quale>("interfaccia");
  const [ui, setUi] = useState(interfaccia);
  const [cont, setCont] = useState(contenuti);
  const [busy, setBusy] = useState(false);
  const [esito, setEsito] = useState<{ ok: boolean; testo: string } | null>(null);

  const attuale = tab === "interfaccia" ? interfaccia : contenuti;
  const scelta = tab === "interfaccia" ? ui : cont;
  const cambiata = scelta !== attuale;
  const cop = copertura(ui);

  async function salva() {
    setBusy(true); setEsito(null);
    try {
      const r = await fetch("/api/impostazioni", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tab === "interfaccia"
            ? { azione: "lingua_ui", lingua: ui }
            : { azione: "lingua", lingua: cont }
        ),
      });
      const j = await r.json();
      if (!j.ok) { setEsito({ ok: false, testo: j.error ?? "Non salvata" }); return; }
      const nome = LINGUE.find((l) => l.id === scelta)?.nome;
      setEsito({
        ok: true,
        testo: tab === "interfaccia"
          ? `Interfaccia in ${nome}.`
          : `Da adesso i contenuti di ${nomeBrand} escono in ${nome}.`,
      });
      router.refresh();
    } catch (e) {
      setEsito({ ok: false, testo: (e as Error).message });
    } finally { setBusy(false); }
  }

  return (
    <div className="lng">
      <div className="lng-tab">
        <button type="button" className={tab === "interfaccia" ? "on" : ""} onClick={() => setTab("interfaccia")}>
          {t("Lingua dell'interfaccia")}
        </button>
        <button type="button" className={tab === "contenuti" ? "on" : ""} onClick={() => setTab("contenuti")}>
          {t("Lingua dei contenuti")}
        </button>
      </div>

      {tab === "interfaccia" ? (
        <>
          <Griglia attuale={interfaccia} scelta={ui} onScegli={setUi} etichettaInUso={t("in uso")} />
          <div className="lng-piede">
            <p className="tk-muted">
              È il pannello che usi tu, e la scelta resta tua: vale su questo browser,
              non la imponi a chi lavora con te. La traduzione copre{" "}
              <b>{cop.tradotte} voci su {cop.totale}</b> — navigazione, barra in alto e
              azioni comuni. Il resto è ancora in italiano e si aggiunge una voce alla
              volta: una stringa non tradotta esce in italiano, non come un codice.
            </p>
            <button className="lp2-cta" disabled={!cambiata || busy} onClick={salva}>
              {busy ? "…" : cambiata ? t("Salva") : t("in uso")}
            </button>
          </div>
        </>
      ) : (
        <>
          <Griglia attuale={contenuti} scelta={cont} onScegli={setCont} etichettaInUso={t("in uso")} />
          <div className="lng-piede">
            <p className="tk-muted">
              È la lingua di quello che il pubblico legge e sente: speech, copy delle
              scene, sottotitoli, testo delle statiche, voce. Vale da adesso — i progetti
              già aperti si tengono la lingua con cui sono nati, perché un&apos;ad a metà
              non deve uscire mezza italiana e mezza tedesca.
            </p>
            <button className="lp2-cta" disabled={!cambiata || busy} onClick={salva}>
              {busy ? "…" : cambiata ? t("Salva") : t("in uso")}
            </button>
          </div>
        </>
      )}

      {esito && <div className={esito.ok ? "adm-ok" : "mk-errore"}>{esito.testo}</div>}
    </div>
  );
}
