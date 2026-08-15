"use client";

// Il popup di «Anima»: una scena d'ad in miniatura.
//
// Prima «Anima» partiva a vuoto: un click, nessuna domanda, e la clip usciva
// con la sola animazione di default — senza battuta, senza regia, senza mani.
// Qui il click apre la STESSA card che si usa nello storyboard, già montata
// sull'immagine cliccata come start frame: cosa dice (col budget parole della
// durata), cosa succede, mani, emozione, formato, durata. Le leve sono quelle
// vere della card scena: stessa API, stessi frammenti di prompt.

import { useState } from "react";
import { MANI_OPZIONI, verificaSpeech, durataPerSpeech } from "@/lib/studio/prompting";
import { EMOZIONI } from "@/lib/studio/emozioni";
import { useT } from "@/components/LinguaProvider";

export type AnimaParametri = {
  speech: string; regia: string; durata: number;
  mani: string; emozione: string | null; formato: string;
};

export default function AnimaScena({
  url, busy, onGenera, onChiudi,
}: {
  url: string; busy: boolean;
  onGenera: (p: AnimaParametri) => void;
  onChiudi: () => void;
}) {
  const t = useT();
  const [speech, setSpeech] = useState("");
  const [regia, setRegia] = useState("");
  const [durata, setDurata] = useState(8);
  const [mani, setMani] = useState("non_specificato");
  const [emozione, setEmozione] = useState("");
  const [formato, setFormato] = useState("9:16");

  const v = verificaSpeech(speech, durata);
  const giusta = durataPerSpeech(speech);

  return (
    <div className="fp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onChiudi(); }}>
      <div className="an-dlg">
        <div className="an-head">
          <b>{t("Anima questa scena")}</b>
          <span className="tk-muted">{t("La clip parte da questa immagine: qui decidi cosa dice e cosa succede.")}</span>
          <button className="an-x" type="button" onClick={onChiudi} aria-label={t("Chiudi")}>✕</button>
        </div>

        <div className="an-corpo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="an-frame"><img src={url} alt="" /></div>

          <div className="an-campi">
            <div className="an-scelte">
              <label className="sb-scelta">
                <span className="sb-scelta-l">{t("Mani")}</span>
                <select className="sb-mani" value={mani} onChange={(e) => setMani(e.target.value)}>
                  {MANI_OPZIONI.map((m) => <option key={m.id} value={m.id} title={m.nota}>{t(m.label)}</option>)}
                </select>
              </label>
              <label className="sb-scelta">
                <span className="sb-scelta-l">{t("Emozione")}</span>
                <select className="sb-mani" value={emozione} onChange={(e) => setEmozione(e.target.value)}>
                  <option value="">😐 {t("neutro")}</option>
                  <optgroup label={t("Il problema addosso")}>
                    {EMOZIONI.filter((e) => e.gruppo === "negativa").map((e) => <option key={e.id} value={e.id}>{t(e.label)}</option>)}
                  </optgroup>
                  <optgroup label={t("La soluzione addosso")}>
                    {EMOZIONI.filter((e) => e.gruppo === "positiva").map((e) => <option key={e.id} value={e.id}>{t(e.label)}</option>)}
                  </optgroup>
                </select>
              </label>
              <label className="sb-scelta">
                <span className="sb-scelta-l">{t("Formato")}</span>
                <select className="sb-mani" value={formato} onChange={(e) => setFormato(e.target.value)}>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="16:9">16:9</option>
                </select>
              </label>
              <label className="sb-scelta">
                <span className="sb-scelta-l">{t("Durata")}</span>
                <span className="sb-durbox" title={t("Durata della clip in secondi")}>
                  <input className="sb-dur" type="number" min={2} max={30} value={durata}
                    onChange={(e) => setDurata(Number(e.target.value) || 8)} />
                  <span className="sb-dur-s">s</span>
                </span>
              </label>
            </div>

            <label className="an-campo">
              <span className="sb-lab-riga">
                {t("Cosa dice")} <em className="sb-lab-tec">speech</em>
                {/* La durata giusta è quella che il copy richiede: il bottone
                    compare solo quando le due non combaciano. */}
                {speech.trim() && giusta !== durata && (
                  <button className="sb-adatta" type="button" onClick={() => setDurata(giusta)}>
                    ⏱ {t("portala a")} {giusta}s
                  </button>
                )}
              </span>
              <textarea value={speech} onChange={(e) => setSpeech(e.target.value)}
                placeholder={t("Cosa dice la persona, come lo direbbe davvero…")} />
              {speech.trim() && <span className={`lav-parole ${v.stato}`}>{v.messaggio}</span>}
            </label>

            <label className="an-campo">
              <span className="sb-lab-riga">{t("Cosa si vede")} <em className="sb-lab-tec">regia</em></span>
              <textarea value={regia} onChange={(e) => setRegia(e.target.value)}
                placeholder={t("Cosa succede nella clip: movimento, azione, camera. Vuoto = l'immagine prende vita con moto naturale.")} />
            </label>

            <div className="an-azioni">
              <button className="skl-ghost" type="button" onClick={onChiudi}>{t("Chiudi")}</button>
              <button className="sb-all" type="button" disabled={busy}
                onClick={() => onGenera({ speech: speech.trim(), regia: regia.trim(), durata, mani, emozione: emozione || null, formato })}>
                {busy ? t("In lavorazione…") : `▶ ${t("Genera clip")}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
