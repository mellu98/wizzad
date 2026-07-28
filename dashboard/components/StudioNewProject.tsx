"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Nuovo progetto dalla UI: nome, angolo, avatar, formato. Parte già con i
// sette beat del COD (hook → problema → agitazione → dimostrazione → prova →
// offerta → cta): uno storyboard vuoto è un invito a improvvisare.
export default function StudioNewProject({ avatars }: { avatars: { id: number; name: string }[] }) {
  const router = useRouter();
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState("");
  const [angolo, setAngolo] = useState("");
  const [avatarId, setAvatarId] = useState<string>("");
  const [formato, setFormato] = useState("9:16");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function crea() {
    if (busy || !nome.trim()) return;
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/studio/progetto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, angolo, avatar_id: avatarId ? Number(avatarId) : undefined, formato }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error ?? "errore");
      router.push(`/studio/${j.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  if (!aperto) {
    return <button className="tk-btn" onClick={() => setAperto(true)} type="button">＋ Nuovo progetto</button>;
  }
  return (
    <div className="snp">
      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome dell'ad (es. UGC — il partner non dorme)" autoFocus />
      <input value={angolo} onChange={(e) => setAngolo(e.target.value)} placeholder="Angolo (es. il partner non dorme più)" />
      <select value={avatarId} onChange={(e) => setAvatarId(e.target.value)}>
        <option value="">Senza avatar (coerenza non garantita)</option>
        {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <select value={formato} onChange={(e) => setFormato(e.target.value)}>
        <option value="9:16">9:16 verticale</option>
        <option value="1:1">1:1 quadrato</option>
        <option value="16:9">16:9 orizzontale</option>
      </select>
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
