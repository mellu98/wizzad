"use client";

// «Come si gira qui»: le impostazioni di partenza del brand.
//
// Il numero che l'ha fatta nascere: su 31 ads reali il formato era SEMPRE lo
// stesso, il set mancava in 29, l'ambiente in tutte e 31, il motore immagini
// in 30. Ogni impostazione era o sempre uguale — e allora chiederla a ogni ad
// è rumore — o sempre vuota, e allora è il buco della coerenza che si scopre
// in montaggio, dopo aver pagato le clip.
//
// Qui si decide una volta. Ogni ad nuova parte da qui, e ogni campo resta
// sovrascrivibile sulla singola ad: un default che non si può cambiare non è
// un default, è una gabbia.

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/components/LinguaProvider";
import { STILI_AD } from "@/lib/studio/styles";
import { FLOWS } from "@/lib/studio/flows";
import { STILI_BROLL } from "@/lib/studio/stili-broll";
import { LINGUE } from "@/lib/lingue";
import { PRESET_VOCE } from "@/lib/voce/preset";
import { leggiJson } from "@/lib/leggi-json";

type Preset = Record<string, string | number | boolean | null>;
type Stato = { compilati: number; totali: number; mancanti: string[] };

export default function PresetBrand({
  avatars, luoghi, modelli,
}: {
  avatars: { id: number; name: string }[];
  luoghi: { id: number; name: string }[];
  modelli: { id: number; kind: string; label: string; stima: number }[];
}) {
  const t = useT();
  const [p, setP] = useState<Preset>({});
  const [stato, setStato] = useState<Stato | null>(null);
  const [voci, setVoci] = useState<{ voice_id: string; name: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const carica = useCallback(async () => {
    const j = await fetch("/api/studio/preset").then(leggiJson).catch(() => null);
    if (j?.ok) { setP(j.preset ?? {}); setStato(j.stato ?? null); }
  }, []);
  useEffect(() => { void carica(); }, [carica]);
  useEffect(() => {
    void fetch("/api/studio/voci").then(leggiJson)
      .then((j) => { if (j?.ok) setVoci(j.voci ?? []); }).catch(() => null);
  }, []);

  async function salva(campo: string, valore: string | number | boolean | null) {
    setP((x) => ({ ...x, [campo]: valore }));
    setBusy(true); setMsg(null);
    try {
      const j = await fetch("/api/studio/preset", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo]: valore }),
      }).then(leggiJson);
      if (j.ok) { setP(j.preset); setStato(j.stato); setMsg(t("Salvato: vale dalla prossima ad.")); }
      else setMsg(j.error ?? t("Non salvato"));
    } finally { setBusy(false); }
  }

  const s = (k: string) => (p[k] == null ? "" : String(p[k]));
  const imgs = modelli.filter((m) => m.kind === "image");
  const vids = modelli.filter((m) => m.kind === "video");

  return (
    <div className="prs">
      {stato && (
        <div className={`prs-stato ${stato.compilati >= stato.totali - 2 ? "ok" : ""}`}>
          <b>{stato.compilati}/{stato.totali} {t("impostazioni decise")}</b>
          {stato.mancanti.length > 0 && (
            <span>{t("mancano")}: {stato.mancanti.join(", ")} — {t("ogni ad nuova te le richiederà, o partirà senza")}</span>
          )}
        </div>
      )}

      <div className="prs-blocchi">
        <section className="prs-blocco">
          <h4>{t("Come si presenta")}</h4>
          <p>{t("Lo stile e il formato che questo brand usa quasi sempre. Cambiarli sulla singola ad resta possibile: qui si toglie solo la domanda.")}</p>
          <label><span>{t("Stile")}</span>
            <select value={s("style")} onChange={(e) => salva("style", e.target.value || null)}>
              <option value="">{t("— lo scelgo ogni volta")}</option>
              {STILI_AD.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
            </select>
          </label>
          <label><span>{t("Formato")}</span>
            <select value={s("aspect_ratio")} onChange={(e) => salva("aspect_ratio", e.target.value || null)}>
              <option value="">{t("— lo scelgo ogni volta")}</option>
              <option value="9:16">9:16 {t("verticale")}</option>
              <option value="1:1">1:1</option>
              <option value="16:9">16:9</option>
            </select>
          </label>
          <label><span>{t("Lingua parlata")}</span>
            <select value={s("lingua")} onChange={(e) => salva("lingua", e.target.value || null)}>
              <option value="">{t("— quella dell'account")}</option>
              {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
            </select>
          </label>
          <label><span>{t("Mercato")}</span>
            <select value={s("mercato")} onChange={(e) => salva("mercato", e.target.value || null)}>
              <option value="">{t("— come la lingua")}</option>
              {LINGUE.map((l) => <option key={l.id} value={l.id}>{l.bandiera} {l.nome}</option>)}
            </select>
          </label>
        </section>

        <section className="prs-blocco">
          <h4>{t("Chi recita")}</h4>
          <p>{t("Il volto ricorrente del brand, e chi conduce quando l'ad è un'intervista. Scendono su ogni ad nuova e sulle sue scene.")}</p>
          <label><span>{t("Protagonista")}</span>
            <select value={s("avatar_id")} onChange={(e) => salva("avatar_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— nessuno fisso")}</option>
              {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label><span>{t("Chi conduce")}</span>
            <select value={s("host_avatar_id")} onChange={(e) => salva("host_avatar_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— solo per le interviste")}</option>
              {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label><span>{t("Voce del progetto")}</span>
            <select value={s("voice_id")} onChange={(e) => salva("voice_id", e.target.value || null)}>
              <option value="">{voci.length ? t("— la scelgo ogni volta") : t("collega ElevenLabs")}</option>
              {voci.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name}</option>)}
            </select>
          </label>
          <label><span>{t("Voce Kling (lip-sync)")}</span>
            <input defaultValue={s("kie_voice_id")} placeholder={t("id voce Kling")}
              onBlur={(e) => salva("kie_voice_id", e.target.value.trim() || null)} />
          </label>
        </section>

        <section className="prs-blocco">
          <h4>{t("Dove, e con che vestiti")}</h4>
          <p>{t("È la parte che tiene la coerenza: il set è la foto che entra in ogni generazione — senza, vestiti e luce cambiano da una clip all'altra. Misurato: mancava in 29 ads su 31.")}</p>
          <label><span>{t("Luogo ricorrente")}</span>
            <select value={s("luogo_id")} onChange={(e) => salva("luogo_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— nessuno fisso")}</option>
              {luoghi.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <label><span>{t("Set bloccato (url)")}</span>
            <input defaultValue={s("set_url")} placeholder="https://…"
              onBlur={(e) => salva("set_url", e.target.value.trim() || null)} />
          </label>
          <label><span>{t("Nota sul set")}</span>
            <input defaultValue={s("set_nota")} placeholder={t("es. maglione blu, luce da sinistra")}
              onBlur={(e) => salva("set_nota", e.target.value.trim() || null)} />
          </label>
        </section>

        <section className="prs-blocco">
          <h4>{t("Come parla, e con che motori")}</h4>
          <p>{t("Il tono di tutte le scene e i motori che questo brand usa. Il motore clip decide quanto costa ogni secondo girato.")}</p>
          <label><span>{t("Come parla")}</span>
            <select value={s("audio_modo")} onChange={(e) => salva("audio_modo", e.target.value || null)}>
              <option value="">{t("— voce clonata (predefinito)")}</option>
              <option value="clone">🎙 {t("Voce clonata")}</option>
              <option value="reale">👤 {t("La mia voce vera")}</option>
              <option value="muto">🔇 {t("Senza parlato")}</option>
            </select>
          </label>
          <label><span>{t("Tono")}</span>
            <select value={s("voce_preset")} onChange={(e) => salva("voce_preset", e.target.value || null)}>
              <option value="">{t("— conversazionale")}</option>
              {PRESET_VOCE.map((x) => <option key={x.id} value={x.id}>{x.icon} {x.nome}</option>)}
            </select>
          </label>
          <label><span>{t("Motore immagini")}</span>
            <select value={s("image_model_id")} onChange={(e) => salva("image_model_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— predefinito del catalogo")}</option>
              {imgs.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label><span>{t("Motore clip")}</span>
            <select value={s("video_model_id")} onChange={(e) => salva("video_model_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— predefinito del catalogo")}</option>
              {vids.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        </section>

        <section className="prs-blocco">
          <h4>{t("Come si scrive")}</h4>
          <p>{t("La struttura di partenza, la durata delle clip e se le ads di questo brand vogliono gli inserti. Le regole sotto entrano nel briefing di chi scrive: è il posto per «non dire mai», «niente promesse mediche», «dai del tu».")}</p>
          <label><span>{t("Struttura")}</span>
            <select value={s("flow")} onChange={(e) => salva("flow", e.target.value || null)}>
              <option value="">{t("— 7 beat standard")}</option>
              {FLOWS.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
          <label><span>{t("Durata delle clip")}</span>
            <select value={s("durata_clip")} onChange={(e) => salva("durata_clip", e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t("— 8 secondi")}</option>
              {[3, 5, 8, 10].map((d) => <option key={d} value={d}>{d} {t("secondi")}</option>)}
            </select>
          </label>
          <label><span>{t("Mondo visivo degli inserti")}</span>
            <select value={s("stile_broll")} onChange={(e) => salva("stile_broll", e.target.value || null)}>
              <option value="">{t("— come il resto dell'ad")}</option>
              {STILI_BROLL.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
          </label>
          <label className="prs-check">
            <input type="checkbox" checked={p.broll === true} disabled={busy}
              onChange={(e) => salva("broll", e.target.checked)} />
            <span>
              <b>{t("Proponi i b-roll da solo")}</b>
              <em>{t("Dopo il copy, l'AI cerca dove un inserto aiuta davvero — e dove no. Restano clip separate, appese alla loro battuta.")}</em>
            </span>
          </label>
          <label><span>{t("Regole che valgono sempre")}</span>
            <textarea rows={3} defaultValue={s("regole")}
              placeholder={t("es. «mai promesse mediche», «dai del tu», «niente prezzi nel copy», «il prodotto si mostra solo nelle ultime due scene»")}
              onBlur={(e) => salva("regole", e.target.value.trim() || null)} />
          </label>
        </section>
      </div>
      {msg && <p className="dgn-msg">{msg}</p>}
    </div>
  );
}
