"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/components/LinguaProvider";

// Con quale motore lavora QUESTA ad. Vuoto = quello predefinito del catalogo:
// così cambiare idea su un progetto non trascina gli altri.

type Modello = {
  id: number; kind: string; provider: string; model_id: string; label: string;
  ref_field: string | null; stima: number; enabled: boolean; is_default: boolean;
};

const eur = (v: number) => Number(v).toFixed(2).replace(".", ",") + " €";

export default function StudioModelli({
  progettoId, modelli, immagine, video, avatars = [], avatarId = null,
}: {
  progettoId: number; modelli: Modello[]; immagine: number | null; video: number | null;
  avatars?: { id: number; name: string; conFoto: boolean }[];
  avatarId?: number | null;
}) {
  const router = useRouter();
  const t = useT();
  const [img, setImg] = useState(immagine ? String(immagine) : "");
  const [vid, setVid] = useState(video ? String(video) : "");
  const [av, setAv] = useState(avatarId ? String(avatarId) : "");
  const [msg, setMsg] = useState<string | null>(null);

  async function salva(campo: "image_model_id" | "video_model_id" | "avatar_id", valore: string) {
    const r = await fetch("/api/studio/modelli", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ azione: "per_progetto", progetto_id: progettoId, [campo]: valore ? Number(valore) : null }),
    });
    const j = await r.json().catch(() => ({ ok: false }));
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

      <Link className="day-link" href="/studio/motori">{t("catalogo")} →</Link>
      {msg && <span className="sb-motori-msg">{msg}</span>}
    </div>
  );
}
