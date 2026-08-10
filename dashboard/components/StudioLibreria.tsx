"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// La libreria di tutto lo Studio.
//
// Ogni progetto ha la sua galleria, l'avatar ha la sua — ma non esisteva un
// posto dove vedere TUTTO quello che è stato generato, attraverso i progetti.
// Per ripescare una clip di due settimane fa bisognava ricordarsi in quale ad
// stava. Qui c'è ogni asset, filtrabile per tipo e per progetto, e ogni card
// dice da dove viene e porta al progetto dove si agisce.
//
// Gli URL dei provider scadono: il download da qui è un blob vero, non una
// scheda aperta, per lo stesso motivo della tab Finale.

type Asset = {
  id: number;
  project_id: number | null;
  avatar_id: number | null;
  kind: string;
  url: string;
  prompt: string | null;
  style: string | null;
  model: string | null;
  source: string;
  created_at: string;
};
type JobAttivo = { id: number; kind: string; project_id: number | null; cost_estimate: number; created_at: string };

const TIPI: { id: string; label: string }[] = [
  { id: "tutti", label: "Tutto" },
  { id: "image", label: "Immagini" },
  { id: "video", label: "Clip" },
  { id: "frame", label: "Frame" },
  { id: "audio", label: "Audio" },
];

const KIND_LABEL: Record<string, string> = { image: "Immagine", video: "Clip", frame: "Frame", audio: "Audio" };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function StudioLibreria({
  assets,
  progetti,
  avatars,
  jobAttivi,
}: {
  assets: Asset[];
  progetti: Record<number, string>;
  avatars: Record<number, string>;
  jobAttivi: JobAttivo[];
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState("tutti");
  const [progetto, setProgetto] = useState<string>("tutti");
  const [msg, setMsg] = useState<string | null>(null);

  // Finché ci sono generazioni in corso la pagina si aggiorna da sola: il
  // risultato compare al posto della card in caricamento, senza F5.
  //
  // Non basta rileggere il DB: lo stato di un job lo aggiorna solo il refresh
  // server-side, che interroga il provider (e chiude i job scaduti rendendo il
  // budget). Prima si sincronizza, poi si rilegge.
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    const sync = async () => {
      try {
        await fetch("/api/studio/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      } catch { /* il provider può non rispondere: si ritenta al giro dopo */ }
      router.refresh();
    };
    if (jobAttivi.length > 0 && !pollRef.current) {
      void sync();
      pollRef.current = setInterval(sync, 8000);
    }
    if (jobAttivi.length === 0 && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    };
  }, [jobAttivi.length, router]);

  const conteggi = useMemo(() => {
    const c: Record<string, number> = { tutti: assets.length };
    for (const a of assets) c[a.kind] = (c[a.kind] ?? 0) + 1;
    return c;
  }, [assets]);

  // I progetti che compaiono nel filtro sono solo quelli con almeno un asset;
  // "avatar" raccoglie il materiale generato fuori dai progetti.
  const progettiConAsset = useMemo(() => {
    const ids = [...new Set(assets.filter((a) => a.project_id != null).map((a) => a.project_id as number))];
    return ids.sort((x, y) => y - x).map((id) => ({ id, nome: progetti[id] ?? `Progetto #${id}` }));
  }, [assets, progetti]);
  const haFuoriProgetto = useMemo(() => assets.some((a) => a.project_id == null), [assets]);

  const visibili = useMemo(
    () =>
      assets.filter((a) => {
        if (tipo !== "tutti" && a.kind !== tipo) return false;
        if (progetto === "tutti") return true;
        if (progetto === "fuori") return a.project_id == null;
        return a.project_id === Number(progetto);
      }),
    [assets, tipo, progetto]
  );

  const jobVisibili = useMemo(
    () =>
      jobAttivi.filter((j) => {
        const kindAsset = j.kind === "video" ? "video" : "image";
        if (tipo !== "tutti" && kindAsset !== tipo) return false;
        if (progetto === "tutti") return true;
        if (progetto === "fuori") return j.project_id == null;
        return j.project_id === Number(progetto);
      }),
    [jobAttivi, tipo, progetto]
  );

  async function scarica(a: Asset) {
    const est = (a.url.split("?")[0].split(".").pop() ?? (a.kind === "video" ? "mp4" : a.kind === "audio" ? "mp3" : "png")).slice(0, 4);
    const nomeFile = `studio-${a.kind}-${a.id}.${est}`;
    try {
      const r = await fetch(a.url);
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      const obj = URL.createObjectURL(blob);
      const el = document.createElement("a");
      el.href = obj; el.download = nomeFile; document.body.appendChild(el); el.click(); el.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 4000);
    } catch {
      window.open(a.url, "_blank", "noreferrer");
      setMsg("Il provider non permette il download diretto: il file si è aperto in una scheda, salvalo da lì.");
    }
  }

  const provenienza = (a: Asset) => {
    if (a.project_id != null) return { label: progetti[a.project_id] ?? `Progetto #${a.project_id}`, href: `/studio/${a.project_id}` };
    if (a.avatar_id != null) return { label: avatars[a.avatar_id] ?? `Avatar #${a.avatar_id}`, href: "/studio/avatar" };
    return null;
  };

  return (
    <>
      <div className="lib-filtri">
        <div className="lib-tipi" role="tablist" aria-label="Filtra per tipo">
          {TIPI.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`lib-tipo ${tipo === t.id ? "on" : ""}`}
              onClick={() => setTipo(t.id)}
              disabled={t.id !== "tutti" && !(conteggi[t.id] > 0)}
            >
              {t.label} <span>{conteggi[t.id] ?? 0}</span>
            </button>
          ))}
        </div>
        {(progettiConAsset.length > 0 || haFuoriProgetto) && (
          <select className="lib-prog" value={progetto} onChange={(e) => setProgetto(e.target.value)} aria-label="Filtra per progetto">
            <option value="tutti">Tutti i progetti</option>
            {progettiConAsset.map((p) => (
              <option key={p.id} value={String(p.id)}>{p.nome}</option>
            ))}
            {haFuoriProgetto && <option value="fuori">Fuori progetto (avatar)</option>}
          </select>
        )}
      </div>

      {msg && <p className="tk-muted" style={{ marginBottom: 10 }}>{msg}</p>}

      {visibili.length === 0 && jobVisibili.length === 0 ? (
        <p className="tk-muted">
          {assets.length === 0
            ? "Ancora niente in libreria. Ogni immagine, clip e voce generata nei progetti finisce qui da sola."
            : "Nessun asset con questi filtri."}
        </p>
      ) : (
        <div className="sb-lib">
          {jobVisibili.map((j) => (
            <figure className={`sb-lib-item sb-lib-load ${j.kind === "video" ? "tall" : ""}`} key={`job-${j.id}`}>
              <div className="sb-lib-shimmer"><span className="sb-lib-load-ic">{j.kind === "video" ? "🎬" : "🖼"}</span></div>
              <figcaption>
                {j.kind === "video" ? "Clip" : "Immagine"} in generazione · job #{j.id}
                {j.project_id != null && ` · ${progetti[j.project_id] ?? `Progetto #${j.project_id}`}`}
              </figcaption>
            </figure>
          ))}

          {visibili.map((a) => {
            const da = provenienza(a);
            return (
              <figure className="sb-lib-item" key={a.id}>
                {a.kind === "video" ? (
                  <video src={a.url} controls preload="metadata" />
                ) : a.kind === "audio" ? (
                  <div className="lib-audio">
                    <span className="lib-audio-ic">🎙</span>
                    <audio src={a.url} controls preload="none" />
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt={a.prompt ?? KIND_LABEL[a.kind] ?? a.kind} loading="lazy" />
                )}
                <figcaption>
                  <b>{KIND_LABEL[a.kind] ?? a.kind}</b>
                  {a.style ? ` · ${a.style}` : ""}
                  {" · "}{quando(a.created_at)}
                  {da && <> · <Link href={da.href} className="lib-da">{da.label}</Link></>}
                  {a.prompt && <span className="lib-prompt">{a.prompt}</span>}
                </figcaption>
                <button className="sb-lib-dl lib-dl-btn" type="button" onClick={() => scarica(a)}>↓ Scarica</button>
              </figure>
            );
          })}
        </div>
      )}
    </>
  );
}
