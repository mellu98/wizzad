"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STILI_AD, STILE_DEFAULT } from "@/lib/studio/styles";

// Nuova ad in due passi: PRIMA scegli il formato (i nove che funzionano nel
// feed, dal catalogo di esempi reali), POI nome/angolo/avatar. Il preset entra
// in ogni generazione del progetto: è quello che tiene le scene coerenti.
export default function StudioNewProject({ avatars }: { avatars: { id: number; name: string }[] }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [stile, setStile] = useState(STILE_DEFAULT);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  const [avatarId, setAvatarId] = useState<string>("");
  const [formato, setFormato] = useState("9:16");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const scelto = STILI_AD.find((s) => s.id === stile) ?? STILI_AD[0];

  async function crea() {
    if (busy || !nome.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, angolo, stile, avatar_id: avatarId ? Number(avatarId) : undefined, formato }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "errore");
      router.push(`/studio/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  if (!aperto) {
    return <button className="sb-all" onClick={() => setAperto(true)} type="button">＋ Nuova ad</button>;
  }

  return (
    <div className="snp snp-wide">
      <div className="snp-stili">
        {STILI_AD.map((s) => (
          <button key={s.id} type="button"
            className={`snp-stile ${stile === s.id ? "on" : ""}`}
            onClick={() => setStile(s.id)} title={s.quando}>
            <span className="snp-stile-ic">{s.icon}</span>
            <b>{s.nome}</b>
            <em>{s.tagline}</em>
          </button>
        ))}
      </div>
      <p className="snp-quando">{scelto.quando}</p>

      <div className="snp-fields">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome dell'ad (es. Skeleton — la via aerea che vibra)" autoFocus />
        <input value={angolo} onChange={(e) => setAngolo(e.target.value)} placeholder="Angolo (es. il partner non dorme più)" />
        <select value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
          <option value="">{scelto.serveAvatar ? "⚠ Scegli un avatar (questo stile vive sul personaggio)" : "Senza avatar (per questo stile va bene)"}</option>
          {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select value={formato} onChange={(e) => setFormato(e.target.value)}>
          <option value="9:16">9:16 verticale</option>
          <option value="1:1">1:1 quadrato</option>
          <option value="16:9">16:9 orizzontale</option>
        </select>
      </div>

      <div className="snp-actions">
        {err && <span className="tk-bad" style={{ fontSize: 12 }}>{err}</span>}
        <button className="tk-btn" onClick={() => setAperto(false)} type="button">Annulla</button>
        <button className="sb-all" onClick={crea} disabled={busy || !nome.trim()} type="button">
          {busy ? "Creo…" : "Crea con i 7 beat"}
        </button>
      </div>
    </div>
  );
}
