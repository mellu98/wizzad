"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";
import { leggiJson } from "@/lib/leggi-json";

// Con quale motore lavora QUESTA ad. Vuoto = quello predefinito del catalogo:
// così cambiare idea su un progetto non trascina gli altri.

type Modello = {
  id: number; kind: string; provider: string; model_id: string; label: string;
  ref_field: string | null; stima: number; enabled: boolean; is_default: boolean;
};

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function StudioModelli({
  progettoId, modelli, immagine, video, avatars = [], avatarId = null, hostAvatarId = null, dueVoci = null, voceKie = null,
}: {
  progettoId: number; modelli: Modello[]; immagine: number | null; video: number | null;
  avatars?: { id: number; name: string; conFoto: boolean }[];
  avatarId?: number | null;
  /** chi CONDUCE, quando il formato è a due voci (podcast, intervista) */
  hostAvatarId?: number | null;
  /** i nomi dei due ruoli, dallo stile: null se il formato ha una voce sola */
  dueVoci?: { conduce: string; risponde: string } | null;
  voceKie?: string | null;
}) {
  const router = useRouter();
  const t = useT();
  const [img, setImg] = useState(immagine ? String(immagine) : "");
  const [vid, setVid] = useState(video ? String(video) : "");
  const [av, setAv] = useState(avatarId ? String(avatarId) : "");
  const [host, setHost] = useState(hostAvatarId ? String(hostAvatarId) : "");
  const [vKie, setVKie] = useState(voceKie ?? "");
  const [msg, setMsg] = useState<string | null>(null);

  async function salva(campo: "image_model_id" | "video_model_id" | "avatar_id" | "host_avatar_id" | "kie_voice_id", valore: string) {
    // La voce KIE è un id testuale, gli altri sono id numerici del catalogo.
    const corpo = campo === "kie_voice_id" ? (valore.trim() || null) : (valore ? Number(valore) : null);
    const r = await fetch("/api/studio/modelli", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "per_progetto", progetto_id: progettoId, [campo]: corpo }),
    });
    const j = await leggiJson(r).catch(() => ({ ok: false }));
    setMsg(j.ok ? "Motore aggiornato per questa ad." : `Non salvato: ${j.error ?? "errore"}`);
    if (j.ok) router.refresh();
  }

  const perTipo = (k: string) => modelli.filter((m) => m.kind === k && m.enabled);
  const def = (k: string) => modelli.find((m) => m.kind === k && m.is_default);

  const etichetta = (m: Modello) =>
    `${m.label} · ${m.provider} · ${eur(m.stima)}${m.ref_field ? "" : ` · ${t("senza riferimenti")}`}`;

  return (
    <div className="sb-motori">
      <span className="sb-motori-t">{t("Motori")}</span>

      <label>
        {t("immagini")}
        <select value={img} onChange={(e) => { setImg(e.target.value); salva("image_model_id", e.target.value); }}>
          <option value="">{t("predefinito")}{def("image") ? ` · ${def("image")!.label}` : ""}</option>
          {perTipo("image").map((m) => <option key={m.id} value={m.id}>{etichetta(m)}</option>)}
        </select>
      </label>

      <label>
        {t("clip")}
        <select value={vid} onChange={(e) => { setVid(e.target.value); salva("video_model_id", e.target.value); }}>
          <option value="">{t("predefinito")}{def("video") ? ` · ${def("video")!.label}` : ""}</option>
          {perTipo("video").map((m) => <option key={m.id} value={m.id}>{etichetta(m)}</option>)}
        </select>
      </label>

      <label>
        {t("avatar")}
        <select value={av} onChange={(e) => { setAv(e.target.value); salva("avatar_id", e.target.value); }}
          title={t("Le sue foto vengono allegate a ogni generazione: è ciò che tiene lo stesso volto")}>
          <option value="">{t("nessuno — volto diverso a ogni scena")}</option>
          {avatars.map((a) => (
            <option key={a.id} value={a.id} disabled={!a.conFoto}>
              {a.name}{a.conFoto ? "" : ` — ${t("senza foto")}`}
            </option>
          ))}
        </select>
      </label>
      {dueVoci && (
        <label className="sm-host">
          <span>{dueVoci.conduce}</span>
          <select value={host} onChange={(e) => { setHost(e.target.value); salva("host_avatar_id", e.target.value); }}
            title={t("Chi fa le domande. Con due volti dichiarati l'AI scrive un'intervista vera invece di un monologo spezzato in due, e ogni scena porta la faccia giusta")}>
            <option value="">{t("— solo una voce")}</option>
            {avatars.filter((a) => String(a.id) !== av).map((a) => (
              <option key={a.id} value={a.id}>{a.conFoto ? "" : "⚠ "}{a.name}</option>
            ))}
          </select>
        </label>
      )}

      <label>
        {t("voce KIE")}
        <input className="sb-motori-voce" value={vKie}
          placeholder={t("id voce Kling per il lip-sync")}
          title={t("La voce del market Kling usata da «Adatta lip-sync» per ridoppiare le clip. La tieni tracciata qui, per progetto.")}
          onChange={(e) => setVKie(e.target.value)}
          onBlur={(e) => salva("kie_voice_id", e.target.value)} />
      </label>

      <Link className="day-link" href="/studio/motori">{t("catalogo")} →</Link>
      {msg && <span className="sb-motori-msg">{msg}</span>}
    </div>
  );
}
