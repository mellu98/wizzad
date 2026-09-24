"use client";

// Il CAST dell'ad: chi recita, com'è vestito, con che voce, e da quale
// inquadratura parte ogni sua clip.
//
// Erano quattro cose in quattro posti — l'avatar nella libreria, la voce in
// un select, i vestiti dentro un ambiente, il frame dentro la singola scena —
// e nessuno le vedeva insieme. Ma è una domanda sola: «questa persona, in
// questa ad, com'è?». Se la risposta cambia fra la clip 2 e la 7, l'ad è da
// rifare, e lo si scopre in montaggio.
//
// La camera fissa è la parte che fa la differenza in un'intervista: la scegli
// una volta per persona e ogni sua clip riparte da lì — stessa distanza,
// stessa luce, stessa posizione. È la ragione per cui venti clip sembrano
// girate nello stesso minuto invece che in venti riprese diverse.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

type Membro = {
  id: number; nome: string; foto: string[]; voce: string | null;
  ruolo: string; scene: number; camera: string | null; frameDisponibili: string[];
};

export default function DirezioneCast({ progettoId, onAggiorna }: {
  progettoId: number; onAggiorna?: () => void;
}) {
  const t = useT();
  const [cast, setCast] = useState<Membro[]>([]);
  const [voci, setVoci] = useState<{ voice_id: string; name: string; preview_url: string | null }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [apri, setApri] = useState<number | null>(null);

  const carica = useCallback(async () => {
    const j = await fetch(`/api/studio/cast?progetto=${progettoId}`).then(leggiJson).catch(() => null);
    if (j?.ok) setCast(j.cast ?? []);
  }, [progettoId]);
  useEffect(() => { void carica(); }, [carica]);
  useEffect(() => {
    void fetch("/api/studio/voci").then(leggiJson)
      .then((j) => { if (j?.ok) setVoci(j.voci ?? []); }).catch(() => null);
  }, []);

  async function scegliCamera(avatarId: number, url: string | null) {
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/cast", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "camera", progetto_id: progettoId, avatar_id: avatarId, url }),
      }).then(leggiJson);
      setMsg(j.ok
        ? url
          ? `${t("Inquadratura fissata")}${j.applicate ? ` · ${j.applicate} ${t("scene senza frame partono da qui")}` : ""}.`
          : t("Inquadratura tolta: le scene nuove genereranno il loro frame.")
        : (j.error ?? t("Non salvata")));
      await carica(); onAggiorna?.();
    } finally { setBusy(false); }
  }

  async function assegnaVoce(avatarId: number, voiceId: string) {
    setBusy(true);
    try {
      await fetch("/api/studio/avatar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ azione: "salva", id: avatarId, voce: voiceId }),
      });
      await carica();
    } finally { setBusy(false); }
  }

  if (cast.length === 0) return null;
  const dueVoci = cast.length > 1;
  const stessaVoce = dueVoci && cast[0].voce && cast.every((c) => c.voce === cast[0].voce);

  return (
    <div className="cst">
      <div className="cst-testa">
        <b>{t("Il cast di questa ad")}</b>
        <span>{cast.length} {cast.length === 1 ? t("persona") : t("persone")} · {t("voce, vestiti e inquadratura si decidono qui una volta")}</span>
      </div>

      {stessaVoce && (
        <p className="dgn-blocca">⚠ {t("Due volti con la STESSA voce: l'ad suonerà come una persona sola. Cambiane una qui sotto.")}</p>
      )}

      <div className="cst-griglia">
        {cast.map((m) => {
          const vocePronta = voci.find((v) => v.voice_id === m.voce);
          return (
            <div className="cst-card" key={m.id}>
              <div className="cst-head">
                {m.foto[0]
                  /* eslint-disable-next-line @next/next/no-img-element */
                  ? <img className="cst-foto" src={m.foto[0]} alt="" />
                  : <div className="cst-foto cst-foto-no">?</div>}
                <div className="cst-nome">
                  <Link href={`/studio/avatar/${m.id}`}>{m.nome} →</Link>
                  <span>{m.ruolo === "conduce" ? t("conduce") : m.ruolo === "protagonista" ? t("protagonista") : t("in scena")} · {m.scene} {t("scene")}</span>
                </div>
              </div>

              <label className="cst-campo">
                <span>🔊 {t("Voce")}</span>
                <select value={m.voce ?? ""} disabled={busy || voci.length === 0}
                  onChange={(e) => e.target.value && assegnaVoce(m.id, e.target.value)}>
                  <option value="">{voci.length ? t("— quella del progetto") : t("collega ElevenLabs")}</option>
                  {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
                </select>
              </label>
              {vocePronta?.preview_url && (
                <button className="pgd-link" type="button"
                  onClick={() => void new Audio(vocePronta.preview_url!).play()}>▶ {t("Ascolta")}</button>
              )}

              {/* L'inquadratura fissa: si sceglie fra i frame già generati in
                  QUESTA ad, perché sono fotogrammi di questo set e non di un
                  altro. Da lì riparte ogni sua clip. */}
              <div className="cst-camera">
                <span className="cst-eti">🎥 {t("Inquadratura fissa")}</span>
                {m.camera ? (
                  <div className="cst-scelta">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.camera} alt="" />
                    <button className="pgd-link" type="button" disabled={busy}
                      onClick={() => scegliCamera(m.id, null)}>{t("togli")}</button>
                  </div>
                ) : (
                  <p className="cst-nota">{t("Nessuna: ogni sua clip genererà il proprio frame, e la distanza dalla camera cambierà.")}</p>
                )}
                {m.frameDisponibili.length > 0 && (
                  <>
                    <button className="pgd-link" type="button" onClick={() => setApri(apri === m.id ? null : m.id)}>
                      {apri === m.id ? t("chiudi") : `${t("scegli fra i frame di quest'ad")} (${m.frameDisponibili.length})`}
                    </button>
                    {apri === m.id && (
                      <div className="pgd-prove">
                        {m.frameDisponibili.map((u) => (
                          <button key={u} type="button" className={`pgd-prova ${m.camera === u ? "on" : ""}`}
                            disabled={busy} onClick={() => scegliCamera(m.id, u)}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={u} alt="" />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {msg && <p className="dgn-msg">{msg}</p>}
    </div>
  );
}
